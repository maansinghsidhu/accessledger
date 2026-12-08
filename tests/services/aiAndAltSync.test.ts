import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import {
  AiRateLimitError,
  generateAltTextBatchWithAi,
  resetAiServiceStateForTests,
} from "~/services/ai.server";
import {
  bulkImportAltTextCsv,
  rollbackMediaAltSnapshot,
  writeAltTextToShopifyWithSnapshot,
} from "~/services/altTextSync.server";
import { getOrCreateShopSettings } from "~/services/billing.server";

const TEST_SHOP = "ai-alt-studio-test.myshopify.com";

describe("ai.server & altTextSync.server — SHA-256 Caching, Rate Limits, GraphQL Alt Sync & 1-Click Rollback", () => {
  beforeEach(async () => {
    resetAiServiceStateForTests();
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
    await getOrCreateShopSettings(TEST_SHOP);
    await db.shopSettings.update({
      where: { shop: TEST_SHOP },
      data: { planTier: "GROWTH" },
    });
  });

  afterAll(async () => {
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
  });

  it("generates concise WCAG alt text offline, deduplicates repeat calls via SHA-256 AiCacheEntry, and enforces 10 req/min rate limit", async () => {
    const media = await db.productMediaAltItem.create({
      data: {
        shop: TEST_SHOP,
        shopifyProductId: "gid://shopify/Product/11",
        productTitle: "Hand-Loomed Alpaca Scarf",
        productType: "Accessories",
        vendor: "Nordic Atelier",
        shopifyMediaId: "gid://shopify/MediaImage/881",
        imageUrl: "https://cdn.shopify.com/s/files/1/alpaca-scarf-oatmeal.jpg",
        altIssueType: "MISSING_ALT",
        contentSignatureHash: "init",
      },
    });

    const firstRun = await generateAltTextBatchWithAi({
      shop: TEST_SHOP,
      mediaItemIds: [media.id],
    });
    expect(firstRun.results).toHaveLength(1);
    expect(firstRun.results[0].cacheHit).toBe(false);
    expect(firstRun.results[0].suggestedAlt.length).toBeGreaterThan(10);
    expect(firstRun.results[0].suggestedAlt.length).toBeLessThanOrEqual(125);
    expect(firstRun.results[0].suggestedAlt.toLowerCase()).not.toMatch(/^image of/);

    // Second run with identical signature must be a $0 SHA-256 cache hit
    const secondRun = await generateAltTextBatchWithAi({
      shop: TEST_SHOP,
      mediaItemIds: [media.id],
    });
    expect(secondRun.results[0].cacheHit).toBe(true);
    expect(secondRun.cacheHits).toBe(1);

    // Exhaust remaining rate-limit tokens (2 used above -> 8 more allowed -> 11th throws 429)
    for (let i = 0; i < 8; i++) {
      await generateAltTextBatchWithAi({ shop: TEST_SHOP, mediaItemIds: [media.id] });
    }
    await expect(
      generateAltTextBatchWithAi({ shop: TEST_SHOP, mediaItemIds: [media.id] }),
    ).rejects.toThrow(AiRateLimitError);
  });

  it("snapshots original alt text before Shopify GraphQL fileUpdate, handles userErrors safely, and executes 1-click rollback", async () => {
    const media = await db.productMediaAltItem.create({
      data: {
        shop: TEST_SHOP,
        shopifyProductId: "gid://shopify/Product/22",
        productTitle: "Organic Linen Shirt",
        shopifyMediaId: "gid://shopify/MediaImage/992",
        imageUrl: "https://cdn.shopify.com/s/files/1/linen-shirt.jpg",
        currentShopifyAlt: "IMG_0992.JPG",
        altIssueType: "FILENAME_STUFFED",
        suggestedAlt: "White organic linen button-down shirt front view",
        contentSignatureHash: "sig992",
      },
    });

    const graphqlCalls: Array<{ query: string; variables: unknown }> = [];
    const mockSuccessAdmin = {
      graphql: async (query: string, opts?: { variables?: unknown }) => {
        graphqlCalls.push({ query, variables: opts?.variables });
        return new Response(
          JSON.stringify({
            data: {
              fileUpdate: {
                files: [{ id: media.shopifyMediaId, alt: "updated" }],
                userErrors: [],
              },
            },
          }),
          { status: 200 },
        );
      },
    };

    const syncRes = await writeAltTextToShopifyWithSnapshot({
      shop: TEST_SHOP,
      admin: mockSuccessAdmin,
      mediaItemId: media.id,
      newAltText: "White organic linen button-down shirt front view",
      isDecorative: false,
      actor: "AI_STUDIO",
    });

    expect(syncRes.snapshot.previousAlt).toBe("IMG_0992.JPG");
    expect(syncRes.updatedItem.syncStatus).toBe("SYNCED_TO_SHOPIFY");
    expect(syncRes.updatedItem.currentShopifyAlt).toBe(
      "White organic linen button-down shirt front view",
    );
    expect(graphqlCalls).toHaveLength(1);

    // 1-Click Rollback must restore exact "IMG_0992.JPG" back to Shopify
    const rolledBack = await rollbackMediaAltSnapshot({
      shop: TEST_SHOP,
      admin: mockSuccessAdmin,
      snapshotId: syncRes.snapshot.id,
    });
    expect(rolledBack.currentShopifyAlt).toBe("IMG_0992.JPG");
    expect(rolledBack.syncStatus).toBe("ROLLED_BACK");
    expect(graphqlCalls).toHaveLength(2);

    // Test GraphQL userErrors rejection & bulk CSV import
    const mockFailingAdmin = {
      graphql: async () =>
        new Response(
          JSON.stringify({
            data: {
              fileUpdate: {
                files: [],
                userErrors: [{ field: ["files"], message: "File locked by merchant" }],
              },
            },
          }),
          { status: 200 },
        ),
    };

    await expect(
      writeAltTextToShopifyWithSnapshot({
        shop: TEST_SHOP,
        admin: mockFailingAdmin,
        mediaItemId: media.id,
        newAltText: "Should fail cleanly",
        isDecorative: false,
        actor: "MANUAL",
      }),
    ).rejects.toThrow(/File locked by merchant/);

    const csvText = [
      "ShopifyMediaId,TargetWcagAlt,IsDecorative",
      `${media.shopifyMediaId},"Crisp white organic linen shirt on hanger",FALSE`,
    ].join("\n");

    const csvResult = await bulkImportAltTextCsv({
      shop: TEST_SHOP,
      admin: mockSuccessAdmin,
      csvText,
    });
    expect(csvResult.syncedCount).toBe(1);
  });
});

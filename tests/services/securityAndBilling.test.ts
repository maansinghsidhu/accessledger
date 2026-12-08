import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import {
  BillingQuotaError,
  PLAN_LIMITS,
  assertExportEntitled,
  getOrCreateShopSettings,
  refundAltWriteQuota,
  reserveAltWriteQuota,
  resolveBillingTestMode,
} from "~/services/billing.server";
import {
  verifyShopifyAppProxySignature,
  verifyShopifyWebhookHmac,
} from "~/services/security.server";

const TEST_SHOP = "billing-locks-test.myshopify.com";
const TEST_SECRET = "shpss_unit_test_secret_key_998877";

describe("security.server & billing.server — Timing-Safe HMAC & 4 Conversion Locks", () => {
  beforeEach(async () => {
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
  });

  afterAll(async () => {
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
  });

  it("verifies Shopify webhook HMAC-SHA256 in constant time and rejects 1-bit tampering", () => {
    const rawBody = JSON.stringify({ id: 101, title: "Merino Sweater" });
    const validHmac = createHmac("sha256", TEST_SECRET).update(rawBody, "utf8").digest("base64");

    expect(verifyShopifyWebhookHmac(rawBody, validHmac, TEST_SECRET)).toBe(true);
    expect(verifyShopifyWebhookHmac(rawBody + " ", validHmac, TEST_SECRET)).toBe(false);
    expect(verifyShopifyWebhookHmac(rawBody, "invalid_base64", TEST_SECRET)).toBe(false);
    expect(verifyShopifyWebhookHmac(rawBody, validHmac, "")).toBe(false);
  });

  it("verifies Shopify App Proxy query signature in constant time and rejects tampered query parameters", () => {
    const params = new URLSearchParams({
      shop: TEST_SHOP,
      path_prefix: "/apps/accessledger",
      timestamp: String(Math.floor(Date.now() / 1000)),
      logged_in_customer_id: "",
      lang: "de",
    });

    // Shopify App Proxy canonical message: sorted key=value pairs concatenated without delimiter
    const sortedMessage = Array.from(params.entries())
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("");
    const validSig = createHmac("sha256", TEST_SECRET).update(sortedMessage, "utf8").digest("hex");
    params.set("signature", validSig);

    expect(verifyShopifyAppProxySignature(params, TEST_SECRET)).toBe(true);

    const tampered = new URLSearchParams(params);
    tampered.set("shop", "evil-store.myshopify.com");
    expect(verifyShopifyAppProxySignature(tampered, TEST_SECRET)).toBe(false);
  });

  it("enforces Conversion Lock 1: Free tier allows 10 sample alt-text writes + preview VPAT, blocks 11th write & unwatermarked exports", async () => {
    await getOrCreateShopSettings(TEST_SHOP);
    expect(PLAN_LIMITS.FREE.freeSampleAltWritesTotal).toBe(10);

    await reserveAltWriteQuota(TEST_SHOP, 6);
    await reserveAltWriteQuota(TEST_SHOP, 4);

    await expect(reserveAltWriteQuota(TEST_SHOP, 1)).rejects.toThrow(BillingQuotaError);

    // Refund 2 failed writes -> allows 2 again
    await refundAltWriteQuota(TEST_SHOP, 2);
    await reserveAltWriteQuota(TEST_SHOP, 2);

    await expect(assertExportEntitled(TEST_SHOP, "VPAT_PREVIEW_PDF")).resolves.toBe("FREE");
    await expect(assertExportEntitled(TEST_SHOP, "VPAT_EN301549_PDF")).rejects.toThrow(BillingQuotaError);
    await expect(assertExportEntitled(TEST_SHOP, "LIQUID_PATCH_BUNDLE_ZIP")).rejects.toThrow(BillingQuotaError);

    // Upgrade to STARTER ($29/mo) -> unlocks unwatermarked VPAT & full ZIP patch bundle
    await db.shopSettings.update({
      where: { shop: TEST_SHOP },
      data: { planTier: "STARTER" },
    });
    await expect(assertExportEntitled(TEST_SHOP, "VPAT_EN301549_PDF")).resolves.toBe("STARTER");
    await expect(assertExportEntitled(TEST_SHOP, "LIQUID_PATCH_BUNDLE_ZIP")).resolves.toBe("STARTER");
    // Bulk CSV / Vendor Escalation pack gated to GROWTH ($79/mo)
    await expect(assertExportEntitled(TEST_SHOP, "VENDOR_ESCALATION_PACK_CSV")).rejects.toThrow(
      BillingQuotaError,
    );
  });

  it("auto-enables isTest: true on Shopify Partner development stores", async () => {
    const fakeDevAdmin = {
      graphql: async () =>
        new Response(
          JSON.stringify({ data: { shop: { plan: { partnerDevelopment: true } } } }),
          { status: 200 },
        ),
    };
    const isTest = await resolveBillingTestMode(fakeDevAdmin);
    expect(isTest).toBe(true);
  });
});

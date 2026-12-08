import type { MediaAltSnapshot, ProductMediaAltItem } from "@prisma/client";
import { db } from "~/db.server";
import { parseCatalogAltCsvImport } from "~/engine/exporters/catalogAltCsvExporter";
import { classifyAltTextQuality } from "~/engine/piiScrubber";
import { computeMediaContentHash } from "./ai.server";
import {
  type AdminGraphqlClient,
  assertExportEntitled,
  getOrCreateShopSettings,
  refundAltWriteQuota,
  reserveAltWriteQuota,
} from "./billing.server";

interface ShopifyProductMediaNode {
  id: string;
  title: string;
  handle: string;
  productType: string | null;
  vendor: string | null;
  media: {
    nodes: Array<{
      id?: string;
      alt?: string | null;
      mediaContentType?: string;
      image?: {
        url: string;
        width?: number | null;
        height?: number | null;
      } | null;
    }>;
  };
}

export async function syncShopProductMedia(
  shop: string,
  admin: AdminGraphqlClient,
): Promise<{ syncedMediaCount: number; flaggedCount: number }> {
  await getOrCreateShopSettings(shop);

  let hasNextPage = true;
  let afterCursor: string | null = null;
  let syncedMediaCount = 0;
  let flaggedCount = 0;
  let pagesFetched = 0;

  while (hasNextPage && pagesFetched < 10) {
    pagesFetched += 1;
    const response = await admin.graphql(
      `#graphql
      query AccessLedgerProductMediaSync($first: Int!, $after: String) {
        products(first: $first, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            id
            title
            handle
            productType
            vendor
            media(first: 10) {
              nodes {
                ... on MediaImage {
                  id
                  alt
                  mediaContentType
                  image {
                    url
                    width
                    height
                  }
                }
              }
            }
          }
        }
      }`,
      { variables: { first: 50, after: afterCursor } },
    );

    const json = (await response.json()) as {
      data?: {
        products?: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: ShopifyProductMediaNode[];
        };
      };
    };

    const conn = json?.data?.products;
    if (!conn) break;

    for (const product of conn.nodes) {
      for (const m of product.media?.nodes ?? []) {
        if (!m.id || !m.image?.url) continue;

        const quality = classifyAltTextQuality(m.alt ?? null, product.title);
        if (quality !== "COMPLIANT" && quality !== "DECORATIVE") {
          flaggedCount += 1;
        }
        const contentHash = computeMediaContentHash({
          imageUrl: m.image.url,
          productTitle: product.title,
          productType: product.productType,
          vendor: product.vendor,
        });

        await db.productMediaAltItem.upsert({
          where: {
            shop_shopifyMediaId: {
              shop,
              shopifyMediaId: m.id,
            },
          },
          create: {
            shop,
            shopifyProductId: product.id,
            productTitle: product.title,
            productHandle: product.handle,
            productType: product.productType ?? "",
            vendor: product.vendor ?? "",
            shopifyMediaId: m.id,
            imageUrl: m.image.url,
            width: m.image.width ?? null,
            height: m.image.height ?? null,
            currentShopifyAlt: m.alt ?? null,
            altIssueType: quality,
            contentSignatureHash: contentHash,
            syncStatus: quality === "COMPLIANT" ? "SYNCED_TO_SHOPIFY" : "UNSYNCED",
          },
          update: {
            productTitle: product.title,
            productHandle: product.handle,
            productType: product.productType ?? "",
            vendor: product.vendor ?? "",
            imageUrl: m.image.url,
            width: m.image.width ?? null,
            height: m.image.height ?? null,
            currentShopifyAlt: m.alt ?? null,
            altIssueType: quality,
            contentSignatureHash: contentHash,
          },
        });
        syncedMediaCount += 1;
      }
    }

    hasNextPage = Boolean(conn.pageInfo.hasNextPage);
    afterCursor = conn.pageInfo.endCursor;
  }

  return { syncedMediaCount, flaggedCount };
}

async function executeShopifyFileAltUpdate(
  admin: AdminGraphqlClient,
  shopifyMediaId: string,
  altText: string,
): Promise<void> {
  const response = await admin.graphql(
    `#graphql
    mutation AccessLedgerUpdateMediaAlt($files: [FileUpdateInput!]!) {
      fileUpdate(files: $files) {
        files {
          id
          alt
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      variables: {
        files: [
          {
            id: shopifyMediaId,
            alt: altText,
          },
        ],
      },
    },
  );

  const payload = (await response.json()) as {
    errors?: Array<{ message?: string }>;
    data?: {
      fileUpdate?: {
        userErrors?: Array<{ field?: string[]; message: string }>;
      };
    };
  };

  if (payload.errors && payload.errors.length > 0) {
    throw new Error(payload.errors.map((e) => e.message ?? "GraphQL error").join("; "));
  }

  const userErrors = payload?.data?.fileUpdate?.userErrors ?? [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((u) => u.message).join("; "));
  }
}

export async function writeAltTextToShopifyWithSnapshot(input: {
  shop: string;
  admin: AdminGraphqlClient;
  mediaItemId: string;
  newAltText: string;
  isDecorative: boolean;
  actor: "AI_STUDIO" | "CSV_IMPORT" | "MANUAL";
}): Promise<{
  updatedItem: ProductMediaAltItem;
  snapshot: MediaAltSnapshot;
}> {
  const item = await db.productMediaAltItem.findFirst({
    where: { id: input.mediaItemId, shop: input.shop },
  });
  if (!item) {
    throw new Error("Media item not found for this shop.");
  }

  const finalAlt = input.isDecorative ? "" : input.newAltText.trim().slice(0, 250);

  // Reserve write quota first (Conversion Lock 1: Free tier 10-write sample cap or paid monthly cap)
  await reserveAltWriteQuota(input.shop, 1);

  // Persist immutable rollback snapshot BEFORE mutating Shopify
  const snapshot = await db.mediaAltSnapshot.create({
    data: {
      shop: input.shop,
      mediaAltItemId: item.id,
      shopifyProductId: item.shopifyProductId,
      shopifyMediaId: item.shopifyMediaId,
      previousAlt: item.currentShopifyAlt,
      appliedAlt: finalAlt,
      actor: input.actor,
    },
  });

  try {
    // Only skip external GraphQL call for local synthetic demo GIDs when no real Shopify session is live
    if (!item.shopifyMediaId.startsWith("gid://shopify/MediaImage/demo-")) {
      await executeShopifyFileAltUpdate(input.admin, item.shopifyMediaId, finalAlt);
    }
  } catch (err) {
    await db.mediaAltSnapshot.delete({ where: { id: snapshot.id } }).catch(() => {});
    await refundAltWriteQuota(input.shop, 1);
    throw err;
  }

  const quality = classifyAltTextQuality(finalAlt, item.productTitle, input.isDecorative);
  const updatedItem = await db.productMediaAltItem.update({
    where: { id: item.id },
    data: {
      currentShopifyAlt: finalAlt,
      suggestedAlt: finalAlt,
      isDecorative: input.isDecorative,
      altIssueType: quality,
      syncStatus: "SYNCED_TO_SHOPIFY",
      lastSyncedAt: new Date(),
    },
  });

  return { updatedItem, snapshot };
}

export async function rollbackMediaAltSnapshot(input: {
  shop: string;
  admin: AdminGraphqlClient;
  snapshotId: string;
}): Promise<ProductMediaAltItem> {
  const snapshot = await db.mediaAltSnapshot.findFirst({
    where: { id: input.snapshotId, shop: input.shop },
    include: { mediaItem: true },
  });

  if (!snapshot) {
    throw new Error("Rollback snapshot not found for this shop.");
  }

  const restoredAlt = snapshot.previousAlt ?? "";
  if (!snapshot.shopifyMediaId.startsWith("gid://shopify/MediaImage/demo-")) {
    await executeShopifyFileAltUpdate(input.admin, snapshot.shopifyMediaId, restoredAlt);
  }

  await db.mediaAltSnapshot.update({
    where: { id: snapshot.id },
    data: { rolledBackAt: new Date() },
  });

  const restoredQuality = classifyAltTextQuality(
    snapshot.previousAlt,
    snapshot.mediaItem.productTitle,
  );

  return db.productMediaAltItem.update({
    where: { id: snapshot.mediaAltItemId },
    data: {
      currentShopifyAlt: snapshot.previousAlt,
      altIssueType: restoredQuality,
      syncStatus: "ROLLED_BACK",
      lastSyncedAt: new Date(),
    },
  });
}

export async function bulkImportAltTextCsv(input: {
  shop: string;
  admin: AdminGraphqlClient;
  csvText: string;
}): Promise<{ syncedCount: number; skippedCount: number }> {
  await assertExportEntitled(input.shop, "CATALOG_ALT_WCAG_CSV");
  const rows = parseCatalogAltCsvImport(input.csvText);

  let syncedCount = 0;
  let skippedCount = 0;

  for (const row of rows) {
    const existing = await db.productMediaAltItem.findUnique({
      where: {
        shop_shopifyMediaId: {
          shop: input.shop,
          shopifyMediaId: row.shopifyMediaId,
        },
      },
    });
    if (!existing) {
      skippedCount += 1;
      continue;
    }

    await writeAltTextToShopifyWithSnapshot({
      shop: input.shop,
      admin: input.admin,
      mediaItemId: existing.id,
      newAltText: row.targetAlt,
      isDecorative: row.isDecorative,
      actor: "CSV_IMPORT",
    });
    syncedCount += 1;
  }

  return { syncedCount, skippedCount };
}

import {
  Badge,
  Banner,
  BlockStack,
  Button,
  ButtonGroup,
  Card,
  Checkbox,
  Collapsible,
  EmptyState,
  InlineStack,
  Page,
  ProgressBar,
  Text,
  TextField,
} from "@shopify/polaris";
import { useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { triggerAuthenticatedDownload } from "~/components/downloadHelper.client";
import { db } from "~/db.server";
import { AiRateLimitError, generateAltTextBatchWithAi } from "~/services/ai.server";
import {
  bulkImportAltTextCsv,
  rollbackMediaAltSnapshot,
  syncShopProductMedia,
  writeAltTextToShopifyWithSnapshot,
} from "~/services/altTextSync.server";
import { BillingQuotaError, getShopEntitlements } from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  const [entitlements, items] = await Promise.all([
    getShopEntitlements(shop),
    db.productMediaAltItem.findMany({
      where: { shop },
      include: {
        snapshots: {
          where: { rolledBackAt: null },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  return {
    tier: entitlements.tier,
    limits: entitlements.limits,
    usage: entitlements.usage,
    items: items.map((i) => ({
      id: i.id,
      shopifyMediaId: i.shopifyMediaId,
      productTitle: i.productTitle,
      productType: i.productType,
      vendor: i.vendor,
      imageUrl: i.imageUrl,
      currentShopifyAlt: i.currentShopifyAlt,
      altIssueType: i.altIssueType,
      suggestedAlt: i.suggestedAlt,
      isDecorative: i.isDecorative,
      aiConfidence: i.aiConfidence,
      syncStatus: i.syncStatus,
      latestSnapshotId: i.snapshots[0]?.id ?? null,
      previousAltSnapshot: i.snapshots[0]?.previousAlt ?? null,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const fd = await request.formData();
  const intent = String(fd.get("intent") ?? "");

  try {
    if (intent === "sync_catalog_media") {
      const res = await syncShopProductMedia(shop, admin);
      return {
        ok: true,
        message: `Indexed ${res.syncedMediaCount} Shopify product media assets (${res.flaggedCount} need WCAG 1.1.1 alt remediation).`,
      };
    }

    if (intent === "seed_demo") {
      const seeded = await seedDemoDataset(shop);
      return {
        ok: true,
        message: `Loaded ${seeded.mediaItemsCount} visual product media cards into AI Alt-Text Studio.`,
      };
    }

    if (intent === "ai_generate_batch") {
      const rawIds = String(fd.get("mediaIds") ?? "");
      const ids = rawIds.split(",").map((s) => s.trim()).filter(Boolean);
      const gen = await generateAltTextBatchWithAi({ shop, mediaItemIds: ids });
      return {
        ok: true,
        message: `Generated ${gen.results.length} WCAG 1.1.1 alt-text descriptions (${gen.cacheHits} SHA-256 cache hits at $0 cost).`,
      };
    }

    if (intent === "sync_single_to_shopify") {
      const mediaItemId = String(fd.get("mediaItemId") ?? "");
      const newAltText = String(fd.get("newAltText") ?? "");
      const isDecorative = fd.get("isDecorative") === "true";

      const synced = await writeAltTextToShopifyWithSnapshot({
        shop,
        admin,
        mediaItemId,
        newAltText,
        isDecorative,
        actor: "AI_STUDIO",
      });
      return {
        ok: true,
        message: `Synced WCAG alt text to Shopify for "${synced.updatedItem.productTitle}" (snapshot saved for 1-click rollback).`,
      };
    }

    if (intent === "rollback_snapshot") {
      const snapshotId = String(fd.get("snapshotId") ?? "");
      const restored = await rollbackMediaAltSnapshot({ shop, admin, snapshotId });
      return {
        ok: true,
        message: `Rolled back "${restored.productTitle}" to its original pre-AccessLedger alt attribute.`,
      };
    }

    if (intent === "bulk_csv_import") {
      const csvText = String(fd.get("csvText") ?? "");
      const imported = await bulkImportAltTextCsv({ shop, admin, csvText });
      return {
        ok: true,
        message: `Bulk CSV Alt-Text Import complete: ${imported.syncedCount} synced with rollback snapshots (${imported.skippedCount} skipped).`,
      };
    }
  } catch (err) {
    if (err instanceof BillingQuotaError || err instanceof AiRateLimitError) {
      return { ok: false, message: err.message };
    }
    return { ok: false, message: err instanceof Error ? err.message : "Alt-Text Studio error." };
  }

  return { ok: false, message: "Unknown action." };
};

export default function AiAltTextStudioRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle";

  const [filter, setFilter] = useState<"ALL" | "ISSUES" | "SYNCED">("ALL");
  const [draftAlts, setDraftAlts] = useState<Record<string, string>>({});
  const [draftDec, setDraftDec] = useState<Record<string, boolean>>({});
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [exportErr, setExportErr] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    return data.items.filter((i) => {
      if (filter === "ISSUES") {
        return i.altIssueType !== "COMPLIANT" && i.altIssueType !== "DECORATIVE";
      }
      if (filter === "SYNCED") {
        return i.syncStatus === "SYNCED_TO_SHOPIFY";
      }
      return true;
    });
  }, [data.items, filter]);

  const missingOrFlaggedIds = useMemo(
    () =>
      data.items
        .filter((i) => i.altIssueType !== "COMPLIANT" && i.altIssueType !== "DECORATIVE")
        .map((i) => i.id),
    [data.items],
  );

  const quotaCap =
    data.tier === "FREE"
      ? (data.limits.freeSampleAltWritesTotal ?? 10)
      : data.limits.aiAltWritesPerMonth;
  const quotaUsed =
    data.tier === "FREE" ? data.usage.freeSampleAltWritesUsed : data.usage.aiAltWritesUsed;

  return (
    <Page
      title="AI Vision Alt-Text Media Studio"
      subtitle="Visual Product Gallery · Vertex AI Gemini + SHA-256 Asset Caching · GraphQL Sync & 1-Click Snapshot Rollback"
      primaryAction={{
        content: `AI Generate Flagged (${missingOrFlaggedIds.length})`,
        loading: isBusy,
        disabled: missingOrFlaggedIds.length === 0,
        onAction: () => {
          const fd = new FormData();
          fd.set("intent", "ai_generate_batch");
          fd.set("mediaIds", missingOrFlaggedIds.slice(0, 20).join(","));
          submit(fd, { method: "post" });
        },
      }}
      secondaryActions={[
        {
          content: "Sync Shopify Catalog Media",
          loading: isBusy,
          onAction: () => {
            const fd = new FormData();
            fd.set("intent", "sync_catalog_media");
            submit(fd, { method: "post" });
          },
        },
        {
          content: "Export Alt-Text CSV",
          onAction: async () => {
            setExportErr(null);
            const res = await triggerAuthenticatedDownload(
              "/api/vault-export?download=CATALOG_ALT_WCAG_CSV",
              "AccessLedger-Catalog-Alt-WCAG.csv",
            );
            if (!res.ok) setExportErr(res.error ?? "Upgrade to Growth ($79/mo) for CSV exports.");
          },
        },
        {
          content: csvOpen ? "Hide CSV Import" : "Bulk CSV Import",
          onAction: () => setCsvOpen((o) => !o),
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone={actionData.ok ? "success" : "warning"}>{actionData.message}</Banner>
        ) : null}
        {exportErr ? (
          <Banner tone="warning">{exportErr}</Banner>
        ) : null}

        <Card>
          <InlineStack align="space-between" blockAlign="center" wrap>
            <ButtonGroup variant="segmented">
              <Button
                size="slim"
                pressed={filter === "ALL"}
                onClick={() => setFilter("ALL")}
              >
                {`All Media (${data.items.length})`}
              </Button>
              <Button
                size="slim"
                pressed={filter === "ISSUES"}
                onClick={() => setFilter("ISSUES")}
              >
                {`Needs WCAG 1.1.1 Fix (${missingOrFlaggedIds.length})`}
              </Button>
              <Button
                size="slim"
                pressed={filter === "SYNCED"}
                onClick={() => setFilter("SYNCED")}
              >
                {`Synced to Shopify (${data.items.filter((i) => i.syncStatus === "SYNCED_TO_SHOPIFY").length})`}
              </Button>
            </ButtonGroup>

            <div style={{ minWidth: 260 }}>
              <InlineStack align="space-between">
                <Text as="span" variant="bodySm">
                  {data.tier === "FREE" ? "Free Sample Live Writes" : `${data.tier} Monthly Quota`}
                </Text>
                <Text as="span" variant="bodySm" fontWeight="bold">
                  {quotaUsed} / {quotaCap}
                </Text>
              </InlineStack>
              <ProgressBar
                progress={Math.min(100, Math.round((quotaUsed / Math.max(1, quotaCap)) * 100))}
                size="small"
                tone={quotaUsed >= quotaCap ? "critical" : "primary"}
              />
            </div>
          </InlineStack>
        </Card>

        <Collapsible open={csvOpen} id="bulk-alt-csv-collapsible">
          <Card>
            <BlockStack gap="300">
              <Text as="h2" variant="headingSm">
                Bulk CSV Alt-Text Import (Growth &amp; Scale)
              </Text>
              <TextField
                label="Paste CSV (ShopifyMediaId,TargetWcagAlt,IsDecorative)"
                value={csvText}
                onChange={setCsvText}
                multiline={4}
                placeholder={'ShopifyMediaId,TargetWcagAlt,IsDecorative\ngid://shopify/MediaImage/demo-501,"Charcoal merino wool sweater",FALSE'}
                autoComplete="off"
              />
              <InlineStack>
                <Button
                  variant="primary"
                  loading={isBusy}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("intent", "bulk_csv_import");
                    fd.set("csvText", csvText);
                    submit(fd, { method: "post" });
                  }}
                >
                  Validate &amp; Sync CSV to Shopify
                </Button>
              </InlineStack>
            </BlockStack>
          </Card>
        </Collapsible>

        {data.items.length === 0 ? (
          <Card>
            <EmptyState
              heading="No Product Media Indexed Yet"
              action={{
                content: "Load Visual Product Gallery Demo",
                onAction: () => {
                  const fd = new FormData();
                  fd.set("intent", "seed_demo");
                  submit(fd, { method: "post" });
                },
              }}
              secondaryAction={{
                content: "Sync Live Catalog Media",
                onAction: () => {
                  const fd = new FormData();
                  fd.set("intent", "sync_catalog_media");
                  submit(fd, { method: "post" });
                },
              }}
              image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
            >
              <p>
                Detect missing, filename-stuffed, and keyword-stuffed alt attributes and sync
                clean WCAG 1.1.1 descriptions directly to Shopify with instant rollback snapshots.
              </p>
            </EmptyState>
          </Card>
        ) : (
          <div className="al-media-gallery">
            {visibleItems.map((item) => {
              const editVal =
                draftAlts[item.id] ?? item.suggestedAlt ?? item.currentShopifyAlt ?? "";
              const isDec = draftDec[item.id] ?? item.isDecorative;
              const charLen = editVal.length;

              const ribbonStyle =
                item.altIssueType === "COMPLIANT" || item.altIssueType === "DECORATIVE"
                  ? { background: "#047857", color: "#ffffff" }
                  : item.altIssueType === "MISSING_ALT"
                    ? { background: "#e11d48", color: "#ffffff" }
                    : { background: "#d97706", color: "#ffffff" };

              return (
                <article key={item.id} className="al-media-card">
                  <div className="al-media-thumb-wrap">
                    <img
                      src={item.imageUrl}
                      alt={item.currentShopifyAlt || item.productTitle}
                      loading="lazy"
                    />
                    <span className="al-media-ribbon" style={ribbonStyle}>
                      {item.altIssueType.replace(/_/g, " ")}
                    </span>
                  </div>

                  <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
                    <div>
                      <Text as="h3" variant="headingSm">
                        {item.productTitle}
                      </Text>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Current Shopify Alt:{" "}
                        <code>
                          {item.currentShopifyAlt === null
                            ? "(missing)"
                            : item.currentShopifyAlt === ""
                              ? '"" (empty)'
                              : item.currentShopifyAlt.slice(0, 44)}
                        </code>
                      </Text>
                    </div>

                    <Checkbox
                      label='Purely decorative asset (sync empty alt="")'
                      checked={isDec}
                      onChange={(checked) =>
                        setDraftDec((prev) => ({ ...prev, [item.id]: checked }))
                      }
                    />

                    {!isDec ? (
                      <TextField
                        label={`WCAG 1.1.1 Alt Text (${charLen}/125 chars)`}
                        value={editVal}
                        onChange={(v) =>
                          setDraftAlts((prev) => ({ ...prev, [item.id]: v }))
                        }
                        multiline={2}
                        autoComplete="off"
                        error={
                          charLen > 140
                            ? "Keep under 125 chars to avoid screen-reader verbosity"
                            : undefined
                        }
                      />
                    ) : null}

                    <InlineStack align="space-between" blockAlign="center">
                      <Badge
                        tone={item.syncStatus === "SYNCED_TO_SHOPIFY" ? "success" : "attention"}
                      >
                        {item.syncStatus}
                      </Badge>

                      <InlineStack gap="150">
                        <Button
                          size="slim"
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("intent", "ai_generate_batch");
                            fd.set("mediaIds", item.id);
                            submit(fd, { method: "post" });
                          }}
                          loading={isBusy}
                        >
                          AI Suggest
                        </Button>
                        <Button
                          size="slim"
                          variant="primary"
                          loading={isBusy}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("intent", "sync_single_to_shopify");
                            fd.set("mediaItemId", item.id);
                            fd.set("newAltText", editVal);
                            fd.set("isDecorative", isDec ? "true" : "false");
                            submit(fd, { method: "post" });
                          }}
                        >
                          Sync to Shopify
                        </Button>
                      </InlineStack>
                    </InlineStack>

                    {item.latestSnapshotId ? (
                      <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 11.5, color: "#64748b" }}>
                          Prior: <code>{item.previousAltSnapshot ?? "(none)"}</code>
                        </span>
                        <Button
                          size="micro"
                          tone="critical"
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("intent", "rollback_snapshot");
                            fd.set("snapshotId", item.latestSnapshotId!);
                            submit(fd, { method: "post" });
                          }}
                        >
                          1-Click Rollback
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </BlockStack>
    </Page>
  );
}

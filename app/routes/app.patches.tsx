import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  EmptyState,
  InlineStack,
  Page,
  Text,
} from "@shopify/polaris";
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useSubmit } from "react-router";
import { SplitDiffViewer } from "~/components/SplitDiffViewer";
import { triggerAuthenticatedDownload } from "~/components/downloadHelper.client";
import { db } from "~/db.server";
import { getShopEntitlements } from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  const [entitlements, patches] = await Promise.all([
    getShopEntitlements(shop),
    db.liquidPatchArtifact.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  // Lock 1: Free tier renders 1 sample patch preview; Starter+ unlocks full patch bundle
  const isFree = entitlements.tier === "FREE";
  const visiblePatches = isFree ? patches.slice(0, 1) : patches;

  return {
    tier: entitlements.tier,
    totalPatchCount: patches.length,
    lockedPatchCount: Math.max(0, patches.length - visiblePatches.length),
    patches: visiblePatches.map((p) => ({
      id: p.id,
      targetFilename: p.targetFilename,
      ruleId: p.ruleId,
      wcagCriterion: p.wcagCriterion,
      unifiedDiff: p.unifiedDiff,
      rationale: p.rationale,
      generationSource: p.generationSource,
      sha256Hash: p.sha256Hash,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const fd = await request.formData();
  if (fd.get("intent") === "seed_demo") {
    await seedDemoDataset(session.shop);
    return { ok: true, message: "Generated OS 2.0 Dawn unified .diff patches." };
  }
  return { ok: false, message: "Unknown action." };
};

export default function LiquidPatchLabRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const downloadBundle = async (
    fmt: "LIQUID_PATCH_BUNDLE_ZIP" | "GITHUB_PR_PAYLOAD_JSON",
    filename: string,
  ) => {
    setDownloadErr(null);
    const res = await triggerAuthenticatedDownload(`/api/vault-export?download=${fmt}`, filename);
    if (!res.ok) {
      setDownloadErr(
        res.error ??
          "Upgrade to Starter ($29/mo) for full .zip patch bundles or Scale ($179/mo) for GitHub PR JSON payloads.",
      );
    }
  };

  return (
    <Page
      title="Liquid, HTML & ARIA Split-Diff Patch Lab"
      subtitle="Zero write_themes Risk · GitHub-Grade Side-by-Side Diffs (diff2html + jsdiff) · Instant .zip & PR Payloads"
      primaryAction={{
        content: `Download Patched .zip Bundle (${data.totalPatchCount})`,
        onAction: () =>
          downloadBundle("LIQUID_PATCH_BUNDLE_ZIP", "AccessLedger-OS20-Patches.zip"),
      }}
      secondaryActions={[
        {
          content: "Export GitHub PR Payload (.json)",
          onAction: () =>
            downloadBundle("GITHUB_PR_PAYLOAD_JSON", "AccessLedger-GitHub-PR-Payload.json"),
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? <Banner tone="success">{actionData.message}</Banner> : null}
        {downloadErr ? (
          <Banner tone="warning" title="Upgrade Required for Bulk Patch Bundles">
            <p>{downloadErr}</p>
          </Banner>
        ) : null}

        {data.lockedPatchCount > 0 ? (
          <Banner tone="info" title={`Free Plan Preview (1 of ${data.totalPatchCount} Patches Shown)`}>
            <p>
              Showing your live sample unified <code>.diff</code> preview below. Upgrade to{" "}
              <strong>Starter ($29/mo, 14-day free trial)</strong> in{" "}
              <strong>Settings &amp; Billing</strong> to unlock all {data.totalPatchCount} theme
              patches and the 1-click <code>.zip</code> snippet bundle.
            </p>
          </Banner>
        ) : null}

        {data.patches.length === 0 ? (
          <Card>
            <EmptyState
              heading="No Unified .diff Patches Generated Yet"
              action={{
                content: "Load Dawn Demo Patches",
                onAction: () => {
                  const fd = new FormData();
                  fd.set("intent", "seed_demo");
                  submit(fd, { method: "post" });
                },
              }}
              image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
            >
              <p>
                Run a 2-stage audit or click <strong>Generate .diff Patch</strong> on any Native
                Theme finding to inspect side-by-side code fixes without mutating your live theme.
              </p>
            </EmptyState>
          </Card>
        ) : (
          data.patches.map((patch) => (
            <Card key={patch.id}>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="200" blockAlign="center">
                    <Text as="h2" variant="headingMd">
                      <code>{patch.targetFilename}</code>
                    </Text>
                    <Badge tone="success">{`WCAG ${patch.wcagCriterion}`}</Badge>
                    <Badge tone="info">{patch.ruleId}</Badge>
                    <Badge>{patch.generationSource}</Badge>
                  </InlineStack>
                </InlineStack>

                <Text as="p" variant="bodyMd">
                  {patch.rationale}
                </Text>

                <SplitDiffViewer
                  unifiedDiff={patch.unifiedDiff}
                  targetFilename={patch.targetFilename}
                  sha256Hash={patch.sha256Hash}
                />
              </BlockStack>
            </Card>
          ))
        )}
      </BlockStack>
    </Page>
  );
}

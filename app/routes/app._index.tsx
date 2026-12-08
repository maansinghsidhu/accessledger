import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  Divider,
  InlineGrid,
  InlineStack,
  Page,
  ProgressBar,
  Text,
} from "@shopify/polaris";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { ConformanceRadialGauge } from "~/components/ConformanceRadialGauge";
import { PourRadarChart } from "~/components/PourRadarChart";
import { db } from "~/db.server";
import { runFullShopAccessibilityAudit } from "~/services/auditOrchestrator.server";
import { syncShopProductMedia } from "~/services/altTextSync.server";
import { getShopEntitlements } from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  const [
    entitlements,
    latestRun,
    vendorTickets,
    mediaTotal,
    mediaSynced,
    patchesCount,
    openBarrierTickets,
    unresolvedDrifts,
    activePortalLink,
  ] = await Promise.all([
    getShopEntitlements(shop),
    db.auditRun.findFirst({
      where: { shop },
      orderBy: { startedAt: "desc" },
    }),
    db.vendorEscalationTicket.findMany({
      where: { shop },
      orderBy: { scoreImpactPoints: "desc" },
      take: 4,
    }),
    db.productMediaAltItem.count({ where: { shop } }),
    db.productMediaAltItem.count({
      where: { shop, syncStatus: "SYNCED_TO_SHOPIFY" },
    }),
    db.liquidPatchArtifact.count({ where: { shop } }),
    db.accessibilityFeedbackTicket.findMany({
      where: { shop, status: "OPEN" },
      orderBy: { slaDueAt: "asc" },
      take: 4,
    }),
    db.accessibilityDriftEvent.count({
      where: { shop, resolvedAt: null },
    }),
    db.publicPortalLink.count({
      where: { shop, isRevoked: false },
    }),
  ]);

  return {
    shop,
    tier: entitlements.tier,
    limits: entitlements.limits,
    usage: entitlements.usage,
    hasData: Boolean(latestRun || mediaTotal > 0),
    overallScore: latestRun?.overallScore ?? entitlements.settings.latestOverallScore ?? 0,
    themeNativeScore: latestRun?.themeNativeScore ?? entitlements.settings.latestThemeScore ?? 0,
    appAdjustedDrag: latestRun?.appAdjustedDrag ?? entitlements.settings.latestAppDragPoints ?? 0,
    overlayDetectedSlug: latestRun?.overlayDetectedSlug ?? null,
    themeViolationCount: latestRun?.themeViolationCount ?? 0,
    thirdPartyAppViolationCount: latestRun?.thirdPartyAppViolationCount ?? 0,
    sha256Digest: latestRun?.sha256Digest ?? entitlements.settings.latestAuditHash ?? null,
    pourScores: {
      perceivable: latestRun?.pourPerceivable ?? 0,
      operable: latestRun?.pourOperable ?? 0,
      understandable: latestRun?.pourUnderstandable ?? 0,
      robust: latestRun?.pourRobust ?? 0,
    },
    mediaTotal,
    mediaSynced,
    patchesCount,
    unresolvedDrifts,
    activePortalLink,
    vendorTickets: vendorTickets.map((t) => ({
      id: t.id,
      appName: t.appName,
      appCategory: t.appCategory,
      isOverlayWidget: t.isOverlayWidget,
      violationCount: t.violationCount,
      scoreImpactPoints: t.scoreImpactPoints,
    })),
    openBarrierTickets: openBarrierTickets.map((b) => ({
      id: b.id,
      referenceCode: b.referenceCode,
      locale: b.locale.toUpperCase(),
      pagePath: b.pagePath,
      barrierCategory: b.barrierCategory,
      slaDueAt: b.slaDueAt.toISOString().slice(0, 10),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "seed_demo") {
    const seeded = await seedDemoDataset(shop);
    return {
      ok: true,
      message: `Demo dataset loaded: ${seeded.findingsCount} WCAG 2.2 AA & EN 301 549 findings, ${seeded.vendorTicketsCount} 3rd-party vendor tickets (incl. broken JS overlay), and ${seeded.mediaItemsCount} visual media assets.`,
    };
  }

  if (intent === "run_live_audit") {
    const [audit, media] = await Promise.all([
      runFullShopAccessibilityAudit({ shop, admin, triggerType: "MANUAL" }),
      syncShopProductMedia(shop, admin).catch(() => ({ syncedMediaCount: 0, flaggedCount: 0 })),
    ]);
    return {
      ok: true,
      message: `Completed 2-stage WCAG 2.2 AA & Liquid AST scan: score ${audit.auditRun.overallScore}/100 (${audit.findingsCount} findings, ${media.syncedMediaCount} product media assets indexed).`,
    };
  }

  return { ok: false, message: "Unknown action." };
};

export default function CommandCenterRoute() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle";

  const triggerIntent = (intent: string) => {
    const fd = new FormData();
    fd.set("intent", intent);
    submit(fd, { method: "post" });
  };

  const onboardingStepsDone = [
    data.hasData,
    data.patchesCount > 0,
    data.mediaSynced > 0,
    data.activePortalLink > 0,
  ].filter(Boolean).length;

  return (
    <Page
      title="Accessibility Studio Command Center"
      subtitle="Zero-Overlay WCAG 2.2 Level AA · EU Accessibility Act (Directive 2019/882 / EN 301 549) · 3rd-Party Blame Isolation"
      primaryAction={{
        content: "Run 2-Stage Theme & DOM Audit",
        loading: isBusy,
        onAction: () => triggerIntent("run_live_audit"),
      }}
      secondaryActions={[
        {
          content: "Load Demo Dataset",
          loading: isBusy,
          onAction: () => triggerIntent("seed_demo"),
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone={actionData.ok ? "success" : "critical"} title="Studio Status">
            <p>{actionData.message}</p>
          </Banner>
        ) : null}

        {data.overlayDetectedSlug ? (
          <div className="al-overlay-alert">
            <InlineStack align="space-between" blockAlign="center">
              <BlockStack gap="100">
                <Text as="h2" variant="headingMd">
                  Litigation Multiplier Detected: Runtime JS Overlay Widget ({data.overlayDetectedSlug})
                </Text>
                <Text as="p" variant="bodySm">
                  Active client-side accessibility overlay script found in theme/DOM. Over 20% of US
                  ADA demand letters and EU EN 301 549 guidance reject DOM-mutating overlays. Open{" "}
                  <strong>3rd-Party App Blame</strong> to export a formal decommissioning record and
                  apply native Liquid patches.
                </Text>
              </BlockStack>
              <Link to="/app/blame">
                <Button tone="critical" variant="primary">
                  Inspect Overlay Blame
                </Button>
              </Link>
            </InlineStack>
          </div>
        ) : null}

        {/* Signature Dark Studio Hero Canvas */}
        <div className="al-hero-studio">
          <div className="al-hero-grid">
            <ConformanceRadialGauge
              overallScore={data.overallScore}
              themeNativeScore={data.themeNativeScore}
            />

            <div>
              <InlineStack gap="200" blockAlign="center">
                <span className="al-glass-pill">
                  PLAN: {data.tier} ·{" "}
                  {data.tier === "FREE"
                    ? `${data.usage.freeSampleAltWritesUsed}/10 FREE SAMPLE WRITES`
                    : `${data.usage.aiAltWritesUsed}/${data.limits.aiAltWritesPerMonth} AI ALT WRITES`}
                </span>
                {data.sha256Digest ? (
                  <span className="al-glass-pill">
                    SHA-256: {data.sha256Digest.slice(0, 14)}...
                  </span>
                ) : null}
              </InlineStack>

              <h2 style={{ margin: "12px 0 6px", fontSize: 22, fontWeight: 800, color: "#ffffff" }}>
                {data.hasData
                  ? `Native Theme Scores ${data.themeNativeScore}/100 — 3rd-Party Apps Drag Score by -${data.appAdjustedDrag} pts`
                  : "Ready to Audit Your Online Store 2.0 Theme & Storefront DOM"}
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: "#cbd5e1", lineHeight: 1.55 }}>
                Powered by Deque <code>axe-core</code>, Shopify{" "}
                <code>@shopify/liquid-html-parser</code>, and W3C <code>colord</code> luminance math
                — zero storefront JavaScript overhead and zero customer PII.
              </p>

              <div className="al-metric-strip">
                <div className="al-metric-tile">
                  <div className="al-metric-tile-label">Theme Code Issues</div>
                  <div className="al-metric-tile-val">{data.themeViolationCount}</div>
                </div>
                <div className="al-metric-tile">
                  <div className="al-metric-tile-label">3rd-Party App Bugs</div>
                  <div className="al-metric-tile-val" style={{ color: "#fda4af" }}>
                    {data.thirdPartyAppViolationCount}
                  </div>
                </div>
                <div className="al-metric-tile">
                  <div className="al-metric-tile-label">Alt-Text Verified</div>
                  <div className="al-metric-tile-val" style={{ color: "#6ee7b7" }}>
                    {data.mediaSynced}/{data.mediaTotal}
                  </div>
                </div>
                <div className="al-metric-tile">
                  <div className="al-metric-tile-label">Liquid .diff Patches</div>
                  <div className="al-metric-tile-val" style={{ color: "#93c5fd" }}>
                    {data.patchesCount}
                  </div>
                </div>
              </div>
            </div>

            <PourRadarChart
              perceivable={data.pourScores.perceivable}
              operable={data.pourScores.operable}
              understandable={data.pourScores.understandable}
              robust={data.pourScores.robust}
              darkSurface
            />
          </div>
        </div>

        <InlineGrid columns={{ xs: 1, md: 2 }} gap="400">
          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h2" variant="headingMd">
                  3rd-Party App Blame Leaderboard
                </Text>
                <Link to="/app/blame">
                  <Button size="slim">Escalation Tickets →</Button>
                </Link>
              </InlineStack>
              {data.vendorTickets.length === 0 ? (
                <Text as="p" variant="bodySm" tone="subdued">
                  Click <strong>Load Demo Dataset</strong> or <strong>Run 2-Stage Audit</strong> to
                  isolate injected app violations from native OS 2.0 theme code.
                </Text>
              ) : (
                <BlockStack gap="200">
                  {data.vendorTickets.map((vt) => (
                    <div
                      key={vt.id}
                      style={{
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: "1px solid #e2e8f0",
                        background: vt.isOverlayWidget ? "#fff1f2" : "#f8fafc",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <Text as="span" variant="bodyMd" fontWeight="bold">
                          {vt.appName}
                        </Text>{" "}
                        {vt.isOverlayWidget ? (
                          <Badge tone="critical">JS OVERLAY</Badge>
                        ) : (
                          <Badge tone="info">{vt.appCategory}</Badge>
                        )}
                        <div style={{ fontSize: 12, color: "#475569" }}>
                          {vt.violationCount} isolated DOM/embed violation(s)
                        </div>
                      </div>
                      <Badge tone="critical">{`-${vt.scoreImpactPoints} pts`}</Badge>
                    </div>
                  ))}
                </BlockStack>
              )}
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="300">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h2" variant="headingMd">
                  EAA Readiness &amp; Consumer Barrier SLA Inbox
                </Text>
                <Badge tone={data.unresolvedDrifts > 0 ? "warning" : "success"}>
                  {`${data.unresolvedDrifts} Active Drift Alert(s)`}
                </Badge>
              </InlineStack>
              <BlockStack gap="150">
                <InlineStack align="space-between">
                  <Text as="span" variant="bodySm">
                    Compliance Onboarding ({onboardingStepsDone}/4 milestones)
                  </Text>
                  <Text as="span" variant="bodySm" fontWeight="bold">
                    {onboardingStepsDone * 25}%
                  </Text>
                </InlineStack>
                <ProgressBar progress={onboardingStepsDone * 25} size="small" tone="success" />
              </BlockStack>

              <Divider />
              {data.openBarrierTickets.length === 0 ? (
                <Text as="p" variant="bodySm" tone="subdued">
                  Zero open consumer accessibility barrier reports. Publish the 24-language EAA
                  Statement block in <strong>EAA Statement &amp; Portals</strong>.
                </Text>
              ) : (
                <BlockStack gap="200">
                  {data.openBarrierTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid #cbd5e1",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <Text as="span" variant="bodySm" fontWeight="bold">
                          <code>{ticket.referenceCode}</code> · [{ticket.locale}]{" "}
                          {ticket.barrierCategory}
                        </Text>
                        <div style={{ fontSize: 12, color: "#475569" }}>
                          Page: <code>{ticket.pagePath}</code> · SLA Due: {ticket.slaDueAt}
                        </div>
                      </div>
                      <Link to="/app/eaa-portal">
                        <Button size="micro">Triage</Button>
                      </Link>
                    </div>
                  ))}
                </BlockStack>
              )}
            </BlockStack>
          </Card>
        </InlineGrid>
      </BlockStack>
    </Page>
  );
}

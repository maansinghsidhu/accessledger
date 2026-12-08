import {
  Badge,
  Banner,
  BlockStack,
  Button,
  ButtonGroup,
  Card,
  Divider,
  EmptyState,
  InlineStack,
  Page,
  Text,
} from "@shopify/polaris";
import { useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { codeToHtml } from "shiki";
import { ContrastSwatchLab } from "~/components/ContrastSwatchLab";
import { db } from "~/db.server";
import type { EngineFinding } from "~/engine/types";
import { refineLiquidPatchWithAi } from "~/services/ai.server";
import {
  fetchActiveThemeFilesViaGraphql,
  loadLocalDawnFallbackFixtures,
  runFullShopAccessibilityAudit,
} from "~/services/auditOrchestrator.server";
import { BillingQuotaError } from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import { authenticate } from "~/shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  const latestRun = await db.auditRun.findFirst({
    where: { shop },
    orderBy: { startedAt: "desc" },
  });

  const findings = latestRun
    ? await db.auditFinding.findMany({
        where: { shop, auditRunId: latestRun.id },
        orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
      })
    : [];

  const highlightedFindings = await Promise.all(
    findings.map(async (f) => {
      let shikiHtml: string | null = null;
      try {
        shikiHtml = await codeToHtml(f.htmlSnippet, {
          lang: f.targetPath.endsWith(".css") ? "css" : "html",
          theme: "github-dark",
        });
      } catch {
        shikiHtml = null;
      }
      return { f, shikiHtml };
    }),
  );

  return {
    latestRun: latestRun
      ? {
          id: latestRun.id,
          themeName: latestRun.themeName,
          overallScore: latestRun.overallScore,
          themeNativeScore: latestRun.themeNativeScore,
          pagesScanned: latestRun.pagesScanned,
          templatesScanned: latestRun.templatesScanned,
          passwordProtectedFallback: latestRun.passwordProtectedFallback,
        }
      : null,
    findings: highlightedFindings.map(({ f, shikiHtml }) => ({
      id: f.id,
      stage: f.stage,
      detectionMethod: f.detectionMethod,
      ruleId: f.ruleId,
      wcagCriterion: f.wcagCriterion,
      wcagLevel: f.wcagLevel,
      en301549Clause: f.en301549Clause,
      pourPrinciple: f.pourPrinciple,
      severity: f.severity,
      sourceType: f.sourceType,
      attributedAppName: f.attributedAppName,
      isOverlayMultiplier: f.isOverlayMultiplier,
      targetPath: f.targetPath,
      lineNumber: f.lineNumber,
      columnNumber: f.columnNumber,
      cssSelector: f.cssSelector,
      htmlSnippet: f.htmlSnippet,
      shikiHtml,
      foregroundHex: f.foregroundHex,
      backgroundHex: f.backgroundHex,
      measuredContrastRatio: f.measuredContrastRatio,
      recommendedAaHex: f.recommendedAaHex,
      recommendedAaaHex: f.recommendedAaaHex,
      title: f.title,
      impactSummary: f.impactSummary,
      remediationHint: f.remediationHint,
      status: f.status,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  try {
    if (intent === "run_audit") {
      const res = await runFullShopAccessibilityAudit({ shop, admin, triggerType: "MANUAL" });
      return {
        ok: true,
        message: `Scanned active OS 2.0 theme & storefront: ${res.findingsCount} findings analyzed.`,
      };
    }

    if (intent === "seed_demo") {
      await seedDemoDataset(shop);
      return { ok: true, message: "Loaded realistic Dawn OS 2.0 + 3rd-party app audit findings." };
    }

    if (intent === "generate_patch") {
      const findingId = String(formData.get("findingId") ?? "");
      const finding = await db.auditFinding.findFirst({ where: { id: findingId, shop } });
      if (!finding) return { ok: false, message: "Finding not found." };

      const engineFinding: EngineFinding = {
        stage: finding.stage as EngineFinding["stage"],
        detectionMethod: finding.detectionMethod as EngineFinding["detectionMethod"],
        ruleId: finding.ruleId,
        wcagCriterion: finding.wcagCriterion,
        wcagLevel: (finding.wcagLevel as "A" | "AA") || "AA",
        en301549Clause: finding.en301549Clause,
        pourPrinciple: finding.pourPrinciple as EngineFinding["pourPrinciple"],
        severity: finding.severity as EngineFinding["severity"],
        targetPath: finding.targetPath,
        lineNumber: finding.lineNumber ?? undefined,
        columnNumber: finding.columnNumber ?? undefined,
        cssSelector: finding.cssSelector ?? undefined,
        htmlSnippet: finding.htmlSnippet,
        foregroundHex: finding.foregroundHex ?? undefined,
        backgroundHex: finding.backgroundHex ?? undefined,
        recommendedAaHex: finding.recommendedAaHex ?? undefined,
        title: finding.title,
        impactSummary: finding.impactSummary,
        remediationHint: finding.remediationHint,
      };

      let fullOriginalSource = finding.htmlSnippet;
      if (!finding.targetPath.startsWith("/")) {
        const fetched = await fetchActiveThemeFilesViaGraphql(admin).catch(() => ({ files: [] }));
        const matchedLive = fetched.files.find((tf) => tf.filename === finding.targetPath);
        if (matchedLive) {
          fullOriginalSource = matchedLive.content;
        } else {
          const matchedDawn = loadLocalDawnFallbackFixtures().find(
            (tf) => tf.filename === finding.targetPath,
          );
          if (matchedDawn) fullOriginalSource = matchedDawn.content;
        }
      }

      await refineLiquidPatchWithAi({
        shop,
        finding: engineFinding,
        originalSource: fullOriginalSource,
        findingId: finding.id,
      });

      await db.auditFinding.update({
        where: { id: finding.id },
        data: { status: "PATCH_GENERATED" },
      });

      return {
        ok: true,
        message: `Generated unified .diff patch for ${finding.targetPath} (open Liquid Patch Lab to inspect split diff).`,
      };
    }
  } catch (err) {
    if (err instanceof BillingQuotaError) {
      return { ok: false, message: err.message };
    }
    return { ok: false, message: err instanceof Error ? err.message : "Action failed." };
  }

  return { ok: false, message: "Unknown action." };
};

export default function ThemeAndStoreAuditWorkbench() {
  const { latestRun, findings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isBusy = navigation.state !== "idle";

  const [sourceFilter, setSourceFilter] = useState<"ALL" | "THEME_CODE" | "THIRD_PARTY_APP">("ALL");
  const [pourFilter, setPourFilter] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(findings[0]?.id ?? null);

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (sourceFilter !== "ALL" && f.sourceType !== sourceFilter) return false;
      if (pourFilter !== "ALL" && f.pourPrinciple !== pourFilter) return false;
      return true;
    });
  }, [findings, sourceFilter, pourFilter]);

  const activeFinding = useMemo(
    () => filtered.find((f) => f.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const postIntent = (intent: string, extra?: Record<string, string>) => {
    const fd = new FormData();
    fd.set("intent", intent);
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    submit(fd, { method: "post" });
  };

  return (
    <Page
      title="Theme Liquid AST & Storefront DOM Workbench"
      subtitle="Split-Pane Code & Contrast Studio · Deque axe-core + @shopify/liquid-html-parser + colord"
      primaryAction={{
        content: "Re-Scan Active Theme & DOM",
        loading: isBusy,
        onAction: () => postIntent("run_audit"),
      }}
      secondaryActions={[
        {
          content: "Load Demo Dataset",
          loading: isBusy,
          onAction: () => postIntent("seed_demo"),
        },
      ]}
    >
      <BlockStack gap="400">
        {actionData?.message ? (
          <Banner tone={actionData.ok ? "success" : "warning"}>{actionData.message}</Banner>
        ) : null}

        {latestRun?.passwordProtectedFallback ? (
          <Banner tone="info" title="Storefront Password Redirect Detected">
            <p>
              Storefront redirected to <code>/password</code>; completed full Stage 2{" "}
              <code>read_themes</code> Liquid AST, CSS contrast, and App Embed inspection cleanly.
            </p>
          </Banner>
        ) : null}

        {findings.length === 0 ? (
          <Card>
            <EmptyState
              heading="Launch Your First Code-Level WCAG 2.2 AA & EAA Scan"
              action={{
                content: "Load Realistic Dawn Demo Audit",
                onAction: () => postIntent("seed_demo"),
              }}
              secondaryAction={{
                content: "Scan Live Theme",
                onAction: () => postIntent("run_audit"),
              }}
              image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
            >
              <p>
                Inspect exact Liquid line/column AST coordinates, test live foreground/background
                contrast swatches, and separate native theme bugs from 3rd-party app widgets.
              </p>
            </EmptyState>
          </Card>
        ) : (
          <>
            <Card>
              <InlineStack align="space-between" blockAlign="center" wrap>
                <ButtonGroup variant="segmented">
                  <Button
                    size="slim"
                    pressed={sourceFilter === "ALL"}
                    onClick={() => setSourceFilter("ALL")}
                  >
                    {`All Findings (${findings.length})`}
                  </Button>
                  <Button
                    size="slim"
                    pressed={sourceFilter === "THEME_CODE"}
                    onClick={() => setSourceFilter("THEME_CODE")}
                  >
                    {`Native Theme Code (${findings.filter((f) => f.sourceType === "THEME_CODE").length})`}
                  </Button>
                  <Button
                    size="slim"
                    pressed={sourceFilter === "THIRD_PARTY_APP"}
                    onClick={() => setSourceFilter("THIRD_PARTY_APP")}
                  >
                    {`3rd-Party Apps (${findings.filter((f) => f.sourceType === "THIRD_PARTY_APP").length})`}
                  </Button>
                </ButtonGroup>

                <ButtonGroup>
                  {["ALL", "PERCEIVABLE", "OPERABLE", "UNDERSTANDABLE", "ROBUST"].map((axis) => (
                    <Button
                      key={axis}
                      size="micro"
                      pressed={pourFilter === axis}
                      onClick={() => setPourFilter(axis)}
                    >
                      {axis}
                    </Button>
                  ))}
                </ButtonGroup>
              </InlineStack>
            </Card>

            <div className="al-split-workbench">
              {/* Left Pane: Interactive Violation Tree */}
              <div className="al-issue-list" role="listbox" aria-label="Audit Findings Navigator">
                {filtered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="al-issue-item"
                    data-active={activeFinding?.id === item.id ? "true" : "false"}
                    data-severity={item.severity}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#1e293b" }}>
                        WCAG {item.wcagCriterion} · EN {item.en301549Clause}
                      </span>
                      <Badge
                        tone={
                          item.severity === "CRITICAL"
                            ? "critical"
                            : item.severity === "SERIOUS"
                              ? "warning"
                              : "info"
                        }
                      >
                        {item.severity}
                      </Badge>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#475569", display: "flex", justifyContent: "space-between" }}>
                      <code>
                        {item.targetPath}
                        {item.lineNumber ? `:${item.lineNumber}:${item.columnNumber ?? 1}` : ""}
                      </code>
                      <span>
                        {item.sourceType === "THIRD_PARTY_APP"
                          ? `App: ${item.attributedAppName}`
                          : "Theme AST"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Right Pane: Code Terminal + Interactive Contrast Lab */}
              {activeFinding ? (
                <Card>
                  <BlockStack gap="400">
                    <InlineStack align="space-between" blockAlign="start">
                      <BlockStack gap="100">
                        <InlineStack gap="200">
                          <Badge tone="attention">{`WCAG ${activeFinding.wcagCriterion} (${activeFinding.wcagLevel})`}</Badge>
                          <Badge tone="info">{`EN 301 549 ${activeFinding.en301549Clause}`}</Badge>
                          <Badge>{activeFinding.pourPrinciple}</Badge>
                          <Badge tone={activeFinding.sourceType === "THIRD_PARTY_APP" ? "critical" : "success"}>
                            {activeFinding.sourceType === "THIRD_PARTY_APP"
                              ? `3rd-Party: ${activeFinding.attributedAppName}`
                              : `Native Theme (${activeFinding.detectionMethod})`}
                          </Badge>
                        </InlineStack>
                        <Text as="h2" variant="headingMd">
                          {activeFinding.title}
                        </Text>
                        <Text as="p" variant="bodyMd" tone="subdued">
                          {activeFinding.impactSummary}
                        </Text>
                      </BlockStack>

                      {activeFinding.sourceType === "THEME_CODE" ? (
                        <InlineStack gap="200">
                          <Button
                            variant="primary"
                            loading={isBusy}
                            onClick={() =>
                              postIntent("generate_patch", { findingId: activeFinding.id })
                            }
                          >
                            Generate .diff Patch
                          </Button>
                          <Link to="/app/patches">
                            <Button>Open Patch Lab</Button>
                          </Link>
                        </InlineStack>
                      ) : (
                        <Link to="/app/blame">
                          <Button variant="primary" tone="critical">
                            Open Vendor Escalation Ticket
                          </Button>
                        </Link>
                      )}
                    </InlineStack>

                    <div className="al-code-terminal">
                      <div className="al-code-terminal-bar">
                        <span>
                          {activeFinding.targetPath}
                          {activeFinding.lineNumber
                            ? ` · Line ${activeFinding.lineNumber}, Col ${activeFinding.columnNumber ?? 1}`
                            : ""}
                        </span>
                        <span>Rule: {activeFinding.ruleId}</span>
                      </div>
                      <div className="al-code-terminal-body">
                        {activeFinding.cssSelector ? (
                          <div style={{ color: "#38bdf8", marginBottom: 6 }}>
                            /* Selector: {activeFinding.cssSelector} */
                          </div>
                        ) : null}
                        {activeFinding.shikiHtml ? (
                          <div dangerouslySetInnerHTML={{ __html: activeFinding.shikiHtml }} />
                        ) : (
                          <code>{activeFinding.htmlSnippet}</code>
                        )}
                      </div>
                    </div>

                    <Banner tone="success" title="Code-Level Remediation Guidance">
                      <p>{activeFinding.remediationHint}</p>
                    </Banner>

                    <Divider />

                    <ContrastSwatchLab
                      key={activeFinding.id}
                      initialForeground={activeFinding.foregroundHex ?? "#94a3b8"}
                      initialBackground={activeFinding.backgroundHex ?? "#ffffff"}
                      selectorLabel={activeFinding.cssSelector ?? activeFinding.targetPath}
                    />
                  </BlockStack>
                </Card>
              ) : null}
            </div>
          </>
        )}
      </BlockStack>
    </Page>
  );
}

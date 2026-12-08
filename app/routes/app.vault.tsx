import { createHash } from "node:crypto";
import {
  Badge,
  Banner,
  BlockStack,
  Button,
  Card,
  DataTable,
  InlineGrid,
  InlineStack,
  Page,
  Text,
} from "@shopify/polaris";
import { useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { triggerAuthenticatedDownload } from "~/components/downloadHelper.client";
import { db } from "~/db.server";
import { exportCatalogAltCsv } from "~/engine/exporters/catalogAltCsvExporter";
import { generateEaaStatementLedgerPdf } from "~/engine/exporters/eaaStatementPdfExporter";
import {
  exportVendorEscalationCsv,
  exportVendorEscalationMarkdownPack,
} from "~/engine/exporters/vendorEscalationExporter";
import { generateVpatPdf } from "~/engine/exporters/vpatPdfExporter";
import { buildGithubPrPayload, buildPatchBundleZip } from "~/engine/patchGenerator";
import {
  BillingQuotaError,
  type ExportFormat,
  assertExportEntitled,
  getShopEntitlements,
} from "~/services/billing.server";
import { resolvePublicOrigin } from "~/services/security.server";
import { authenticate } from "~/shopify.server";

async function handleVaultBinaryDownload(
  shop: string,
  format: ExportFormat,
  origin: string,
): Promise<Response> {
  await assertExportEntitled(shop, format);

  const [settings, latestRun, findings, vendorTickets, patches, mediaItems, openFb, resolvedFb] =
    await Promise.all([
      db.shopSettings.findUnique({ where: { shop } }),
      db.auditRun.findFirst({ where: { shop }, orderBy: { startedAt: "desc" } }),
      db.auditFinding.findMany({ where: { shop }, orderBy: { createdAt: "desc" } }),
      db.vendorEscalationTicket.findMany({ where: { shop }, orderBy: { scoreImpactPoints: "desc" } }),
      db.liquidPatchArtifact.findMany({ where: { shop }, orderBy: { createdAt: "desc" } }),
      db.productMediaAltItem.findMany({ where: { shop }, orderBy: { updatedAt: "desc" } }),
      db.accessibilityFeedbackTicket.count({ where: { shop, status: "OPEN" } }),
      db.accessibilityFeedbackTicket.count({ where: { shop, status: "REMEDIATED" } }),
    ]);

  const legalName = settings?.companyLegalName || shop;

  if (format === "VPAT_PREVIEW_PDF" || format === "VPAT_EN301549_PDF") {
    const isWatermarked = format === "VPAT_PREVIEW_PDF";
    const hasCompletedAudit = Boolean(latestRun || settings?.latestAuditedAt);
    const { pdfBytes, sha256Hash } = await generateVpatPdf({
      shopDomain: shop,
      companyLegalName: legalName,
      verificationUrl: `${origin}/support`,
      overallScore: latestRun?.overallScore ?? settings?.latestOverallScore ?? 0,
      themeNativeScore: latestRun?.themeNativeScore ?? settings?.latestThemeScore ?? 0,
      appAdjustedDrag: latestRun?.appAdjustedDrag ?? settings?.latestAppDragPoints ?? 0,
      pourScores: {
        perceivable: latestRun?.pourPerceivable ?? 0,
        operable: latestRun?.pourOperable ?? 0,
        understandable: latestRun?.pourUnderstandable ?? 0,
        robust: latestRun?.pourRobust ?? 0,
      },
      findings: findings.map((f) => ({
        wcagCriterion: f.wcagCriterion,
        en301549Clause: f.en301549Clause,
        severity: f.severity,
        sourceType: f.sourceType,
        attributedAppName: f.attributedAppName,
        title: f.title,
        targetPath: f.targetPath,
        status: f.status,
      })),
      isWatermarked,
      hasCompletedAudit,
    });

    await db.complianceExport.create({
      data: {
        shop,
        format,
        recordCount: findings.length,
        sha256Hash,
        isWatermarked,
      },
    });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="AccessLedger-${format}-${shop}.pdf"`,
        "X-AccessLedger-SHA256": sha256Hash,
      },
    });
  }

  if (format === "EAA_STATEMENT_LEDGER_PDF") {
    const { pdfBytes, sha256Hash } = await generateEaaStatementLedgerPdf({
      shopDomain: shop,
      companyLegalName: legalName,
      contactEmail: settings?.accessibilityContactEmail || "compliance@merchant.example",
      slaDays: settings?.eaaResponseSlaDays ?? 14,
      overallScore: latestRun?.overallScore ?? settings?.latestOverallScore ?? 0,
      altSyncedCount: mediaItems.filter((m) => m.syncStatus === "SYNCED_TO_SHOPIFY").length,
      altTotalCount: mediaItems.length,
      patchesGeneratedCount: patches.length,
      openFeedbackTickets: openFb,
      resolvedFeedbackTickets: resolvedFb,
    });

    await db.complianceExport.create({
      data: { shop, format, recordCount: mediaItems.length, sha256Hash },
    });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="AccessLedger-EAA-Article13-Ledger-${shop}.pdf"`,
        "X-AccessLedger-SHA256": sha256Hash,
      },
    });
  }

  if (format === "LIQUID_PATCH_BUNDLE_ZIP") {
    const zipBytes = buildPatchBundleZip(
      patches.map((p) => ({
        targetFilename: p.targetFilename,
        ruleId: p.ruleId,
        wcagCriterion: p.wcagCriterion,
        originalCode: p.originalCode,
        patchedCode: p.patchedCode,
        unifiedDiff: p.unifiedDiff,
        rationale: p.rationale,
        generationSource: p.generationSource as "DETERMINISTIC_AST" | "VERTEX_GEMINI",
        sha256Hash: p.sha256Hash,
      })),
      shop,
    );
    const sha256Hash = createHash("sha256").update(zipBytes).digest("hex");
    await db.complianceExport.create({
      data: { shop, format, recordCount: patches.length, sha256Hash },
    });

    return new Response(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="AccessLedger-OS20-Patches-${shop}.zip"`,
        "X-AccessLedger-SHA256": sha256Hash,
      },
    });
  }

  if (format === "GITHUB_PR_PAYLOAD_JSON") {
    const payload = buildGithubPrPayload(
      patches.map((p) => ({
        targetFilename: p.targetFilename,
        ruleId: p.ruleId,
        wcagCriterion: p.wcagCriterion,
        originalCode: p.originalCode,
        patchedCode: p.patchedCode,
        unifiedDiff: p.unifiedDiff,
        rationale: p.rationale,
        generationSource: p.generationSource as "DETERMINISTIC_AST" | "VERTEX_GEMINI",
        sha256Hash: p.sha256Hash,
      })),
      shop,
    );
    const jsonStr = JSON.stringify(payload, null, 2);
    const sha256Hash = createHash("sha256").update(jsonStr).digest("hex");
    await db.complianceExport.create({
      data: { shop, format, recordCount: patches.length, sha256Hash },
    });

    return new Response(jsonStr, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="AccessLedger-GitHub-PR-${shop}.json"`,
      },
    });
  }

  if (format === "VENDOR_ESCALATION_PACK_CSV" || format === "VENDOR_ESCALATION_MARKDOWN") {
    const body =
      format === "VENDOR_ESCALATION_PACK_CSV"
        ? exportVendorEscalationCsv(vendorTickets)
        : exportVendorEscalationMarkdownPack(vendorTickets, shop);
    const sha256Hash = createHash("sha256").update(body).digest("hex");
    await db.complianceExport.create({
      data: { shop, format, recordCount: vendorTickets.length, sha256Hash },
    });
    const ext = format === "VENDOR_ESCALATION_PACK_CSV" ? "csv" : "md";
    const mime =
      format === "VENDOR_ESCALATION_PACK_CSV"
        ? "text/csv; charset=utf-8"
        : "text/markdown; charset=utf-8";

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="AccessLedger-Vendor-Escalations-${shop}.${ext}"`,
      },
    });
  }

  // CATALOG_ALT_WCAG_CSV
  const csv = exportCatalogAltCsv(mediaItems);
  const sha256Hash = createHash("sha256").update(csv).digest("hex");
  await db.complianceExport.create({
    data: { shop, format, recordCount: mediaItems.length, sha256Hash },
  });

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="AccessLedger-Catalog-Alt-${shop}.csv"`,
    },
  });
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const url = new URL(request.url);
  const downloadFormat = url.searchParams.get("download") as ExportFormat | null;

  if (downloadFormat) {
    try {
      return await handleVaultBinaryDownload(shop, downloadFormat, resolvePublicOrigin(request));
    } catch (err) {
      if (err instanceof BillingQuotaError) {
        return new Response(err.message, { status: err.status });
      }
      return new Response("Export generation failed.", { status: 500 });
    }
  }

  const [entitlements, exportsLog, driftEvents] = await Promise.all([
    getShopEntitlements(shop),
    db.complianceExport.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    db.accessibilityDriftEvent.findMany({
      where: { shop },
      orderBy: { detectedAt: "desc" },
      take: 10,
    }),
  ]);

  return {
    tier: entitlements.tier,
    allowedExports: entitlements.limits.allowedExports,
    exportsLog: exportsLog.map((e) => ({
      id: e.id,
      format: e.format,
      recordCount: e.recordCount,
      sha256Hash: e.sha256Hash,
      isWatermarked: e.isWatermarked,
      createdAt: e.createdAt.toISOString().replace("T", " ").slice(0, 19),
    })),
    driftEvents: driftEvents.map((d) => ({
      id: d.id,
      eventType: d.eventType,
      entityTitle: d.entityTitle,
      previousScore: d.previousScore,
      newScore: d.newScore,
      detectedAt: d.detectedAt.toISOString().replace("T", " ").slice(0, 16),
    })),
  };
};

export default function DefenseVaultRoute() {
  const data = useLoaderData<typeof loader>();
  const [downloadMsg, setDownloadMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const runDownload = async (fmt: ExportFormat, filename: string) => {
    setDownloadMsg(null);
    const res = await triggerAuthenticatedDownload(`/app/vault?download=${fmt}`, filename);
    if (res.ok) {
      setDownloadMsg({ ok: true, text: `Downloaded ${filename} and logged SHA-256 audit hash.` });
    } else {
      setDownloadMsg({ ok: false, text: res.error ?? "Plan upgrade required for this export." });
    }
  };

  const exportCards: Array<{
    format: ExportFormat;
    title: string;
    minPlan: string;
    desc: string;
    filename: string;
  }> = [
    {
      format: "VPAT_EN301549_PDF",
      title: "VPAT 2.5 INT — WCAG 2.2 AA & EN 301 549 PDF",
      minPlan: "Starter ($29/mo)",
      desc: "Multi-page conformance report with POUR scores, QR verification code, 3rd-party vendor exception disclosures, and SHA-256 fingerprint.",
      filename: "AccessLedger-VPAT-EN301549.pdf",
    },
    {
      format: "EAA_STATEMENT_LEDGER_PDF",
      title: "EAA Directive 2019/882 Article 13 & Remediation Ledger PDF",
      minPlan: "Starter ($29/mo)",
      desc: "Statutory Annex V statement, product media alt-text coverage metrics, and consumer barrier SLA attestation.",
      filename: "AccessLedger-EAA-Article13-Ledger.pdf",
    },
    {
      format: "LIQUID_PATCH_BUNDLE_ZIP",
      title: "OS 2.0 Patched Liquid & Unified .diff Archive (.zip)",
      minPlan: "Starter ($29/mo)",
      desc: "Complete fflate .zip bundle with APPLY_INSTRUCTIONS.md, unified .diff files, and remediated Liquid templates.",
      filename: "AccessLedger-OS20-Patches.zip",
    },
    {
      format: "VENDOR_ESCALATION_PACK_CSV",
      title: "3rd-Party App Blame & Vendor Escalation CSV",
      minPlan: "Growth ($79/mo)",
      desc: "Formula-safe CSV isolating every external app's WCAG/EN 301 549 defects and score impact points.",
      filename: "AccessLedger-Vendor-Escalations.csv",
    },
    {
      format: "CATALOG_ALT_WCAG_CSV",
      title: "Full Catalog Media Alt-Text & WCAG Audit CSV",
      minPlan: "Growth ($79/mo)",
      desc: "Lossless product media inventory for bulk spreadsheet review and round-trip CSV re-import.",
      filename: "AccessLedger-Catalog-Alt-WCAG.csv",
    },
    {
      format: "VPAT_PREVIEW_PDF",
      title: "Watermarked VPAT 2.5 Preview PDF (Free Tier)",
      minPlan: "Free ($0)",
      desc: "Sample multi-page VPAT 2.5 / EN 301 549 preview PDF available on all plans.",
      filename: "AccessLedger-VPAT-Preview.pdf",
    },
  ];

  return (
    <Page
      title="Litigation Defense Vault, Drift Guard & SHA-256 Exports"
      subtitle="Deterministic pdf-lib Dossiers · Cryptographic Audit Trail · Webhook Regression Timeline"
    >
      <BlockStack gap="400">
        {downloadMsg ? (
          <Banner tone={downloadMsg.ok ? "success" : "warning"}>{downloadMsg.text}</Banner>
        ) : null}

        <InlineGrid columns={{ xs: 1, md: 3 }} gap="400">
          {exportCards.map((c) => {
            const unlocked = data.allowedExports.includes(c.format);
            return (
              <Card key={c.format}>
                <BlockStack gap="200">
                  <InlineStack align="space-between">
                    <Badge tone={unlocked ? "success" : "attention"}>
                      {unlocked ? "UNLOCKED" : c.minPlan}
                    </Badge>
                  </InlineStack>
                  <Text as="h3" variant="headingSm">
                    {c.title}
                  </Text>
                  <Text as="p" variant="bodySm" tone="subdued">
                    {c.desc}
                  </Text>
                  <Button
                    variant={unlocked ? "primary" : "secondary"}
                    onClick={() => runDownload(c.format, c.filename)}
                  >
                    {unlocked ? "Download Verified Export" : `Locked (${c.minPlan})`}
                  </Button>
                </BlockStack>
              </Card>
            );
          })}
        </InlineGrid>

        <Card>
          <BlockStack gap="300">
            <Text as="h2" variant="headingMd">
              Continuous Webhook Drift Guard Timeline (themes/publish &amp; products/*)
            </Text>
            {data.driftEvents.length === 0 ? (
              <Text as="p" variant="bodySm" tone="subdued">
                Zero post-audit regressions detected. AccessLedger monitors{" "}
                <code>themes/publish</code>, <code>products/create</code>, and{" "}
                <code>products/update</code> in real time.
              </Text>
            ) : (
              <DataTable
                columnContentTypes={["text", "text", "text", "text"]}
                headings={["Timestamp (UTC)", "Regression Event", "Target Entity", "Score Delta"]}
                rows={data.driftEvents.map((d) => [
                  d.detectedAt,
                  d.eventType,
                  d.entityTitle,
                  d.previousScore && d.newScore ? `${d.previousScore} → ${d.newScore}` : "Media Flagged",
                ])}
              />
            )}
          </BlockStack>
        </Card>

        <Card>
          <BlockStack gap="300">
            <Text as="h2" variant="headingMd">
              Immutable SHA-256 Compliance Export Ledger ({data.exportsLog.length})
            </Text>
            {data.exportsLog.length === 0 ? (
              <Text as="p" variant="bodySm" tone="subdued">
                Every generated PDF, CSV, and ZIP bundle records its cryptographic SHA-256 digest
                here for legal &amp; market-surveillance chain-of-custody.
              </Text>
            ) : (
              <DataTable
                columnContentTypes={["text", "text", "numeric", "text"]}
                headings={["Generated (UTC)", "Export Format", "Records", "SHA-256 Fingerprint"]}
                rows={data.exportsLog.map((e) => [
                  e.createdAt,
                  e.format,
                  e.recordCount,
                  `${e.sha256Hash.slice(0, 28)}...`,
                ])}
              />
            )}
          </BlockStack>
        </Card>
      </BlockStack>
    </Page>
  );
}

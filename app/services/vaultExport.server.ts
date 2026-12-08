import { createHash } from "node:crypto";
import { db } from "~/db.server";
import { exportCatalogAltCsv } from "~/engine/exporters/catalogAltCsvExporter";
import { generateEaaStatementLedgerPdf } from "~/engine/exporters/eaaStatementPdfExporter";
import {
  exportVendorEscalationCsv,
  exportVendorEscalationMarkdownPack,
} from "~/engine/exporters/vendorEscalationExporter";
import { generateVpatPdf } from "~/engine/exporters/vpatPdfExporter";
import { buildGithubPrPayload, buildPatchBundleZip } from "~/engine/patchGenerator";
import { type ExportFormat, assertExportEntitled } from "./billing.server";

export const VALID_EXPORT_FORMATS = new Set<ExportFormat>([
  "VPAT_PREVIEW_PDF",
  "VPAT_EN301549_PDF",
  "EAA_STATEMENT_LEDGER_PDF",
  "LIQUID_PATCH_BUNDLE_ZIP",
  "VENDOR_ESCALATION_PACK_CSV",
  "VENDOR_ESCALATION_MARKDOWN",
  "CATALOG_ALT_WCAG_CSV",
  "GITHUB_PR_PAYLOAD_JSON",
]);

/**
 * Generates an entitled compliance export binary/text Response and records its SHA-256 audit digest.
 */
export async function handleVaultBinaryDownload(
  shop: string,
  format: ExportFormat,
  origin: string,
): Promise<Response> {
  if (!VALID_EXPORT_FORMATS.has(format)) {
    return new Response(`Unsupported export format: ${String(format)}`, {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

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
        "Cache-Control": "private, no-store",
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
        "Cache-Control": "private, no-store",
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
        "Cache-Control": "private, no-store",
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
        "Cache-Control": "private, no-store",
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
        "Cache-Control": "private, no-store",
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
      "Cache-Control": "private, no-store",
    },
  });
}

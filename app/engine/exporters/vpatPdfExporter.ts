import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import QRCode from "qrcode";

export interface VpatFindingRow {
  wcagCriterion: string;
  en301549Clause: string;
  severity: string;
  sourceType: string;
  attributedAppName?: string | null;
  title: string;
  targetPath: string;
  status: string;
}

export interface GenerateVpatPdfInput {
  shopDomain: string;
  companyLegalName: string;
  verificationUrl?: string;
  overallScore: number;
  themeNativeScore: number;
  appAdjustedDrag: number;
  pourScores: {
    perceivable: number;
    operable: number;
    understandable: number;
    robust: number;
  };
  findings: VpatFindingRow[];
  isWatermarked: boolean;
  hasCompletedAudit?: boolean;
  generatedAt?: Date;
}

export function toPdfSafeText(input: string): string {
  return input
    .replace(/→/g, "->")
    .replace(/—|–/g, "-")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/×/g, "x")
    .replace(/•|·/g, "|")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

const CORE_VPAT_CRITERIA: Array<{ wcag: string; en: string; name: string; level: string }> = [
  { wcag: "1.1.1", en: "9.1.1.1", name: "Non-text Content (Product & Theme Media)", level: "A" },
  { wcag: "1.2.2", en: "9.1.2.2", name: "Captions (Prerecorded Video)", level: "A" },
  { wcag: "1.3.1", en: "9.1.3.1", name: "Info and Relationships (Headings & Labels)", level: "A" },
  { wcag: "1.4.2", en: "9.1.4.2", name: "Audio Control & Autoplay Media", level: "A" },
  { wcag: "1.4.3", en: "9.1.4.3", name: "Contrast (Minimum 4.5:1 / 3.0:1)", level: "AA" },
  { wcag: "1.4.4", en: "9.1.4.4", name: "Resize Text (200% Viewport Zoom)", level: "AA" },
  { wcag: "1.4.11", en: "9.1.4.11", name: "Non-text Contrast (UI Controls)", level: "AA" },
  { wcag: "2.1.1", en: "9.2.1.1", name: "Keyboard Operability", level: "A" },
  { wcag: "2.4.1", en: "9.2.4.1", name: "Bypass Blocks (Skip to Main Content)", level: "A" },
  { wcag: "2.4.3", en: "9.2.4.3", name: "Focus Order (Zero Positive Tabindex)", level: "A" },
  { wcag: "2.4.4", en: "9.2.4.4", name: "Link Purpose (In Context)", level: "A" },
  { wcag: "2.4.7", en: "9.2.4.7", name: "Focus Visible (Keyboard Ring)", level: "AA" },
  { wcag: "2.4.11", en: "9.2.4.11", name: "Focus Not Obscured (WCAG 2.2)", level: "AA" },
  { wcag: "2.5.8", en: "9.2.5.8", name: "Target Size Minimum 24x24px (WCAG 2.2)", level: "AA" },
  { wcag: "3.1.1", en: "9.3.1.1", name: "Language of Page (<html lang>)", level: "A" },
  { wcag: "3.2.6", en: "9.3.2.6", name: "Consistent Help & EAA Barrier Intake (WCAG 2.2)", level: "A" },
  { wcag: "3.3.2", en: "9.3.3.2", name: "Labels or Instructions", level: "A" },
  { wcag: "3.3.8", en: "9.3.3.8", name: "Accessible Authentication (WCAG 2.2)", level: "AA" },
  { wcag: "4.1.2", en: "9.4.1.2", name: "Name, Role, Value (Buttons, Dialogs, ARIA)", level: "A" },
];

export async function generateVpatPdf(input: GenerateVpatPdfInput): Promise<{
  pdfBytes: Uint8Array;
  sha256Hash: string;
  pageCount: number;
}> {
  const generatedAt = input.generatedAt ?? new Date();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toPdfSafeText(`VPAT 2.5 INT / EN 301 549 Conformance Report - ${input.companyLegalName}`));
  pdfDoc.setProducer("AccessLedger Compliance Engine");
  pdfDoc.setCreator("AccessLedger");
  pdfDoc.setCreationDate(generatedAt);
  pdfDoc.setModificationDate(generatedAt);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const applyWatermarkIfNeeded = (page: ReturnType<typeof pdfDoc.addPage>) => {
    if (!input.isWatermarked) return;
    page.drawText("PREVIEW - FREE PLAN (UPGRADE FOR OFFICIAL AUDIT EXPORT)", {
      x: 55,
      y: 230,
      size: 20,
      font: fontBold,
      color: rgb(0.85, 0.25, 0.25),
      opacity: 0.22,
      rotate: degrees(34),
    });
  };

  // Page 1: Executive Conformance Dossier + POUR Summary + QR Verification Badge
  const page1 = pdfDoc.addPage([612, 792]);
  page1.drawRectangle({ x: 0, y: 700, width: 612, height: 92, color: rgb(0.06, 0.09, 0.16) });
  page1.drawText("VPAT 2.5 INT - WCAG 2.2 AA & EU EN 301 549 DOSSIER", {
    x: 40,
    y: 752,
    size: 15,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page1.drawText(
    toPdfSafeText(
      `Directive (EU) 2019/882 (European Accessibility Act) | Store: ${input.shopDomain}`,
    ),
    { x: 40, y: 730, size: 10, font: fontRegular, color: rgb(0.75, 0.85, 0.95) },
  );
  page1.drawText(
    toPdfSafeText(`Issued For: ${input.companyLegalName} | Generated UTC: ${generatedAt.toISOString()}`),
    { x: 40, y: 713, size: 9, font: fontRegular, color: rgb(0.65, 0.78, 0.9) },
  );

  if (input.verificationUrl) {
    const qrDataUrl = await QRCode.toDataURL(input.verificationUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 140,
    });
    const qrBase64 = qrDataUrl.split(",")[1];
    const qrImage = await pdfDoc.embedPng(Buffer.from(qrBase64, "base64"));
    page1.drawImage(qrImage, { x: 486, y: 600, width: 84, height: 84 });
    page1.drawText("Scan to Verify", {
      x: 496,
      y: 588,
      size: 8,
      font: fontBold,
      color: rgb(0.06, 0.45, 0.33),
    });
  }

  page1.drawText("1. Executive Conformance & 3rd-Party Blame Isolation Summary", {
    x: 40,
    y: 668,
    size: 12,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const summaryLines = [
    `Live Storefront Conformance Score: ${input.overallScore} / 100`,
    `Native Online Store 2.0 Theme Score: ${input.themeNativeScore} / 100`,
    `3rd-Party Injected App Drag: -${input.appAdjustedDrag} pts (isolated for vendor escalation)`,
    `POUR Axis Scores: Perceivable ${input.pourScores.perceivable}% | Operable ${input.pourScores.operable}% | Understandable ${input.pourScores.understandable}% | Robust ${input.pourScores.robust}%`,
    `Architecture: Zero-Overlay Native HTML/Liquid Remediation (0 runtime overlay scripts)`,
  ];

  let y = 646;
  for (const line of summaryLines) {
    page1.drawText(toPdfSafeText(line), {
      x: 48,
      y,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.15, 0.2, 0.28),
    });
    y -= 16;
  }

  // Criterion Table on Page 1 -> continues onto Page 2
  y -= 14;
  page1.drawText("2. WCAG 2.2 Level A/AA & EN 301 549 Chapter 9 Criterion Matrix", {
    x: 40,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 20;

  let currentPage = page1;
  const drawTableHeader = (pg: ReturnType<typeof pdfDoc.addPage>, topY: number) => {
    pg.drawRectangle({ x: 40, y: topY - 4, width: 532, height: 18, color: rgb(0.92, 0.95, 0.98) });
    pg.drawText("WCAG / EN 301 549", { x: 45, y: topY, size: 8.5, font: fontBold });
    pg.drawText("Success Criterion", { x: 145, y: topY, size: 8.5, font: fontBold });
    pg.drawText("Conformance Level", { x: 375, y: topY, size: 8.5, font: fontBold });
    pg.drawText("Origin / Notes", { x: 475, y: topY, size: 8.5, font: fontBold });
  };

  drawTableHeader(currentPage, y);
  y -= 20;

  for (const crit of CORE_VPAT_CRITERIA) {
    if (y < 72) {
      applyWatermarkIfNeeded(currentPage);
      currentPage = pdfDoc.addPage([612, 792]);
      y = 740;
      drawTableHeader(currentPage, y);
      y -= 20;
    }

    const isEvaluated = input.hasCompletedAudit !== false;
    const matching = input.findings.filter((f) => f.wcagCriterion === crit.wcag);
    const unresolvedTheme = matching.filter(
      (f) => f.sourceType === "THEME_CODE" && f.status !== "RESOLVED",
    );
    const appOnly =
      matching.length > 0 &&
      unresolvedTheme.length === 0 &&
      matching.some((f) => f.sourceType === "THIRD_PARTY_APP");

    const statusLabel = !isEvaluated
      ? "Not Evaluated"
      : matching.length === 0
        ? "Supports"
        : appOnly
          ? "Supports (3rd-Party Exc.)"
          : "Partially Supports";

    const originNote = !isEvaluated
      ? "Initial Audit Pending"
      : matching.length === 0
        ? "Verified Clean"
        : appOnly
          ? "3rd-Party Vendor"
          : `${matching.length} item(s)`;

    currentPage.drawText(`${crit.wcag} / ${crit.en}`, { x: 45, y, size: 8.5, font: fontBold });
    currentPage.drawText(toPdfSafeText(crit.name.slice(0, 42)), { x: 145, y, size: 8.5, font: fontRegular });
    currentPage.drawText(statusLabel, {
      x: 375,
      y,
      size: 8.5,
      font: fontBold,
      color: !isEvaluated
        ? rgb(0.38, 0.45, 0.54)
        : matching.length === 0
          ? rgb(0.02, 0.47, 0.34)
          : rgb(0.7, 0.33, 0.04),
    });
    currentPage.drawText(toPdfSafeText(originNote), { x: 475, y, size: 8.5, font: fontRegular });
    y -= 18;
  }

  applyWatermarkIfNeeded(currentPage);

  // Page 2+: Detailed Findings & 3rd-Party Vendor Exception Appendix
  const appendixPage = pdfDoc.addPage([612, 792]);
  appendixPage.drawText("3. Detailed Audit Findings & 3rd-Party Vendor Blame Appendix", {
    x: 40,
    y: 748,
    size: 13,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  let ay = 720;
  if (input.hasCompletedAudit === false) {
    appendixPage.drawText(
      "Initial Audit Pending - run a Storefront & Theme Audit to populate WCAG 2.2 AA / EN 301 549 findings.",
      {
        x: 40,
        y: ay,
        size: 10,
        font: fontRegular,
      },
    );
  } else if (input.findings.length === 0) {
    appendixPage.drawText("Zero open WCAG 2.2 AA / EN 301 549 findings recorded in this audit snapshot.", {
      x: 40,
      y: ay,
      size: 10,
      font: fontRegular,
    });
  } else {
    for (const f of input.findings.slice(0, 22)) {
      if (ay < 70) break;
      const sourceBadge =
        f.sourceType === "THIRD_PARTY_APP"
          ? `[3RD-PARTY: ${f.attributedAppName ?? "External App"}]`
          : "[NATIVE THEME]";
      appendixPage.drawText(
        toPdfSafeText(
          `[${f.severity}] WCAG ${f.wcagCriterion} (${f.en301549Clause}) ${sourceBadge} - ${f.title}`.slice(0, 96),
        ),
        { x: 44, y: ay, size: 8.8, font: fontBold, color: rgb(0.1, 0.15, 0.22) },
      );
      ay -= 13;
      appendixPage.drawText(
        toPdfSafeText(`Target: ${f.targetPath} | Remediation State: ${f.status}`.slice(0, 100)),
        { x: 54, y: ay, size: 8.2, font: fontRegular, color: rgb(0.32, 0.38, 0.46) },
      );
      ay -= 18;
    }
  }

  applyWatermarkIfNeeded(appendixPage);

  const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
  const sha256Hash = createHash("sha256").update(pdfBytes).digest("hex");

  return {
    pdfBytes,
    sha256Hash,
    pageCount: pdfDoc.getPageCount(),
  };
}

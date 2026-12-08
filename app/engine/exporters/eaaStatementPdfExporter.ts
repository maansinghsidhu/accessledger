import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { toPdfSafeText } from "./vpatPdfExporter";

export interface GenerateEaaLedgerPdfInput {
  shopDomain: string;
  companyLegalName: string;
  contactEmail: string;
  slaDays: number;
  overallScore: number;
  altSyncedCount: number;
  altTotalCount: number;
  patchesGeneratedCount: number;
  openFeedbackTickets: number;
  resolvedFeedbackTickets: number;
  generatedAt?: Date;
}

export async function generateEaaStatementLedgerPdf(
  input: GenerateEaaLedgerPdfInput,
): Promise<{
  pdfBytes: Uint8Array;
  sha256Hash: string;
  pageCount: number;
}> {
  const generatedAt = input.generatedAt ?? new Date();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(
    toPdfSafeText(`EAA Article 13 & Annex V Accessibility Statement Ledger - ${input.companyLegalName}`),
  );
  pdfDoc.setProducer("AccessLedger EAA Governance Engine");
  pdfDoc.setCreator("AccessLedger");
  pdfDoc.setCreationDate(generatedAt);
  pdfDoc.setModificationDate(generatedAt);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Page 1: Statutory EU Directive (EU) 2019/882 Annex V / Article 13 Statement
  const p1 = pdfDoc.addPage([612, 792]);
  p1.drawRectangle({ x: 0, y: 706, width: 612, height: 86, color: rgb(0.02, 0.35, 0.27) });
  p1.drawText("EU ACCESSIBILITY ACT (DIRECTIVE 2019/882) ARTICLE 13 LEDGER", {
    x: 40,
    y: 754,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText(
    toPdfSafeText(`Economic Operator: ${input.companyLegalName} (${input.shopDomain})`),
    { x: 40, y: 732, size: 10, font: fontRegular, color: rgb(0.85, 0.96, 0.92) },
  );
  p1.drawText(`Snapshot Timestamp (UTC): ${generatedAt.toISOString()}`, {
    x: 40,
    y: 715,
    size: 9,
    font: fontRegular,
    color: rgb(0.78, 0.93, 0.88),
  });

  const sections: Array<{ heading: string; lines: string[] }> = [
    {
      heading: "1. Annex V Service Description & Harmonised Standard Alignment",
      lines: [
        `E-commerce retail service operated by ${input.companyLegalName} via Shopify Online Store 2.0.`,
        "Evaluated against Harmonised European Standard EN 301 549 v3.2.1 Chapter 9 (Web) and WCAG 2.2 Level AA.",
        "Published in all 24 official European Union languages via zero-JavaScript semantic HTML (/apps/accessledger/statement).",
      ],
    },
    {
      heading: "2. Quantitative Remediation & Product Media Alt-Text Ledger",
      lines: [
        `Current Verified Conformance Score: ${input.overallScore} / 100`,
        `Product Media WCAG 1.1.1 Alt-Text Coverage: ${input.altSyncedCount} / ${input.altTotalCount} verified assets`,
        `Code-Level Liquid & ARIA Unified Diff Patches Generated: ${input.patchesGeneratedCount}`,
      ],
    },
    {
      heading: "3. Consumer Accessibility Barrier Feedback & Market Surveillance SLA",
      lines: [
        `Designated Compliance Contact: ${input.contactEmail}`,
        `Published Consumer Triage SLA: ${input.slaDays} calendar days`,
        `Anonymous Barrier Reports Resolved: ${input.resolvedFeedbackTickets} | Currently Open: ${input.openFeedbackTickets}`,
      ],
    },
  ];

  let y = 668;
  for (const sec of sections) {
    p1.drawText(toPdfSafeText(sec.heading), {
      x: 40,
      y,
      size: 11.5,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 18;
    for (const line of sec.lines) {
      p1.drawText(toPdfSafeText(line), {
        x: 50,
        y,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.18, 0.24, 0.32),
      });
      y -= 16;
    }
    y -= 14;
  }

  // Page 2: EU-24 Localization & Continuous Drift Monitoring Attestation
  const p2 = pdfDoc.addPage([612, 792]);
  p2.drawText("4. Multi-State EU-24 Language Coverage & Drift Guard Attestation", {
    x: 40,
    y: 745,
    size: 12.5,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  p2.drawText(
    "Active EU Official Languages Enabled: BG, CS, DA, DE, EL, EN, ES, ET, FI, FR, GA, HR, HU, IT, LT, LV, MT, NL, PL, PT, RO, SK, SL, SV.",
    { x: 40, y: 720, size: 9, font: fontRegular },
  );
  p2.drawText(
    "Continuous Webhook Drift Guard monitors Shopify themes/publish, products/create, and products/update events",
    { x: 40, y: 698, size: 9.5, font: fontRegular },
  );
  p2.drawText(
    "to flag post-audit regressions and maintain ongoing Directive (EU) 2019/882 Article 13(3) conformity.",
    { x: 40, y: 683, size: 9.5, font: fontRegular },
  );

  const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
  const sha256Hash = createHash("sha256").update(pdfBytes).digest("hex");

  return {
    pdfBytes,
    sha256Hash,
    pageCount: pdfDoc.getPageCount(),
  };
}

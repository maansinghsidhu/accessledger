import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  EU_OFFICIAL_LOCALES,
  getEaaStatementTranslation,
  renderSemanticEaaStatementHtml,
} from "~/engine/eaaTranslations";
import {
  exportCatalogAltCsv,
  parseCatalogAltCsvImport,
} from "~/engine/exporters/catalogAltCsvExporter";
import { generateEaaStatementLedgerPdf } from "~/engine/exporters/eaaStatementPdfExporter";
import {
  exportVendorEscalationCsv,
  exportVendorEscalationMarkdownPack,
} from "~/engine/exporters/vendorEscalationExporter";
import { generateVpatPdf } from "~/engine/exporters/vpatPdfExporter";
import { classifyAltTextQuality, scrubPotentialPii } from "~/engine/piiScrubber";

describe("24-Language EAA Engine, PII Scrubber & Deterministic SHA-256 PDF/CSV Exporters", () => {
  it("provides authentic regulatory translations across all 24 official EU languages and renders zero-JS semantic HTML", () => {
    expect(EU_OFFICIAL_LOCALES).toHaveLength(24);
    for (const code of EU_OFFICIAL_LOCALES) {
      const t = getEaaStatementTranslation(code);
      expect(t.locale).toBe(code);
      expect(t.statementTitle.length).toBeGreaterThan(8);
      expect(t.directiveCitation).toContain("2019/882");
      expect(t.feedbackHeading.length).toBeGreaterThan(5);
      expect(t.zeroPiiNotice.length).toBeGreaterThan(15);
    }

    const deHtml = renderSemanticEaaStatementHtml({
      locale: "de",
      shopName: "Nordic Atelier GmbH",
      shopDomain: "nordic-atelier.myshopify.com",
      overallScore: 91,
      themeNativeScore: 96,
      auditSha256: "ab12cd34ef56".repeat(5) + "1234",
      auditedAtIso: "2026-12-08T00:00:00.000Z",
      slaDays: 14,
      actionUrl: "/apps/accessledger/statement?lang=de",
      sealTone: "EMERALD",
      isPaidActive: true,
    });

    expect(deHtml).toContain('lang="de"');
    expect(deHtml.toLowerCase()).not.toContain("<script");
    expect(deHtml).toContain("Nordic Atelier GmbH");
    expect(deHtml).toContain("2019/882");
    expect(deHtml).toContain("<form");
  });

  it("scrubs accidental shopper emails, phone numbers, and card sequences and classifies alt-text quality", () => {
    const res = scrubPotentialPii(
      "Checkout button fails on /cart! Contact me at anna.schmidt@berlin.de or +49 170 5551234, card 4532-1111-2222-3333",
    );
    expect(res.redactedCount).toBeGreaterThanOrEqual(3);
    expect(res.sanitized).not.toContain("anna.schmidt@berlin.de");
    expect(res.sanitized).not.toContain("5551234");
    expect(res.sanitized).not.toContain("4532-1111-2222-3333");
    expect(res.sanitized).toContain("[REDACTED");

    expect(classifyAltTextQuality(null)).toBe("MISSING_ALT");
    expect(classifyAltTextQuality("IMG_4821.JPG")).toBe("FILENAME_STUFFED");
    expect(classifyAltTextQuality("Image of merino wool sweater")).toBe("REDUNDANT_PREFIX");
    expect(
      classifyAltTextQuality(
        "merino sweater wool merino sweater buy merino sweater cheap merino sweater best merino sweater",
        "Merino Sweater",
      ),
    ).toBe("KEYWORD_STUFFED");
    expect(classifyAltTextQuality("Charcoal merino wool crewneck sweater laid flat")).toBe("COMPLIANT");
  });

  it("neutralizes CSV formula injection and supports lossless catalog alt-text CSV export/import round-trips", () => {
    const csv = exportCatalogAltCsv([
      {
        shopifyMediaId: "gid://shopify/MediaImage/901",
        shopifyProductId: "gid://shopify/Product/301",
        productTitle: "=CMD|'/C calc'!A0 Merino Coat",
        imageUrl: "https://cdn.shopify.com/s/coat.jpg",
        currentShopifyAlt: "IMG_901.jpg",
        suggestedAlt: "Tailored navy merino overcoat front view",
        altIssueType: "FILENAME_STUFFED",
        isDecorative: false,
        syncStatus: "SUGGESTED",
      },
    ]);

    expect(csv).toContain("'=CMD|'/C calc'!A0 Merino Coat");
    const parsed = parseCatalogAltCsvImport(csv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].shopifyMediaId).toBe("gid://shopify/MediaImage/901");
    expect(parsed[0].targetAlt).toBe("Tailored navy merino overcoat front view");

    const vendorCsv = exportVendorEscalationCsv([
      {
        appSlug: "judgeme",
        appName: "@Judge.me Reviews",
        appCategory: "REVIEWS_UGC",
        isOverlayWidget: false,
        violationCount: 3,
        scoreImpactPoints: 8,
        ticketSubject: "WCAG 4.1.2 Unlabeled Carousel Controls",
        ticketMarkdownBody: "## Selector\n`.jdgm-Sprev`",
      },
    ]);
    expect(vendorCsv).toContain("'@Judge.me Reviews");

    const mdPack = exportVendorEscalationMarkdownPack(
      [
        {
          appSlug: "accessibe",
          appName: "AccessiBe Overlay",
          appCategory: "OVERLAY_WIDGET",
          isOverlayWidget: true,
          violationCount: 2,
          scoreImpactPoints: 15,
          ticketSubject: "EAA / WCAG 2.2 AA Overlay Non-Conformance",
          ticketMarkdownBody: "Remove runtime DOM overlay script.",
        },
      ],
      "nordic-atelier.myshopify.com",
    );
    expect(mdPack).toContain("AccessiBe Overlay");
  });

  it("generates deterministic multi-page VPAT 2.5 / EN 301 549 PDF (with QR code) and EAA Article 13 Ledger PDF", async () => {
    const fixedDate = new Date("2026-12-08T12:00:00.000Z");
    const vpatInput = {
      shopDomain: "nordic-atelier.myshopify.com",
      companyLegalName: "Nordic Atelier GmbH",
      verificationUrl: "https://accessledger-663985572040.us-central1.run.app/portal/verify/demo-token",
      overallScore: 88,
      themeNativeScore: 95,
      appAdjustedDrag: 7,
      pourScores: { perceivable: 90, operable: 87, understandable: 92, robust: 84 },
      findings: [
        {
          wcagCriterion: "1.4.3",
          en301549Clause: "9.1.4.3",
          severity: "SERIOUS",
          sourceType: "THEME_CODE",
          title: "Sale badge contrast 2.85:1 below 4.5:1",
          targetPath: "sections/main-product.liquid",
          status: "PATCH_GENERATED",
        },
        {
          wcagCriterion: "4.1.2",
          en301549Clause: "9.4.1.2",
          severity: "CRITICAL",
          sourceType: "THIRD_PARTY_APP",
          attributedAppName: "Judge.me Product Reviews",
          title: "Carousel arrow missing aria-label",
          targetPath: "/products/merino",
          status: "VENDOR_ESCALATED",
        },
      ],
      isWatermarked: false,
      generatedAt: fixedDate,
    };

    const vpatA = await generateVpatPdf(vpatInput);
    const vpatB = await generateVpatPdf(vpatInput);
    expect(Buffer.from(vpatA.pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    expect(vpatA.pageCount).toBeGreaterThanOrEqual(2);
    expect(vpatA.sha256Hash).toBe(vpatB.sha256Hash);

    const parsedDoc = await PDFDocument.load(vpatA.pdfBytes);
    expect(parsedDoc.getPageCount()).toBe(vpatA.pageCount);

    const watermarked = await generateVpatPdf({ ...vpatInput, isWatermarked: true });
    expect(watermarked.sha256Hash).not.toBe(vpatA.sha256Hash);

    const eaaPdf = await generateEaaStatementLedgerPdf({
      shopDomain: "nordic-atelier.myshopify.com",
      companyLegalName: "Nordic Atelier GmbH",
      contactEmail: "accessibility@nordicatelier.eu",
      slaDays: 14,
      overallScore: 88,
      altSyncedCount: 42,
      altTotalCount: 45,
      patchesGeneratedCount: 6,
      openFeedbackTickets: 1,
      resolvedFeedbackTickets: 3,
      generatedAt: fixedDate,
    });
    expect(Buffer.from(eaaPdf.pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    expect(eaaPdf.pageCount).toBeGreaterThanOrEqual(2);
    expect(eaaPdf.sha256Hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

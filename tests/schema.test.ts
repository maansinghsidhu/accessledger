import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import { loader as healthzLoader } from "~/routes/healthz";

const TEST_SHOP = "schema-verify-store.myshopify.com";
const OTHER_SHOP = "isolated-other-store.myshopify.com";

describe("AccessLedger Prisma Schema, Cascade Redaction & Shopify/dawn Fixtures", () => {
  beforeEach(async () => {
    await db.session.deleteMany({ where: { shop: { in: [TEST_SHOP, OTHER_SHOP] } } });
    await db.shopSettings.deleteMany({ where: { shop: { in: [TEST_SHOP, OTHER_SHOP] } } });
  });

  afterAll(async () => {
    await db.session.deleteMany({ where: { shop: { in: [TEST_SHOP, OTHER_SHOP] } } });
    await db.shopSettings.deleteMany({ where: { shop: { in: [TEST_SHOP, OTHER_SHOP] } } });
  });

  it("downloads genuine Shopify/dawn OS 2.0 reference files into vendor/shopify-dawn/", () => {
    const manifestPath = path.resolve(process.cwd(), "vendor", "shopify-dawn", "manifest.json");
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      sourceRepo: string;
      files: Array<{ path: string; bytes: number; sha256: string }>;
    };
    expect(manifest.sourceRepo).toBe("https://github.com/Shopify/dawn");
    expect(manifest.files.length).toBeGreaterThanOrEqual(8);

    const themeLiquid = path.resolve(process.cwd(), "vendor", "shopify-dawn", "layout", "theme.liquid");
    expect(fs.existsSync(themeLiquid)).toBe(true);
    expect(fs.readFileSync(themeLiquid, "utf-8")).toContain("<html");
  });

  it("persists all 13 tenant compliance models and cascades cleanly on SHOP_REDACT", async () => {
    await db.shopSettings.create({
      data: {
        shop: OTHER_SHOP,
        companyLegalName: "Other Brand GmbH",
      },
    });

    await db.shopSettings.create({
      data: {
        shop: TEST_SHOP,
        companyLegalName: "Nordic Atelier AB",
        planTier: "GROWTH",
      },
    });

    const run = await db.auditRun.create({
      data: {
        shop: TEST_SHOP,
        targetUrl: `https://${TEST_SHOP}/`,
        overallScore: 68,
        themeNativeScore: 86,
        appAdjustedDrag: 18,
        sha256Digest: "a".repeat(64),
      },
    });

    const finding = await db.auditFinding.create({
      data: {
        shop: TEST_SHOP,
        auditRunId: run.id,
        stage: "THEME_LIQUID_AST",
        detectionMethod: "LIQUID_AST",
        ruleId: "liquid-icon-button-label",
        wcagCriterion: "4.1.2",
        en301549Clause: "9.4.1.2",
        pourPrinciple: "ROBUST",
        severity: "SERIOUS",
        sourceType: "THEME_CODE",
        targetPath: "sections/cart-drawer.liquid",
        lineNumber: 44,
        columnNumber: 9,
        htmlSnippet: '<button class="drawer__close">{% render "icon-close" %}</button>',
        title: "Icon-only close button missing aria-label",
        impactSummary: "Screen readers announce an unlabeled button.",
        remediationHint: 'Add aria-label="{{ \'accessibility.close\' | t }}".',
      },
    });

    await db.liquidPatchArtifact.create({
      data: {
        shop: TEST_SHOP,
        findingId: finding.id,
        targetFilename: "sections/cart-drawer.liquid",
        ruleId: "liquid-icon-button-label",
        wcagCriterion: "4.1.2",
        originalCode: '<button class="drawer__close">',
        patchedCode: '<button class="drawer__close" aria-label="Close cart">',
        unifiedDiff: "@@ -1 +1 @@\n-<button class=\"drawer__close\">\n+<button class=\"drawer__close\" aria-label=\"Close cart\">",
        rationale: "Adds explicit accessible name.",
        sha256Hash: "b".repeat(64),
      },
    });

    const media = await db.productMediaAltItem.create({
      data: {
        shop: TEST_SHOP,
        shopifyProductId: "gid://shopify/Product/101",
        productTitle: "Merino Wool Crewneck",
        shopifyMediaId: "gid://shopify/MediaImage/501",
        imageUrl: "https://cdn.shopify.com/s/files/1/merino.jpg",
        altIssueType: "MISSING_ALT",
        contentSignatureHash: "c".repeat(64),
      },
    });

    await db.mediaAltSnapshot.create({
      data: {
        shop: TEST_SHOP,
        mediaAltItemId: media.id,
        shopifyProductId: media.shopifyProductId,
        shopifyMediaId: media.shopifyMediaId,
        previousAlt: null,
        appliedAlt: "Charcoal merino wool crewneck sweater laid flat",
      },
    });

    await db.vendorEscalationTicket.create({
      data: {
        shop: TEST_SHOP,
        auditRunId: run.id,
        appSlug: "accessibe-overlay",
        appName: "AccessiBe Overlay Toolbar",
        appCategory: "OVERLAY_WIDGET",
        isOverlayWidget: true,
        violationCount: 4,
        scoreImpactPoints: 14,
        ticketSubject: "WCAG 2.2 AA & EAA Overlay Non-Conformance",
        ticketMarkdownBody: "## Failing Selector\n`#acsb-trigger`",
      },
    });

    await db.accessibilityFeedbackTicket.create({
      data: {
        shop: TEST_SHOP,
        referenceCode: "EAA-2026-TEST01",
        pagePath: "/products/merino-crewneck",
        barrierCategory: "KEYBOARD_NAV",
        assistiveTech: "NVDA + Firefox",
        sanitizedDescription: "Size drawer traps Tab focus when popup opens.",
        slaDueAt: new Date(Date.now() + 14 * 86400_000),
      },
    });

    await db.publicPortalLink.create({
      data: {
        shop: TEST_SHOP,
        portalType: "LEGAL_VERIFICATION",
        tokenHash: "d".repeat(64),
        label: "EU Market Surveillance Dossier",
        expiresAt: new Date(Date.now() + 30 * 86400_000),
      },
    });

    await db.accessibilityDriftEvent.create({
      data: {
        shop: TEST_SHOP,
        eventType: "NEW_PRODUCT_MISSING_ALT",
        entityId: "gid://shopify/Product/101",
        entityTitle: "Merino Wool Crewneck",
      },
    });

    await db.aiCacheEntry.create({
      data: {
        shop: TEST_SHOP,
        cacheKeyHash: "e".repeat(64),
        operationType: "ALT_TEXT_VISION",
        responseJson: '{"alt":"Merino wool crewneck"}',
        model: "gemini-3.8-flash",
      },
    });

    await db.aiUsageLog.create({
      data: {
        shop: TEST_SHOP,
        operationType: "ALT_TEXT_VISION",
        model: "gemini-3.8-flash",
        promptTokens: 210,
        candidatesTokens: 28,
        estimatedCostMicros: 48,
      },
    });

    await db.complianceExport.create({
      data: {
        shop: TEST_SHOP,
        format: "VPAT_EN301549_PDF",
        recordCount: 35,
        sha256Hash: "f".repeat(64),
      },
    });

    // Cascade delete ShopSettings -> must wipe all 12 child tables for TEST_SHOP while preserving OTHER_SHOP
    await db.shopSettings.delete({ where: { shop: TEST_SHOP } });

    expect(await db.auditRun.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.auditFinding.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.liquidPatchArtifact.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.productMediaAltItem.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.mediaAltSnapshot.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.vendorEscalationTicket.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.accessibilityFeedbackTicket.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.publicPortalLink.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.accessibilityDriftEvent.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.aiCacheEntry.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.aiUsageLog.count({ where: { shop: TEST_SHOP } })).toBe(0);
    expect(await db.complianceExport.count({ where: { shop: TEST_SHOP } })).toBe(0);

    expect(await db.shopSettings.count({ where: { shop: OTHER_SHOP } })).toBe(1);
  });

  it("serves /healthz with HTTP 200 and connected db status", async () => {
    const response = await healthzLoader();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; db: string; service: string };
    expect(body.status).toBe("ok");
    expect(body.db).toBe("connected");
    expect(body.service).toBe("accessledger");
  });
});

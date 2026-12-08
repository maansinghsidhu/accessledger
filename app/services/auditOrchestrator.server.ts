import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AuditRun } from "@prisma/client";
import { db } from "~/db.server";
import { attributeFindingsAndScore } from "~/engine/appBlameEngine";
import { auditStorefrontDom } from "~/engine/domAuditEngine";
import { type ThemeFileEntry, auditThemeLiquidFiles } from "~/engine/liquidAstEngine";
import { generateLiquidPatch } from "~/engine/patchGenerator";
import { classifyAltTextQuality } from "~/engine/piiScrubber";
import { validateExternalHttpsWebhookUrl } from "~/engine/ssrfGuard";
import type { EngineFinding } from "~/engine/types";
import {
  type AdminGraphqlClient,
  getOrCreateShopSettings,
  normalizePlanTier,
} from "./billing.server";
import {
  crawlVerifiedStorefrontPages,
  postHttpsJsonPinned,
  syncVerifiedShopDomains,
} from "./crawler.server";

const CORE_THEME_FILE_PATTERNS = [
  "layout/theme.liquid",
  "sections/header.liquid",
  "sections/footer.liquid",
  "sections/main-product.liquid",
  "sections/featured-product.liquid",
  "sections/cart-drawer.liquid",
  "sections/slideshow.liquid",
  "snippets/cart-drawer.liquid",
  "snippets/card-product.liquid",
  "assets/base.css",
  "config/settings_data.json",
];

export async function fetchActiveThemeFilesViaGraphql(
  admin: AdminGraphqlClient,
): Promise<{
  themeId: string | null;
  themeName: string | null;
  files: ThemeFileEntry[];
}> {
  const themesRes = await admin.graphql(
    `#graphql
    query AccessLedgerMainTheme {
      themes(first: 10, roles: [MAIN]) {
        nodes {
          id
          name
          role
        }
      }
    }`,
  );
  const themesJson = (await themesRes.json()) as {
    data?: { themes?: { nodes?: Array<{ id: string; name: string; role: string }> } };
  };
  const mainTheme = themesJson?.data?.themes?.nodes?.[0];
  if (!mainTheme) {
    return { themeId: null, themeName: null, files: [] };
  }

  const filesRes = await admin.graphql(
    `#graphql
    query AccessLedgerReadThemeFiles($id: ID!, $filenames: [String!]!) {
      theme(id: $id) {
        files(filenames: $filenames, first: 25) {
          nodes {
            filename
            body {
              ... on OnlineStoreThemeFileBodyText {
                content
              }
            }
          }
        }
      }
    }`,
    { variables: { id: mainTheme.id, filenames: CORE_THEME_FILE_PATTERNS } },
  );

  const filesJson = (await filesRes.json()) as {
    data?: {
      theme?: {
        files?: {
          nodes?: Array<{ filename: string; body?: { content?: string } }>;
        };
      };
    };
  };

  const files: ThemeFileEntry[] = [];
  for (const node of filesJson?.data?.theme?.files?.nodes ?? []) {
    if (node.filename && typeof node.body?.content === "string") {
      files.push({
        filename: node.filename,
        content: node.body.content,
      });
    }
  }

  return {
    themeId: mainTheme.id,
    themeName: mainTheme.name,
    files,
  };
}

export function loadLocalDawnFallbackFixtures(): ThemeFileEntry[] {
  const dawnRoot = path.resolve(process.cwd(), "vendor", "shopify-dawn");
  if (!fs.existsSync(dawnRoot)) return [];
  const entries: ThemeFileEntry[] = [];
  for (const rel of [
    "layout/theme.liquid",
    "sections/header.liquid",
    "snippets/cart-drawer.liquid",
    "assets/base.css",
    "config/settings_data.json",
  ]) {
    const full = path.join(dawnRoot, rel);
    if (fs.existsSync(full)) {
      entries.push({ filename: rel, content: fs.readFileSync(full, "utf-8") });
    }
  }
  return entries;
}

export async function runFullShopAccessibilityAudit(input: {
  shop: string;
  admin?: AdminGraphqlClient;
  triggerType?: "MANUAL" | "DEMO_SEED" | "THEME_PUBLISH_WEBHOOK";
  overridePages?: Array<{ urlPath: string; html: string }>;
  overrideThemeFiles?: ThemeFileEntry[];
}): Promise<{
  auditRun: AuditRun;
  findingsCount: number;
  vendorTicketsCount: number;
}> {
  await getOrCreateShopSettings(input.shop);

  let themeId: string | null = null;
  let themeName: string | null = "Online Store 2.0 Active Theme";
  let themeFiles: ThemeFileEntry[] = input.overrideThemeFiles ?? [];
  let allowedHosts = [input.shop.toLowerCase()];

  if (input.admin && !input.overrideThemeFiles) {
    allowedHosts = await syncVerifiedShopDomains(input.shop, input.admin);
    try {
      const fetched = await fetchActiveThemeFilesViaGraphql(input.admin);
      themeId = fetched.themeId;
      themeName = fetched.themeName ?? themeName;
      themeFiles = fetched.files;
    } catch {
      themeFiles = [];
    }
  }

  if (themeFiles.length === 0) {
    themeFiles = loadLocalDawnFallbackFixtures();
  }

  // Stage 2 first: parse OS 2.0 Liquid AST + collect assets/*.css & settings_data.json App Embeds
  const liquidAudit = auditThemeLiquidFiles(themeFiles);

  // Stage 1: Storefront DOM + axe-core + colord contrast with controlled inlining of theme CSS
  let crawledPages = input.overridePages ?? [];
  let passwordProtectedFallback = false;
  let crawlErrorMsg: string | null = null;

  if (!input.overridePages) {
    try {
      const crawled = await crawlVerifiedStorefrontPages({
        shop: input.shop,
        allowedHosts,
        paths: ["/", "/cart"],
      });
      crawledPages = crawled.pages.map((p) => ({ urlPath: p.urlPath, html: p.html }));
      passwordProtectedFallback = crawled.passwordProtectedFallback;
      if (crawled.crawlWarnings.length > 0 && crawledPages.length === 0) {
        crawlErrorMsg = crawled.crawlWarnings.join("; ").slice(0, 400);
      }
    } catch (err) {
      crawledPages = [];
      crawlErrorMsg = err instanceof Error ? err.message.slice(0, 400) : "Storefront crawl skipped";
    }
  }

  const combinedFindings: EngineFinding[] = [...liquidAudit.findings];
  const allScriptSrcs = new Set<string>();

  for (const page of crawledPages) {
    const domRes = await auditStorefrontDom({
      html: page.html,
      urlPath: page.urlPath,
      inlinedThemeCss: liquidAudit.themeCssBundle,
    });
    combinedFindings.push(...domRes.findings);
    for (const src of domRes.scriptSrcs) {
      allScriptSrcs.add(src);
    }
  }

  // Stage 3: 3rd-Party App Blame Attribution, Broken Overlay Detection & POUR Scoring
  const blameReport = attributeFindingsAndScore({
    findings: combinedFindings,
    scriptSrcs: Array.from(allScriptSrcs),
    appEmbeds: liquidAudit.detectedAppEmbeds,
  });

  const canonicalSummary = JSON.stringify({
    shop: input.shop,
    overallScore: blameReport.overallScore,
    themeNativeScore: blameReport.themeNativeScore,
    findingRules: blameReport.attributedFindings.map((f) => `${f.ruleId}:${f.targetPath}`),
  });
  const sha256Digest = createHash("sha256").update(canonicalSummary).digest("hex");

  const auditRun = await db.auditRun.create({
    data: {
      shop: input.shop,
      triggerType: input.triggerType ?? "MANUAL",
      targetUrl: `https://${allowedHosts[0] ?? input.shop}/`,
      themeId,
      themeName,
      pagesScanned: crawledPages.length,
      templatesScanned: themeFiles.filter((f) => f.filename.endsWith(".liquid")).length,
      overallScore: blameReport.overallScore,
      themeNativeScore: blameReport.themeNativeScore,
      appAdjustedDrag: blameReport.appAdjustedDrag,
      pourPerceivable: blameReport.pourScores.perceivable,
      pourOperable: blameReport.pourScores.operable,
      pourUnderstandable: blameReport.pourScores.understandable,
      pourRobust: blameReport.pourScores.robust,
      criticalCount: blameReport.severityCounts.critical,
      seriousCount: blameReport.severityCounts.serious,
      moderateCount: blameReport.severityCounts.moderate,
      minorCount: blameReport.severityCounts.minor,
      themeViolationCount: blameReport.themeViolationCount,
      thirdPartyAppViolationCount: blameReport.thirdPartyAppViolationCount,
      overlayDetectedSlug: blameReport.overlayDetectedSlug,
      passwordProtectedFallback,
      sha256Digest,
      status: "COMPLETED",
      errorMessage: crawlErrorMsg,
      completedAt: new Date(),
    },
  });

  // Persist findings & auto-generate cumulative deterministic Liquid patches per file
  const workingThemeSourceByFile = new Map(themeFiles.map((f) => [f.filename, f.content]));
  let autoPatchesCreated = 0;

  for (const f of blameReport.attributedFindings) {
    const createdFinding = await db.auditFinding.create({
      data: {
        shop: input.shop,
        auditRunId: auditRun.id,
        stage: f.stage,
        detectionMethod: f.detectionMethod,
        ruleId: f.ruleId,
        wcagCriterion: f.wcagCriterion,
        wcagLevel: f.wcagLevel,
        en301549Clause: f.en301549Clause,
        pourPrinciple: f.pourPrinciple,
        severity: f.severity,
        sourceType: f.sourceType,
        attributedAppSlug: f.attributedAppSlug,
        attributedAppName: f.attributedAppName,
        attributedAppCategory: f.attributedAppCategory,
        isOverlayMultiplier: f.isOverlayMultiplier,
        targetPath: f.targetPath,
        lineNumber: f.lineNumber ?? null,
        columnNumber: f.columnNumber ?? null,
        cssSelector: f.cssSelector ?? null,
        htmlSnippet: f.htmlSnippet,
        foregroundHex: f.foregroundHex ?? null,
        backgroundHex: f.backgroundHex ?? null,
        measuredContrastRatio: f.measuredContrastRatio ?? null,
        recommendedAaHex: f.recommendedAaHex ?? null,
        recommendedAaaHex: f.recommendedAaaHex ?? null,
        title: f.title,
        impactSummary: f.impactSummary,
        remediationHint: f.remediationHint,
        status: f.sourceType === "THIRD_PARTY_APP" ? "VENDOR_ESCALATED" : "OPEN",
      },
    });

    if (f.sourceType === "THEME_CODE" && autoPatchesCreated < 6) {
      const sourceText = workingThemeSourceByFile.get(f.targetPath) ?? f.htmlSnippet;
      const patch = generateLiquidPatch(f, sourceText);
      if (workingThemeSourceByFile.has(f.targetPath)) {
        workingThemeSourceByFile.set(f.targetPath, patch.patchedCode);
      }
      await db.liquidPatchArtifact.create({
        data: {
          shop: input.shop,
          findingId: createdFinding.id,
          targetFilename: patch.targetFilename,
          ruleId: patch.ruleId,
          wcagCriterion: patch.wcagCriterion,
          originalCode: patch.originalCode,
          patchedCode: patch.patchedCode,
          unifiedDiff: patch.unifiedDiff,
          rationale: patch.rationale,
          generationSource: "DETERMINISTIC_AST",
          sha256Hash: patch.sha256Hash,
        },
      });
      await db.auditFinding.update({
        where: { id: createdFinding.id },
        data: { status: "PATCH_GENERATED" },
      });
      autoPatchesCreated += 1;
    }
  }

  for (const vt of blameReport.vendorTickets) {
    await db.vendorEscalationTicket.create({
      data: {
        shop: input.shop,
        auditRunId: auditRun.id,
        appSlug: vt.appSlug,
        appName: vt.appName,
        appCategory: vt.appCategory,
        isOverlayWidget: vt.isOverlayWidget,
        violationCount: vt.violationCount,
        scoreImpactPoints: vt.scoreImpactPoints,
        vendorSupportEmail: vt.vendorSupportEmail,
        ticketSubject: vt.ticketSubject,
        ticketMarkdownBody: vt.ticketMarkdownBody,
        status: "READY",
      },
    });
  }

  await db.shopSettings.update({
    where: { shop: input.shop },
    data: {
      activeThemeId: themeId,
      activeThemeName: themeName,
      latestOverallScore: blameReport.overallScore,
      latestThemeScore: blameReport.themeNativeScore,
      latestAppDragPoints: blameReport.appAdjustedDrag,
      latestAuditHash: sha256Digest,
      latestAuditedAt: new Date(),
    },
  });

  return {
    auditRun,
    findingsCount: blameReport.attributedFindings.length,
    vendorTicketsCount: blameReport.vendorTickets.length,
  };
}

async function dispatchScaleDriftWebhookIfConfigured(
  shop: string,
  summaryText: string,
  detail: Record<string, unknown>,
): Promise<boolean> {
  try {
    const settings = await getOrCreateShopSettings(shop);
    if (normalizePlanTier(settings.planTier) !== "SCALE") return false;
    const webhookUrl = settings.driftWebhookUrl?.trim() ?? "";
    if (!webhookUrl.toLowerCase().startsWith("https://")) return false;

    const validated = await validateExternalHttpsWebhookUrl(webhookUrl);
    await postHttpsJsonPinned(
      validated.url,
      validated.pinnedIp,
      JSON.stringify({ text: summaryText, shop, ...detail }),
      4000,
    );
    return true;
  } catch {
    return false;
  }
}

export async function handleProductDriftWebhook(
  shop: string,
  payload: {
    id?: string | number;
    admin_graphql_api_id?: string;
    title?: string;
    images?: Array<{ id?: string | number; src?: string; alt?: string | null }>;
  },
): Promise<{ driftCreated: boolean; flaggedImageCount: number }> {
  await getOrCreateShopSettings(shop);
  const productTitle = String(payload.title ?? "Updated Shopify Product");
  const productId = payload.admin_graphql_api_id ?? `gid://shopify/Product/${payload.id ?? "unknown"}`;
  const images = Array.isArray(payload.images) ? payload.images : [];

  let flaggedImageCount = 0;
  for (const img of images) {
    const quality = classifyAltTextQuality(img.alt ?? null, productTitle);
    if (quality !== "COMPLIANT" && quality !== "DECORATIVE") {
      flaggedImageCount += 1;
    }
  }

  if (flaggedImageCount === 0) {
    return { driftCreated: false, flaggedImageCount: 0 };
  }

  const dispatched = await dispatchScaleDriftWebhookIfConfigured(
    shop,
    `[AccessLedger Drift Guard] ${flaggedImageCount} image(s) missing WCAG 1.1.1 alt text on "${productTitle}"`,
    { eventType: "NEW_PRODUCT_MISSING_ALT", productId, flaggedImageCount },
  );

  await db.accessibilityDriftEvent.create({
    data: {
      shop,
      eventType: "NEW_PRODUCT_MISSING_ALT",
      entityId: String(productId),
      entityTitle: productTitle,
      detailJson: JSON.stringify({ flaggedImageCount, totalImages: images.length }),
      webhookDispatched: dispatched,
    },
  });

  return { driftCreated: true, flaggedImageCount };
}

export async function handleThemePublishDriftWebhook(
  shop: string,
  payload: { id?: string | number; name?: string; role?: string },
): Promise<{ driftCreated: boolean }> {
  const settings = await getOrCreateShopSettings(shop);
  const themeName = String(payload.name ?? "Published Theme");
  const themeId = `gid://shopify/OnlineStoreTheme/${payload.id ?? "main"}`;

  const dispatched = await dispatchScaleDriftWebhookIfConfigured(
    shop,
    `[AccessLedger Drift Guard] New theme "${themeName}" published on ${shop} — re-audit recommended.`,
    { eventType: "THEME_PUBLISHED_REGRESSION", themeId, themeName },
  );

  await db.accessibilityDriftEvent.create({
    data: {
      shop,
      eventType: "THEME_PUBLISHED_REGRESSION",
      entityId: themeId,
      entityTitle: themeName,
      previousScore: settings.latestOverallScore || null,
      detailJson: JSON.stringify({ role: payload.role ?? "main", themeName }),
      webhookDispatched: dispatched,
    },
  });

  return { driftCreated: true };
}

import { createHmac } from "node:crypto";
import { inflateSync } from "node:zlib";
import { unzipSync, strFromU8 } from "fflate";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import { renderSemanticEaaStatementHtml } from "~/engine/eaaTranslations";
import { generateVpatPdf } from "~/engine/exporters/vpatPdfExporter";
import {
  buildGithubPrPayload,
  buildPatchBundleZip,
  buildPatchFromModifiedCode,
  generateLiquidPatch,
} from "~/engine/patchGenerator";
import {
  SsrfBlockedError,
  isBlockedIpAddress,
  validateExternalHttpsWebhookUrl,
} from "~/engine/ssrfGuard";
import type { EngineFinding } from "~/engine/types";
import { loader as appProxyLoader } from "~/routes/apps.accessledger.statement";
import {
  AiRateLimitError,
  generateAltTextBatchWithAi,
  resetAiServiceStateForTests,
} from "~/services/ai.server";
import { BillingQuotaError, getOrCreateShopSettings } from "~/services/billing.server";
import { fetchHttpsPinned } from "~/services/crawler.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import {
  resolvePublicOrigin,
  verifyShopifyAppProxySignature,
} from "~/services/security.server";

const REVIEW_SHOP_A = "review-tenant-a.myshopify.com";
const REVIEW_SHOP_B = "review-tenant-b.myshopify.com";

describe("Whole-Branch Code Review Remediation Suite (Critical & Important Regressions)", () => {
  beforeEach(async () => {
    resetAiServiceStateForTests();
    await db.shopSettings.deleteMany({
      where: { shop: { in: [REVIEW_SHOP_A, REVIEW_SHOP_B] } },
    });
  });

  afterAll(async () => {
    await db.shopSettings.deleteMany({
      where: { shop: { in: [REVIEW_SHOP_A, REVIEW_SHOP_B] } },
    });
  });

  it("Critical 1: fetchHttpsPinned handles Node 22+ autoSelectFamily lookup opts.all=true without ERR_INVALID_IP_ADDRESS", async () => {
    // Verify our custom https.Agent lookup handles both { all: true } and { all: false } on Node 22+
    let lookupInvoked = false;
    await expect(
      fetchHttpsPinned(
        new URL("https://verified-store.myshopify.com:1/unreachable"),
        "127.0.0.1",
        {},
        {
          timeoutMs: 400,
          onLookup: () => {
            lookupInvoked = true;
          },
        },
      ),
    ).rejects.not.toThrow(/ERR_INVALID_IP_ADDRESS/);
    expect(lookupInvoked).toBe(true);
  });

  it("Critical 2 & Visual XML Fix: seedDemoDataset succeeds across multiple tenants simultaneously without P2002 and produces valid XML SVG thumbnails", async () => {
    const resA = await seedDemoDataset(REVIEW_SHOP_A);
    const resB = await seedDemoDataset(REVIEW_SHOP_B);

    expect(resA.findingsCount).toBeGreaterThanOrEqual(8);
    expect(resB.findingsCount).toBeGreaterThanOrEqual(8);

    const mediaA = await db.productMediaAltItem.findMany({ where: { shop: REVIEW_SHOP_A } });
    for (const m of mediaA) {
      if (m.imageUrl.startsWith("data:image/svg+xml;utf8,")) {
        const decodedSvg = decodeURIComponent(m.imageUrl.replace("data:image/svg+xml;utf8,", ""));
        // Must contain zero unescaped bare ampersands
        expect(decodedSvg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
      }
    }
  });

  it("Critical 3 & Important 1: blocks non-compressed IPv6, IPv4-compatible/translated, NAT64, 6to4, and SSRF outbound drift webhook URLs", async () => {
    const sneakyIps = [
      "0:0:0:0:0:ffff:127.0.0.1",
      "0000:0000:0000:0000:0000:ffff:7f00:0001",
      "0:0:0:0:0:0:0:1",
      "0:0:0:0:0:0:0:0",
      "::127.0.0.1",
      "::ffff:0:127.0.0.1",
      "64:ff9b::127.0.0.1",
      "64:ff9b::a9fe:a9fe",
      "2002:7f00:0001::1",
      "2002:a9fe:a9fe::1",
    ];
    for (const ip of sneakyIps) {
      expect(isBlockedIpAddress(ip), `Expected IPv6 bypass ${ip} to be blocked`).toBe(true);
    }

    await expect(
      validateExternalHttpsWebhookUrl(
        "https://metadata.google.internal/computeMetadata/v1/",
        async () => ["169.254.169.254"],
      ),
    ).rejects.toThrow(SsrfBlockedError);

    await expect(
      validateExternalHttpsWebhookUrl(
        "https://hooks.internal-attacker.example/hook",
        async () => ["0:0:0:0:0:ffff:10.0.0.8"],
      ),
    ).rejects.toThrow(SsrfBlockedError);

    const validHook = await validateExternalHttpsWebhookUrl(
      "https://hooks.slack.com/services/T00/B00/XXX",
      async () => ["34.226.14.55"],
    );
    expect(validHook.pinnedIp).toBe("34.226.14.55");
  });

  it("Critical 4: un-audited stores never display fake 88/100 scores or false VPAT 'Supports / Verified Clean' claims", async () => {
    const html = renderSemanticEaaStatementHtml({
      locale: "en",
      shopName: "Brand New Store",
      shopDomain: REVIEW_SHOP_A,
      overallScore: 0,
      themeNativeScore: 0,
      auditSha256: null,
      auditedAtIso: null,
      slaDays: 14,
      actionUrl: "/apps/accessledger/statement?lang=en",
      sealTone: "EMERALD",
      isPaidActive: true,
      hasCompletedAudit: false,
    });
    expect(html).not.toContain("88/100");
    expect(html).toContain("Initial Audit Pending");

    const unauditedVpat = await generateVpatPdf({
      shopDomain: REVIEW_SHOP_A,
      companyLegalName: "Brand New Store",
      overallScore: 0,
      themeNativeScore: 0,
      appAdjustedDrag: 0,
      pourScores: { perceivable: 0, operable: 0, understandable: 0, robust: 0 },
      findings: [],
      isWatermarked: false,
      hasCompletedAudit: false,
      generatedAt: new Date("2026-12-08T12:00:00.000Z"),
    });
    const buf = Buffer.from(unauditedVpat.pdfBytes);
    const rawLatin1 = buf.toString("latin1");
    const streamChunks: string[] = [rawLatin1];
    let cursor = 0;
    while (cursor < buf.length) {
      const sIdx = rawLatin1.indexOf("stream", cursor);
      if (sIdx === -1) break;
      let start = sIdx + 6;
      if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;
      else if (buf[start] === 0x0a) start += 1;
      else {
        cursor = start;
        continue;
      }
      const eIdx = rawLatin1.indexOf("endstream", start);
      if (eIdx === -1) break;
      let end = eIdx;
      if (buf[end - 2] === 0x0d && buf[end - 1] === 0x0a) end -= 2;
      else if (buf[end - 1] === 0x0a) end -= 1;
      try {
        const inflated = inflateSync(buf.subarray(start, end)).toString("latin1");
        const decodedHexStrings = Array.from(inflated.matchAll(/<([0-9A-Fa-f]+)>/g)).map((m) =>
          Buffer.from(m[1], "hex").toString("latin1"),
        );
        streamChunks.push(inflated, ...decodedHexStrings);
      } catch {
        // non-Flate stream
      }
      cursor = eIdx + 9;
    }
    const decompressedPdfText = streamChunks.join("\n");
    expect(decompressedPdfText).toContain("Not Evaluated");
    expect(decompressedPdfText).toContain("Initial Audit Pending");
    expect(decompressedPdfText).not.toContain("Verified Clean");
    expect(decompressedPdfText).not.toContain("Zero open WCAG 2.2 AA");
  });

  it("Important 2 & 7: App Proxy rejects stale timestamps, strips signature from HTML <form action>, and resolves HTTPS origin behind Cloud Run proxy", async () => {
    const secret = "shpss_proxy_replay_secret";
    process.env.SHOPIFY_API_SECRET = secret;

    const staleParams = new URLSearchParams({
      shop: REVIEW_SHOP_A,
      path_prefix: "/apps/accessledger",
      timestamp: String(Math.floor(Date.now() / 1000) - 7200), // 2 hours stale
      lang: "en",
    });
    const staleCanonical = Array.from(staleParams.entries())
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("");
    staleParams.set(
      "signature",
      createHmac("sha256", secret).update(staleCanonical, "utf8").digest("hex"),
    );
    expect(verifyShopifyAppProxySignature(staleParams, secret)).toBe(false);

    // Fresh signed App Proxy GET must NOT leak `signature=` inside rendered HTML <form action="...">
    await getOrCreateShopSettings(REVIEW_SHOP_A);
    const freshParams = new URLSearchParams({
      shop: REVIEW_SHOP_A,
      path_prefix: "/apps/accessledger",
      timestamp: String(Math.floor(Date.now() / 1000)),
      lang: "de",
    });
    const freshCanonical = Array.from(freshParams.entries())
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("");
    freshParams.set(
      "signature",
      createHmac("sha256", secret).update(freshCanonical, "utf8").digest("hex"),
    );

    const res = await appProxyLoader({
      request: new Request(
        `http://accessledger.run.app/apps/accessledger/statement?${freshParams.toString()}`,
      ),
      params: {},
      context: {},
    } as never);
    expect(res.status).toBe(200);
    const bodyHtml = await res.text();
    expect(bodyHtml).not.toContain("signature=");

    // Cloud Run TLS termination x-forwarded-proto
    const prevAppUrl = process.env.SHOPIFY_APP_URL;
    process.env.SHOPIFY_APP_URL = "";
    const proxiedReq = new Request("http://accessledger-663985572040.us-central1.run.app/app", {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(resolvePublicOrigin(proxiedReq)).toBe(
      "https://accessledger-663985572040.us-central1.run.app",
    );
    process.env.SHOPIFY_APP_URL = prevAppUrl;
  });

  it("Important 3, 4 & 5: recomputes AI patch unifiedDiff, enforces Free-tier AI generation cap, and merges multi-finding patches per file in ZIP & GitHub PR payloads", async () => {
    const customPatch = buildPatchFromModifiedCode({
      targetFilename: "sections/header.liquid",
      ruleId: "liquid-icon-button-label",
      wcagCriterion: "4.1.2",
      en301549Clause: "9.4.1.2",
      originalCode: `<button class="icon">{% render 'icon-cart' %}</button>`,
      patchedCode: `<button class="icon" aria-label="View bag ({% render 'cart-count' %})">{% render 'icon-cart' %}</button>`,
      rationale: "Gemini custom ARIA label",
      generationSource: "VERTEX_GEMINI",
    });
    expect(customPatch.unifiedDiff).toContain("View bag");

    // Multi-finding patches targeting the same file must not clobber or emit duplicate file paths in PR payload
    const originalProduct = `<section>\n  <img src="a.jpg">\n  <input type="text" name="note">\n</section>`;
    const f1: EngineFinding = {
      stage: "THEME_LIQUID_AST",
      detectionMethod: "LIQUID_AST",
      ruleId: "liquid-img-missing-alt",
      wcagCriterion: "1.1.1",
      wcagLevel: "A",
      en301549Clause: "9.1.1.1",
      pourPrinciple: "PERCEIVABLE",
      severity: "CRITICAL",
      targetPath: "sections/main-product.liquid",
      htmlSnippet: '<img src="a.jpg">',
      title: "Missing alt",
      impactSummary: "Missing alt",
      remediationHint: "Add alt",
    };
    const f2: EngineFinding = {
      ...f1,
      ruleId: "liquid-input-missing-label",
      wcagCriterion: "3.3.2",
      en301549Clause: "9.3.3.2",
      pourPrinciple: "UNDERSTANDABLE",
      htmlSnippet: '<input type="text" name="note">',
      title: "Missing label",
    };
    const p1 = generateLiquidPatch(f1, originalProduct);
    const p2 = generateLiquidPatch(f2, p1.patchedCode);

    const pr = buildGithubPrPayload([p1, p2], REVIEW_SHOP_A);
    expect(pr.files).toHaveLength(1);
    expect(pr.files[0].patchedContent).toContain("alt=");
    expect(pr.files[0].patchedContent).toContain("aria-label=");

    const zip = unzipSync(buildPatchBundleZip([p1, p2], REVIEW_SHOP_A));
    const mergedLiquid = strFromU8(zip["patched/sections/main-product.liquid"]);
    expect(mergedLiquid).toContain("alt=");
    expect(mergedLiquid).toContain("aria-label=");

    // Free tier AI generation quota blocks excessive uncached batch abuse
    await getOrCreateShopSettings(REVIEW_SHOP_B);
    const createdIds: string[] = [];
    for (let i = 0; i < 26; i++) {
      const m = await db.productMediaAltItem.create({
        data: {
          shop: REVIEW_SHOP_B,
          shopifyProductId: `gid://shopify/Product/${i}`,
          productTitle: `Test Item ${i}`,
          shopifyMediaId: `gid://shopify/MediaImage/cap-${i}`,
          imageUrl: `https://cdn.shopify.com/cap-${i}.jpg`,
          contentSignatureHash: `h-${i}`,
        },
      });
      createdIds.push(m.id);
    }
    await generateAltTextBatchWithAi({ shop: REVIEW_SHOP_B, mediaItemIds: createdIds.slice(0, 20) });
    await expect(
      generateAltTextBatchWithAi({ shop: REVIEW_SHOP_B, mediaItemIds: createdIds.slice(20, 26) }),
    ).rejects.toThrow(BillingQuotaError);
  });
});

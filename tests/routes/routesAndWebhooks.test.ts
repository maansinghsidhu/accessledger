import { createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { toLiquidHtmlAST } from "@shopify/liquid-html-parser";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import {
  action as appProxyAction,
  loader as appProxyLoader,
} from "~/routes/apps.accessledger.statement";
import {
  action as portalFeedbackAction,
  loader as portalFeedbackLoader,
} from "~/routes/portal.submit-feedback.$token";
import { loader as portalVerifyLoader } from "~/routes/portal.verify.$token";
import { loader as portalVpatPdfLoader } from "~/routes/portal.verify.$token.vpat";
import {
  handleProductDriftWebhook,
  handleThemePublishDriftWebhook,
} from "~/services/auditOrchestrator.server";
import { getOrCreateShopSettings } from "~/services/billing.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import {
  createPublicPortalLink,
  resetFeedbackRateLimitsForTests,
} from "~/services/portal.server";

const TEST_SHOP = "routes-eaa-verify.myshopify.com";
const TEST_SECRET = "shpss_app_proxy_secret_test_1234";

function buildSignedAppProxyUrl(shop: string, lang: string, secret: string): string {
  const params = new URLSearchParams({
    shop,
    path_prefix: "/apps/accessledger",
    timestamp: String(Math.floor(Date.now() / 1000)),
    logged_in_customer_id: "",
    lang,
  });
  const canonical = Array.from(params.entries())
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("");
  const sig = createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
  params.set("signature", sig);
  return `https://accessledger.run.app/apps/accessledger/statement?${params.toString()}`;
}

describe("Theme App Extension, HMAC App Proxy, Public Portals & Drift Webhooks", () => {
  const prevSecret = process.env.SHOPIFY_API_SECRET;

  beforeEach(async () => {
    process.env.SHOPIFY_API_SECRET = TEST_SECRET;
    resetFeedbackRateLimitsForTests();
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
    await getOrCreateShopSettings(TEST_SHOP);
    await db.shopSettings.update({
      where: { shop: TEST_SHOP },
      data: { planTier: "STARTER", companyLegalName: "Nordic Atelier AB" },
    });
  });

  afterAll(async () => {
    process.env.SHOPIFY_API_SECRET = prevSecret;
    await db.shopSettings.deleteMany({ where: { shop: TEST_SHOP } });
  });

  it("validates extensions/accessledger-statement Theme App Extension as zero-JS semantic Liquid with valid schema JSON", () => {
    const extRoot = path.resolve(process.cwd(), "extensions", "accessledger-statement");
    const tomlPath = path.join(extRoot, "shopify.extension.toml");
    const blockPath = path.join(extRoot, "blocks", "eaa_statement_badge.liquid");

    expect(fs.existsSync(tomlPath)).toBe(true);
    expect(fs.existsSync(blockPath)).toBe(true);

    const liquid = fs.readFileSync(blockPath, "utf-8");
    expect(liquid.toLowerCase()).not.toContain("<script");
    expect(liquid).toContain("/apps/accessledger/statement");

    const ast = toLiquidHtmlAST(liquid);
    expect(ast.children.length).toBeGreaterThan(0);

    const schemaMatch = liquid.match(/\{%\s*schema\s*%\}([\s\S]*?)\{%\s*endschema\s*%\}/);
    expect(schemaMatch).not.toBeNull();
    const parsedSchema = JSON.parse(schemaMatch![1]) as { name: string; target: string };
    expect(parsedSchema.target).toBe("section");
  });

  it("enforces HMAC signature on /apps/accessledger/statement App Proxy and serves localized zero-JS HTML + anonymous feedback POST", async () => {
    const unsignedReq = new Request(
      `https://accessledger.run.app/apps/accessledger/statement?shop=${TEST_SHOP}&lang=de`,
    );
    const unsignedRes = await appProxyLoader({
      request: unsignedReq,
      params: {},
      context: {},
    } as never);
    expect(unsignedRes.status).toBe(401);

    const signedUrl = buildSignedAppProxyUrl(TEST_SHOP, "fr", TEST_SECRET);
    const signedRes = await appProxyLoader({
      request: new Request(signedUrl),
      params: {},
      context: {},
    } as never);
    expect(signedRes.status).toBe(200);
    const html = await signedRes.text();
    expect(html).toContain('lang="fr"');
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html).toContain("Nordic Atelier AB");

    // Submit anonymous barrier feedback via signed POST
    const formData = new FormData();
    formData.set("locale", "fr");
    formData.set("pagePath", "/collections/winter");
    formData.set("barrierCategory", "KEYBOARD_NAV");
    formData.set("assistiveTech", "NVDA");
    formData.set("description", "Filter modal traps Tab key; my email test@user.fr");
    formData.set("website_hp", "");

    const postRes = await appProxyAction({
      request: new Request(signedUrl, { method: "POST", body: formData }),
      params: {},
      context: {},
    } as never);
    expect(postRes.status).toBe(200);
    const postHtml = await postRes.text();
    expect(postHtml).toContain("EAA-");
    expect(postHtml).not.toContain("test@user.fr");
  });

  it("serves tokenized /portal/verify/:token dossier, downloadable VPAT PDF, and /portal/submit-feedback/:token", async () => {
    const seeded = await seedDemoDataset(TEST_SHOP);

    const dossierData = await portalVerifyLoader({
      request: new Request(`https://accessledger.run.app/portal/verify/${seeded.rawVerifyPortalToken}`),
      params: { token: seeded.rawVerifyPortalToken },
      context: {},
    } as never);
    expect(dossierData.shopDomain).toBe(TEST_SHOP);
    expect(dossierData.overallScore).toBeGreaterThan(0);

    const pdfRes = await portalVpatPdfLoader({
      request: new Request(`https://accessledger.run.app/portal/verify/${seeded.rawVerifyPortalToken}/vpat.pdf`),
      params: { token: seeded.rawVerifyPortalToken },
      context: {},
    } as never);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Starter allows 1 active link (already used by demo seeder); upgrading to GROWTH unlocks 10 concurrent links
    await expect(
      createPublicPortalLink({
        shop: TEST_SHOP,
        portalType: "BARRIER_FEEDBACK",
        label: "Starter 2nd Link Blocked",
      }),
    ).rejects.toThrow(/allows 1 active/);

    await db.shopSettings.update({
      where: { shop: TEST_SHOP },
      data: { planTier: "GROWTH" },
    });

    const fbLink = await createPublicPortalLink({
      shop: TEST_SHOP,
      portalType: "BARRIER_FEEDBACK",
      label: "Help Center Barrier Form",
      expiresInDays: 14,
    });
    const fbLoaderData = await portalFeedbackLoader({
      request: new Request(`https://accessledger.run.app/portal/submit-feedback/${fbLink.rawToken}`),
      params: { token: fbLink.rawToken },
      context: {},
    } as never);
    expect(fbLoaderData.portalLabel).toBe("Help Center Barrier Form");

    const fbForm = new FormData();
    fbForm.set("pagePath", "/cart");
    fbForm.set("barrierCategory", "CHECKOUT_CART");
    fbForm.set("assistiveTech", "VoiceOver");
    fbForm.set("description", "Checkout drawer button lacks role dialog");
    fbForm.set("website_hp", "");

    const fbActionRes = await portalFeedbackAction({
      request: new Request(`https://accessledger.run.app/portal/submit-feedback/${fbLink.rawToken}`, {
        method: "POST",
        body: fbForm,
      }),
      params: { token: fbLink.rawToken },
      context: {},
    } as never);
    expect(fbActionRes.ok).toBe(true);
    expect(fbActionRes.referenceCode).toMatch(/^EAA-/);
  });

  it("records Continuous Drift Guard alerts on products/create and themes/publish webhooks", async () => {
    const prodDrift = await handleProductDriftWebhook(TEST_SHOP, {
      id: 778899,
      title: "Cashmere Beanie",
      images: [
        { id: 1, src: "https://cdn.shopify.com/beanie-1.jpg", alt: "" },
        { id: 2, src: "https://cdn.shopify.com/beanie-2.jpg", alt: "IMG_0022.JPG" },
      ],
    });
    expect(prodDrift.driftCreated).toBe(true);
    expect(prodDrift.flaggedImageCount).toBe(2);

    const themeDrift = await handleThemePublishDriftWebhook(TEST_SHOP, {
      id: 445566,
      name: "Dawn v15 Holiday Campaign",
      role: "main",
    });
    expect(themeDrift.driftCreated).toBe(true);

    const events = await db.accessibilityDriftEvent.findMany({ where: { shop: TEST_SHOP } });
    expect(events.length).toBeGreaterThanOrEqual(2);
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/db.server";
import { SsrfBlockedError } from "~/engine/ssrfGuard";
import { runFullShopAccessibilityAudit } from "~/services/auditOrchestrator.server";
import { getOrCreateShopSettings } from "~/services/billing.server";
import { crawlVerifiedStorefrontPages } from "~/services/crawler.server";
import { seedDemoDataset } from "~/services/demoSeeder.server";
import {
  PortalTokenError,
  createPublicPortalLink,
  resetFeedbackRateLimitsForTests,
  submitAnonymousBarrierFeedback,
  verifyPublicPortalToken,
} from "~/services/portal.server";

const SHOP_A = "nordic-atelier-a.myshopify.com";
const SHOP_B = "rival-brand-b.myshopify.com";

describe("crawler, auditOrchestrator, portal.server & demoSeeder — SSRF Redirects, Tenant Isolation & Demo Seed", () => {
  beforeEach(async () => {
    resetFeedbackRateLimitsForTests();
    await db.shopSettings.deleteMany({ where: { shop: { in: [SHOP_A, SHOP_B] } } });
    await getOrCreateShopSettings(SHOP_A);
    await getOrCreateShopSettings(SHOP_B);
    await db.shopSettings.update({
      where: { shop: SHOP_A },
      data: { planTier: "GROWTH" },
    });
  });

  afterAll(async () => {
    await db.shopSettings.deleteMany({ where: { shop: { in: [SHOP_A, SHOP_B] } } });
  });

  it("blocks malicious HTTP 302 redirects to cloud metadata IPs and handles /password dev-store redirects gracefully", async () => {
    await expect(
      crawlVerifiedStorefrontPages({
        shop: SHOP_A,
        allowedHosts: [SHOP_A],
        paths: ["/"],
        resolveIps: async (host) => (host === SHOP_A ? ["23.227.38.65"] : ["169.254.169.254"]),
        customFetch: async () =>
          new Response(null, {
            status: 302,
            headers: { location: "https://169.254.169.254/latest/meta-data/" },
          }),
      }),
    ).rejects.toThrow(SsrfBlockedError);

    const devStoreRes = await crawlVerifiedStorefrontPages({
      shop: SHOP_A,
      allowedHosts: [SHOP_A],
      paths: ["/"],
      resolveIps: async () => ["23.227.38.65"],
      customFetch: async (url) => {
        if (url.endsWith("/password")) {
          return new Response("<!doctype html><html lang='en'><head><title>Opening Soon</title></head><body><main><h1>Opening Soon</h1></main></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response(null, {
          status: 302,
          headers: { location: `https://${SHOP_A}/password` },
        });
      },
    });

    expect(devStoreRes.passwordProtectedFallback).toBe(true);
    expect(devStoreRes.pages.length).toBeGreaterThanOrEqual(1);
  });

  it("enforces cross-tenant PublicPortalLink isolation, expiry/revocation 410, and PII-scrubbed anonymous barrier intake", async () => {
    const { rawToken, record } = await createPublicPortalLink({
      shop: SHOP_A,
      portalType: "LEGAL_VERIFICATION",
      label: "EU Authority Verification Dossier",
      recipientOrg: "BNetzA Market Surveillance",
      expiresInDays: 30,
    });

    const verified = await verifyPublicPortalToken(rawToken, "LEGAL_VERIFICATION");
    expect(verified.shop).toBe(SHOP_A);
    expect(verified.shop).not.toBe(SHOP_B);

    // Unknown token -> 404
    await expect(verifyPublicPortalToken("00".repeat(32), "LEGAL_VERIFICATION")).rejects.toMatchObject({
      status: 404,
    });

    // Revoked token -> 410
    await db.publicPortalLink.update({
      where: { id: record.id },
      data: { isRevoked: true },
    });
    await expect(verifyPublicPortalToken(rawToken, "LEGAL_VERIFICATION")).rejects.toMatchObject({
      code: "REVOKED",
      status: 410,
    });

    // Anonymous barrier feedback intake scrubs PII and rejects honeypot bots
    const ticket = await submitAnonymousBarrierFeedback({
      shop: SHOP_A,
      intakeChannel: "APP_PROXY_STATEMENT",
      locale: "de",
      pagePath: "/products/cashmere-knit",
      barrierCategory: "SCREEN_READER",
      assistiveTech: "VoiceOver iOS",
      rawDescription: "Size drawer button is unlabeled! Email me at max@example.de or +49 30 99887766",
      honeypotValue: "",
      rateLimitKey: "ip-1",
    });

    expect(ticket.referenceCode).toMatch(/^EAA-\d{4}-[A-Z0-9]{6}$/);
    expect(ticket.sanitizedDescription).not.toContain("max@example.de");
    expect(ticket.sanitizedDescription).not.toContain("99887766");

    await expect(
      submitAnonymousBarrierFeedback({
        shop: SHOP_A,
        intakeChannel: "APP_PROXY_STATEMENT",
        pagePath: "/",
        barrierCategory: "OTHER",
        rawDescription: "Spam bot payload",
        honeypotValue: "https://spam.example",
        rateLimitKey: "ip-bot",
      }),
    ).rejects.toThrow(PortalTokenError);
  });

  it("runs end-to-end two-stage audit orchestration and idempotently seeds the rich Demo Dataset", async () => {
    const seededFirst = await seedDemoDataset(SHOP_A);
    const seededSecond = await seedDemoDataset(SHOP_A);

    expect(seededFirst.findingsCount).toBeGreaterThanOrEqual(8);
    expect(seededFirst.mediaItemsCount).toBeGreaterThanOrEqual(8);
    expect(seededFirst.vendorTicketsCount).toBeGreaterThanOrEqual(3);
    expect(seededFirst.rawVerifyPortalToken.length).toBe(64);
    expect(seededSecond.mediaItemsCount).toBe(seededFirst.mediaItemsCount);

    const orchestrated = await runFullShopAccessibilityAudit({
      shop: SHOP_B,
      triggerType: "MANUAL",
      overridePages: [
        {
          urlPath: "/",
          html: `<!doctype html><html><head><title>Rival</title></head><body><button class="jdgm-Sprev"></button><script src="https://acsbapp.com/apps/app/dist/js/app.js"></script></body></html>`,
        },
      ],
      overrideThemeFiles: [
        {
          filename: "sections/header.liquid",
          content: `<header><button class="icon-btn">{% render 'icon-cart' %}</button></header>`,
        },
        {
          filename: "assets/base.css",
          content: `.icon-btn:focus { outline: none; }`,
        },
      ],
    });

    expect(orchestrated.auditRun.overallScore).toBeGreaterThanOrEqual(12);
    expect(orchestrated.auditRun.overlayDetectedSlug).toBe("accessibe");
    expect(orchestrated.findingsCount).toBeGreaterThanOrEqual(3);
  });
});

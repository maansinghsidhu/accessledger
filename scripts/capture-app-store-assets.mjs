#!/usr/bin/env node
/**
 * Starts the built AccessLedger production server, authenticates via a real HS256
 * Shopify session token against PrismaSessionStorage, clicks "Load Demo Dataset"
 * live in Playwright Chrome, verifies zero uncaught browser errors across all views,
 * and captures 5 crisp 1600x900 Shopify App Store screenshots + a 1200x1200 app icon.
 */
import { spawn } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";

const PORT = 3489;
const SHOP = "nordic-atelier-demo.myshopify.com";
const API_KEY = "al_screenshot_client_key_2026";
const API_SECRET = "shpss_screenshot_secret_key_2026_verify";
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ASSETS_DIR = path.resolve(process.cwd(), "docs", "assets");

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function mintShopifySessionJwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: `https://${SHOP}/admin`,
    dest: `https://${SHOP}`,
    aud: API_KEY,
    sub: "99887766",
    exp: now + 3600,
    nbf: now - 60,
    iat: now - 10,
    jti: randomUUID(),
    sid: "al_demo_sid_01",
  };
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(payload),
  )}`;
  const sig = createHmac("sha256", API_SECRET)
    .update(unsigned)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${unsigned}.${sig}`;
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/healthz`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${url}/healthz`);
}

function resolveChromeExecutable() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });

// 1. Seed offline Shopify Session & Scale entitlement in SQLite via PrismaClient (uses prisma/dev.sqlite)
const prisma = new PrismaClient();

await prisma.session.upsert({
  where: { id: `offline_${SHOP}` },
  create: {
    id: `offline_${SHOP}`,
    shop: SHOP,
    state: "verified",
    isOnline: false,
    scope: "read_products,write_products,read_themes,read_content",
    expires: new Date(Date.now() + 7 * 86400_000),
    accessToken: "shpat_local_e2e_offline_token",
  },
  update: {
    scope: "read_products,write_products,read_themes,read_content",
    expires: new Date(Date.now() + 7 * 86400_000),
    accessToken: "shpat_local_e2e_offline_token",
  },
});

await prisma.shopSettings.upsert({
  where: { shop: SHOP },
  create: {
    shop: SHOP,
    planTier: "SCALE",
    companyLegalName: "Nordic Atelier Copenhagen ApS",
  },
  update: {
    planTier: "SCALE",
  },
});

// 2. Boot built React Router production server
const server = spawn(
  process.execPath,
  ["./node_modules/@react-router/serve/dist/cli.js", "./build/server/index.js"],
  {
    stdio: "pipe",
    env: {
      ...process.env,
      NODE_ENV: "development",
      PORT: String(PORT),
      SHOPIFY_API_KEY: API_KEY,
      SHOPIFY_API_SECRET: API_SECRET,
      SHOPIFY_APP_URL: "https://accessledger-663985572040.us-central1.run.app",
      SCOPES: "read_products,write_products,read_themes,read_content",
      DATABASE_URL: "file:./dev.sqlite",
    },
  },
);

try {
  await waitForServer(BASE_URL);
  const idToken = mintShopifySessionJwt();
  const hostParam = Buffer.from("admin.shopify.com/store/nordic-atelier-demo").toString("base64");
  const authQuery = `embedded=1&shop=${encodeURIComponent(SHOP)}&host=${encodeURIComponent(
    hostParam,
  )}&id_token=${encodeURIComponent(idToken)}`;

  const executablePath = resolveChromeExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 900 },
      deviceScaleFactor: 1,
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      extraHTTPHeaders: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    await context.route("**/shopifycloud/app-bridge.js*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "window.shopify = { config: { shop: 'nordic-atelier-demo.myshopify.com' } };",
      }),
    );

    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Open Command Center and click "Load Demo Dataset" live in the browser!
    const initResp = await page.goto(`${BASE_URL}/app?${authQuery}`, { waitUntil: "networkidle" });
    console.log("[assets] Initial /app status:", initResp?.status(), "url:", page.url());
    const initBody = await page.textContent("body");
    if (!initBody?.includes("Accessibility Studio Command Center")) {
      throw new Error(`Unexpected /app body (status ${initResp?.status()}): ${(initBody ?? "").slice(0, 400)}`);
    }
    await page.locator("button:has-text('Load Demo Dataset'):visible").first().click();
    await page.waitForSelector("text=Demo dataset loaded", { timeout: 15000 });
    // Reload cleanly without the transient flash banner so Screenshot 1 is pristine
    await page.goto(`${BASE_URL}/app?${authQuery}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(450);
    await page.screenshot({
      path: path.join(ASSETS_DIR, "accessledger-1-command-center.png"),
      fullPage: false,
    });
    console.log("[assets] Captured 1600x900 -> docs/assets/accessledger-1-command-center.png");

    // Issue a known verification portal token for Screenshot 5
    const rawPortalToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawPortalToken).digest("hex");
    await prisma.publicPortalLink.create({
      data: {
        shop: SHOP,
        portalType: "LEGAL_VERIFICATION",
        tokenHash,
        label: "EU Market Surveillance & Legal Counsel Conformance Dossier",
        recipientOrg: "EU EAA Market Surveillance Authority",
        expiresAt: new Date(Date.now() + 90 * 86400_000),
      },
    });

    const remainingTargets = [
      {
        url: `${BASE_URL}/app/audit?${authQuery}`,
        file: "accessledger-2-dom-liquid-contrast-studio.png",
        mustContain: "Interactive WCAG 1.4.3",
      },
      {
        url: `${BASE_URL}/app/blame?${authQuery}`,
        file: "accessledger-3-app-blame-overlay-detector.png",
        mustContain: "Ironic Broken Overlay Detector",
      },
      {
        url: `${BASE_URL}/app/alt-studio?${authQuery}`,
        file: "accessledger-4-ai-alt-studio-patch-lab.png",
        mustContain: "Heavyweight Merino Rollneck",
      },
      {
        url: `${BASE_URL}/portal/verify/${rawPortalToken}`,
        file: "accessledger-5-eaa-24lang-legal-dossier.png",
        mustContain: "Nordic Atelier Copenhagen ApS",
      },
    ];

    for (const t of remainingTargets) {
      await page.goto(t.url, { waitUntil: "networkidle" });
      await page.waitForTimeout(450);
      const text = await page.textContent("body");
      if (!text || !text.includes(t.mustContain)) {
        throw new Error(
          `E2E assertion failed on ${t.file}: expected "${t.mustContain}", got "${(
            text ?? ""
          ).slice(0, 240)}"`,
        );
      }
      await page.screenshot({
        path: path.join(ASSETS_DIR, t.file),
        fullPage: false,
      });
      console.log(`[assets] Captured 1600x900 -> docs/assets/${t.file}`);
    }

    // Also verify Liquid Patch Lab, EAA Portal, Vault, Settings, and public Legal pages render with 0 errors
    for (const checkUrl of [
      `${BASE_URL}/app/patches?${authQuery}`,
      `${BASE_URL}/app/eaa-portal?${authQuery}`,
      `${BASE_URL}/app/vault?${authQuery}`,
      `${BASE_URL}/app/settings?${authQuery}`,
      `${BASE_URL}/privacy`,
      `${BASE_URL}/terms`,
      `${BASE_URL}/support`,
    ]) {
      const resp = await page.goto(checkUrl, { waitUntil: "networkidle" });
      if (!resp || resp.status() >= 400) {
        throw new Error(`Route check failed (${resp?.status()}): ${checkUrl}`);
      }
    }

    if (pageErrors.length > 0) {
      throw new Error(`Uncaught browser pageerror(s): ${pageErrors.join("; ")}`);
    }

    // 3. Render crisp 1200x1200 Shopify App Store Icon
    const iconPage = await browser.newPage({
      viewport: { width: 1200, height: 1200 },
      deviceScaleFactor: 1,
    });
    const iconSvgHtml = `<!doctype html>
<html>
<body style="margin:0;padding:0;width:1200px;height:1200px;overflow:hidden;background:#061826;">
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#051320"/>
      <stop offset="52%" stop-color="#0a2844"/>
      <stop offset="100%" stop-color="#045d44"/>
    </linearGradient>
    <linearGradient id="shield" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="1200" fill="url(#bg)"/>
  <circle cx="600" cy="600" r="465" fill="none" stroke="url(#ring)" stroke-width="16" stroke-opacity="0.32"/>
  <circle cx="600" cy="600" r="405" fill="#071d30" fill-opacity="0.72" stroke="#1e3a5f" stroke-width="6"/>
  <path d="M600 225 L865 330 L865 585 C865 775 745 910 600 975 C455 910 335 775 335 585 L335 330 Z"
        fill="#082438" stroke="url(#shield)" stroke-width="28" stroke-linejoin="round"/>
  <path d="M475 495 L395 575 L475 655" fill="none" stroke="#38bdf8" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M725 495 L805 575 L725 655" fill="none" stroke="#38bdf8" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M505 585 L575 658 L705 505" fill="none" stroke="#34d399" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
</body>
</html>`;

    await iconPage.setContent(iconSvgHtml);
    await iconPage.screenshot({
      path: path.join(ASSETS_DIR, "accessledger-icon-1200x1200.png"),
      fullPage: false,
    });
    console.log("[assets] Captured 1200x1200 -> docs/assets/accessledger-icon-1200x1200.png");
  } finally {
    await browser.close();
  }
} finally {
  // Clean temporary screenshot tenant rows so dev.sqlite stays spotless
  await prisma.session.deleteMany({ where: { shop: SHOP } }).catch(() => {});
  await prisma.shopSettings.deleteMany({ where: { shop: SHOP } }).catch(() => {});
  await prisma.$disconnect().catch(() => {});
  server.kill();
}

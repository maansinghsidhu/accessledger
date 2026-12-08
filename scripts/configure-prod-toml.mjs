#!/usr/bin/env node
/**
 * Usage:
 *   node scripts/configure-prod-toml.mjs --url https://accessledger-xxxx.us-central1.run.app [--client-id <SHOPIFY_API_KEY>]
 *
 * Updates shopify.app.toml with production HTTPS origin, redirect URLs, and App Proxy URL before `shopify app deploy`.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let appUrl = process.env.SHOPIFY_APP_URL || "";
let clientId = process.env.SHOPIFY_API_KEY || "";

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--url" && args[i + 1]) {
    appUrl = args[++i];
  } else if (args[i] === "--client-id" && args[i + 1]) {
    clientId = args[++i];
  }
}

if (!appUrl) {
  console.error(
    "Usage: node scripts/configure-prod-toml.mjs --url https://your-domain.com [--client-id <client_id>]",
  );
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(appUrl.trim());
} catch {
  console.error(`Error: --url is not a valid URL (got "${appUrl}").`);
  process.exit(1);
}

if (
  parsed.protocol !== "https:" ||
  parsed.hostname === "example.com" ||
  parsed.hostname === "localhost"
) {
  console.error(
    "Error: --url must be a valid public HTTPS URL (not example.com or localhost).",
  );
  process.exit(1);
}

const origin = parsed.origin;
const tomlPath = path.resolve(process.cwd(), "shopify.app.toml");
let toml = fs.readFileSync(tomlPath, "utf-8");

toml = toml.replace(
  /application_url\s*=\s*"[^"]*"/,
  `application_url = "${origin}"`,
);
toml = toml.replace(
  /api_version\s*=\s*"[^"]*"/,
  `api_version = "2026-10"`,
);
toml = toml.replace(
  /redirect_urls\s*=\s*\[[\s\S]*?\]/,
  `redirect_urls = [\n  "${origin}/auth/callback",\n  "${origin}/auth/shopify/callback",\n  "${origin}/api/auth/callback"\n]`,
);
toml = toml.replace(
  /(\[app_proxy\][\s\S]*?url\s*=\s*)"[^"]*"/,
  `$1"${origin}/apps/accessledger"`,
);

if (clientId.trim()) {
  if (/^client_id\s*=/m.test(toml)) {
    toml = toml.replace(
      /^client_id\s*=\s*"[^"]*"/m,
      `client_id = "${clientId.trim()}"`,
    );
  } else {
    toml = toml.replace(
      /^(name\s*=\s*"[^"]*")/m,
      `client_id = "${clientId.trim()}"\n$1`,
    );
  }
}

fs.writeFileSync(tomlPath, toml, "utf-8");
console.log(`Updated shopify.app.toml -> ${origin}`);

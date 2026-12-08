#!/usr/bin/env node
/**
 * Downloads authentic Shopify/dawn Online Store 2.0 Liquid, CSS, and JSON templates
 * directly from https://github.com/Shopify/dawn into vendor/shopify-dawn/ so
 * AccessLedger's @shopify/liquid-html-parser AST engine, tests, and demo benchmarks
 * run against genuine Shopify Dawn theme code.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DAWN_RAW_BASE = "https://raw.githubusercontent.com/Shopify/dawn/main";

const DAWN_FILES = [
  "layout/theme.liquid",
  "sections/header.liquid",
  "sections/main-product.liquid",
  "sections/cart-drawer.liquid",
  "sections/slideshow.liquid",
  "snippets/card-product.liquid",
  "snippets/cart-drawer.liquid",
  "assets/base.css",
  "config/settings_data.json",
];

const vendorRoot = path.resolve(process.cwd(), "vendor", "shopify-dawn");
fs.mkdirSync(vendorRoot, { recursive: true });

const manifest = {
  sourceRepo: "https://github.com/Shopify/dawn",
  branch: "main",
  fetchedAt: new Date().toISOString(),
  files: [],
};

for (const relPath of DAWN_FILES) {
  const url = `${DAWN_RAW_BASE}/${relPath}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "AccessLedger-Dawn-Fixture-Sync/1.0" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  const content = await res.text();
  const destPath = path.join(vendorRoot, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, content, "utf-8");

  const sha256 = createHash("sha256").update(content).digest("hex");
  manifest.files.push({
    path: relPath,
    bytes: Buffer.byteLength(content, "utf-8"),
    sha256,
  });
  console.log(`[dawn:sync] Fetched ${relPath} (${content.length} chars)`);
}

fs.writeFileSync(
  path.join(vendorRoot, "manifest.json"),
  JSON.stringify(manifest, null, 2),
  "utf-8",
);
console.log(`[dawn:sync] Synced ${manifest.files.length} Shopify/dawn files into vendor/shopify-dawn/`);

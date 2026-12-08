# AccessLedger — Zero-Overlay WCAG 2.2 AA, EU Accessibility Act (EN 301 549) & 3rd-Party App Blame Studio

**AccessLedger** is a zero-overlay, code-level accessibility auditing, 3rd-party app blame attribution, Vertex AI Gemini Vision alt-text & Liquid patch remediation, 24-language EU Accessibility Act (`Directive (EU) 2019/882`) Theme App Extension, and SHA-256 VPAT 2.5 litigation defense suite for Shopify Online Store 2.0 brands.

---

## Core Production Capabilities

1. **Two-Stage Real AST & `axe-core` WCAG 2.2 AA / EN 301 549 Audit Engine (`35+` Rules):**
   - **Stage 1 (`domAuditEngine.ts`):** SSRF-hardened storefront crawler + Deque **`axe-core`** inside isolated **`jsdom`** + controlled theme `assets/*.css` inlining + **`colord`** W3C contrast solver (auto-computing nearest AA `≥4.5:1` and AAA `≥7.0:1` hex replacements), WCAG 2.2 `24×24px` target-size checks (`2.5.8`), focus-ring suppression checks (`2.4.7`), viewport zoom locks (`1.4.4`), autoplay media (`1.4.2`), and checkout-adjacent cart-drawer dialog checks (`4.1.2`).
   - **Stage 2 (`liquidAstEngine.ts`):** Official **`@shopify/liquid-html-parser`** Online Store 2.0 AST traversal with exact `line:column` coordinates across `.liquid` templates and `config/settings_data.json` App Embed extraction, benchmarked against genuine **`Shopify/dawn`** reference templates (`vendor/shopify-dawn/`).
2. **3rd-Party App Blame Attribution & Broken Overlay Detector (`appBlameEngine.ts`):**
   - Separates **Native OS 2.0 Theme Issues** from **3rd-Party Injected App Issues** across 22+ major Shopify app ecosystems (`Judge.me`, `Klaviyo`, `Yotpo`, `Loox`, `Okendo`, `Gorgias`, `Tidio`, `Intercom`, `Recharge`, `Rebuy`, `UpCart`, etc.).
   - Flags runtime JavaScript "accessibility overlay" toolbars (`accessiBe`, `UserWay`, `EqualWeb`, `AudioEye`) as high-risk litigation multipliers and generates **1-Click Ready-to-Send Vendor Escalation Tickets** (Markdown, `mailto:`, CSV).
3. **Vertex AI Gemini Alt-Text Studio & Split-Diff Liquid Patch Lab:**
   - Server-only **`@google/genai`** via Google Cloud Run IAM Application Default Credentials (`GOOGLE_GENAI_USE_VERTEXAI=true`, zero client API keys, SHA-256 `AiCacheEntry` deduplication, 10 req/min rate limit, deterministic offline fallback).
   - Syncs WCAG 1.1.1 product media alt text via Shopify Admin GraphQL (`fileUpdate`) with pre-mutation **`MediaAltSnapshot`** records for **1-Click Rollback**.
   - Generates standard unified `.diff` patches (`jsdiff`), side-by-side colorized HTML diffs (`diff2html`), `.zip` patched-snippet bundles (`fflate`), and GitHub PR JSON payloads—requiring **zero `write_themes`** permissions.
4. **All 4 Built-In Conversion Locks & Zero-JS 24-Language EAA Portal:**
   - Native Shopify Billing (`Free $0`, `Starter $29/mo`, `Growth $79/mo`, `Scale $179/mo`, 14-day free trial, auto `isTest: true` on Partner dev stores).
   - Zero-JavaScript (`0 KB` JS) Theme App Extension (`extensions/accessledger-statement/`) + HMAC-verified App Proxy (`/apps/accessledger/statement`) rendering all **24 official EU languages** and a **Zero-PII Anonymous Consumer Barrier Feedback Form** (with server-side regex PII redaction).
   - SHA-256 hashed zero-login Legal & EU Market Surveillance Verification Dossiers (`/portal/verify/:token`) with embedded QR codes and deterministic **`pdf-lib`** VPAT 2.5 / EN 301 549 PDFs.
   - Continuous Webhook Drift Guard (`themes/publish`, `products/create`, `products/update`).

---

## Security & Zero-PII Guarantees

- **Minimal OAuth Scopes:** `read_products,write_products,read_themes,read_content,write_app_proxy` (**zero** `read_orders`, **zero** `read_customers`, **zero** `write_themes`).
- **SSRF & DNS-Rebinding Defense:** Allowlists only `<shop>.myshopify.com` and verified Shopify GraphQL shop domains over HTTPS port `443`, blocks all loopback/RFC1918/link-local (`169.254.0.0/16`)/CGNAT/IPv6-private/IPv4-mapped-IPv6 ranges on initial connect and every manual redirect hop, pins socket DNS lookup IPs, and disables external fetching inside `JSDOM`.
- **Constant-Time HMAC Verification:** All GDPR/operational webhooks and App Proxy requests verify `crypto.timingSafeEqual` SHA-256 signatures.

---

## Local Development & Verification

```bash
npm install
npm run dawn:sync        # Sync genuine Shopify/dawn OS 2.0 fixtures into vendor/shopify-dawn/
npm run setup            # Generate Prisma Client & initialize local SQLite database
npm run db:validate:pg   # Validate production Cloud SQL PostgreSQL 16 schema
npm test                 # Run full Vitest unit, security, service & route suite
npm run typecheck        # TypeScript strict check
npm run build            # Build production client & SSR bundles
```

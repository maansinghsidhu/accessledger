# AccessLedger — Shopify App Store Submission & Live Production Kit

**Live Production Status:** Active on Google Cloud Run (`us-central1`) + Cloud SQL PostgreSQL 16 (`packledger-db` / `accessledger`) + Google Cloud Vertex AI (`gemini-3.8-flash` via Cloud Run IAM ADC), zero storefront JavaScript overhead, zero Protected Customer Data (`read_orders` / `read_customers`), and zero `write_themes` risk.

---

## 1. Live Production Endpoints & Shopify App Identity

- **Shopify Partner Organization:** Northfield Software LTD (`252718228`)
- **App ID:** `457146007553`
- **Client ID (`SHOPIFY_API_KEY`):** `0d1cb3d290c33e502776d9e5c8a84c14`
- **Partner Dashboard App Overview:** https://dev.shopify.com/dashboard/252718228/apps/457146007553
- **Released Shopify App Version (`1.0.0`):** https://dev.shopify.com/dashboard/252718228/apps/457146007553/versions/1284413947905
- **GitHub Source Repository:** https://github.com/maansinghsidhu/accessledger
- **Application URL:** `https://accessledger-663985572040.us-central1.run.app`
- **App Proxy Subpath (`/apps/accessledger`):** `https://accessledger-663985572040.us-central1.run.app/apps/accessledger`
- **Health Check Endpoint (`/api/health` & internal `/healthz`):** `https://accessledger-663985572040.us-central1.run.app/api/health`
- **Privacy Policy URL:** `https://accessledger-663985572040.us-central1.run.app/privacy`
- **Terms of Service URL:** `https://accessledger-663985572040.us-central1.run.app/terms`
- **Support / FAQ URL:** `https://accessledger-663985572040.us-central1.run.app/support`
- **Support & Emergency Developer Email:** `maanindersinghsidhu@gmail.com`
- **Install Scopes (Zero Customer PII & Zero `write_themes`):** `read_products,write_products,read_themes,read_content,write_app_proxy` *(no Protected Customer Data review required — zero `read_orders`, zero `read_customers`, and zero `write_themes` scopes)*

---

## 2. Shopify App Store Visual Assets (`docs/assets/`)

All assets are verified against Shopify App Store pixel specifications and captured directly from the live rendered production UI:

| Slot | File | Dimensions | What It Showcases |
| :--- | :--- | :--- | :--- |
| **App Icon** | `docs/assets/accessledger-icon-1200x1200.png` | `1200x1200` PNG | High-contrast Midnight Slate & Emerald AccessLedger conformance seal mark |
| **Screenshot 1** | `docs/assets/accessledger-1-command-center.png` | `1600x900` PNG | Dual concentric WCAG 2.2 AA radial gauge (Live vs. Native Theme score), 4-axis POUR radar chart, Runtime JS Overlay Litigation Multiplier detector, and EAA Consumer Barrier SLA Inbox |
| **Screenshot 2** | `docs/assets/accessledger-2-dom-liquid-contrast-studio.png` | `1600x900` PNG | Two-stage Storefront DOM (`axe-core`) + Online Store 2.0 Liquid AST (`@shopify/liquid-html-parser`) findings workbench and interactive W3C `colord` Contrast Swatch Lab |
| **Screenshot 3** | `docs/assets/accessledger-3-app-blame-overlay-detector.png` | `1600x900` PNG | 3rd-Party App Blame Attribution bar chart (isolating Judge.me, accessiBe JS Overlay, Klaviyo, Gorgias score drag) + 1-click ready-to-send Vendor Engineering Escalation Ticket |
| **Screenshot 4** | `docs/assets/accessledger-4-ai-alt-studio-patch-lab.png` | `1600x900` PNG | Vertex AI Gemini Vision Alt-Text Media Studio distinguishing decorative ornaments (`alt=""`), filename/keyword-stuffed media, GraphQL sync, and 1-click snapshot rollback |
| **Screenshot 5** | `docs/assets/accessledger-5-eaa-24lang-legal-dossier.png` | `1600x900` PNG | Tokenized Public Verification Portal (`/portal/verify/:token`) for EU EAA Market Surveillance Authorities & ADA legal counsel with QR seal, SHA-256 fingerprint, and VPAT 2.5 PDF download |

---

## 3. Shopify App Store Listing Copy (Ready to Paste)

- **App Name (max 30 chars):** `AccessLedger: WCAG & EAA Audit` *(30 chars)*
- **App Card Subtitle / Tagline (max 62 chars):** `Fix WCAG 2.2 AA & EU EAA issues without storefront overlays.` *(60 chars)*
- **Primary Category:** `Store design` → `Site optimization` → `Accessibility` *(Secondary: `Store management` → `Operations` → `Compliance`)*
- **Search Keywords (max 5 tags in Partner Dashboard):**
  1. `WCAG accessibility`
  2. `European Accessibility Act`
  3. `ADA compliance`
  4. `alt text AI`
  5. `VPAT audit`

### App Introduction (max 100 chars)
`Audit theme & 3rd-party app WCAG 2.2 AA gaps, sync AI alt text, export Liquid diffs & EAA VPAT PDFs.` *(100 chars)*

### App Details / Full Description
Runtime JavaScript "accessibility overlay" widgets do not make a Shopify store compliant—over 20% of US ADA demand letters target stores running overlays, and EU **EN 301 549 / European Accessibility Act (`Directive (EU) 2019/882`)** enforcement requires genuine code-level conformance, an accurate public Accessibility Statement, and a documented consumer barrier feedback channel.

**AccessLedger** is a zero-overlay, code-level accessibility & litigation defense studio built natively for Online Store 2.0 merchants and Shopify Plus agencies:

- **Zero Storefront JS Bloat:** Adds `0 KB` of runtime JavaScript to your storefront. Our semantic HTML Theme App Extension renders pure server/Liquid markup for Core Web Vitals perfection.
- **Zero Customer PII & Zero Theme Overwrite Risk:** Never requests `read_orders`, `read_customers`, or `write_themes`. Theme fixes export as reviewable unified `.diff` patches, syntax-highlighted Liquid files, ZIP bundles, or GitHub PR payloads.

### Key Feature Highlights (App Store Bullets)
1. **Two-Stage DOM + Liquid AST Scanner:** Audit rendered storefront pages (`axe-core` + WCAG 2.2 AA target-size/focus/contrast math) alongside Online Store 2.0 `.liquid` templates (`@shopify/liquid-html-parser`) across 30+ WCAG 2.2 AA & EN 301 549 Chapter 9 rules.
2. **3rd-Party App Blame & Overlay Detector:** Separate **Native Theme Score** from **3rd-Party App Drag** (reviews, popups, chat bubbles, broken JS overlays) and generate ready-to-send Vendor Engineering Escalation Tickets with exact DOM evidence.
3. **AI Vision Alt-Text Studio with 1-Click Rollback:** Detect missing, filename-stuffed, or keyword-stuffed product media alt text; generate concise WCAG 1.1.1 descriptions (or mark decorative assets `alt=""`), sync via Admin GraphQL, and roll back anytime.
4. **24-Language EAA Statement Block & Anonymous Barrier Inbox:** Publish a zero-JS semantic HTML Accessibility Statement across all 24 official EU languages with a live SHA-256 conformance seal and PII-scrubbed consumer feedback SLA tracker (`/apps/accessledger/statement`).
5. **SHA-256 VPAT 2.5 PDFs & Verification Portals:** Export multi-page VPAT 2.5 / EN 301 549 Conformance PDFs, EAA Article 13 Audit Ledgers, and share zero-login tokenized verification dossiers (`/portal/verify/:token`) with legal counsel or EU authorities.

### Pricing Plans (Native Shopify Billing API — 14-Day Free Trial)
| Plan | Price | Monthly Audits & Pages | Monthly AI Alt-Text Syncs | Key Features |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | `$0/mo` | 3 audits (up to 5 pages) | 10 live sample writes | Full 2-stage WCAG 2.2 AA & App Blame audit, 1 sample `.diff` patch preview, 1-language EAA statement, watermarked VPAT preview, continuous regression drift alerts |
| **Starter** | `$29/mo` | 15 audits (up to 25 pages) | 250 synced AI alt writes | Full Liquid `.diff` ZIP export, unwatermarked VPAT 2.5 & EAA Article 13 PDFs, 5-language EAA Theme App Extension + SLA inbox, 1 public verification link |
| **Growth** | `$79/mo` | 60 audits (up to 100 pages) | 1,200 synced AI alt writes | All 24 official EU languages on EAA Statement & App Proxy, GitHub PR JSON patch export, Vendor Escalation Markdown/CSV packs, bulk Catalog Alt-Text CSV import/export, 10 verification links |
| **Scale** | `$179/mo` | Unlimited (up to 250 pages) | 5,000 synced AI alt writes | Unlimited verification portals for agencies & EU authorities, real-time outbound HTTPS/Slack drift webhooks on `themes/publish` & `products/update`, priority compliance support |

---

## 4. Scope, App Proxy & Webhook Justification (For Shopify App Review)

- **`read_products` & `write_products`:** Used strictly in **AI Alt-Text Studio** to audit product media `alt` attributes for WCAG 1.1.1 compliance, sync merchant-approved alt text via Admin GraphQL `fileUpdate`, and restore pre-sync alt-text snapshots in one click.
- **`read_themes`:** Used strictly in **Theme & Store Audit** and **Liquid Patch Lab** to read active Online Store 2.0 `.liquid` and `config/settings_data.json` files for static AST accessibility analysis (`@shopify/liquid-html-parser`) and generate non-destructive `.diff` patch bundles without modifying live merchant themes (`write_themes` is intentionally omitted).
- **`read_content`:** Used to discover public storefront pages/articles for WCAG 2.2 AA document structure and heading-hierarchy scanning.
- **`write_app_proxy`:** Required by Shopify API `2026-10` for apps declaring an `[app_proxy]` subpath (`/apps/accessledger`).
- **App Proxy (`/apps/accessledger` → `/apps/accessledger/statement`):** Powers the zero-JS **24-Language EAA Accessibility Statement & Anonymous Consumer Barrier Feedback Form** linked from the merchant's `accessledger-statement` Theme App Extension footer block. Every request is verified with timing-safe Shopify App Proxy HMAC-SHA256 + timestamp freshness validation, and submitted text passes through server-side PII redaction (`[REDACTED-EMAIL]`, `[REDACTED-PHONE]`, `[REDACTED-CARD]`) before storage.
- **Webhooks (`2026-10`):**
  - Mandatory GDPR compliance webhooks (`customers/data_request`, `customers/redact`, `shop/redact`) at `/webhooks/compliance` (zero shopper PII stored; `shop/redact` cascades deletion of all tenant audit records).
  - Continuous Drift Guard operational webhooks: `products/create` & `products/update` (`/webhooks/products`), `themes/publish` (`/webhooks/themes`), `app_subscriptions/update` (`/webhooks/app_subscriptions/update`), and `app/uninstalled` (`/webhooks/app/uninstalled`).

---

## 5. Reviewer Testing Instructions (Copy-Paste into App Review Submission Form)

1. **Install & Embedded Admin Check:** Install **AccessLedger** on any Shopify development store. Confirm the embedded Polaris UI loads cleanly inside Shopify Admin with App Bridge v4 navigation (`Command Center`, `Theme & Store Audit`, `3rd-Party App Blame`, `AI Alt-Text Studio`, `Liquid Patch Lab`, `EAA Statement & Portals`, `Defense Vault & Exports`, `Settings & Billing`).
2. **1-Click Demo Dataset (Zero Store Setup Needed):** Click **Load Demo Dataset** in the top-right header of **Command Center**. This immediately populates realistic Online Store 2.0 Dawn findings (31 DOM + Liquid AST issues), 4 isolated 3rd-party app blame profiles (including an ironic broken JS overlay alert), 8 product media alt-text items (decorative, filename-stuffed, keyword-stuffed, missing, compliant), 6 syntax-highlighted Liquid `.diff` patches, an anonymous German (`de`) EAA consumer barrier report, 2 drift alerts, and an active tokenized verification dossier.
3. **Theme Audit, Contrast Swatch Lab & App Blame:** Open **Theme & Store Audit** to filter findings by **Native Theme Code** vs. **3rd-Party App Widget** and test hex color pairs in the interactive **WCAG 2.2 Contrast Swatch Lab** (`4.5:1` / `3:1`). Open **3rd-Party App Blame** to inspect per-vendor score drag and copy or export a ready-to-send **Vendor Engineering Escalation Ticket**.
4. **Shopify Billing Test Charge (Auto-Enabled for Dev Stores):** Open **Settings & Billing** and select **Growth ($79/mo, 14-day free trial)** or **Scale ($179/mo)**. AccessLedger automatically detects `partnerDevelopment` stores via Admin GraphQL and passes `isTest: true` so no real charge occurs. Approve the test subscription and verify your active plan updates immediately (you can also test **Cancel Paid Subscription & Revert to Free** in-app).
5. **AI Alt-Text Studio & Liquid Patch Lab:** Open **AI Alt-Text Studio** to generate WCAG 1.1.1 alt text (or toggle `Purely decorative asset alt=""`), sync to Shopify product media, or import/export Catalog Alt-Text CSVs. Open **Liquid Patch Lab** to inspect side-by-side unified `.diff` and Shiki syntax-highlighted Liquid fixes, and download the **Patched Liquid + `.diff` Bundle (`.zip`)** or **GitHub PR Payload (`.json`)**.
6. **24-Language EAA Theme App Extension, Legal Portals & VPAT 2.5 PDFs:** Open **EAA Statement & Portals** to preview the zero-JS semantic HTML Accessibility Statement across all 24 EU languages, enable the **EAA Accessibility Statement & Seal** block in Shopify Theme Editor (`Footer`), and open the tokenized `/portal/verify/:token` **Public Conformance Dossier** and `/portal/submit-feedback/:token` **Anonymous Barrier Intake Form**. Finally, open **Defense Vault & Exports** to download the SHA-256 fingerprinted **VPAT 2.5 / EN 301 549 Conformance Report PDF** and **EAA Article 13 Audit Ledger PDF**.

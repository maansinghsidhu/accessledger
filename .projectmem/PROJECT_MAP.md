# Project Map - accessledger

Status: populated.

## Project purpose
AccessLedger is a zero-overlay, code-level WCAG 2.2 AA & EU Accessibility Act (EN 301 549) compliance workbench, 3rd-party Shopify app blame auditor, Vertex AI Gemini Vision alt-text & Liquid patch studio, 24-language zero-JS EAA Theme App Extension + App Proxy, and SHA-256 litigation defense suite for Shopify merchants.

## Stack
- Framework: `@shopify/shopify-app-react-router` v4 + React Router v7 + Polaris v13 + App Bridge v4
- Database: Prisma v6 (`prisma/schema.prisma` SQLite local dev / `prisma/schema.postgresql.prisma` Cloud SQL PostgreSQL 16 `packledger-db/accessledger` prod)
- Open-Source Engines: `dequelabs/axe-core` + `jsdom`, `@shopify/liquid-html-parser` + `Shopify/dawn` reference templates (`vendor/shopify-dawn/`), `omgovich/colord`, `kpdecker/jsdiff` + `rtfpessoa/diff2html` + `shikijs/shiki`, `101arrowz/fflate`, `soldair/node-qrcode`, `recharts`, `lucide-react`, `pdf-lib`
- AI: `@google/genai` via Google Cloud Run IAM ADC (`GOOGLE_GENAI_USE_VERTEXAI=true`, deterministic offline fallback)

## Structure
- `app/` — embedded Shopify Admin & public React Router application
  - `app/db.server.ts` — singleton PrismaClient
  - `app/shopify.server.ts` — Shopify OAuth, session storage, billing tiers ($29/$79/$179, 14-day trial), webhooks
  - `app/engine/` — pure TypeScript WCAG 2.2 AA / EN 301 549, Liquid AST, contrast, SSRF, 3rd-party blame, patch, EAA 24-language, and PDF/CSV exporter modules
  - `app/services/` — server-only billing, SSRF crawler, audit orchestrator, Vertex AI + caching, GraphQL alt-text sync & rollback, HMAC security, portals, and demo seeder
  - `app/components/` — bespoke Accessibility Studio visual components (radial gauges, POUR radar, contrast swatch lab, split diff viewer, EAA seal preview)
  - `app/routes/` — 8 embedded `/app/*` routes, `/apps/accessledger/statement` App Proxy, `/portal/*` tokenized portals, `/webhooks/*`, and public legal/health routes
- `extensions/accessledger-statement/` — zero-JS OS 2.0 Theme App Extension rendering the EAA Conformance Seal & statement link
- `vendor/shopify-dawn/` — genuine downloaded `Shopify/dawn` OS 2.0 reference templates
- `prisma/` — dual SQLite & PostgreSQL 16 schemas
- `scripts/` — `sync-dawn-fixtures.mjs`, `configure-prod-toml.mjs`, `verify-prod-env.mjs`, `capture-app-store-assets.mjs`
- `tests/` — Vitest unit, security, service, schema, and route test suites
- `docs/` — `APP_STORE_SUBMISSION.md` and `docs/assets/` (`1600x900` screenshots + `1200x1200` icon)

## Relationships
- `app/services/auditOrchestrator.server.ts` coordinates `app/services/crawler.server.ts`, `app/engine/domAuditEngine.ts`, `app/engine/liquidAstEngine.ts`, and `app/engine/appBlameEngine.ts`.
- `app/services/altTextSync.server.ts` calls `app/services/ai.server.ts` and persists `MediaAltSnapshot` records before mutating Shopify Admin GraphQL.
- `extensions/accessledger-statement/blocks/eaa_statement_badge.liquid` links to `/apps/accessledger/statement` handled by `app/routes/apps.accessledger.statement.tsx`.

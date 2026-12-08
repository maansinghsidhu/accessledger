# projectmem - accessledger

_Last updated: 2026-12-08_

## Project purpose
AccessLedger is a zero-overlay, code-level WCAG 2.2 AA & EU Accessibility Act (EN 301 549) compliance workbench, 3rd-party Shopify app blame auditor, Vertex AI Gemini Vision alt-text & Liquid patch studio, 24-language zero-JS EAA Theme App Extension + App Proxy, and SHA-256 litigation defense suite for Shopify merchants.

## Recent issues
- No issues logged yet.

## Decisions
- No decisions logged yet.

## Notes
- New feature: feat: scaffold AccessLedger, sync Shopify/dawn fixtures, and dual Prisma schemas [app/db.server.ts]
- New feature: feat: add WCAG 2.2 AA axe-core/Liquid AST/colord/blame/patch engines and EAA PDF/CSV exporters [app/engine/appBlameEngine.ts]
- New feature: feat: add billing locks, SSRF crawler, Vertex AI caching, GraphQL alt sync/rollback, and portals [app/services/ai.server.ts]

## Key files
- `app/engine/appBlameEngine.ts`
- `app/engine/exporters/vpatPdfExporter.ts`
- `app/engine/eaaTranslations.ts`
- `app/root.tsx`
- `app/entry.server.tsx`
- `CLAUDE.md`
- `app/db.server.ts`
- `AGENTS.md`
- `.github/dependabot.yml`
- `app/engine/exporters/eaaStatementPdfExporter.ts`
- `app/engine/exporters/vendorEscalationExporter.ts`
- `app/engine/domAuditEngine.ts`
- `app/engine/exporters/csvSafety.ts`
- `app/engine/liquidAstEngine.ts`
- `app/engine/exporters/catalogAltCsvExporter.ts`
- `app/engine/contrastEngine.ts`
- `app/services/altTextSync.server.ts`
- `tests/services/aiAndAltSync.test.ts`
- `app/services/ai.server.ts`
- `app/services/demoSeeder.server.ts`

## Open questions
- None logged yet.

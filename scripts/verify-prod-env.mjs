#!/usr/bin/env node
/**
 * Fail-fast production environment check executed before starting AccessLedger in Docker/Cloud Run.
 */
const isProd = (process.env.NODE_ENV ?? "").toLowerCase() === "production";
if (!isProd) {
  process.exit(0);
}

const errors = [];

if (!process.env.SHOPIFY_API_KEY?.trim()) {
  errors.push("SHOPIFY_API_KEY is missing.");
}
if (!process.env.SHOPIFY_API_SECRET?.trim()) {
  errors.push("SHOPIFY_API_SECRET is missing.");
}

const appUrl = process.env.SHOPIFY_APP_URL?.trim() ?? "";
try {
  const u = new URL(appUrl);
  if (
    u.protocol !== "https:" ||
    u.hostname === "example.com" ||
    u.hostname === "localhost"
  ) {
    errors.push(
      `SHOPIFY_APP_URL must be a real public HTTPS origin (got "${appUrl}").`,
    );
  }
} catch {
  errors.push(`SHOPIFY_APP_URL is invalid (got "${appUrl}").`);
}

const dbUrl = process.env.DATABASE_URL?.trim() ?? "";
if (!dbUrl.startsWith("postgresql://") && !dbUrl.startsWith("postgres://")) {
  errors.push(
    "DATABASE_URL must point to PostgreSQL (postgresql://...) in production.",
  );
}

const useVertexAi = process.env.GOOGLE_GENAI_USE_VERTEXAI?.trim() === "true";
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";

if (useVertexAi) {
  if (!process.env.GOOGLE_CLOUD_PROJECT?.trim()) {
    errors.push(
      "GOOGLE_CLOUD_PROJECT is missing (required when GOOGLE_GENAI_USE_VERTEXAI=true).",
    );
  }
  if (!process.env.GOOGLE_CLOUD_LOCATION?.trim()) {
    errors.push(
      "GOOGLE_CLOUD_LOCATION is missing (required when GOOGLE_GENAI_USE_VERTEXAI=true).",
    );
  }
  if (!process.env.GEMINI_MODEL?.trim()) {
    errors.push(
      "GEMINI_MODEL is missing (required when GOOGLE_GENAI_USE_VERTEXAI=true).",
    );
  }
} else if (!geminiApiKey) {
  errors.push(
    'AI configuration is missing: set GOOGLE_GENAI_USE_VERTEXAI="true" with GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, and GEMINI_MODEL (Cloud Run ADC), or set GEMINI_API_KEY.',
  );
}

if (errors.length > 0) {
  console.error("[AccessLedger] Production startup check failed:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log("[AccessLedger] Production environment validated successfully.");

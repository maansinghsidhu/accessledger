import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { renderSemanticEaaStatementHtml } from "~/engine/eaaTranslations";
import { getOrCreateShopSettings, normalizePlanTier } from "~/services/billing.server";
import { PortalTokenError, submitAnonymousBarrierFeedback } from "~/services/portal.server";
import { verifyShopifyAppProxySignature } from "~/services/security.server";

function authenticateAppProxyRequest(request: Request): {
  ok: boolean;
  shop: string;
  lang: string;
  url: URL;
} {
  const url = new URL(request.url);
  const secret = process.env.SHOPIFY_API_SECRET || "";
  const isValid = verifyShopifyAppProxySignature(url.searchParams, secret);
  const shop = (url.searchParams.get("shop") ?? "").trim().toLowerCase();
  const lang = (url.searchParams.get("lang") ?? "en").trim().toLowerCase();

  if (!isValid || !shop || !shop.endsWith(".myshopify.com")) {
    return { ok: false, shop: "", lang: "en", url };
  }
  return { ok: true, shop, lang, url };
}

async function buildAppProxyHtmlResponse(opts: {
  shop: string;
  lang: string;
  actionUrl: string;
  submittedReferenceCode?: string | null;
  errorMessage?: string | null;
}): Promise<Response> {
  const settings = await getOrCreateShopSettings(opts.shop);
  const tier = normalizePlanTier(settings.planTier);
  const isPaidActive = tier !== "FREE" && settings.sealEnabled;
  const toneRaw = (settings.sealThemeTone ?? "EMERALD").toUpperCase();
  const sealTone =
    toneRaw === "COBALT" || toneRaw === "SLATE" ? toneRaw : "EMERALD";

  const hasCompletedAudit = Boolean(settings.latestAuditedAt || settings.latestAuditHash);
  const safeLang = encodeURIComponent(opts.lang || settings.defaultLocale || "en");

  const html = renderSemanticEaaStatementHtml({
    locale: opts.lang || settings.defaultLocale,
    shopName: settings.companyLegalName || opts.shop.replace(".myshopify.com", ""),
    shopDomain: opts.shop,
    overallScore: settings.latestOverallScore,
    themeNativeScore: settings.latestThemeScore,
    auditSha256: settings.latestAuditHash,
    auditedAtIso: settings.latestAuditedAt ? settings.latestAuditedAt.toISOString() : null,
    slaDays: settings.eaaResponseSlaDays,
    actionUrl: `/apps/accessledger/statement?lang=${safeLang}`,
    sealTone,
    isPaidActive,
    hasCompletedAudit,
    submittedReferenceCode: opts.submittedReferenceCode,
    errorMessage: opts.errorMessage,
  });

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const auth = authenticateAppProxyRequest(request);
  if (!auth.ok) {
    return new Response("Unauthorized Shopify App Proxy signature.", { status: 401 });
  }

  return buildAppProxyHtmlResponse({
    shop: auth.shop,
    lang: auth.lang,
    actionUrl: `/apps/accessledger/statement?${auth.url.searchParams.toString()}`,
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const auth = authenticateAppProxyRequest(request);
  if (!auth.ok) {
    return new Response("Unauthorized Shopify App Proxy signature.", { status: 401 });
  }

  const formData = await request.formData();
  const locale = String(formData.get("locale") ?? auth.lang);
  const pagePath = String(formData.get("pagePath") ?? "/");
  const barrierCategory = String(formData.get("barrierCategory") ?? "OTHER");
  const assistiveTech = String(formData.get("assistiveTech") ?? "");
  const description = String(formData.get("description") ?? "");
  const honeypotValue = String(formData.get("website_hp") ?? "");
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "app-proxy-client";

  try {
    const ticket = await submitAnonymousBarrierFeedback({
      shop: auth.shop,
      intakeChannel: "APP_PROXY_STATEMENT",
      locale,
      pagePath,
      barrierCategory,
      assistiveTech,
      rawDescription: description,
      honeypotValue,
      rateLimitKey: clientIp,
    });

    return buildAppProxyHtmlResponse({
      shop: auth.shop,
      lang: locale,
      actionUrl: `/apps/accessledger/statement?${auth.url.searchParams.toString()}`,
      submittedReferenceCode: ticket.referenceCode,
    });
  } catch (err) {
    const msg =
      err instanceof PortalTokenError
        ? err.message
        : "Unable to record barrier feedback. Please try again.";
    return buildAppProxyHtmlResponse({
      shop: auth.shop,
      lang: locale,
      actionUrl: `/apps/accessledger/statement?${auth.url.searchParams.toString()}`,
      errorMessage: msg,
    });
  }
};

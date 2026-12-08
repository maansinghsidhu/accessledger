import type { ShopSettings } from "@prisma/client";
import { db } from "~/db.server";

export type PlanTier = "FREE" | "STARTER" | "GROWTH" | "SCALE";

export type ExportFormat =
  | "VPAT_PREVIEW_PDF"
  | "VPAT_EN301549_PDF"
  | "EAA_STATEMENT_LEDGER_PDF"
  | "LIQUID_PATCH_BUNDLE_ZIP"
  | "VENDOR_ESCALATION_PACK_CSV"
  | "VENDOR_ESCALATION_MARKDOWN"
  | "CATALOG_ALT_WCAG_CSV"
  | "GITHUB_PR_PAYLOAD_JSON";

export interface PlanLimitConfig {
  tier: PlanTier;
  name: string;
  priceUsdMonthly: number;
  trialDays: number;
  altStudioManagedProducts: number | null;
  freeSampleAltWritesTotal: number | null;
  aiAltWritesPerMonth: number;
  aiPatchesPerMonth: number;
  maxActivePortalLinks: number | null;
  liveEaaStorefrontSeal: boolean;
  continuousDriftGuard: boolean;
  canUseDriftWebhooks: boolean;
  watermarkedVpatOnly: boolean;
  allowedExports: readonly ExportFormat[];
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimitConfig> = {
  FREE: {
    tier: "FREE",
    name: "Free",
    priceUsdMonthly: 0,
    trialDays: 0,
    altStudioManagedProducts: 10,
    freeSampleAltWritesTotal: 10,
    aiAltWritesPerMonth: 10,
    aiPatchesPerMonth: 1,
    maxActivePortalLinks: 0,
    liveEaaStorefrontSeal: false,
    continuousDriftGuard: true,
    canUseDriftWebhooks: false,
    watermarkedVpatOnly: true,
    allowedExports: ["VPAT_PREVIEW_PDF"],
  },
  STARTER: {
    tier: "STARTER",
    name: "Starter",
    priceUsdMonthly: 29,
    trialDays: 14,
    altStudioManagedProducts: 250,
    freeSampleAltWritesTotal: null,
    aiAltWritesPerMonth: 250,
    aiPatchesPerMonth: 25,
    maxActivePortalLinks: 1,
    liveEaaStorefrontSeal: true,
    continuousDriftGuard: true,
    canUseDriftWebhooks: false,
    watermarkedVpatOnly: false,
    allowedExports: [
      "VPAT_PREVIEW_PDF",
      "VPAT_EN301549_PDF",
      "EAA_STATEMENT_LEDGER_PDF",
      "LIQUID_PATCH_BUNDLE_ZIP",
    ],
  },
  GROWTH: {
    tier: "GROWTH",
    name: "Growth",
    priceUsdMonthly: 79,
    trialDays: 14,
    altStudioManagedProducts: 2500,
    freeSampleAltWritesTotal: null,
    aiAltWritesPerMonth: 1500,
    aiPatchesPerMonth: 150,
    maxActivePortalLinks: 10,
    liveEaaStorefrontSeal: true,
    continuousDriftGuard: true,
    canUseDriftWebhooks: false,
    watermarkedVpatOnly: false,
    allowedExports: [
      "VPAT_PREVIEW_PDF",
      "VPAT_EN301549_PDF",
      "EAA_STATEMENT_LEDGER_PDF",
      "LIQUID_PATCH_BUNDLE_ZIP",
      "VENDOR_ESCALATION_PACK_CSV",
      "VENDOR_ESCALATION_MARKDOWN",
      "CATALOG_ALT_WCAG_CSV",
    ],
  },
  SCALE: {
    tier: "SCALE",
    name: "Scale",
    priceUsdMonthly: 179,
    trialDays: 14,
    altStudioManagedProducts: null,
    freeSampleAltWritesTotal: null,
    aiAltWritesPerMonth: 5000,
    aiPatchesPerMonth: 500,
    maxActivePortalLinks: null,
    liveEaaStorefrontSeal: true,
    continuousDriftGuard: true,
    canUseDriftWebhooks: true,
    watermarkedVpatOnly: false,
    allowedExports: [
      "VPAT_PREVIEW_PDF",
      "VPAT_EN301549_PDF",
      "EAA_STATEMENT_LEDGER_PDF",
      "LIQUID_PATCH_BUNDLE_ZIP",
      "VENDOR_ESCALATION_PACK_CSV",
      "VENDOR_ESCALATION_MARKDOWN",
      "CATALOG_ALT_WCAG_CSV",
      "GITHUB_PR_PAYLOAD_JSON",
    ],
  },
};

export interface AdminGraphqlClient {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
}

export class BillingQuotaError extends Error {
  readonly code: string;
  readonly status: number;
  readonly tier: PlanTier;
  readonly limit: number | null;
  readonly used: number;

  constructor(
    message: string,
    opts: { code: string; tier: PlanTier; limit: number | null; used: number; status?: number },
  ) {
    super(message);
    this.name = "BillingQuotaError";
    this.code = opts.code;
    this.tier = opts.tier;
    this.limit = opts.limit;
    this.used = opts.used;
    this.status = opts.status ?? 402;
  }
}

export function normalizePlanTier(raw: string | null | undefined): PlanTier {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "STARTER" || upper === "GROWTH" || upper === "SCALE") {
    return upper;
  }
  return "FREE";
}

export function mapSubscriptionNameToTier(name: string | null | undefined): PlanTier {
  const normalized = (name ?? "").trim().toUpperCase();
  if (normalized.includes("SCALE")) return "SCALE";
  if (normalized.includes("GROWTH")) return "GROWTH";
  if (normalized.includes("STARTER")) return "STARTER";
  return "FREE";
}

export function currentUsageMonth(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export async function getOrCreateShopSettings(shop: string): Promise<ShopSettings> {
  const month = currentUsageMonth();
  const existing = await db.shopSettings.findUnique({ where: { shop } });
  if (!existing) {
    try {
      return await db.shopSettings.create({
        data: {
          shop,
          planTier: "FREE",
          aiUsageMonth: month,
        },
      });
    } catch {
      const retry = await db.shopSettings.findUnique({ where: { shop } });
      if (retry) return retry;
      throw new Error(`Failed to initialize ShopSettings for ${shop}`);
    }
  }

  if (existing.aiUsageMonth !== month) {
    await db.shopSettings.updateMany({
      where: {
        shop,
        OR: [{ aiUsageMonth: null }, { aiUsageMonth: { not: month } }],
      },
      data: {
        aiUsageMonth: month,
        aiAltWritesUsed: 0,
        aiPatchesUsed: 0,
      },
    });
    const refreshed = await db.shopSettings.findUnique({ where: { shop } });
    if (refreshed) return refreshed;
  }

  return existing;
}

export async function getShopEntitlements(shop: string) {
  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);
  const limits = PLAN_LIMITS[tier];
  const activePortalLinks = await db.publicPortalLink.count({
    where: {
      shop,
      isRevoked: false,
      expiresAt: { gt: new Date() },
    },
  });

  return {
    settings,
    tier,
    limits,
    usage: {
      usageMonth: settings.aiUsageMonth ?? currentUsageMonth(),
      aiAltWritesUsed: tier === "FREE" ? settings.freeSampleAltWritesUsed : settings.aiAltWritesUsed,
      aiPatchesUsed: settings.aiPatchesUsed,
      freeSampleAltWritesUsed: settings.freeSampleAltWritesUsed,
      activePortalLinks,
    },
  };
}

export async function reserveAltWriteQuota(shop: string, count = 1): Promise<PlanTier> {
  if (count <= 0) {
    const s = await getOrCreateShopSettings(shop);
    return normalizePlanTier(s.planTier);
  }

  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);
  const limits = PLAN_LIMITS[tier];

  if (tier === "FREE") {
    const cap = limits.freeSampleAltWritesTotal ?? 10;
    const updated = await db.shopSettings.updateMany({
      where: {
        shop,
        freeSampleAltWritesUsed: { lte: cap - count },
      },
      data: {
        freeSampleAltWritesUsed: { increment: count },
        aiAltWritesUsed: { increment: count },
      },
    });

    if (updated.count === 0) {
      throw new BillingQuotaError(
        `Free plan includes ${cap} live sample AI alt-text writes (${settings.freeSampleAltWritesUsed}/${cap} used). Upgrade to Starter ($29/mo) or Growth ($79/mo) for bulk catalog remediation.`,
        {
          code: "FREE_SAMPLE_ALT_CAP_REACHED",
          tier,
          limit: cap,
          used: settings.freeSampleAltWritesUsed,
        },
      );
    }
    return tier;
  }

  const cap = limits.aiAltWritesPerMonth;
  const updated = await db.shopSettings.updateMany({
    where: {
      shop,
      aiAltWritesUsed: { lte: cap - count },
    },
    data: {
      aiAltWritesUsed: { increment: count },
    },
  });

  if (updated.count === 0) {
    throw new BillingQuotaError(
      `Monthly AI alt-text quota reached on ${limits.name} (${settings.aiAltWritesUsed}/${cap}). Upgrade your plan for higher monthly capacity.`,
      {
        code: "MONTHLY_ALT_QUOTA_EXCEEDED",
        tier,
        limit: cap,
        used: settings.aiAltWritesUsed,
      },
    );
  }
  return tier;
}

export async function refundAltWriteQuota(shop: string, count = 1): Promise<void> {
  if (count <= 0) return;
  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);

  await db.shopSettings.updateMany({
    where: {
      shop,
      aiAltWritesUsed: { gte: count },
    },
    data: {
      aiAltWritesUsed: { decrement: count },
    },
  });

  if (tier === "FREE") {
    await db.shopSettings.updateMany({
      where: {
        shop,
        freeSampleAltWritesUsed: { gte: count },
      },
      data: {
        freeSampleAltWritesUsed: { decrement: count },
      },
    });
  }
}

export async function assertAiGenerationAllowance(
  shop: string,
  uncachedCount: number,
): Promise<void> {
  if (uncachedCount <= 0) return;
  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);
  const limits = PLAN_LIMITS[tier];
  const monthlyPreviewCap = tier === "FREE" ? 25 : limits.aiAltWritesPerMonth * 2;

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const agg = await db.aiUsageLog.aggregate({
    _sum: { itemCount: true },
    where: {
      shop,
      operationType: "ALT_TEXT_VISION",
      cacheHit: false,
      createdAt: { gte: monthStart },
    },
  });

  const used = agg._sum.itemCount ?? 0;
  if (used + uncachedCount > monthlyPreviewCap) {
    throw new BillingQuotaError(
      `${limits.name} plan AI alt-text generation allowance reached (${used}/${monthlyPreviewCap} uncached assets generated). Upgrade your plan for higher monthly AI Vision capacity.`,
      {
        code: "AI_GENERATION_ALLOWANCE_EXCEEDED",
        tier,
        limit: monthlyPreviewCap,
        used,
      },
    );
  }
}

export async function reserveAiPatchQuota(shop: string, count = 1): Promise<PlanTier> {
  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);
  const limits = PLAN_LIMITS[tier];
  const cap = limits.aiPatchesPerMonth;

  const updated = await db.shopSettings.updateMany({
    where: {
      shop,
      aiPatchesUsed: { lte: cap - count },
    },
    data: {
      aiPatchesUsed: { increment: count },
    },
  });

  if (updated.count === 0) {
    throw new BillingQuotaError(
      `${limits.name} plan includes ${cap} AI Liquid patch generations (${settings.aiPatchesUsed}/${cap} used). Upgrade to Starter ($29/mo) or Growth ($79/mo) for full theme patch bundles.`,
      {
        code: "PATCH_QUOTA_EXCEEDED",
        tier,
        limit: cap,
        used: settings.aiPatchesUsed,
      },
    );
  }
  return tier;
}

export async function assertExportEntitled(shop: string, format: ExportFormat): Promise<PlanTier> {
  const settings = await getOrCreateShopSettings(shop);
  const tier = normalizePlanTier(settings.planTier);
  const limits = PLAN_LIMITS[tier];

  if (!limits.allowedExports.includes(format)) {
    throw new BillingQuotaError(
      `Export format "${format}" requires a paid AccessLedger subscription (current plan: ${limits.name}).`,
      {
        code: "EXPORT_PLAN_LOCKED",
        tier,
        limit: 0,
        used: 0,
      },
    );
  }
  return tier;
}

export async function assertPortalLinkQuota(shop: string): Promise<PlanTier> {
  const { tier, limits, usage } = await getShopEntitlements(shop);
  if (limits.maxActivePortalLinks !== null && usage.activePortalLinks >= limits.maxActivePortalLinks) {
    const nextPlanHint =
      tier === "FREE"
        ? "Starter ($29/mo) or Growth ($79/mo)"
        : "Growth ($79/mo) or Scale ($179/mo)";
    throw new BillingQuotaError(
      `${limits.name} plan allows ${limits.maxActivePortalLinks} active Legal/Authority portal link(s) (${usage.activePortalLinks} active). Upgrade to ${nextPlanHint} to issue additional verification dossiers.`,
      {
        code: "PORTAL_QUOTA_EXCEEDED",
        tier,
        limit: limits.maxActivePortalLinks,
        used: usage.activePortalLinks,
      },
    );
  }
  return tier;
}

export async function resolveBillingTestMode(admin: AdminGraphqlClient): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") {
    return true;
  }
  try {
    const res = await admin.graphql(
      `#graphql
      query AccessLedgerShopPlanCheck {
        shop {
          plan {
            partnerDevelopment
          }
        }
      }`,
    );
    const json = (await res.json()) as {
      data?: { shop?: { plan?: { partnerDevelopment?: boolean } } };
    };
    return Boolean(json?.data?.shop?.plan?.partnerDevelopment);
  } catch {
    return false;
  }
}

export async function syncSubscriptionTier(
  shop: string,
  admin: AdminGraphqlClient,
): Promise<PlanTier> {
  await getOrCreateShopSettings(shop);
  const res = await admin.graphql(
    `#graphql
    query AccessLedgerActiveSubscriptions {
      currentAppInstallation {
        activeSubscriptions {
          id
          name
          status
        }
      }
    }`,
  );
  const json = (await res.json()) as {
    data?: {
      currentAppInstallation?: {
        activeSubscriptions?: Array<{ id: string; name: string; status: string }>;
      };
    };
  };

  const subs = json?.data?.currentAppInstallation?.activeSubscriptions ?? [];
  const active = subs.find((s) => s.status.toUpperCase() === "ACTIVE");

  if (!active) {
    await db.shopSettings.update({
      where: { shop },
      data: { planTier: "FREE", billingSubscriptionId: null },
    });
    return "FREE";
  }

  const tier = mapSubscriptionNameToTier(active.name);
  await db.shopSettings.update({
    where: { shop },
    data: {
      planTier: tier,
      billingSubscriptionId: active.id,
    },
  });
  return tier;
}

import { createHash, randomBytes } from "node:crypto";
import type { AccessibilityFeedbackTicket, PublicPortalLink } from "@prisma/client";
import { db } from "~/db.server";
import { normalizeEuLocale } from "~/engine/eaaTranslations";
import { scrubPotentialPii } from "~/engine/piiScrubber";
import { assertPortalLinkQuota, getOrCreateShopSettings } from "./billing.server";

export type PortalType = "LEGAL_VERIFICATION" | "BARRIER_FEEDBACK";

export type PortalErrorCode =
  | "INVALID_TOKEN"
  | "EXPIRED"
  | "REVOKED"
  | "RATE_LIMITED"
  | "SPAM_REJECTED"
  | "VALIDATION_ERROR";

export class PortalTokenError extends Error {
  readonly code: PortalErrorCode;
  readonly status: number;

  constructor(message: string, code: PortalErrorCode, status = 403) {
    super(message);
    this.name = "PortalTokenError";
    this.code = code;
    this.status = status;
  }
}

export function hashPortalToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

function generatePortalTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("hex");
  return { rawToken, tokenHash: hashPortalToken(rawToken) };
}

const FEEDBACK_WINDOW_MS = 10 * 60_000;
const FEEDBACK_MAX_PER_WINDOW = 5;
const feedbackRateBuckets = new Map<string, number[]>();

export function resetFeedbackRateLimitsForTests(): void {
  feedbackRateBuckets.clear();
}

function assertFeedbackRateLimit(key: string, now = Date.now()): void {
  const windowStart = now - FEEDBACK_WINDOW_MS;
  const recent = (feedbackRateBuckets.get(key) ?? []).filter((ts) => ts > windowStart);
  if (recent.length >= FEEDBACK_MAX_PER_WINDOW) {
    feedbackRateBuckets.set(key, recent);
    throw new PortalTokenError(
      "Too many barrier submissions in a 10-minute window. Please try again later.",
      "RATE_LIMITED",
      429,
    );
  }
  recent.push(now);
  feedbackRateBuckets.set(key, recent);
}

export async function createPublicPortalLink(input: {
  shop: string;
  portalType: PortalType;
  label: string;
  recipientOrg?: string | null;
  expiresInDays?: number;
  bypassQuotaForDemo?: boolean;
}): Promise<{
  id: string;
  rawToken: string;
  expiresAt: Date;
  record: PublicPortalLink;
}> {
  if (!input.bypassQuotaForDemo) {
    await assertPortalLinkQuota(input.shop);
  }

  const { rawToken, tokenHash } = generatePortalTokenPair();
  const days = Math.max(1, Math.min(365, input.expiresInDays ?? 30));
  const expiresAt = new Date(Date.now() + days * 86400_000);

  const record = await db.publicPortalLink.create({
    data: {
      shop: input.shop,
      portalType: input.portalType,
      tokenHash,
      label: input.label.trim().slice(0, 120),
      recipientOrg: input.recipientOrg?.trim().slice(0, 120) || null,
      expiresAt,
    },
  });

  return {
    id: record.id,
    rawToken,
    expiresAt,
    record,
  };
}

export async function verifyPublicPortalToken(
  rawToken: string,
  expectedType: PortalType,
): Promise<{ shop: string; link: PublicPortalLink }> {
  const cleaned = rawToken.trim();
  if (!/^[0-9a-f]{64}$/i.test(cleaned)) {
    throw new PortalTokenError("Portal verification link not found.", "INVALID_TOKEN", 404);
  }

  const tokenHash = hashPortalToken(cleaned);
  const link = await db.publicPortalLink.findUnique({ where: { tokenHash } });

  if (!link || link.portalType !== expectedType) {
    throw new PortalTokenError("Portal verification link not found.", "INVALID_TOKEN", 404);
  }

  if (link.isRevoked) {
    throw new PortalTokenError("This compliance verification link has been revoked.", "REVOKED", 410);
  }

  if (link.expiresAt.getTime() <= Date.now()) {
    throw new PortalTokenError("This compliance verification link has expired.", "EXPIRED", 410);
  }

  const updated = await db.publicPortalLink.update({
    where: { id: link.id },
    data: {
      accessCount: { increment: 1 },
      lastAccessedAt: new Date(),
    },
  });

  return { shop: updated.shop, link: updated };
}

const VALID_BARRIER_CATEGORIES = new Set([
  "SCREEN_READER",
  "KEYBOARD_NAV",
  "COLOR_CONTRAST",
  "ZOOM_LAYOUT",
  "CAPTIONS_MEDIA",
  "CHECKOUT_CART",
  "OTHER",
]);

function generateBarrierReferenceCode(): string {
  const year = new Date().getUTCFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `EAA-${year}-${suffix}`;
}

export async function submitAnonymousBarrierFeedback(input: {
  shop: string;
  intakeChannel: "APP_PROXY_STATEMENT" | "PUBLIC_PORTAL" | "DEMO_SEED";
  locale?: string | null;
  pagePath: string;
  barrierCategory: string;
  assistiveTech?: string | null;
  rawDescription: string;
  honeypotValue?: string | null;
  rateLimitKey: string;
}): Promise<AccessibilityFeedbackTicket> {
  if (input.honeypotValue && input.honeypotValue.trim().length > 0) {
    throw new PortalTokenError("Automated submission rejected.", "SPAM_REJECTED", 400);
  }

  assertFeedbackRateLimit(`${input.shop}:${input.rateLimitKey}`);

  const trimmedDesc = input.rawDescription.trim();
  if (trimmedDesc.length < 5) {
    throw new PortalTokenError(
      "Please describe the accessibility barrier (at least 5 characters).",
      "VALIDATION_ERROR",
      400,
    );
  }

  const settings = await getOrCreateShopSettings(input.shop);
  const { sanitized } = scrubPotentialPii(trimmedDesc);
  const { sanitized: cleanPath } = scrubPotentialPii(input.pagePath.trim() || "/");
  const { sanitized: cleanTech } = scrubPotentialPii(
    (input.assistiveTech ?? "NOT_SPECIFIED").trim() || "NOT_SPECIFIED",
  );

  const category = VALID_BARRIER_CATEGORIES.has(input.barrierCategory.toUpperCase())
    ? input.barrierCategory.toUpperCase()
    : "OTHER";

  const slaDueAt = new Date(Date.now() + settings.eaaResponseSlaDays * 86400_000);

  return db.accessibilityFeedbackTicket.create({
    data: {
      shop: input.shop,
      referenceCode: generateBarrierReferenceCode(),
      intakeChannel: input.intakeChannel,
      locale: normalizeEuLocale(input.locale),
      pagePath: cleanPath.slice(0, 300),
      barrierCategory: category,
      assistiveTech: cleanTech.slice(0, 120),
      sanitizedDescription: sanitized,
      status: "OPEN",
      slaDueAt,
    },
  });
}

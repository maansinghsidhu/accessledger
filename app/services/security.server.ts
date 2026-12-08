import { createHmac, timingSafeEqual } from "node:crypto";

export const APP_PROXY_MAX_AGE_SECONDS = 3600; // 1 hour replay window

export function verifyShopifyWebhookHmac(
  rawBody: string | Buffer,
  hmacHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!hmacHeader || !secret || !secret.trim()) {
    return false;
  }

  let providedBytes: Buffer;
  try {
    providedBytes = Buffer.from(hmacHeader.trim(), "base64");
  } catch {
    return false;
  }

  if (providedBytes.length !== 32) {
    return false;
  }

  const expectedBytes = createHmac("sha256", secret)
    .update(typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody)
    .digest();

  if (expectedBytes.length !== providedBytes.length) {
    return false;
  }

  return timingSafeEqual(expectedBytes, providedBytes);
}

export function verifyShopifyAppProxySignature(
  searchParams: URLSearchParams,
  secret: string,
  opts?: { nowEpochSeconds?: number; maxAgeSeconds?: number },
): boolean {
  if (!secret || !secret.trim()) {
    return false;
  }

  const allSignatures = searchParams.getAll("signature");
  const providedHex = (allSignatures[allSignatures.length - 1] ?? "").trim();
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) {
    return false;
  }

  const rawTs = searchParams.get("timestamp")?.trim();
  if (rawTs && /^\d+$/.test(rawTs)) {
    const tsSec = Number(rawTs);
    const nowSec = opts?.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
    const maxAge = opts?.maxAgeSeconds ?? APP_PROXY_MAX_AGE_SECONDS;
    if (tsSec < nowSec - maxAge || tsSec > nowSec + 120) {
      return false;
    }
  }

  // Group multi-valued parameters by key joined with commas, excluding `signature`
  const grouped = new Map<string, string[]>();
  for (const [key, value] of searchParams.entries()) {
    if (key === "signature") continue;
    const list = grouped.get(key) ?? [];
    list.push(value);
    grouped.set(key, list);
  }

  const canonical = Array.from(grouped.entries())
    .map(([key, values]) => `${key}=${values.join(",")}`)
    .sort()
    .join("");

  const expectedHex = createHmac("sha256", secret).update(canonical, "utf8").digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(providedHex.toLowerCase(), "hex");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export function resolvePublicOrigin(request: Request): string {
  const configured = process.env.SHOPIFY_APP_URL?.trim() ?? "";
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" && parsed.hostname !== "localhost") {
        return parsed.origin;
      }
    } catch {
      // fall back to request headers
    }
  }

  const reqUrl = new URL(request.url);
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || reqUrl.host;

  if (forwardedProto === "https") {
    return `https://${host}`;
  }
  return reqUrl.origin;
}

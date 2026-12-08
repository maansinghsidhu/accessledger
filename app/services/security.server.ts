import { createHmac, timingSafeEqual } from "node:crypto";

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
): boolean {
  if (!secret || !secret.trim()) {
    return false;
  }

  const providedHex = searchParams.get("signature")?.trim() ?? "";
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) {
    return false;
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

import dns from "node:dns/promises";
import net from "node:net";

export class SsrfBlockedError extends Error {
  readonly code: string;
  readonly status = 403;

  constructor(message: string, code = "SSRF_BLOCKED") {
    super(message);
    this.name = "SsrfBlockedError";
    this.code = code;
  }
}

function isBlockedIpv4(ipv4: string): boolean {
  const parts = ipv4.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4 + 240.0.0.0/4)

  return false;
}

function extractMappedIpv4FromIpv6(normalizedV6: string): string | null {
  // Dotted form ::ffff:169.254.169.254
  const dottedMatch = normalizedV6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (dottedMatch) {
    return dottedMatch[1];
  }
  // Hex form ::ffff:a9fe:a9fe
  const hexMatch = normalizedV6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (hexMatch) {
    const high = parseInt(hexMatch[1], 16);
    const low = parseInt(hexMatch[2], 16);
    return `${(high >> 8) & 0xff}.${high & 0xff}.${(low >> 8) & 0xff}.${low & 0xff}`;
  }
  return null;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (!ip) return true;

  const mappedV4 = extractMappedIpv4FromIpv6(ip);
  if (mappedV4) {
    return isBlockedIpv4(mappedV4);
  }

  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version !== 6) {
    return true;
  }

  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // fc00::/7 Unique Local
  if (ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) {
    return true; // fe80::/10 Link-Local
  }
  if (ip.startsWith("ff")) return true; // ff00::/8 Multicast
  if (ip.startsWith("2001:db8")) return true; // Documentation prefix

  return false;
}

const FORBIDDEN_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

export function isForbiddenHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!lower) return true;
  if (FORBIDDEN_HOSTNAMES.has(lower)) return true;
  if (
    lower.endsWith(".internal") ||
    lower.endsWith(".local") ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".home.arpa")
  ) {
    return true;
  }
  if (net.isIP(lower.replace(/^\[|\]$/g, "")) !== 0) {
    // Storefront domains must be verified DNS hostnames, never raw IP literals
    return true;
  }
  return false;
}

export async function defaultResolveHostIps(hostname: string): Promise<string[]> {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
}

export async function validateCrawlTargetUrl(
  rawUrl: string,
  allowedHosts: string[],
  resolveIps: (hostname: string) => Promise<string[]> = defaultResolveHostIps,
): Promise<{ url: URL; pinnedIp: string; allResolvedIps: string[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfBlockedError("Target URL is malformed.", "INVALID_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new SsrfBlockedError("Only HTTPS storefront URLs are permitted.", "NON_HTTPS_BLOCKED");
  }

  if (parsed.port !== "" && parsed.port !== "443") {
    throw new SsrfBlockedError("Non-standard ports are forbidden for storefront crawling.", "NON_443_PORT");
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError("URL credentials are forbidden.", "URL_CREDENTIALS_BLOCKED");
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (isForbiddenHostname(host)) {
    throw new SsrfBlockedError(`Hostname "${host}" is restricted.`, "FORBIDDEN_HOSTNAME");
  }

  const normalizedAllowed = new Set(
    allowedHosts.map((h) => h.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean),
  );
  if (!normalizedAllowed.has(host)) {
    throw new SsrfBlockedError(
      `Domain "${host}" is not a verified domain for this Shopify store.`,
      "UNVERIFIED_STORE_DOMAIN",
    );
  }

  const ips = await resolveIps(host);
  if (!ips || ips.length === 0) {
    throw new SsrfBlockedError(`Unable to resolve DNS for "${host}".`, "DNS_EMPTY");
  }

  for (const ip of ips) {
    if (isBlockedIpAddress(ip)) {
      throw new SsrfBlockedError(
        `Resolved IP "${ip}" for "${host}" falls in a private or reserved network range.`,
        "PRIVATE_IP_BLOCKED",
      );
    }
  }

  return {
    url: parsed,
    pinnedIp: ips[0],
    allResolvedIps: ips,
  };
}

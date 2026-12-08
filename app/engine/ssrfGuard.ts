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

function hextetsToIpv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

/**
 * Parses any RFC 4291 IPv6 literal (including "::" compression and trailing dotted IPv4)
 * into 8 canonical 16-bit integers (0..0xffff), or returns null if malformed.
 */
function parseIpv6Hextets(rawIpv6: string): number[] | null {
  let addr = rawIpv6.trim().toLowerCase();

  // Convert trailing dotted IPv4 (e.g. ::ffff:127.0.0.1 or 64:ff9b::169.254.169.254) into two hex groups
  const lastColon = addr.lastIndexOf(":");
  if (lastColon >= 0 && addr.slice(lastColon + 1).includes(".")) {
    const v4Part = addr.slice(lastColon + 1);
    const octets = v4Part.split(".").map((n) => Number(n));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hiHex = ((octets[0] << 8) | octets[1]).toString(16);
    const loHex = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon)}:${hiHex}:${loHex}`;
  }

  const doubleColonParts = addr.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const nums: number[] = [];
    for (const tok of tokens) {
      if (!/^[0-9a-f]{1,4}$/i.test(tok)) return null;
      nums.push(parseInt(tok, 16));
    }
    return nums;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right || left.length + right.length >= 8) return null;

  const zeroPad = new Array<number>(8 - left.length - right.length).fill(0);
  return [...left, ...zeroPad, ...right];
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (!ip) return true;

  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version !== 6) {
    return true;
  }

  const h = parseIpv6Hextets(ip);
  if (!h || h.length !== 8) return true;

  // Unspecified :: (all zeros)
  if (h.every((x) => x === 0)) return true;

  // Loopback ::1
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return true;

  // IPv4-mapped ::ffff:w.x.y.z (0:0:0:0:0:ffff:hi:lo)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return isBlockedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // IPv4-compatible ::w.x.y.z (0:0:0:0:0:0:hi:lo where hi/lo != 0,1)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
    return isBlockedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // IPv4-translated ::ffff:0:w.x.y.z (0:0:0:0:ffff:0:hi:lo)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
    return isBlockedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // NAT64 well-known prefix 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (h[0] === 0x0064 && h[1] === 0xff9b) {
    return isBlockedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // 6to4 prefix 2002::/16 embeds IPv4 in h[1], h[2]
  if (h[0] === 0x2002) {
    return isBlockedIpv4(hextetsToIpv4(h[1], h[2]));
  }

  // Unique Local fc00::/7
  if ((h[0] & 0xfe00) === 0xfc00) return true;

  // Link-Local fe80::/10
  if ((h[0] & 0xffc0) === 0xfe80) return true;

  // Multicast ff00::/8
  if ((h[0] & 0xff00) === 0xff00) return true;

  // Documentation 2001:db8::/32
  if (h[0] === 0x2001 && h[1] === 0x0db8) return true;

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

export async function validateExternalHttpsWebhookUrl(
  rawUrl: string,
  resolveIps: (hostname: string) => Promise<string[]> = defaultResolveHostIps,
): Promise<{ url: URL; pinnedIp: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfBlockedError("Webhook URL is malformed.", "INVALID_WEBHOOK_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new SsrfBlockedError("Outbound webhook URL must use HTTPS.", "NON_HTTPS_WEBHOOK");
  }

  if (parsed.port !== "" && parsed.port !== "443") {
    throw new SsrfBlockedError("Outbound webhook URL must use port 443.", "NON_443_WEBHOOK_PORT");
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError("Webhook URL credentials are forbidden.", "URL_CREDENTIALS_BLOCKED");
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (isForbiddenHostname(host)) {
    throw new SsrfBlockedError(`Webhook hostname "${host}" is forbidden.`, "FORBIDDEN_HOSTNAME");
  }

  const ips = await resolveIps(host);
  if (!ips || ips.length === 0) {
    throw new SsrfBlockedError(`Unable to resolve DNS for webhook host "${host}".`, "DNS_EMPTY");
  }

  for (const ip of ips) {
    if (isBlockedIpAddress(ip)) {
      throw new SsrfBlockedError(
        `Webhook host "${host}" resolves to a private or reserved IP ("${ip}").`,
        "PRIVATE_IP_BLOCKED",
      );
    }
  }

  return {
    url: parsed,
    pinnedIp: ips[0],
  };
}

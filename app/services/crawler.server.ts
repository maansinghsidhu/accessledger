import https from "node:https";
import net from "node:net";
import { db } from "~/db.server";
import {
  SsrfBlockedError,
  defaultResolveHostIps,
  validateCrawlTargetUrl,
} from "~/engine/ssrfGuard";
import { type AdminGraphqlClient, getOrCreateShopSettings } from "./billing.server";

export const MAX_CRAWL_REDIRECTS = 3;
export const MAX_CRAWL_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
export const CRAWL_TIMEOUT_MS = 8_000;

export interface CrawledPagePayload {
  urlPath: string;
  finalUrl: string;
  statusCode: number;
  html: string;
}

export interface CrawlStorefrontResult {
  pages: CrawledPagePayload[];
  passwordProtectedFallback: boolean;
  allowedHosts: string[];
}

export type InjectedFetchFn = (
  url: string,
  pinnedIp: string,
  headers: Record<string, string>,
) => Promise<Response>;

function fetchHttpsPinned(
  targetUrl: URL,
  pinnedIp: string,
  headers: Record<string, string>,
): Promise<{ statusCode: number; headers: Record<string, string>; body: string }> {
  return new Promise((resolve, reject) => {
    const family = net.isIP(pinnedIp) === 6 ? 6 : 4;
    const agent = new https.Agent({
      keepAlive: false,
      servername: targetUrl.hostname,
      lookup: (_hostname, _opts, cb) => {
        cb(null, pinnedIp, family);
      },
    });

    const req = https.request(
      {
        protocol: "https:",
        hostname: targetUrl.hostname,
        port: 443,
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: "GET",
        agent,
        servername: targetUrl.hostname,
        headers: {
          "User-Agent": "AccessLedger-WCAG22-Compliance-Scanner/1.0 (+Zero-Overlay)",
          Accept: "text/html,application/xhtml+xml",
          ...headers,
        },
        timeout: CRAWL_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let received = 0;

        res.on("data", (chunk: Buffer) => {
          received += chunk.byteLength;
          if (received > MAX_CRAWL_RESPONSE_BYTES) {
            req.destroy(new Error("Storefront HTML response exceeded 5 MB safety limit."));
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          const flatHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) flatHeaders[k.toLowerCase()] = v.join(", ");
            else if (typeof v === "string") flatHeaders[k.toLowerCase()] = v;
          }
          resolve({
            statusCode: res.statusCode ?? 200,
            headers: flatHeaders,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error("Storefront crawl timed out after 8 seconds."));
    });
    req.on("error", (err) => reject(err));
    req.end();
  });
}

export async function syncVerifiedShopDomains(
  shop: string,
  admin: AdminGraphqlClient,
): Promise<string[]> {
  await getOrCreateShopSettings(shop);
  const hosts = new Set<string>([shop.toLowerCase()]);

  try {
    const res = await admin.graphql(
      `#graphql
      query AccessLedgerVerifiedDomains {
        shop {
          primaryDomain {
            host
          }
          domains {
            host
          }
        }
      }`,
    );
    const json = (await res.json()) as {
      data?: {
        shop?: {
          primaryDomain?: { host?: string };
          domains?: Array<{ host?: string }>;
        };
      };
    };

    if (json?.data?.shop?.primaryDomain?.host) {
      hosts.add(json.data.shop.primaryDomain.host.toLowerCase());
    }
    for (const d of json?.data?.shop?.domains ?? []) {
      if (d?.host) hosts.add(d.host.toLowerCase());
    }
  } catch {
    // Keep authenticated <shop>.myshopify.com allowlisted even if GraphQL domain lookup is skipped
  }

  const list = Array.from(hosts);
  await db.shopSettings.update({
    where: { shop },
    data: { verifiedDomainsJson: JSON.stringify(list) },
  });
  return list;
}

export function getCachedVerifiedDomains(shop: string, verifiedDomainsJson?: string | null): string[] {
  const set = new Set<string>([shop.toLowerCase()]);
  if (verifiedDomainsJson) {
    try {
      const parsed = JSON.parse(verifiedDomainsJson);
      if (Array.isArray(parsed)) {
        for (const h of parsed) {
          if (typeof h === "string" && h.trim()) {
            set.add(h.trim().toLowerCase());
          }
        }
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return Array.from(set);
}

export async function crawlVerifiedStorefrontPages(input: {
  shop: string;
  allowedHosts?: string[];
  paths?: string[];
  resolveIps?: (hostname: string) => Promise<string[]>;
  customFetch?: InjectedFetchFn;
}): Promise<CrawlStorefrontResult> {
  const settings = await getOrCreateShopSettings(input.shop);
  const allowedHosts =
    input.allowedHosts && input.allowedHosts.length > 0
      ? input.allowedHosts
      : getCachedVerifiedDomains(input.shop, settings.verifiedDomainsJson);

  const resolveIps = input.resolveIps ?? defaultResolveHostIps;
  const targetPaths = (input.paths && input.paths.length > 0 ? input.paths : ["/"]).slice(0, 4);
  const primaryHost = allowedHosts[0] ?? input.shop.toLowerCase();

  let passwordProtectedFallback = false;

  const crawlSinglePath = async (rawPath: string): Promise<CrawledPagePayload> => {
    const cleanPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    let currentUrlStr = `https://${primaryHost}${cleanPath}`;

    for (let hop = 0; hop <= MAX_CRAWL_REDIRECTS; hop++) {
      const validated = await validateCrawlTargetUrl(currentUrlStr, allowedHosts, resolveIps);

      let statusCode: number;
      let locationHeader: string | undefined;
      let htmlBody: string;

      if (input.customFetch) {
        const res = await input.customFetch(validated.url.toString(), validated.pinnedIp, {});
        statusCode = res.status;
        locationHeader = res.headers.get("location") ?? undefined;
        htmlBody = await res.text();
      } else {
        const res = await fetchHttpsPinned(validated.url, validated.pinnedIp, {});
        statusCode = res.statusCode;
        locationHeader = res.headers["location"];
        htmlBody = res.body;
      }

      if (statusCode >= 300 && statusCode < 400 && locationHeader) {
        if (hop === MAX_CRAWL_REDIRECTS) {
          throw new SsrfBlockedError("Maximum redirect hops (3) exceeded.", "TOO_MANY_REDIRECTS");
        }
        const nextUrl = new URL(locationHeader, validated.url).toString();
        // Immediately validate redirect destination against allowlist + IP blocklist
        const checkedNext = await validateCrawlTargetUrl(nextUrl, allowedHosts, resolveIps);
        if (checkedNext.url.pathname === "/password") {
          passwordProtectedFallback = true;
        }
        currentUrlStr = checkedNext.url.toString();
        continue;
      }

      if (validated.url.pathname === "/password") {
        passwordProtectedFallback = true;
      }

      return {
        urlPath: cleanPath,
        finalUrl: validated.url.toString(),
        statusCode,
        html: htmlBody.slice(0, MAX_CRAWL_RESPONSE_BYTES),
      };
    }

    throw new SsrfBlockedError("Redirect resolution aborted.", "TOO_MANY_REDIRECTS");
  };

  const settled = await Promise.allSettled(targetPaths.map((p) => crawlSinglePath(p)));
  const pages: CrawledPagePayload[] = [];

  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      pages.push(outcome.value);
    } else if (outcome.reason instanceof SsrfBlockedError) {
      throw outcome.reason;
    }
  }

  return {
    pages,
    passwordProtectedFallback,
    allowedHosts,
  };
}

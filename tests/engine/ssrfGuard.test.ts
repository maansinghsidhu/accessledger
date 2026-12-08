import { describe, expect, it } from "vitest";
import {
  SsrfBlockedError,
  isBlockedIpAddress,
  validateCrawlTargetUrl,
} from "~/engine/ssrfGuard";

describe("ssrfGuard — Storefront Crawler SSRF & DNS-Rebinding Protection", () => {
  const allowedHosts = ["nordic-atelier.myshopify.com", "shop.nordicatelier.eu"];

  it("blocks loopback, RFC1918, link-local metadata, CGNAT, IPv6 private, and IPv4-mapped IPv6 addresses", () => {
    const blocked = [
      "127.0.0.1",
      "127.0.1.25",
      "10.0.0.5",
      "172.16.0.1",
      "172.31.255.254",
      "192.168.1.100",
      "169.254.169.254",
      "100.64.10.2",
      "0.0.0.0",
      "::1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
      "::ffff:a9fe:a9fe",
    ];
    for (const ip of blocked) {
      expect(isBlockedIpAddress(ip), `Expected ${ip} to be blocked`).toBe(true);
    }

    expect(isBlockedIpAddress("23.227.38.65")).toBe(false);
    expect(isBlockedIpAddress("2606:4700:3030::6815:1001")).toBe(false);
  });

  it("allows verified myshopify and primary storefront HTTPS URLs resolving to public IPs", async () => {
    const result = await validateCrawlTargetUrl(
      "https://shop.nordicatelier.eu/products/merino-crewneck",
      allowedHosts,
      async () => ["23.227.38.65"],
    );
    expect(result.url.hostname).toBe("shop.nordicatelier.eu");
    expect(result.pinnedIp).toBe("23.227.38.65");
  });

  it("rejects non-HTTPS schemes, non-443 ports, unverified hosts, and DNS rebinding to metadata/private IPs", async () => {
    await expect(
      validateCrawlTargetUrl("http://nordic-atelier.myshopify.com/", allowedHosts, async () => ["23.227.38.65"]),
    ).rejects.toThrow(SsrfBlockedError);

    await expect(
      validateCrawlTargetUrl("https://nordic-atelier.myshopify.com:8443/", allowedHosts, async () => ["23.227.38.65"]),
    ).rejects.toThrow(SsrfBlockedError);

    await expect(
      validateCrawlTargetUrl("https://attacker-redirect.example.com/", allowedHosts, async () => ["93.184.216.34"]),
    ).rejects.toThrow(SsrfBlockedError);

    await expect(
      validateCrawlTargetUrl("https://metadata.google.internal/computeMetadata/v1/", ["metadata.google.internal"], async () => ["169.254.169.254"]),
    ).rejects.toThrow(SsrfBlockedError);

    await expect(
      validateCrawlTargetUrl("https://shop.nordicatelier.eu/", allowedHosts, async () => ["23.227.38.65", "10.0.0.9"]),
    ).rejects.toThrow(SsrfBlockedError);
  });
});

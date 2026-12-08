import http from "node:http";
import { describe, expect, it } from "vitest";
import { auditStorefrontDom } from "~/engine/domAuditEngine";

describe("domAuditEngine — Real axe-core + JSDOM + Supplemental WCAG 2.2 AA / EN 301 549 Scanner", () => {
  it("detects real WCAG 2.2 AA & EAA barriers across DOM and inlined theme CSS without issuing outbound network requests", async () => {
    let honeypotHit = false;
    const server = http.createServer((_req, res) => {
      honeypotHit = true;
      res.writeHead(200);
      res.end("leak");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as { port: number };

    try {
      const brokenStorefrontHtml = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <title>Nordic Atelier Store</title>
</head>
<body>
  <header>
    <h1>Nordic Atelier</h1>
    <h3>Winter Cashmere Drop</h3>
    <button class="icon-cart-btn" tabindex="4"><svg viewBox="0 0 24 24"></svg></button>
    <a href="/search" class="search-link"></a>
  </header>
  <section class="hero">
    <video autoplay src="/hero.mp4"></video>
    <img src="http://127.0.0.1:${addr.port}/ssrf-probe.jpg">
    <img src="https://cdn.shopify.com/s/merino.jpg" alt="IMG_4821.JPG">
    <img src="https://cdn.shopify.com/s/coat.jpg" alt="buy cheap wool coat wool coat sale best wool coat men wool coat discount shopify wool coat">
    <span class="promo-pill">Limited Seasonal Offer</span>
    <button class="carousel-dot" aria-label="Slide 2">•</button>
  </section>
  <form action="/contact">
    <input type="email" name="newsletter_email" placeholder="Enter your email">
  </form>
  <div id="CartDrawer" class="cart-drawer">
    <button class="cart-close">×</button>
  </div>
</body>
</html>`;

      const inlinedThemeCss = `
        button:focus { outline: none; }
        .promo-pill { color: #a3a3a3; background-color: #ffffff; }
        .carousel-dot { width: 14px; height: 14px; }
      `;

      const result = await auditStorefrontDom({
        html: brokenStorefrontHtml,
        urlPath: "/",
        inlinedThemeCss,
      });

      expect(honeypotHit).toBe(false);
      expect(result.findings.length).toBeGreaterThanOrEqual(10);

      const criteria = new Set(result.findings.map((f) => f.wcagCriterion));
      expect(criteria.has("3.1.1")).toBe(true); // missing html lang
      expect(criteria.has("2.4.1")).toBe(true); // missing skip link / main landmark
      expect(criteria.has("1.4.4")).toBe(true); // user-scalable=no viewport zoom lock
      expect(criteria.has("1.1.1")).toBe(true); // missing / filename / keyword-stuffed alt
      expect(criteria.has("4.1.2")).toBe(true); // unlabeled button / input / cart drawer dialog
      expect(criteria.has("1.3.1")).toBe(true); // heading skip h1 -> h3 or form label
      expect(criteria.has("2.4.3")).toBe(true); // positive tabindex
      expect(criteria.has("2.4.7")).toBe(true); // outline: none focus suppression
      expect(criteria.has("1.4.2")).toBe(true); // autoplay video without muted/controls
      expect(criteria.has("1.4.3")).toBe(true); // low CSS contrast #a3a3a3 on #ffffff
      expect(criteria.has("2.5.8")).toBe(true); // <24x24px target size

      const contrastFinding = result.findings.find((f) => f.wcagCriterion === "1.4.3" && f.recommendedAaHex);
      expect(contrastFinding).toBeDefined();
      expect(contrastFinding!.en301549Clause).toBe("9.1.4.3");
      expect(contrastFinding!.recommendedAaHex).toMatch(/^#[0-9a-f]{6}$/i);
    } finally {
      server.close();
    }
  });
});

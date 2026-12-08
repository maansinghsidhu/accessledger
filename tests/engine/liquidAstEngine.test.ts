import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { auditThemeLiquidFiles } from "~/engine/liquidAstEngine";

describe("liquidAstEngine — Official @shopify/liquid-html-parser OS 2.0 AST Scanner", () => {
  it("parses genuine downloaded Shopify/dawn templates cleanly without AST crashes", () => {
    const dawnDir = path.resolve(process.cwd(), "vendor", "shopify-dawn");
    const files = [
      "layout/theme.liquid",
      "sections/header.liquid",
      "snippets/cart-drawer.liquid",
      "assets/base.css",
      "config/settings_data.json",
    ].map((rel) => ({
      filename: rel,
      content: fs.readFileSync(path.join(dawnDir, rel), "utf-8"),
    }));

    const result = auditThemeLiquidFiles(files);
    expect(result.parseErrors).toHaveLength(0);
    expect(result.themeCssBundle.length).toBeGreaterThan(1000);
  });

  it("pinpoints exact line/column numbers for broken Liquid image_tag, icon buttons, form inputs, cart drawer ARIA, and extracts settings_data.json App Embeds", () => {
    const customFiles = [
      {
        filename: "layout/theme.liquid",
        content: `<!doctype html>
<html>
  <head>{{ content_for_header }}</head>
  <body>
    <div id="PageContainer">{{ content_for_layout }}</div>
  </body>
</html>`,
      },
      {
        filename: "sections/featured-product.liquid",
        content: `<section class="featured-prod">
  <h1>{{ product.title }}</h1>
  <h4>{{ product.vendor }}</h4>
  {{ product.featured_image | image_url: width: 800 | image_tag }}
  <img src="{{ 'badge.png' | asset_url }}">
  <button class="qty-btn">{% render 'icon-plus' %}</button>
  <input type="text" name="engraving" placeholder="Custom initials">
  <video autoplay loop src="{{ section.settings.video_url }}"></video>
</section>`,
      },
      {
        filename: "sections/cart-drawer.liquid",
        content: `<div id="CartDrawer" class="drawer">
  <button class="drawer__close"><svg><path d="M0 0"/></svg></button>
</div>`,
      },
      {
        filename: "assets/custom.css",
        content: `.qty-btn:focus { outline: none; }`,
      },
      {
        filename: "config/settings_data.json",
        content: JSON.stringify({
          current: {
            blocks: {
              "111": {
                type: "shopify://apps/klaviyo-email-marketing-sms/blocks/klaviyo-onsite-embed/2632fe16",
                disabled: false,
              },
              "222": {
                type: "shopify://apps/accessibe-accessibility/blocks/overlay-toolbar/99887766",
                disabled: false,
              },
            },
          },
        }),
      },
    ];

    const result = auditThemeLiquidFiles(customFiles);
    expect(result.parseErrors).toHaveLength(0);
    expect(result.detectedAppEmbeds).toHaveLength(2);
    expect(result.detectedAppEmbeds.map((e) => e.appSlug)).toContain("klaviyo-email-marketing-sms");
    expect(result.detectedAppEmbeds.map((e) => e.appSlug)).toContain("accessibe-accessibility");

    const rules = new Set(result.findings.map((f) => f.ruleId));
    expect(rules.has("liquid-html-lang-missing")).toBe(true);
    expect(rules.has("liquid-skip-link-missing")).toBe(true);
    expect(rules.has("liquid-image-tag-missing-alt")).toBe(true);
    expect(rules.has("liquid-img-missing-alt")).toBe(true);
    expect(rules.has("liquid-icon-button-label")).toBe(true);
    expect(rules.has("liquid-input-missing-label")).toBe(true);
    expect(rules.has("liquid-heading-order")).toBe(true);
    expect(rules.has("liquid-cart-drawer-dialog")).toBe(true);
    expect(rules.has("css-focus-outline-suppressed")).toBe(true);

    const iconBtnFinding = result.findings.find(
      (f) => f.ruleId === "liquid-icon-button-label" && f.targetPath === "sections/featured-product.liquid",
    );
    expect(iconBtnFinding?.lineNumber).toBe(6);
    expect(iconBtnFinding?.columnNumber).toBeGreaterThanOrEqual(1);
  });
});

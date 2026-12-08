import { createHash } from "node:crypto";
import { db } from "~/db.server";
import { classifyAltTextQuality } from "~/engine/piiScrubber";
import { computeMediaContentHash } from "./ai.server";
import { runFullShopAccessibilityAudit } from "./auditOrchestrator.server";
import { getOrCreateShopSettings } from "./billing.server";
import { createPublicPortalLink } from "./portal.server";

function escapeXmlText(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildProductIllustrationDataUri(opts: {
  bg1: string;
  bg2: string;
  accent: string;
  label: string;
  code: string;
}): string {
  const safeLabel = escapeXmlText(opts.label);
  const safeCode = escapeXmlText(opts.code);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${opts.bg1}"/>
        <stop offset="100%" stop-color="${opts.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="480" height="360" rx="18" fill="url(#g)"/>
    <circle cx="240" cy="152" r="78" fill="${opts.accent}" fill-opacity="0.18" stroke="${opts.accent}" stroke-width="3"/>
    <rect x="184" y="102" width="112" height="100" rx="16" fill="${opts.accent}" fill-opacity="0.82"/>
    <text x="240" y="276" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="20" font-weight="700" fill="#0f172a">${safeLabel}</text>
    <text x="240" y="304" text-anchor="middle" font-family="monospace" font-size="13" fill="#475569">${safeCode}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function seedDemoDataset(shop: string): Promise<{
  auditRunId: string;
  findingsCount: number;
  vendorTicketsCount: number;
  mediaItemsCount: number;
  rawVerifyPortalToken: string;
}> {
  await getOrCreateShopSettings(shop);

  // Clean previous demo records for idempotent re-seeding
  await db.auditRun.deleteMany({ where: { shop } });
  await db.liquidPatchArtifact.deleteMany({ where: { shop } });
  await db.vendorEscalationTicket.deleteMany({ where: { shop } });
  await db.mediaAltSnapshot.deleteMany({ where: { shop } });
  await db.accessibilityDriftEvent.deleteMany({ where: { shop } });
  await db.accessibilityFeedbackTicket.deleteMany({ where: { shop, intakeChannel: "DEMO_SEED" } });
  await db.publicPortalLink.deleteMany({ where: { shop } });

  await db.shopSettings.update({
    where: { shop },
    data: {
      companyLegalName: "Nordic Atelier Copenhagen ApS",
      accessibilityContactEmail: "compliance@nordicatelier.eu",
      accessibilityContactUrl: `https://${shop}/apps/accessledger/statement`,
      eaaResponseSlaDays: 14,
      defaultLocale: "en",
      sealThemeTone: "EMERALD",
      sealEnabled: true,
      activeThemeName: "Dawn v15.2 (OS 2.0 Custom)",
    },
  });

  // Run genuine two-stage AST + axe-core + colord + app-blame engine on realistic Dawn storefront + 3rd-party apps
  const demoStorefrontHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <title>Nordic Atelier — Sustainable Scandinavian Knitwear & Living</title>
  <script src="https://cdn.judge.me/widget_preloader.js"></script>
  <script src="https://static.klaviyo.com/onsite/js/klaviyo.js"></script>
  <script src="https://config.gorgias.chat/gorgias-chat-bundle.js"></script>
  <script src="https://acsbapp.com/apps/app/dist/js/app.js"></script>
</head>
<body>
  <header class="site-header">
    <h1>Nordic Atelier</h1>
    <h4>Autumn / Winter Merinos</h4>
    <button class="header-search-trigger" tabindex="3"><svg viewBox="0 0 24 24"></svg></button>
  </header>
  <section class="hero-banner">
    <video autoplay loop src="https://cdn.shopify.com/videos/nordic-loom.mp4"></video>
    <span class="seasonal-tag">EU Free Carbon-Neutral Express Delivery</span>
    <button class="slider-dot" aria-label="Slide 2">•</button>
    <img src="https://cdn.shopify.com/s/files/1/merino-hero.jpg" alt="IMG_8842.JPG">
  </section>
  <section class="jdgm-carousel-wrapper">
    <button class="jdgm-Sprev"><i class="jdgm-icon-left"></i></button>
    <button class="jdgm-Snext"><i class="jdgm-icon-right"></i></button>
  </section>
  <div class="klaviyo-form-Win26">
    <input type="email" class="kl-private-input" placeholder="Unlock 15% Private Member Access">
    <button class="klaviyo-close-btn"></button>
  </div>
  <div id="gorgias-chat-container">
    <button class="gorgias-chat-messenger-btn"><svg viewBox="0 0 20 20"></svg></button>
  </div>
  <div id="CartDrawer" class="cart-drawer">
    <button class="drawer-close-icon">×</button>
  </div>
</body>
</html>`;

  const demoThemeFiles = [
    {
      filename: "layout/theme.liquid",
      content: `<!doctype html>
<html>
  <head>{{ content_for_header }}</head>
  <body>
    <div id="PageWrapper">{{ content_for_layout }}</div>
  </body>
</html>`,
    },
    {
      filename: "sections/header.liquid",
      content: `<header class="header">
  <a href="{{ routes.root_url }}" class="header__heading-link">{{ shop.name }}</a>
  <button class="header__icon header__icon--cart">
    {% render 'icon-cart' %}
  </button>
</header>`,
    },
    {
      filename: "sections/main-product.liquid",
      content: `<section class="product-main">
  <h1>{{ product.title }}</h1>
  <h3>{{ product.vendor }}</h3>
  {{ product.featured_image | image_url: width: 1100 | image_tag }}
  <input type="text" name="properties[Monogram]" placeholder="Optional 3-letter monogram">
</section>`,
    },
    {
      filename: "sections/cart-drawer.liquid",
      content: `<div id="CartDrawer" class="drawer">
  <button class="drawer__close">{% render 'icon-close' %}</button>
</div>`,
    },
    {
      filename: "assets/base.css",
      content: `
        .seasonal-tag { color: #94a3b8; background-color: #ffffff; font-size: 14px; }
        .slider-dot { width: 14px; height: 14px; }
        .header__icon:focus { outline: none; }
      `,
    },
    {
      filename: "config/settings_data.json",
      content: JSON.stringify({
        current: {
          blocks: {
            "embed_klaviyo": {
              type: "shopify://apps/klaviyo-email-marketing-sms/blocks/klaviyo-onsite-embed/2632fe16",
              disabled: false,
            },
            "embed_accessibe": {
              type: "shopify://apps/accessibe-accessibility/blocks/overlay-toolbar/99887766",
              disabled: false,
            },
          },
        },
      }),
    },
  ];

  const auditResult = await runFullShopAccessibilityAudit({
    shop,
    triggerType: "DEMO_SEED",
    overridePages: [{ urlPath: "/", html: demoStorefrontHtml }],
    overrideThemeFiles: demoThemeFiles,
  });

  // Seed 9 visual Product Media items for the AI Alt-Text Media Studio
  const demoCatalogMedia = [
    {
      shopifyProductId: "gid://shopify/Product/demo-101",
      shopifyMediaId: "gid://shopify/MediaImage/demo-501",
      productTitle: "Heavyweight Merino Rollneck",
      productHandle: "heavyweight-merino-rollneck",
      productType: "Knitwear",
      vendor: "Nordic Atelier",
      currentShopifyAlt: null,
      suggestedAlt: "Charcoal heavyweight ribbed merino wool rollneck sweater — front studio view",
      syncStatus: "SUGGESTED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#f1f5f9",
        bg2: "#e2e8f0",
        accent: "#334155",
        label: "Merino Rollneck",
        code: "SKU-MRN-101 · Missing Alt",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-102",
      shopifyMediaId: "gid://shopify/MediaImage/demo-502",
      productTitle: "Double-Faced Cashmere Overcoat",
      productHandle: "double-faced-cashmere-overcoat",
      productType: "Outerwear",
      vendor: "Nordic Atelier",
      currentShopifyAlt: "IMG_8842.JPG",
      suggestedAlt: "Tailored camel double-faced cashmere overcoat with horn buttons",
      syncStatus: "SUGGESTED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#fef3c7",
        bg2: "#fde68a",
        accent: "#b45309",
        label: "Cashmere Overcoat",
        code: "IMG_8842.JPG · Filename Stuffed",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-103",
      shopifyMediaId: "gid://shopify/MediaImage/demo-503",
      productTitle: "Vegetable-Tanned Chelsea Boot",
      productHandle: "vegetable-tanned-chelsea-boot",
      productType: "Footwear",
      vendor: "Nordic Atelier",
      currentShopifyAlt:
        "chelsea boot leather chelsea boot buy chelsea boot men chelsea boot sale best chelsea boot",
      suggestedAlt: "Espresso brown vegetable-tanned leather Chelsea boot with crepe sole",
      syncStatus: "SUGGESTED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#ffedd5",
        bg2: "#fed7aa",
        accent: "#9a3412",
        label: "Leather Chelsea Boot",
        code: "SEO Keyword Stuffed Alt",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-104",
      shopifyMediaId: "gid://shopify/MediaImage/demo-504",
      productTitle: "Sculpted Stoneware Pour-Over Carafe",
      productHandle: "stoneware-carafe",
      productType: "Ceramics",
      vendor: "København Clay",
      currentShopifyAlt: "Image of stoneware carafe on oak table",
      suggestedAlt: "Matte ivory stoneware pour-over coffee carafe on natural oak",
      syncStatus: "SUGGESTED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#ecfdf5",
        bg2: "#d1fae5",
        accent: "#047857",
        label: "Stoneware Carafe",
        code: "Redundant 'Image of' Prefix",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-105",
      shopifyMediaId: "gid://shopify/MediaImage/demo-505",
      productTitle: "Hand-Loomed Baby Alpaca Throw",
      productHandle: "baby-alpaca-throw",
      productType: "Home Textiles",
      vendor: "Nordic Atelier",
      currentShopifyAlt: "Oatmeal hand-loomed baby alpaca throw blanket with twisted fringe",
      suggestedAlt: "Oatmeal hand-loomed baby alpaca throw blanket with twisted fringe",
      syncStatus: "SYNCED_TO_SHOPIFY",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#eff6ff",
        bg2: "#dbeafe",
        accent: "#1d4ed8",
        label: "Baby Alpaca Throw",
        code: "WCAG 1.1.1 Verified & Synced",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-106",
      shopifyMediaId: "gid://shopify/MediaImage/demo-506",
      productTitle: "Brushed Solid Brass Atelier Lamp",
      productHandle: "brass-atelier-lamp",
      productType: "Lighting",
      vendor: "Aarhus Metalworks",
      currentShopifyAlt: null,
      suggestedAlt: "Brushed solid brass table lamp with opal glass dome shade",
      syncStatus: "UNSYNCED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#faf5ff",
        bg2: "#f3e8ff",
        accent: "#6d28d9",
        label: "Brass Atelier Lamp",
        code: "SKU-LMP-106 · Missing Alt",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-107",
      shopifyMediaId: "gid://shopify/MediaImage/demo-507",
      productTitle: "Organic Belgian Linen Overshirt",
      productHandle: "belgian-linen-overshirt",
      productType: "Shirting",
      vendor: "Nordic Atelier",
      currentShopifyAlt: "DSC_9014.PNG",
      suggestedAlt: "Sage green organic Belgian linen overshirt with chest patch pockets",
      syncStatus: "SUGGESTED",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#f0fdf4",
        bg2: "#dcfce7",
        accent: "#15803d",
        label: "Belgian Linen Shirt",
        code: "DSC_9014.PNG · Filename Stuffed",
      }),
    },
    {
      shopifyProductId: "gid://shopify/Product/demo-108",
      shopifyMediaId: "gid://shopify/MediaImage/demo-508",
      productTitle: "Lookbook Editorial Divider Ornament",
      productHandle: "editorial-divider-ornament",
      productType: "Theme Asset",
      vendor: "Nordic Atelier",
      currentShopifyAlt: "",
      suggestedAlt: "",
      isDecorative: true,
      syncStatus: "SYNCED_TO_SHOPIFY",
      imageUrl: buildProductIllustrationDataUri({
        bg1: "#f8fafc",
        bg2: "#e2e8f0",
        accent: "#64748b",
        label: "Editorial Divider",
        code: 'Decorative Asset · alt=""',
      }),
    },
  ];

  for (const item of demoCatalogMedia) {
    const isDec = Boolean(item.isDecorative);
    const quality = classifyAltTextQuality(item.currentShopifyAlt, item.productTitle, isDec);
    const hash = computeMediaContentHash({
      imageUrl: item.imageUrl,
      productTitle: item.productTitle,
      productType: item.productType,
      vendor: item.vendor,
    });

    const saved = await db.productMediaAltItem.upsert({
      where: {
        shop_shopifyMediaId: {
          shop,
          shopifyMediaId: item.shopifyMediaId,
        },
      },
      create: {
        shop,
        shopifyProductId: item.shopifyProductId,
        productTitle: item.productTitle,
        productHandle: item.productHandle,
        productType: item.productType,
        vendor: item.vendor,
        shopifyMediaId: item.shopifyMediaId,
        imageUrl: item.imageUrl,
        width: 1200,
        height: 900,
        currentShopifyAlt: item.currentShopifyAlt,
        altIssueType: quality,
        suggestedAlt: item.suggestedAlt,
        isDecorative: isDec,
        aiConfidence: 0.96,
        contentSignatureHash: hash,
        syncStatus: item.syncStatus,
        lastSyncedAt: item.syncStatus === "SYNCED_TO_SHOPIFY" ? new Date() : null,
      },
      update: {
        imageUrl: item.imageUrl,
        currentShopifyAlt: item.currentShopifyAlt,
        altIssueType: quality,
        suggestedAlt: item.suggestedAlt,
        isDecorative: isDec,
        aiConfidence: 0.96,
        syncStatus: item.syncStatus,
      },
    });

    if (item.syncStatus === "SYNCED_TO_SHOPIFY" && !isDec) {
      await db.mediaAltSnapshot.create({
        data: {
          shop,
          mediaAltItemId: saved.id,
          shopifyProductId: saved.shopifyProductId,
          shopifyMediaId: saved.shopifyMediaId,
          previousAlt: "IMG_ALPACA_01.JPG",
          appliedAlt: item.suggestedAlt,
          actor: "AI_STUDIO",
        },
      });
    }
  }

  // Seed 2 realistic EAA Consumer Barrier Feedback tickets with shop-scoped deterministic reference codes (zero multi-tenant P2002 collision)
  const shopHash = createHash("sha256").update(shop.toLowerCase()).digest("hex").toUpperCase();
  const refOpen = `EAA-2026-${shopHash.slice(0, 6)}`;
  const refClosed = `EAA-2026-${shopHash.slice(6, 12)}`;

  await db.accessibilityFeedbackTicket.create({
    data: {
      shop,
      referenceCode: refOpen,
      intakeChannel: "DEMO_SEED",
      locale: "de",
      pagePath: "/products/double-faced-cashmere-overcoat",
      barrierCategory: "KEYBOARD_NAV",
      assistiveTech: "NVDA 2026.1 + Firefox (Windows)",
      sanitizedDescription:
        "Slide-out cart drawer (#CartDrawer) opens without moving keyboard focus inside the dialog, and the close 'x' button announces only 'button' without an aria-label.",
      status: "OPEN",
      slaDueAt: new Date(Date.now() + 11 * 86400_000),
    },
  });

  await db.accessibilityFeedbackTicket.create({
    data: {
      shop,
      referenceCode: refClosed,
      intakeChannel: "DEMO_SEED",
      locale: "fr",
      pagePath: "/collections/knitwear",
      barrierCategory: "SCREEN_READER",
      assistiveTech: "VoiceOver + Safari iOS",
      sanitizedDescription:
        "Product grid images on winter collection announced raw IMG_8842.JPG camera filenames instead of garment descriptions.",
      status: "REMEDIATED",
      merchantResolutionNote: "Synced WCAG 1.1.1 alt text via AccessLedger AI Alt-Text Studio.",
      slaDueAt: new Date(Date.now() + 5 * 86400_000),
      resolvedAt: new Date(),
    },
  });

  // Seed 2 Continuous Drift Guard alerts
  await db.accessibilityDriftEvent.createMany({
    data: [
      {
        shop,
        eventType: "THEME_PUBLISHED_REGRESSION",
        entityId: "gid://shopify/OnlineStoreTheme/1490221",
        entityTitle: "Dawn v15.2 (Holiday Popups Enabled)",
        previousScore: 91,
        newScore: auditResult.auditRun.overallScore,
        detailJson: JSON.stringify({
          cause: "accessiBe overlay & Klaviyo popup App Embeds enabled in settings_data.json",
        }),
      },
      {
        shop,
        eventType: "NEW_PRODUCT_MISSING_ALT",
        entityId: "gid://shopify/Product/demo-106",
        entityTitle: "Brushed Solid Brass Atelier Lamp",
        detailJson: JSON.stringify({ flaggedImageCount: 1, totalImages: 1 }),
      },
    ],
  });

  // Create active Legal / Market Surveillance Verification Portal Link (bypass quota so demo works on Free too)
  const portal = await createPublicPortalLink({
    shop,
    portalType: "LEGAL_VERIFICATION",
    label: "EU Market Surveillance & Legal Counsel Conformance Dossier",
    recipientOrg: "External Legal & EAA Compliance Review",
    expiresInDays: 90,
    bypassQuotaForDemo: true,
  });

  return {
    auditRunId: auditResult.auditRun.id,
    findingsCount: auditResult.findingsCount,
    vendorTicketsCount: auditResult.vendorTicketsCount,
    mediaItemsCount: demoCatalogMedia.length,
    rawVerifyPortalToken: portal.rawToken,
  };
}

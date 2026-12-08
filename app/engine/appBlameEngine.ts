import type {
  AttributedFinding,
  BlameAttributionReport,
  DetectedAppEmbed,
  EngineFinding,
  FindingSeverity,
  PourPrinciple,
  VendorEscalationDraft,
} from "./types";
import { WCAG_RULES_CATALOG } from "./wcagRulesCatalog";

export interface ThirdPartyAppSignature {
  slug: string;
  name: string;
  category:
    | "REVIEWS_UGC"
    | "POPUPS_EMAIL_SMS"
    | "CHAT_SUPPORT"
    | "SUBSCRIPTIONS_UPSELL"
    | "CART_SEARCH"
    | "OVERLAY_WIDGET";
  isOverlayWidget: boolean;
  supportEmail: string | null;
  domPatterns: RegExp[];
  scriptPatterns: RegExp[];
  embedSlugs: string[];
  staticAdvisory?: {
    title: string;
    impactSummary: string;
    remediationHint: string;
    wcagCriterion: string;
    en301549Clause: string;
    pourPrinciple: PourPrinciple;
    severity: FindingSeverity;
  };
}

export const THIRD_PARTY_APP_SIGNATURES: ThirdPartyAppSignature[] = [
  // Ironic Accessibility Overlay Widgets (Litigation Multipliers)
  {
    slug: "accessibe",
    name: "accessiBe Accessibility Overlay",
    category: "OVERLAY_WIDGET",
    isOverlayWidget: true,
    supportEmail: "support@accessibe.com",
    domPatterns: [/\bacsb[-_]/i, /accessibe/i],
    scriptPatterns: [/acsbapp\.com/i, /acsbap\.com/i, /accessibe/i],
    embedSlugs: ["accessibe", "accessibe-accessibility"],
    staticAdvisory: {
      title: "Runtime JS Accessibility Overlay Widget Detected (accessiBe)",
      impactSummary:
        "European Commission EN 301 549 guidance, EDF joint statements, and >20% of US ADA lawsuits flag runtime DOM overlays for failing to fix underlying Liquid/HTML semantics while injecting conflicting ARIA overrides.",
      remediationHint:
        "Disable the accessiBe App Embed / script tag in Online Store > Customize > App Embeds and apply native Liquid/ARIA code patches.",
      wcagCriterion: "4.1.2",
      en301549Clause: "9.4.1.2",
      pourPrinciple: "ROBUST",
      severity: "CRITICAL",
    },
  },
  {
    slug: "userway",
    name: "UserWay Accessibility Widget",
    category: "OVERLAY_WIDGET",
    isOverlayWidget: true,
    supportEmail: "support@userway.org",
    domPatterns: [/\buwy[-_]/i, /userway/i],
    scriptPatterns: [/cdn\.userway\.org/i, /userway/i],
    embedSlugs: ["userway", "userway-accessibility"],
    staticAdvisory: {
      title: "Runtime JS Accessibility Overlay Widget Detected (UserWay)",
      impactSummary:
        "Floating overlay toolbar adds high-z-index focus traps (WCAG 2.2 2.4.11) without remediating native Shopify theme templates or product media alt attributes.",
      remediationHint:
        "Disable the UserWay widget embed and remediate native theme Liquid templates directly.",
      wcagCriterion: "4.1.2",
      en301549Clause: "9.4.1.2",
      pourPrinciple: "ROBUST",
      severity: "CRITICAL",
    },
  },
  {
    slug: "equalweb",
    name: "EqualWeb Accessibility Toolbar",
    category: "OVERLAY_WIDGET",
    isOverlayWidget: true,
    supportEmail: "support@equalweb.com",
    domPatterns: [/nagishli/i, /equalweb/i],
    scriptPatterns: [/nagishli\.com/i, /equalweb\.com/i],
    embedSlugs: ["equalweb"],
    staticAdvisory: {
      title: "Runtime JS Accessibility Overlay Widget Detected (EqualWeb)",
      impactSummary: "Client-side overlay toolbar does not satisfy code-level EN 301 549 Chapter 9 conformance.",
      remediationHint: "Remove EqualWeb script injection and apply native theme Liquid patches.",
      wcagCriterion: "4.1.2",
      en301549Clause: "9.4.1.2",
      pourPrinciple: "ROBUST",
      severity: "CRITICAL",
    },
  },
  {
    slug: "audioeye",
    name: "AudioEye Toolbar Overlay",
    category: "OVERLAY_WIDGET",
    isOverlayWidget: true,
    supportEmail: "support@audioeye.com",
    domPatterns: [/audioeye/i, /\bae-[a-z]/i],
    scriptPatterns: [/audioeye\.com/i, /wsv3cdn\.audioeye/i],
    embedSlugs: ["audioeye"],
    staticAdvisory: {
      title: "Runtime JS Accessibility Overlay Toolbar Detected (AudioEye)",
      impactSummary: "Runtime script mutations create fragile screen-reader race conditions prior to hydration.",
      remediationHint: "Replace runtime script overrides with deterministic OS 2.0 Liquid fixes.",
      wcagCriterion: "4.1.2",
      en301549Clause: "9.4.1.2",
      pourPrinciple: "ROBUST",
      severity: "SERIOUS",
    },
  },
  // Product Reviews & UGC
  {
    slug: "judgeme",
    name: "Judge.me Product Reviews",
    category: "REVIEWS_UGC",
    isOverlayWidget: false,
    supportEmail: "support@judge.me",
    domPatterns: [/\bjdgm[-_]/i, /judgeme/i],
    scriptPatterns: [/cdn\.judge\.me/i, /judgeme/i],
    embedSlugs: ["judgeme", "judge-me-reviews"],
  },
  {
    slug: "yotpo",
    name: "Yotpo Product Reviews & UGC",
    category: "REVIEWS_UGC",
    isOverlayWidget: false,
    supportEmail: "support@yotpo.com",
    domPatterns: [/\byotpo[-_]/i],
    scriptPatterns: [/staticw2\.yotpo\.com/i, /yotpo\.com/i],
    embedSlugs: ["yotpo"],
  },
  {
    slug: "loox",
    name: "Loox Visual Product Reviews",
    category: "REVIEWS_UGC",
    isOverlayWidget: false,
    supportEmail: "support@loox.app",
    domPatterns: [/\bloox[-_]/i, /#loox/i],
    scriptPatterns: [/loox\.io/i],
    embedSlugs: ["loox-reviews", "loox"],
  },
  {
    slug: "okendo",
    name: "Okendo Reviews & Loyalty",
    category: "REVIEWS_UGC",
    isOverlayWidget: false,
    supportEmail: "support@okendo.io",
    domPatterns: [/\boke[-_]/i, /okendo/i],
    scriptPatterns: [/okendo\.io/i],
    embedSlugs: ["okendo", "okendo-reviews"],
  },
  {
    slug: "stamped",
    name: "Stamped.io Reviews",
    category: "REVIEWS_UGC",
    isOverlayWidget: false,
    supportEmail: "support@stamped.io",
    domPatterns: [/\bstamped[-_]/i],
    scriptPatterns: [/stamped\.io/i],
    embedSlugs: ["stamped-reviews", "stamped"],
  },
  // Email / SMS Popups & Marketing
  {
    slug: "klaviyo",
    name: "Klaviyo Email & SMS Popups",
    category: "POPUPS_EMAIL_SMS",
    isOverlayWidget: false,
    supportEmail: "support@klaviyo.com",
    domPatterns: [/\bklaviyo[-_]/i, /\bkl-private[-_]/i],
    scriptPatterns: [/static\.klaviyo\.com/i, /klaviyo\.com/i],
    embedSlugs: ["klaviyo-email-marketing-sms", "klaviyo"],
  },
  {
    slug: "privy",
    name: "Privy Popups & Email",
    category: "POPUPS_EMAIL_SMS",
    isOverlayWidget: false,
    supportEmail: "support@privy.com",
    domPatterns: [/\bprivy[-_]/i, /#privy/i],
    scriptPatterns: [/widget\.privy\.com/i, /privy\.com/i],
    embedSlugs: ["privy"],
  },
  {
    slug: "attentive",
    name: "Attentive SMS Sign-Up Units",
    category: "POPUPS_EMAIL_SMS",
    isOverlayWidget: false,
    supportEmail: "whiteglove@attentivemobile.com",
    domPatterns: [/attentive_overlay/i, /\battentive[-_]/i],
    scriptPatterns: [/attn\.tv/i, /attentivemobile/i],
    embedSlugs: ["attentive"],
  },
  {
    slug: "omnisend",
    name: "Omnisend Popups & Forms",
    category: "POPUPS_EMAIL_SMS",
    isOverlayWidget: false,
    supportEmail: "support@omnisend.com",
    domPatterns: [/\bomnisend[-_]/i],
    scriptPatterns: [/omnisend1\.com/i, /omnisend/i],
    embedSlugs: ["omnisend"],
  },
  // Live Chat & Helpdesk
  {
    slug: "gorgias",
    name: "Gorgias Live Chat Widget",
    category: "CHAT_SUPPORT",
    isOverlayWidget: false,
    supportEmail: "support@gorgias.com",
    domPatterns: [/gorgias-chat/i, /\bgorgias[-_]/i],
    scriptPatterns: [/config\.gorgias\.chat/i, /gorgias\.chat/i],
    embedSlugs: ["gorgias", "gorgias-live-chat"],
  },
  {
    slug: "tidio",
    name: "Tidio Live Chat & AI",
    category: "CHAT_SUPPORT",
    isOverlayWidget: false,
    supportEmail: "support@tidio.net",
    domPatterns: [/tidio-chat/i, /#tidio/i],
    scriptPatterns: [/code\.tidio\.co/i],
    embedSlugs: ["tidio-chat", "tidio"],
  },
  {
    slug: "intercom",
    name: "Intercom Messenger",
    category: "CHAT_SUPPORT",
    isOverlayWidget: false,
    supportEmail: "team@intercom.com",
    domPatterns: [/intercom-container/i, /\bintercom[-_]/i],
    scriptPatterns: [/widget\.intercom\.io/i],
    embedSlugs: ["intercom"],
  },
  {
    slug: "zendesk",
    name: "Zendesk Web Widget",
    category: "CHAT_SUPPORT",
    isOverlayWidget: false,
    supportEmail: "support@zendesk.com",
    domPatterns: [/ze-snippet/i, /zendesk/i],
    scriptPatterns: [/zdassets\.com/i],
    embedSlugs: ["zendesk"],
  },
  {
    slug: "crisp",
    name: "Crisp Chatbox",
    category: "CHAT_SUPPORT",
    isOverlayWidget: false,
    supportEmail: "support@crisp.chat",
    domPatterns: [/crisp-client/i, /\bcrisp[-_]/i],
    scriptPatterns: [/client\.crisp\.chat/i],
    embedSlugs: ["crisp"],
  },
  // Subscriptions & Cart Upsells
  {
    slug: "recharge",
    name: "Recharge Subscriptions Widget",
    category: "SUBSCRIPTIONS_UPSELL",
    isOverlayWidget: false,
    supportEmail: "support@getrecharge.com",
    domPatterns: [/\brc-widget\b/i, /\brc_container\b/i, /recharge/i],
    scriptPatterns: [/rechargecdn\.com/i],
    embedSlugs: ["recharge-subscriptions", "recharge"],
  },
  {
    slug: "rebuy",
    name: "Rebuy Smart Cart & Personalization",
    category: "CART_SEARCH",
    isOverlayWidget: false,
    supportEmail: "support@rebuyengine.com",
    domPatterns: [/\brebuy-cart\b/i, /\brebuy-widget\b/i],
    scriptPatterns: [/cdn\.rebuyengine\.com/i],
    embedSlugs: ["rebuy", "rebuy-personalization-engine"],
  },
  {
    slug: "upcart",
    name: "UpCart Drawer Cart Builder",
    category: "CART_SEARCH",
    isOverlayWidget: false,
    supportEmail: "support@upcart.app",
    domPatterns: [/\bupcart[-_]/i],
    scriptPatterns: [/upcart\.app/i],
    embedSlugs: ["upcart", "upcart-cart-drawer"],
  },
  {
    slug: "boost-ai",
    name: "Boost AI Search & Filter",
    category: "CART_SEARCH",
    isOverlayWidget: false,
    supportEmail: "support@boostcommerce.net",
    domPatterns: [/\bboost-pfs[-_]/i, /\bboost-sd[-_]/i],
    scriptPatterns: [/boostcommerce\.net/i],
    embedSlugs: ["boost-ai-search-filter"],
  },
];

const SEVERITY_PENALTY: Record<FindingSeverity, number> = {
  CRITICAL: 8,
  SERIOUS: 5,
  MODERATE: 3,
  MINOR: 1,
};

function matchDomFindingToApp(finding: EngineFinding): ThirdPartyAppSignature | null {
  if (finding.stage === "THEME_LIQUID_AST") {
    return null;
  }
  const haystack = `${finding.cssSelector ?? ""} ${finding.htmlSnippet}`;
  for (const sig of THIRD_PARTY_APP_SIGNATURES) {
    if (sig.domPatterns.some((rx) => rx.test(haystack))) {
      return sig;
    }
  }
  return null;
}

function clampScore(raw: number): number {
  return Math.max(12, Math.min(100, Math.round(raw)));
}

function buildVendorEscalationMarkdown(
  sig: ThirdPartyAppSignature,
  appFindings: AttributedFinding[],
  scoreDrag: number,
): string {
  const lines: string[] = [
    `# Accessibility & EU Accessibility Act (EN 301 549 / WCAG 2.2 AA) Escalation — ${sig.name}`,
    "",
    `**Vendor:** ${sig.name} (\`${sig.slug}\`)`,
    `**Category:** ${sig.category}`,
    `**Compliance Score Impact:** -${scoreDrag} pts across ${appFindings.length} violation(s)`,
    `**Regulatory Standard:** EU Directive (EU) 2019/882 (European Accessibility Act), EN 301 549 v3.2.1 Chapter 9, WCAG 2.2 Level AA, US ADA Title III`,
    "",
    sig.isOverlayWidget
      ? `> **URGENT LITIGATION NOTICE:** Runtime JavaScript accessibility overlay toolbars do not remediate underlying Shopify Liquid/HTML semantics and are cited in European Disability Forum (EDF), FTC, and ADA Title III enforcement actions. Action required: **Remove runtime overlay script** and apply native code patches.`
      : `Our automated WCAG 2.2 AA & EN 301 549 compliance audit isolated the following accessibility barriers directly to DOM elements injected by **${sig.name}** (separate from our native Online Store 2.0 theme code):`,
    "",
    "## Isolated Failing Selectors & HTML Evidence",
    "",
  ];

  appFindings.forEach((f, idx) => {
    lines.push(
      `### ${idx + 1}. [${f.severity}] ${f.title} (WCAG ${f.wcagCriterion} / EN 301 549 ${f.en301549Clause})`,
      `- **Page / Source:** \`${f.targetPath}\` (\`${f.detectionMethod}\`)`,
      `- **Failing CSS Selector:** \`${f.cssSelector ?? "app-embed-script"}\``,
      `- **Failing HTML Snippet:** \`${f.htmlSnippet}\``,
      `- **Required Code Remediation:** ${f.remediationHint}`,
      "",
    );
  });

  lines.push(
    "Please confirm your engineering remediation timeline or provide an accessible widget configuration update within 14 business days so we can update our EU Accessibility Act Article 13 Conformance Dossier.",
  );

  return lines.join("\n");
}

export function attributeFindingsAndScore(input: {
  findings: EngineFinding[];
  scriptSrcs: string[];
  appEmbeds: DetectedAppEmbed[];
}): BlameAttributionReport {
  const attributedFindings: AttributedFinding[] = [];
  let overlayDetectedSlug: string | null = null;

  // 1. Attribute existing DOM & Liquid findings
  for (const finding of input.findings) {
    const matchedApp = matchDomFindingToApp(finding);
    if (matchedApp) {
      if (matchedApp.isOverlayWidget && !overlayDetectedSlug) {
        overlayDetectedSlug = matchedApp.slug;
      }
      attributedFindings.push({
        ...finding,
        sourceType: "THIRD_PARTY_APP",
        attributedAppSlug: matchedApp.slug,
        attributedAppName: matchedApp.name,
        attributedAppCategory: matchedApp.category,
        isOverlayMultiplier: matchedApp.isOverlayWidget,
      });
    } else {
      attributedFindings.push({
        ...finding,
        sourceType: "THEME_CODE",
        attributedAppSlug: null,
        attributedAppName: null,
        attributedAppCategory: null,
        isOverlayMultiplier: false,
      });
    }
  }

  // 2. Check scriptSrcs and settings_data.json App Embeds for client-JS-injected overlays & apps
  const alreadyAttributedOverlaySlugs = new Set(
    attributedFindings.filter((f) => f.isOverlayMultiplier).map((f) => f.attributedAppSlug),
  );

  for (const sig of THIRD_PARTY_APP_SIGNATURES) {
    const matchedScript = input.scriptSrcs.find((src) =>
      sig.scriptPatterns.some((rx) => rx.test(src)),
    );
    const matchedEmbed = input.appEmbeds.find(
      (emb) =>
        sig.embedSlugs.includes(emb.appSlug) ||
        sig.scriptPatterns.some((rx) => rx.test(emb.appSlug)),
    );

    if ((matchedScript || matchedEmbed) && sig.isOverlayWidget) {
      if (!overlayDetectedSlug) {
        overlayDetectedSlug = sig.slug;
      }
      if (!alreadyAttributedOverlaySlugs.has(sig.slug) && sig.staticAdvisory) {
        const meta = WCAG_RULES_CATALOG["overlay-widget-detected"];
        attributedFindings.push({
          stage: "STOREFRONT_DOM",
          detectionMethod: "APP_EMBED_SIGNATURE",
          ruleId: meta.ruleId,
          wcagCriterion: sig.staticAdvisory.wcagCriterion,
          wcagLevel: "A",
          en301549Clause: sig.staticAdvisory.en301549Clause,
          pourPrinciple: sig.staticAdvisory.pourPrinciple,
          severity: sig.staticAdvisory.severity,
          targetPath: matchedEmbed ? "config/settings_data.json" : "/",
          cssSelector: matchedEmbed ? matchedEmbed.rawTypeUri : `script[src*="${sig.slug}"]`,
          htmlSnippet: matchedScript
            ? `<script src="${matchedScript}"></script>`
            : matchedEmbed!.rawTypeUri,
          title: sig.staticAdvisory.title,
          impactSummary: sig.staticAdvisory.impactSummary,
          remediationHint: sig.staticAdvisory.remediationHint,
          sourceType: "THIRD_PARTY_APP",
          attributedAppSlug: sig.slug,
          attributedAppName: sig.name,
          attributedAppCategory: sig.category,
          isOverlayMultiplier: true,
        });
        alreadyAttributedOverlaySlugs.add(sig.slug);
      }
    }
  }

  // 3. Calculate Native Theme Score vs. Live Storefront Score & POUR Breakdown
  let themePenalty = 0;
  let appPenalty = 0;
  const pourPenalty: Record<PourPrinciple, number> = {
    PERCEIVABLE: 0,
    OPERABLE: 0,
    UNDERSTANDABLE: 0,
    ROBUST: 0,
  };
  const severityCounts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  let themeViolationCount = 0;
  let thirdPartyAppViolationCount = 0;

  const findingsByApp = new Map<string, AttributedFinding[]>();

  for (const f of attributedFindings) {
    const baseWeight = SEVERITY_PENALTY[f.severity];
    const weight = f.isOverlayMultiplier ? baseWeight + 6 : baseWeight;

    if (f.severity === "CRITICAL") severityCounts.critical += 1;
    else if (f.severity === "SERIOUS") severityCounts.serious += 1;
    else if (f.severity === "MODERATE") severityCounts.moderate += 1;
    else severityCounts.minor += 1;

    pourPenalty[f.pourPrinciple] += weight;

    if (f.sourceType === "THEME_CODE") {
      themeViolationCount += 1;
      themePenalty += weight;
    } else {
      thirdPartyAppViolationCount += 1;
      appPenalty += weight;
      if (f.attributedAppSlug) {
        const list = findingsByApp.get(f.attributedAppSlug) ?? [];
        list.push(f);
        findingsByApp.set(f.attributedAppSlug, list);
      }
    }
  }

  // Diminishing-returns curve calibrated so enterprise multi-rule pages differentiate Native Theme vs 3rd-Party Drag clearly
  const computeCurvedScore = (penalty: number): number => {
    if (penalty <= 0) return 100;
    return clampScore(100 - Math.round(74 * (1 - Math.exp(-penalty / 145))));
  };

  const themeNativeScore = computeCurvedScore(themePenalty);
  const overallScore = Math.min(themeNativeScore, computeCurvedScore(themePenalty + appPenalty * 1.45));
  const appAdjustedDrag = Math.max(0, themeNativeScore - overallScore);

  const pourScores = {
    perceivable: computeCurvedScore(pourPenalty.PERCEIVABLE * 1.15),
    operable: computeCurvedScore(pourPenalty.OPERABLE * 1.15),
    understandable: computeCurvedScore(pourPenalty.UNDERSTANDABLE * 1.15),
    robust: computeCurvedScore(pourPenalty.ROBUST * 1.15),
  };

  // 4. Generate Ready-to-Send Vendor Escalation Tickets per attributed app
  const vendorTickets: VendorEscalationDraft[] = [];
  for (const [slug, appFindings] of findingsByApp.entries()) {
    const sig = THIRD_PARTY_APP_SIGNATURES.find((s) => s.slug === slug);
    if (!sig) continue;
    const rawAppPoints = appFindings.reduce(
      (sum, f) => sum + SEVERITY_PENALTY[f.severity] + (f.isOverlayMultiplier ? 6 : 0),
      0,
    );
    const scoreImpactPoints = Math.max(2, Math.min(35, rawAppPoints));
    const ticketSubject = sig.isOverlayWidget
      ? `[EAA / WCAG 2.2 AA Compliance Notice] Removal & Decommissioning of ${sig.name}`
      : `[WCAG 2.2 AA / EN 301 549 Bug Report] ${appFindings.length} Accessibility Violation(s) in ${sig.name}`;

    vendorTickets.push({
      appSlug: sig.slug,
      appName: sig.name,
      appCategory: sig.category,
      isOverlayWidget: sig.isOverlayWidget,
      violationCount: appFindings.length,
      scoreImpactPoints,
      vendorSupportEmail: sig.supportEmail,
      ticketSubject,
      ticketMarkdownBody: buildVendorEscalationMarkdown(sig, appFindings, scoreImpactPoints),
    });
  }

  vendorTickets.sort((a, b) => b.scoreImpactPoints - a.scoreImpactPoints);

  return {
    attributedFindings,
    overallScore,
    themeNativeScore,
    appAdjustedDrag,
    pourScores,
    severityCounts,
    themeViolationCount,
    thirdPartyAppViolationCount,
    overlayDetectedSlug,
    vendorTickets,
  };
}

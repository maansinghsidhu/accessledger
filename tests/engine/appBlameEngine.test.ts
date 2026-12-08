import { describe, expect, it } from "vitest";
import { attributeFindingsAndScore } from "~/engine/appBlameEngine";
import type { EngineFinding } from "~/engine/types";

describe("appBlameEngine — 3rd-Party App Attribution, Broken Overlay Detector & Vendor Escalation Tickets", () => {
  it("separates native theme code issues from 3rd-party app issues, flags ironic overlay widgets, and generates escalation tickets", () => {
    const rawFindings: EngineFinding[] = [
      {
        stage: "THEME_LIQUID_AST",
        detectionMethod: "LIQUID_AST",
        ruleId: "liquid-icon-button-label",
        wcagCriterion: "4.1.2",
        wcagLevel: "A",
        en301549Clause: "9.4.1.2",
        pourPrinciple: "ROBUST",
        severity: "SERIOUS",
        targetPath: "sections/header.liquid",
        lineNumber: 31,
        columnNumber: 5,
        htmlSnippet: '<button class="header__icon">{% render "icon-search" %}</button>',
        title: "Search icon button missing aria-label",
        impactSummary: "Unlabeled search trigger in theme header.",
        remediationHint: 'Add aria-label="Search".',
      },
      {
        stage: "STOREFRONT_DOM",
        detectionMethod: "LIVE_DOM_VIOLATION",
        ruleId: "button-name",
        wcagCriterion: "4.1.2",
        wcagLevel: "A",
        en301549Clause: "9.4.1.2",
        pourPrinciple: "ROBUST",
        severity: "CRITICAL",
        targetPath: "/products/merino",
        cssSelector: ".jdgm-carousel-wrapper > button.jdgm-Sprev",
        htmlSnippet: '<button class="jdgm-Sprev"><i class="jdgm-icon"></i></button>',
        title: "Review carousel button has no accessible text",
        impactSummary: "Screen readers cannot navigate review carousel.",
        remediationHint: 'Add aria-label="Previous review".',
      },
      {
        stage: "STOREFRONT_DOM",
        detectionMethod: "LIVE_DOM_VIOLATION",
        ruleId: "label",
        wcagCriterion: "1.3.1",
        wcagLevel: "A",
        en301549Clause: "9.1.3.1",
        pourPrinciple: "PERCEIVABLE",
        severity: "SERIOUS",
        targetPath: "/",
        cssSelector: ".klaviyo-form-XyZ99 input[type='email']",
        htmlSnippet: '<input class="kl-private-reset" placeholder="Get 15% off">',
        title: "Popup email input missing programmatic label",
        impactSummary: "Placeholder alone is not an accessible label.",
        remediationHint: 'Add aria-label="Email address".',
      },
    ];

    const report = attributeFindingsAndScore({
      findings: rawFindings,
      scriptSrcs: [
        "https://cdn.judge.me/widget_preloader.js",
        "https://static.klaviyo.com/onsite/js/klaviyo.js",
        "https://acsbapp.com/apps/app/dist/js/app.js",
      ],
      appEmbeds: [],
    });

    expect(report.overlayDetectedSlug).toBe("accessibe");
    expect(report.themeNativeScore).toBeGreaterThan(report.overallScore);
    expect(report.appAdjustedDrag).toBe(report.themeNativeScore - report.overallScore);

    const overlayFindings = report.attributedFindings.filter((f) => f.isOverlayMultiplier);
    expect(overlayFindings.length).toBeGreaterThanOrEqual(1);
    expect(overlayFindings[0].detectionMethod).toBe("APP_EMBED_SIGNATURE");

    const appSlugs = report.vendorTickets.map((t) => t.appSlug);
    expect(appSlugs).toContain("judgeme");
    expect(appSlugs).toContain("klaviyo");
    expect(appSlugs).toContain("accessibe");

    const judgeTicket = report.vendorTickets.find((t) => t.appSlug === "judgeme")!;
    expect(judgeTicket.ticketMarkdownBody).toContain(".jdgm-carousel-wrapper");
    expect(judgeTicket.ticketMarkdownBody).toContain("9.4.1.2");
  });
});

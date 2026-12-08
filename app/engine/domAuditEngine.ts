import axe from "axe-core";
import { JSDOM } from "jsdom";
import { analyzeColorContrast } from "./contrastEngine";
import { classifyAltTextQuality } from "./piiScrubber";
import type { EngineFinding, FindingSeverity } from "./types";
import { WCAG_RULES_CATALOG, resolveWcagMetadata } from "./wcagRulesCatalog";

export interface DomAuditInput {
  html: string;
  urlPath: string;
  inlinedThemeCss?: string;
}

export interface DomAuditOutput {
  findings: EngineFinding[];
  scriptSrcs: string[];
  pageTitle: string;
}

interface ParsedCssRule {
  selector: string;
  declarations: Record<string, string>;
  rawBlock: string;
}

function parseSimpleCssRules(cssText: string): ParsedCssRule[] {
  const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: ParsedCssRule[] = [];
  const blockRegex = /([^{}@]+)\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(cleaned)) !== null) {
    const rawSelector = match[1].trim();
    const body = match[2].trim();
    if (!rawSelector || rawSelector.startsWith("@")) continue;

    const declarations: Record<string, string> = {};
    for (const part of body.split(";")) {
      const colonIdx = part.indexOf(":");
      if (colonIdx <= 0) continue;
      const prop = part.slice(0, colonIdx).trim().toLowerCase();
      const val = part
        .slice(colonIdx + 1)
        .replace(/!important/gi, "")
        .trim();
      if (prop && val) {
        declarations[prop] = val;
      }
    }

    for (const sel of rawSelector.split(",")) {
      const trimmedSel = sel.trim();
      if (trimmedSel) {
        rules.push({
          selector: trimmedSel,
          declarations,
          rawBlock: `${trimmedSel} { ${body} }`,
        });
      }
    }
  }
  return rules;
}

function parseInlineStyle(styleAttr: string | null): Record<string, string> {
  const map: Record<string, string> = {};
  if (!styleAttr) return map;
  for (const part of styleAttr.split(";")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).replace(/!important/gi, "").trim();
    if (prop && val) map[prop] = val;
  }
  return map;
}

function parsePxDimension(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)px$/i);
  return m ? Number(m[1]) : null;
}

function buildElementSelector(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const classes = Array.from(el.classList).slice(0, 2);
  if (classes.length > 0) return `${tag}.${classes.join(".")}`;
  return tag;
}

function truncateHtml(html: string, maxLen = 240): string {
  const compact = html.replace(/\s+/g, " ").trim();
  return compact.length <= maxLen ? compact : `${compact.slice(0, maxLen - 3)}...`;
}

function mapAxeImpactToSeverity(impact?: string | null): FindingSeverity {
  switch (impact) {
    case "critical":
      return "CRITICAL";
    case "serious":
      return "SERIOUS";
    case "moderate":
      return "MODERATE";
    default:
      return "MINOR";
  }
}

export async function auditStorefrontDom(input: DomAuditInput): Promise<DomAuditOutput> {
  // Security: external resource fetching is NOT configured, and only trusted axe-core is evaluated via outside-only
  const dom = new JSDOM(input.html, {
    url: `https://verified-store.myshopify.com${input.urlPath.startsWith("/") ? input.urlPath : `/${input.urlPath}`}`,
    runScripts: "outside-only",
  });

  const { window } = dom;
  const { document } = window;

  try {
    if (input.inlinedThemeCss && input.inlinedThemeCss.trim().length > 0) {
      const styleEl = document.createElement("style");
      styleEl.setAttribute("data-inlined-theme-asset", "true");
      styleEl.textContent = input.inlinedThemeCss;
      document.head.appendChild(styleEl);
    }

    const scriptSrcs = Array.from(document.querySelectorAll("script[src]"))
      .map((s) => s.getAttribute("src")?.trim() ?? "")
      .filter(Boolean);

    const pageTitle = document.title || input.urlPath;
    const findings: EngineFinding[] = [];
    const seenFingerprints = new Set<string>();

    const pushUniqueFinding = (finding: EngineFinding) => {
      const key = `${finding.wcagCriterion}|${finding.ruleId}|${finding.cssSelector ?? ""}|${finding.htmlSnippet.slice(0, 80)}`;
      if (seenFingerprints.has(key)) return;
      seenFingerprints.add(key);
      findings.push(finding);
    };

    // 1. Run Deque axe-core WCAG 2.0 / 2.1 / 2.2 A & AA rules inside JSDOM
    (window.HTMLCanvasElement.prototype as unknown as { getContext: () => null }).getContext =
      () => null;
    window.eval(axe.source);
    const axeInstance = (window as unknown as {
      axe: {
        run: (
          ctx: Document,
          opts: Record<string, unknown>,
        ) => Promise<{
          violations: Array<{
            id: string;
            impact?: string | null;
            help: string;
            description: string;
            tags: string[];
            nodes: Array<{
              html: string;
              target: Array<string | string[]>;
              failureSummary?: string;
            }>;
          }>;
        }>;
      };
    }).axe;

    const axeResults = await axeInstance.run(document, {
      preload: false,
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
      },
      rules: {
        // JSDOM lacks a 2D canvas rasterizer; our colord contrastEngine handles CSS & inline contrast deterministically below
        "color-contrast": { enabled: false },
      },
    });

    for (const violation of axeResults.violations) {
      const meta = resolveWcagMetadata(violation.id, violation.tags, violation.help);
      for (const node of violation.nodes.slice(0, 12)) {
        const selector = node.target
          .map((t) => (Array.isArray(t) ? t.join(" ") : t))
          .join(" ");
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: violation.id,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: mapAxeImpactToSeverity(violation.impact) || meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: selector || undefined,
          htmlSnippet: truncateHtml(node.html),
          title: meta.title,
          impactSummary: violation.description || node.failureSummary || meta.title,
          remediationHint: meta.remediationHint,
        });
      }
    }

    // 2. Supplemental Deterministic WCAG 2.2 AA & E-Commerce Checks
    // 2a. Skip-to-content link & <main> landmark (WCAG 2.4.1)
    const hasSkipLink = Boolean(
      document.querySelector(
        'a[href^="#MainContent"], a[href^="#main"], a.skip-to-content-link, a[class*="skip"]',
      ),
    );
    const hasMainLandmark = Boolean(document.querySelector('main, [role="main"]'));
    if (!hasSkipLink || !hasMainLandmark) {
      const meta = WCAG_RULES_CATALOG["bypass"];
      pushUniqueFinding({
        stage: "STOREFRONT_DOM",
        detectionMethod: "LIVE_DOM_VIOLATION",
        ruleId: "bypass",
        wcagCriterion: meta.wcagCriterion,
        wcagLevel: meta.wcagLevel,
        en301549Clause: meta.en301549Clause,
        pourPrinciple: meta.pourPrinciple,
        severity: meta.defaultSeverity,
        targetPath: input.urlPath,
        cssSelector: "body",
        htmlSnippet: "<body> (missing skip-to-main-content link or <main> landmark)",
        title: meta.title,
        impactSummary: "Keyboard and screen-reader shoppers must tab through every navigation item on every page load.",
        remediationHint: meta.remediationHint,
      });
    }

    // 2b. Alt-text quality (filename stuffing & keyword stuffing)
    for (const img of Array.from(document.querySelectorAll("img"))) {
      const hasAlt = img.hasAttribute("alt");
      const altVal = img.getAttribute("alt");
      if (!hasAlt) {
        const meta = WCAG_RULES_CATALOG["image-alt"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: "image-alt",
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(img),
          htmlSnippet: truncateHtml(img.outerHTML),
          title: meta.title,
          impactSummary: "Screen readers fall back to reading raw CDN asset URLs aloud.",
          remediationHint: meta.remediationHint,
        });
      } else if (altVal && altVal.trim().length > 0) {
        const quality = classifyAltTextQuality(altVal);
        if (quality === "FILENAME_STUFFED") {
          const meta = WCAG_RULES_CATALOG["alt-filename-stuffed"];
          pushUniqueFinding({
            stage: "STOREFRONT_DOM",
            detectionMethod: "LIVE_DOM_VIOLATION",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: input.urlPath,
            cssSelector: buildElementSelector(img),
            htmlSnippet: truncateHtml(img.outerHTML),
            title: meta.title,
            impactSummary: `Alt attribute "${altVal}" exposes a raw camera/asset filename.`,
            remediationHint: meta.remediationHint,
          });
        } else if (quality === "KEYWORD_STUFFED" || quality === "REDUNDANT_PREFIX") {
          const meta = WCAG_RULES_CATALOG["alt-keyword-stuffed"];
          pushUniqueFinding({
            stage: "STOREFRONT_DOM",
            detectionMethod: "LIVE_DOM_VIOLATION",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: input.urlPath,
            cssSelector: buildElementSelector(img),
            htmlSnippet: truncateHtml(img.outerHTML),
            title: meta.title,
            impactSummary: "Alt text contains repetitive SEO keyword stuffing or redundant 'Image of' prefix.",
            remediationHint: meta.remediationHint,
          });
        }
      }
    }

    // 2c. Heading hierarchy jumps (h1 -> h3 etc.)
    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    let prevLevel = 0;
    for (const h of headings) {
      const level = Number(h.tagName.slice(1));
      if (prevLevel > 0 && level > prevLevel + 1) {
        const meta = WCAG_RULES_CATALOG["heading-order"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: "heading-order",
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(h),
          htmlSnippet: truncateHtml(h.outerHTML),
          title: meta.title,
          impactSummary: `Document jumps from <h${prevLevel}> directly to <h${level}>.`,
          remediationHint: meta.remediationHint,
        });
      }
      prevLevel = level;
    }

    // 2d. Positive tabindex traps (WCAG 2.4.3)
    for (const el of Array.from(document.querySelectorAll("[tabindex]"))) {
      const val = Number(el.getAttribute("tabindex"));
      if (Number.isFinite(val) && val > 0) {
        const meta = WCAG_RULES_CATALOG["tabindex"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: "tabindex",
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(el),
          htmlSnippet: truncateHtml(el.outerHTML),
          title: meta.title,
          impactSummary: `tabindex="${val}" hijacks sequential keyboard navigation.`,
          remediationHint: meta.remediationHint,
        });
      }
    }

    // 2e. Autoplay video/audio & missing captions (WCAG 1.4.2 & 1.2.2)
    for (const media of Array.from(document.querySelectorAll("video, audio"))) {
      if (media.hasAttribute("autoplay") && !media.hasAttribute("muted")) {
        const meta = WCAG_RULES_CATALOG["media-autoplay"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(media),
          htmlSnippet: truncateHtml(media.outerHTML),
          title: meta.title,
          impactSummary: "Unmuted autoplaying media interferes with screen-reader speech synthesis.",
          remediationHint: meta.remediationHint,
        });
      }
      if (media.tagName.toLowerCase() === "video" && !media.querySelector('track[kind="captions"], track[kind="subtitles"]')) {
        const meta = WCAG_RULES_CATALOG["video-caption"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(media),
          htmlSnippet: truncateHtml(media.outerHTML),
          title: meta.title,
          impactSummary: "Deaf and hard-of-hearing shoppers lack captions for product/hero video.",
          remediationHint: meta.remediationHint,
        });
      }
    }

    // 2f. Checkout-adjacent Cart Drawer dialog ARIA barriers
    for (const drawer of Array.from(
      document.querySelectorAll('#CartDrawer, cart-drawer, .cart-drawer, [id*="cart-drawer" i]'),
    )) {
      const role = drawer.getAttribute("role");
      const ariaModal = drawer.getAttribute("aria-modal");
      const hasDialogChild = Boolean(drawer.querySelector('[role="dialog"]'));
      if (role !== "dialog" && !hasDialogChild) {
        const meta = WCAG_RULES_CATALOG["cart-drawer-dialog"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(drawer),
          htmlSnippet: truncateHtml(drawer.outerHTML),
          title: meta.title,
          impactSummary: `Cart drawer lacks role="dialog" and aria-modal="true" (found role=${role ?? "none"}, aria-modal=${ariaModal ?? "none"}).`,
          remediationHint: meta.remediationHint,
        });
      }
    }

    // 2g. Accessible authentication check (WCAG 2.2 AA 3.3.8)
    for (const pwInput of Array.from(document.querySelectorAll('input[type="password"]'))) {
      if (
        pwInput.getAttribute("onpaste")?.includes("false") ||
        pwInput.getAttribute("autocomplete") === "off"
      ) {
        const meta = WCAG_RULES_CATALOG["accessible-auth"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: buildElementSelector(pwInput),
          htmlSnippet: truncateHtml(pwInput.outerHTML),
          title: meta.title,
          impactSummary: "Customer login input blocks password-manager autofill or clipboard paste.",
          remediationHint: meta.remediationHint,
        });
      }
    }

    // 3. CSS & Inline Style Analysis: Contrast (1.4.3), Focus Outline Suppression (2.4.7), and 24x24 Target Size (2.5.8)
    const allCssText = Array.from(document.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n");
    const parsedCssRules = parseSimpleCssRules(allCssText);
    const hasFocusVisibleRule = /:focus-visible\b/i.test(allCssText);

    for (const rule of parsedCssRules) {
      // Focus suppression check
      const outlineVal = (rule.declarations["outline"] ?? "").trim().toLowerCase();
      if (
        (outlineVal === "none" || outlineVal === "0" || outlineVal === "0px") &&
        !rule.declarations["box-shadow"] &&
        !rule.declarations["border-color"] &&
        !hasFocusVisibleRule
      ) {
        const meta = WCAG_RULES_CATALOG["css-focus-outline-suppressed"];
        pushUniqueFinding({
          stage: "STOREFRONT_DOM",
          detectionMethod: "LIVE_DOM_VIOLATION",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: input.urlPath,
          cssSelector: rule.selector,
          htmlSnippet: truncateHtml(rule.rawBlock),
          title: meta.title,
          impactSummary: `Selector "${rule.selector}" removes visible keyboard focus indicator.`,
          remediationHint: meta.remediationHint,
        });
      }

      // Contrast check on CSS rules setting foreground color
      const fg = rule.declarations["color"];
      const bg = rule.declarations["background-color"] ?? rule.declarations["background"];
      if (fg && bg && !fg.includes("var(") && !bg.includes("var(")) {
        const cleanSelector = rule.selector.replace(/:+[a-z-]+(\([^)]*\))?/gi, "").trim();
        let matchedElements: Element[] = [];
        if (cleanSelector) {
          try {
            matchedElements = Array.from(document.querySelectorAll(cleanSelector));
          } catch {
            matchedElements = [];
          }
        }
        if (matchedElements.length > 0) {
          const sampleEl = matchedElements[0];
          const isLarge = /^H[1-3]$/.test(sampleEl.tagName) || (parsePxDimension(rule.declarations["font-size"]) ?? 16) >= 24;
          const contrast = analyzeColorContrast(fg, bg, { isLargeText: isLarge });
          if (contrast && !contrast.passesAa) {
            const meta = WCAG_RULES_CATALOG["color-contrast"];
            pushUniqueFinding({
              stage: "STOREFRONT_DOM",
              detectionMethod: "LIVE_DOM_VIOLATION",
              ruleId: meta.ruleId,
              wcagCriterion: meta.wcagCriterion,
              wcagLevel: meta.wcagLevel,
              en301549Clause: meta.en301549Clause,
              pourPrinciple: meta.pourPrinciple,
              severity: meta.defaultSeverity,
              targetPath: input.urlPath,
              cssSelector: cleanSelector,
              htmlSnippet: truncateHtml(sampleEl.outerHTML),
              foregroundHex: contrast.foregroundHex,
              backgroundHex: contrast.backgroundHex,
              measuredContrastRatio: contrast.ratio,
              recommendedAaHex: contrast.recommendedAaHex ?? undefined,
              recommendedAaaHex: contrast.recommendedAaaHex ?? undefined,
              title: `${meta.title} (${contrast.ratio}:1 vs ${contrast.requiredRatio}:1)`,
              impactSummary: `Foreground ${contrast.foregroundHex} on ${contrast.backgroundHex} yields ${contrast.ratio}:1 contrast.`,
              remediationHint: `Update color to ${contrast.recommendedAaHex} (AA ≥${contrast.requiredRatio}:1) or ${contrast.recommendedAaaHex} (AAA).`,
            });
          }
        }
      }

      // WCAG 2.2 AA 2.5.8 Target Size (< 24x24 CSS px) on interactive selectors
      const widthPx = parsePxDimension(rule.declarations["width"]);
      const heightPx = parsePxDimension(rule.declarations["height"]);
      if ((widthPx !== null && widthPx < 24) || (heightPx !== null && heightPx < 24)) {
        const cleanSel = rule.selector.replace(/:+[a-z-]+/gi, "").trim();
        let interactiveMatches: Element[] = [];
        if (cleanSel) {
          try {
            interactiveMatches = Array.from(document.querySelectorAll(cleanSel)).filter((el) =>
              el.matches('button, a[href], input, [role="button"], [tabindex]'),
            );
          } catch {
            interactiveMatches = [];
          }
        }
        if (interactiveMatches.length > 0) {
          const meta = WCAG_RULES_CATALOG["target-size-minimum"];
          pushUniqueFinding({
            stage: "STOREFRONT_DOM",
            detectionMethod: "LIVE_DOM_VIOLATION",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: input.urlPath,
            cssSelector: cleanSel,
            htmlSnippet: truncateHtml(interactiveMatches[0].outerHTML),
            title: meta.title,
            impactSummary: `Interactive control "${cleanSel}" measures ${widthPx ?? "?"}×${heightPx ?? "?"}px (< 24×24px minimum).`,
            remediationHint: meta.remediationHint,
          });
        }
      }
    }

    // Also inspect inline style="" contrast & target size on interactive/text elements
    for (const el of Array.from(document.querySelectorAll("[style]"))) {
      const styleMap = parseInlineStyle(el.getAttribute("style"));
      if (styleMap["color"] && (styleMap["background-color"] || styleMap["background"])) {
        const contrast = analyzeColorContrast(
          styleMap["color"],
          styleMap["background-color"] ?? styleMap["background"],
        );
        if (contrast && !contrast.passesAa) {
          const meta = WCAG_RULES_CATALOG["color-contrast"];
          pushUniqueFinding({
            stage: "STOREFRONT_DOM",
            detectionMethod: "LIVE_DOM_VIOLATION",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: input.urlPath,
            cssSelector: buildElementSelector(el),
            htmlSnippet: truncateHtml(el.outerHTML),
            foregroundHex: contrast.foregroundHex,
            backgroundHex: contrast.backgroundHex,
            measuredContrastRatio: contrast.ratio,
            recommendedAaHex: contrast.recommendedAaHex ?? undefined,
            recommendedAaaHex: contrast.recommendedAaaHex ?? undefined,
            title: `${meta.title} (${contrast.ratio}:1)`,
            impactSummary: `Inline color ${contrast.foregroundHex} on ${contrast.backgroundHex} fails WCAG 1.4.3.`,
            remediationHint: `Change inline color to ${contrast.recommendedAaHex}.`,
          });
        }
      }
      if (el.matches('button, a[href], input, [role="button"]')) {
        const w = parsePxDimension(styleMap["width"]);
        const h = parsePxDimension(styleMap["height"]);
        if ((w !== null && w < 24) || (h !== null && h < 24)) {
          const meta = WCAG_RULES_CATALOG["target-size-minimum"];
          pushUniqueFinding({
            stage: "STOREFRONT_DOM",
            detectionMethod: "LIVE_DOM_VIOLATION",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: input.urlPath,
            cssSelector: buildElementSelector(el),
            htmlSnippet: truncateHtml(el.outerHTML),
            title: meta.title,
            impactSummary: `Inline interactive target measures ${w ?? "?"}×${h ?? "?"}px (< 24×24px).`,
            remediationHint: meta.remediationHint,
          });
        }
      }
    }

    return {
      findings,
      scriptSrcs,
      pageTitle,
    };
  } finally {
    window.close();
  }
}

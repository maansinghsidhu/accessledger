import { toTolerantLiquidHtmlAST, walk } from "@shopify/liquid-html-parser";
import type { DetectedAppEmbed, EngineFinding } from "./types";
import { WCAG_RULES_CATALOG } from "./wcagRulesCatalog";

export interface ThemeFileEntry {
  filename: string;
  content: string;
}

export interface LiquidAstAuditResult {
  findings: EngineFinding[];
  detectedAppEmbeds: DetectedAppEmbed[];
  themeCssBundle: string;
  parseErrors: Array<{ filename: string; message: string }>;
}

interface AnyAstNode {
  type: string;
  name?: unknown;
  attributes?: AnyAstNode[];
  children?: AnyAstNode[];
  value?: unknown;
  markup?: unknown;
  position?: { start: number; end: number };
}

function buildLineIndex(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

function offsetToLineCol(lineStarts: number[], offset: number): { line: number; col: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const lineIdx = Math.max(0, high);
  return {
    line: lineIdx + 1,
    col: offset - lineStarts[lineIdx] + 1,
  };
}

function extractNodeNameString(nameField: unknown, source: string): string {
  if (typeof nameField === "string") return nameField.toLowerCase();
  if (Array.isArray(nameField)) {
    return nameField
      .map((part: AnyAstNode) => {
        if (typeof part?.value === "string") return part.value;
        if (part?.position) return source.slice(part.position.start, part.position.end);
        return "";
      })
      .join("")
      .trim()
      .toLowerCase();
  }
  return "";
}

function getAttributeMap(attrs: AnyAstNode[] | undefined, source: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(attrs)) return map;

  for (const attr of attrs) {
    const attrName = extractNodeNameString(attr.name, source);
    if (!attrName) continue;
    if (Array.isArray(attr.value)) {
      const val = attr.value
        .map((v: AnyAstNode) => {
          if (typeof v?.value === "string") return v.value;
          if (v?.position) return source.slice(v.position.start, v.position.end);
          return "";
        })
        .join("");
      map.set(attrName, val);
    } else {
      map.set(attrName, "");
    }
  }
  return map;
}

function extractOpeningTagSnippet(node: AnyAstNode, source: string): string {
  if (!node.position) return "";
  const raw = source.slice(node.position.start, Math.min(source.length, node.position.end));
  const closeBracket = raw.indexOf(">");
  const snippet = closeBracket >= 0 ? raw.slice(0, Math.min(raw.length, closeBracket + 180)) : raw.slice(0, 180);
  return snippet.replace(/\s+/g, " ").trim();
}

function parseSettingsDataAppEmbeds(rawContent: string): DetectedAppEmbed[] {
  // Shopify config/settings_data.json often begins with a /* ... */ comment header
  const stripped = rawContent.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "").trim();
  if (!stripped) return [];

  try {
    const parsed = JSON.parse(stripped) as {
      current?: {
        blocks?: Record<string, { type?: string; disabled?: boolean }>;
      };
    };
    const blocks = parsed?.current?.blocks ?? {};
    const embeds: DetectedAppEmbed[] = [];

    for (const [blockId, block] of Object.entries(blocks)) {
      if (!block || block.disabled === true || typeof block.type !== "string") continue;
      // Format: shopify://apps/<app-slug>/blocks/<block-type>/<uuid>
      const m = block.type.match(/^shopify:\/\/apps\/([^/]+)\/blocks\/([^/]+)/i);
      if (m) {
        embeds.push({
          blockId,
          appSlug: m[1].toLowerCase(),
          blockType: m[2],
          rawTypeUri: block.type,
        });
      }
    }
    return embeds;
  } catch {
    return [];
  }
}

function elementInnerVisibleText(node: AnyAstNode, source: string): {
  hasVisibleText: boolean;
  rendersIconOnly: boolean;
} {
  if (!node.position) return { hasVisibleText: false, rendersIconOnly: false };
  const rawInner = source.slice(node.position.start, node.position.end);
  const rendersIcon =
    /render\s+['"]icon-[^'"]+['"]/i.test(rawInner) ||
    /include\s+['"]icon-[^'"]+['"]/i.test(rawInner) ||
    /<svg\b/i.test(rawInner);

  const hasVisuallyHiddenLabel =
    /visually-hidden|sr-only|screen-reader/i.test(rawInner) ||
    /\{\{\s*['"][^'"]+['"]\s*\|\s*t\s*\}\}/i.test(rawInner);

  // Strip HTML tags, <svg>...</svg>, and Liquid {% render 'icon-...' %} to inspect plain text
  const textOnly = rawInner
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/\{%-?\s*(?:render|include)\s+['"]icon-[^'"]+['"][^%]*%\}/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\{%[\s\S]*?%\}/g, "")
    .trim();

  const hasVisibleText = textOnly.length > 0 || hasVisuallyHiddenLabel;
  return {
    hasVisibleText,
    rendersIconOnly: rendersIcon && !hasVisibleText,
  };
}

export function auditThemeLiquidFiles(files: ThemeFileEntry[]): LiquidAstAuditResult {
  const findings: EngineFinding[] = [];
  const detectedAppEmbeds: DetectedAppEmbed[] = [];
  const cssChunks: string[] = [];
  const parseErrors: Array<{ filename: string; message: string }> = [];

  for (const file of files) {
    const lowerName = file.filename.toLowerCase().replace(/\\/g, "/");

    if (lowerName.endsWith("settings_data.json")) {
      detectedAppEmbeds.push(...parseSettingsDataAppEmbeds(file.content));
      continue;
    }

    if (lowerName.endsWith(".css")) {
      cssChunks.push(file.content);
      const lineStarts = buildLineIndex(file.content);
      const hasFocusVisible = /:focus-visible\b/i.test(file.content);
      const outlineRegex = /([^{}\n]+)\{[^}]*\boutline\s*:\s*(?:none|0(?:px)?)\b[^}]*\}/gi;
      let match: RegExpExecArray | null;
      while ((match = outlineRegex.exec(file.content)) !== null) {
        const block = match[0];
        if (!hasFocusVisible && !/box-shadow|border/i.test(block)) {
          const pos = offsetToLineCol(lineStarts, match.index);
          const meta = WCAG_RULES_CATALOG["css-focus-outline-suppressed"];
          findings.push({
            stage: "THEME_LIQUID_AST",
            detectionMethod: "LIQUID_AST",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: file.filename,
            lineNumber: pos.line,
            columnNumber: pos.col,
            cssSelector: match[1].trim(),
            htmlSnippet: block.replace(/\s+/g, " ").trim().slice(0, 220),
            title: meta.title,
            impactSummary: `Stylesheet ${file.filename}:${pos.line} suppresses keyboard focus outline.`,
            remediationHint: meta.remediationHint,
          });
        }
      }
      continue;
    }

    if (!lowerName.endsWith(".liquid")) {
      continue;
    }

    const lineStarts = buildLineIndex(file.content);
    let ast: unknown;
    try {
      ast = toTolerantLiquidHtmlAST(file.content);
    } catch (err) {
      parseErrors.push({
        filename: file.filename,
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    // Collect explicit <label for="..."> targets within this template
    const labeledIds = new Set<string>();
    const headingLevels: Array<{ level: number; node: AnyAstNode }> = [];
    let sawHtmlTag = false;
    let htmlHasLang = false;
    let sawSkipLink = false;

    walk(ast as Parameters<typeof walk>[0], (rawNode) => {
      const node = rawNode as unknown as AnyAstNode;
      if (
        node.type === "HtmlElement" ||
        node.type === "HtmlVoidElement" ||
        node.type === "HtmlSelfClosingElement"
      ) {
        const tag = extractNodeNameString(node.name, file.content);
        const attrs = getAttributeMap(node.attributes, file.content);

        if (tag === "label" && attrs.get("for")) {
          labeledIds.add(attrs.get("for")!.trim());
        }
        if (tag === "html") {
          sawHtmlTag = true;
          if (attrs.has("lang") && (attrs.get("lang") ?? "").trim().length > 0) {
            htmlHasLang = true;
          }
        }
        if (
          tag === "a" &&
          ((attrs.get("href") ?? "").startsWith("#Main") ||
            (attrs.get("href") ?? "").startsWith("#main") ||
            (attrs.get("class") ?? "").includes("skip"))
        ) {
          sawSkipLink = true;
        }
        if (/^h[1-6]$/.test(tag)) {
          headingLevels.push({ level: Number(tag.slice(1)), node });
        }
      }
    });

    if (lowerName === "layout/theme.liquid") {
      if (sawHtmlTag && !htmlHasLang) {
        const meta = WCAG_RULES_CATALOG["liquid-html-lang-missing"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: 2,
          columnNumber: 1,
          htmlSnippet: "<html>",
          title: meta.title,
          impactSummary: "Root <html> tag in layout/theme.liquid omits dynamic request.locale.iso_code.",
          remediationHint: meta.remediationHint,
        });
      }
      if (!sawSkipLink && !/skip-to-content|skip_to_text/i.test(file.content)) {
        const meta = WCAG_RULES_CATALOG["liquid-skip-link-missing"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: 1,
          columnNumber: 1,
          htmlSnippet: "<body>",
          title: meta.title,
          impactSummary: "Main theme layout omits a keyboard bypass skip-to-content link.",
          remediationHint: meta.remediationHint,
        });
      }
    }

    // Check sequential heading jumps inside section/template files
    for (let i = 1; i < headingLevels.length; i++) {
      const prev = headingLevels[i - 1];
      const curr = headingLevels[i];
      if (curr.level > prev.level + 1 && curr.node.position) {
        const pos = offsetToLineCol(lineStarts, curr.node.position.start);
        const meta = WCAG_RULES_CATALOG["liquid-heading-order"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: pos.line,
          columnNumber: pos.col,
          htmlSnippet: extractOpeningTagSnippet(curr.node, file.content),
          title: meta.title,
          impactSummary: `Heading level jumps from <h${prev.level}> to <h${curr.level}> in ${file.filename}:${pos.line}.`,
          remediationHint: meta.remediationHint,
        });
      }
    }

    // Main AST traversal for elements and Liquid image_tag drops
    walk(ast as Parameters<typeof walk>[0], (rawNode) => {
      const node = rawNode as unknown as AnyAstNode;
      if (!node.position) return;

      if (node.type === "LiquidVariableOutput") {
        const rawDrop = file.content.slice(node.position.start, node.position.end);
        if (/\|\s*image_tag\b/.test(rawDrop) && !/\balt\s*:/.test(rawDrop)) {
          const pos = offsetToLineCol(lineStarts, node.position.start);
          const meta = WCAG_RULES_CATALOG["liquid-image-tag-missing-alt"];
          findings.push({
            stage: "THEME_LIQUID_AST",
            detectionMethod: "LIQUID_AST",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: file.filename,
            lineNumber: pos.line,
            columnNumber: pos.col,
            htmlSnippet: rawDrop.replace(/\s+/g, " ").trim().slice(0, 220),
            title: meta.title,
            impactSummary: `Liquid image_tag filter at ${file.filename}:${pos.line} omits an explicit alt fallback.`,
            remediationHint: meta.remediationHint,
          });
        }
        return;
      }

      if (
        node.type !== "HtmlElement" &&
        node.type !== "HtmlVoidElement" &&
        node.type !== "HtmlSelfClosingElement"
      ) {
        return;
      }

      const tag = extractNodeNameString(node.name, file.content);
      const attrs = getAttributeMap(node.attributes, file.content);
      const pos = offsetToLineCol(lineStarts, node.position.start);

      // 1. <img> without alt attribute
      if (tag === "img" && !attrs.has("alt")) {
        const meta = WCAG_RULES_CATALOG["liquid-img-missing-alt"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: pos.line,
          columnNumber: pos.col,
          htmlSnippet: extractOpeningTagSnippet(node, file.content),
          title: meta.title,
          impactSummary: `<img> at ${file.filename}:${pos.line} lacks an alt attribute.`,
          remediationHint: meta.remediationHint,
        });
      }

      // 2. Icon-only <button> or <a> without aria-label / aria-labelledby
      if ((tag === "button" || tag === "a") && !attrs.has("aria-label") && !attrs.has("aria-labelledby")) {
        const { rendersIconOnly } = elementInnerVisibleText(node, file.content);
        if (rendersIconOnly) {
          const meta = WCAG_RULES_CATALOG["liquid-icon-button-label"];
          findings.push({
            stage: "THEME_LIQUID_AST",
            detectionMethod: "LIQUID_AST",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: file.filename,
            lineNumber: pos.line,
            columnNumber: pos.col,
            htmlSnippet: extractOpeningTagSnippet(node, file.content),
            title: meta.title,
            impactSummary: `Icon-only <${tag}> at ${file.filename}:${pos.line} renders an SVG/icon snippet without accessible text.`,
            remediationHint: meta.remediationHint,
          });
        }
      }

      // 3. <input> / <select> / <textarea> missing label
      if (tag === "input" || tag === "select" || tag === "textarea") {
        const inputType = (attrs.get("type") ?? "text").toLowerCase();
        const isExempt = ["hidden", "submit", "button", "reset", "image"].includes(inputType);
        const idVal = attrs.get("id")?.trim();
        const hasLabel =
          attrs.has("aria-label") ||
          attrs.has("aria-labelledby") ||
          Boolean(idVal && labeledIds.has(idVal));

        if (!isExempt && !hasLabel) {
          const meta = WCAG_RULES_CATALOG["liquid-input-missing-label"];
          findings.push({
            stage: "THEME_LIQUID_AST",
            detectionMethod: "LIQUID_AST",
            ruleId: meta.ruleId,
            wcagCriterion: meta.wcagCriterion,
            wcagLevel: meta.wcagLevel,
            en301549Clause: meta.en301549Clause,
            pourPrinciple: meta.pourPrinciple,
            severity: meta.defaultSeverity,
            targetPath: file.filename,
            lineNumber: pos.line,
            columnNumber: pos.col,
            htmlSnippet: extractOpeningTagSnippet(node, file.content),
            title: meta.title,
            impactSummary: `<${tag}> control at ${file.filename}:${pos.line} has no linked <label for> or aria-label.`,
            remediationHint: meta.remediationHint,
          });
        }
      }

      // 4. Autoplay <video> without muted
      if (tag === "video" && attrs.has("autoplay") && !attrs.has("muted")) {
        const meta = WCAG_RULES_CATALOG["media-autoplay"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: pos.line,
          columnNumber: pos.col,
          htmlSnippet: extractOpeningTagSnippet(node, file.content),
          title: meta.title,
          impactSummary: `Autoplaying <video> in ${file.filename}:${pos.line} lacks muted attribute.`,
          remediationHint: meta.remediationHint,
        });
      }

      // 5. Cart drawer root container without role="dialog"
      const idAttr = (attrs.get("id") ?? "").toLowerCase();
      if (
        (idAttr === "cartdrawer" || tag === "cart-drawer") &&
        attrs.get("role") !== "dialog" &&
        !/role=["']dialog["']/i.test(file.content.slice(node.position.start, node.position.end))
      ) {
        const meta = WCAG_RULES_CATALOG["liquid-cart-drawer-dialog"];
        findings.push({
          stage: "THEME_LIQUID_AST",
          detectionMethod: "LIQUID_AST",
          ruleId: meta.ruleId,
          wcagCriterion: meta.wcagCriterion,
          wcagLevel: meta.wcagLevel,
          en301549Clause: meta.en301549Clause,
          pourPrinciple: meta.pourPrinciple,
          severity: meta.defaultSeverity,
          targetPath: file.filename,
          lineNumber: pos.line,
          columnNumber: pos.col,
          htmlSnippet: extractOpeningTagSnippet(node, file.content),
          title: meta.title,
          impactSummary: `Cart drawer container in ${file.filename}:${pos.line} omits role="dialog" and aria-modal="true".`,
          remediationHint: meta.remediationHint,
        });
      }
    });
  }

  return {
    findings,
    detectedAppEmbeds,
    themeCssBundle: cssChunks.join("\n"),
    parseErrors,
  };
}

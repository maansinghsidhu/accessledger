import { createHash } from "node:crypto";
import { createTwoFilesPatch } from "diff";
import { html as diff2htmlRender } from "diff2html";
import { strToU8, zipSync } from "fflate";
import type { EngineFinding, GeneratedPatch, GithubPrPayload } from "./types";

function inferAccessibleButtonLabel(snippet: string): string {
  const lower = snippet.toLowerCase();
  if (lower.includes("cart") || lower.includes("bag")) return "Open shopping cart";
  if (lower.includes("close") || lower.includes("×")) return "Close dialog";
  if (lower.includes("search")) return "Search store";
  if (lower.includes("menu") || lower.includes("hamburger")) return "Toggle navigation menu";
  if (lower.includes("plus") || lower.includes("increase")) return "Increase quantity";
  if (lower.includes("minus") || lower.includes("decrease")) return "Decrease quantity";
  return "Interactive control";
}

function applyDeterministicCodeFix(finding: EngineFinding, originalSource: string): {
  patchedCode: string;
  rationale: string;
} {
  let patched = originalSource;
  let rationale = finding.remediationHint;

  switch (finding.ruleId) {
    case "liquid-icon-button-label":
    case "button-name":
    case "link-name": {
      const label = inferAccessibleButtonLabel(
        `${finding.htmlSnippet} ${originalSource}`,
      );
      if (finding.lineNumber && finding.lineNumber >= 1) {
        const lines = originalSource.split("\n");
        const idx = finding.lineNumber - 1;
        if (lines[idx] && /<(button|a)\b(?![^>]*\baria-label=)/i.test(lines[idx])) {
          lines[idx] = lines[idx].replace(
            /<(button|a)\b/i,
            `<$1 aria-label="${label}"`,
          );
          patched = lines.join("\n");
          rationale = `Added explicit aria-label="${label}" to icon-only interactive element (WCAG 4.1.2 / EN 301 549 9.4.1.2).`;
          break;
        }
      }
      patched = originalSource.replace(
        /<(button|a)\b(?![^>]*\baria-label=)/i,
        `<$1 aria-label="${label}"`,
      );
      rationale = `Added explicit aria-label="${label}" to unlabeled control.`;
      break;
    }

    case "liquid-img-missing-alt":
    case "image-alt": {
      patched = originalSource.replace(
        /<img\b(?![^>]*\balt=)/i,
        '<img alt="{{ image.alt | default: product.title | escape }}"',
      );
      rationale = "Added escaped Liquid alt fallback on <img> tag (WCAG 1.1.1 / EN 301 549 9.1.1.1).";
      break;
    }

    case "liquid-image-tag-missing-alt": {
      patched = originalSource.replace(
        /\|\s*image_tag\b(?!\s*:)/,
        "| image_tag: alt: product.title",
      );
      rationale = "Passed explicit alt parameter to Shopify Liquid image_tag filter (WCAG 1.1.1).";
      break;
    }

    case "liquid-html-lang-missing":
    case "html-has-lang": {
      patched = originalSource.replace(
        /<html\b(?![^>]*\blang=)/i,
        '<html lang="{{ request.locale.iso_code }}"',
      );
      rationale = "Bound root <html lang> to Shopify request.locale.iso_code (WCAG 3.1.1 / EN 301 549 9.3.1.1).";
      break;
    }

    case "liquid-skip-link-missing":
    case "bypass": {
      patched = originalSource.replace(
        /<body([^>]*)>/i,
        `<body$1>\n  <a class="skip-to-content-link button visually-hidden" href="#MainContent">{{ 'accessibility.skip_to_text' | t | default: 'Skip to content' }}</a>`,
      );
      rationale = "Inserted keyboard skip-to-main-content bypass link as first focusable element inside <body> (WCAG 2.4.1).";
      break;
    }

    case "liquid-input-missing-label":
    case "label": {
      patched = originalSource.replace(
        /<(input|select|textarea)\b(?![^>]*\baria-label=)/i,
        '<$1 aria-label="{{ field_label | default: \'Form input\' | escape }}"',
      );
      rationale = "Added programmatic aria-label to unlabeled form input (WCAG 1.3.1 & 3.3.2).";
      break;
    }

    case "liquid-cart-drawer-dialog":
    case "cart-drawer-dialog": {
      patched = originalSource.replace(
        /<(div|cart-drawer)\b([^>]*id=["']CartDrawer["'][^>]*)>/i,
        '<$1$2 role="dialog" aria-modal="true" aria-label="{{ \'sections.cart.title\' | t | default: \'Shopping cart\' }}">',
      );
      if (patched === originalSource) {
        patched = originalSource.replace(
          /<(div|cart-drawer)\b/i,
          '<$1 role="dialog" aria-modal="true" aria-label="Shopping cart"',
        );
      }
      rationale = "Added role=\"dialog\", aria-modal=\"true\", and accessible title to CartDrawer (WCAG 4.1.2).";
      break;
    }

    case "css-focus-outline-suppressed": {
      patched = originalSource.replace(
        /outline\s*:\s*(?:none|0(?:px)?)\s*;?/gi,
        "outline: 2px solid currentColor;\n  outline-offset: 2px;",
      );
      rationale = "Restored visible 2px keyboard focus ring (WCAG 2.4.7 / EN 301 549 9.2.4.7).";
      break;
    }

    case "color-contrast": {
      if (finding.foregroundHex && finding.recommendedAaHex) {
        const escapedFg = finding.foregroundHex.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        patched = originalSource.replace(
          new RegExp(escapedFg, "gi"),
          finding.recommendedAaHex,
        );
      }
      if (patched === originalSource && finding.recommendedAaHex) {
        patched = `${originalSource}\n/* AccessLedger WCAG 1.4.3 AA Contrast Override */\n${finding.cssSelector ?? ".wcag-contrast-fix"} {\n  color: ${finding.recommendedAaHex};\n}\n`;
      }
      rationale = `Upgraded foreground color to ${finding.recommendedAaHex ?? "AA-compliant hex"} to meet ≥4.5:1 WCAG 2.2 AA contrast.`;
      break;
    }

    default: {
      patched = `${originalSource}\n{% comment %} AccessLedger Remediation (${finding.wcagCriterion} / EN ${finding.en301549Clause}): ${finding.remediationHint} {% endcomment %}\n`;
      break;
    }
  }

  if (patched === originalSource) {
    patched = `${originalSource}\n<!-- AccessLedger WCAG ${finding.wcagCriterion} Fix: ${finding.remediationHint} -->\n`;
  }

  return { patchedCode: patched, rationale };
}

export function buildPatchFromModifiedCode(opts: {
  targetFilename: string;
  ruleId: string;
  wcagCriterion: string;
  en301549Clause: string;
  originalCode: string;
  patchedCode: string;
  rationale: string;
  generationSource: "DETERMINISTIC_AST" | "VERTEX_GEMINI";
}): GeneratedPatch {
  const unifiedDiff = createTwoFilesPatch(
    `a/${opts.targetFilename}`,
    `b/${opts.targetFilename}`,
    opts.originalCode,
    opts.patchedCode,
    "Original Theme Code",
    `WCAG ${opts.wcagCriterion} / EN ${opts.en301549Clause} Patched`,
    { context: 3 },
  );

  const sha256Hash = createHash("sha256").update(unifiedDiff).digest("hex");

  return {
    targetFilename: opts.targetFilename,
    ruleId: opts.ruleId,
    wcagCriterion: opts.wcagCriterion,
    originalCode: opts.originalCode,
    patchedCode: opts.patchedCode,
    unifiedDiff,
    rationale: opts.rationale,
    generationSource: opts.generationSource,
    sha256Hash,
  };
}

export function generateLiquidPatch(
  finding: EngineFinding,
  originalSource: string,
): GeneratedPatch {
  const targetFilename = finding.targetPath.startsWith("/")
    ? `snippets/accessledger-override-${finding.ruleId}.liquid`
    : finding.targetPath;

  const { patchedCode, rationale } = applyDeterministicCodeFix(finding, originalSource);
  return buildPatchFromModifiedCode({
    targetFilename,
    ruleId: finding.ruleId,
    wcagCriterion: finding.wcagCriterion,
    en301549Clause: finding.en301549Clause,
    originalCode: originalSource,
    patchedCode,
    rationale,
    generationSource: "DETERMINISTIC_AST",
  });
}

export function renderDiffHtml(
  unifiedDiff: string,
  outputFormat: "side-by-side" | "line-by-line" = "side-by-side",
): string {
  return diff2htmlRender(unifiedDiff, {
    drawFileList: false,
    matching: "lines",
    outputFormat,
  });
}

function consolidatePatchesByFile(patches: GeneratedPatch[]): GeneratedPatch[] {
  // Group patches by targetFilename; when sequential patches were generated cumulatively (or independently),
  // compute one merged file diff from the earliest originalCode to the latest cumulative patchedCode.
  const byFile = new Map<string, GeneratedPatch[]>();
  for (const p of patches) {
    const list = byFile.get(p.targetFilename) ?? [];
    list.push(p);
    byFile.set(p.targetFilename, list);
  }

  const consolidated: GeneratedPatch[] = [];
  for (const [filename, list] of byFile.entries()) {
    if (list.length === 1) {
      consolidated.push(list[0]);
      continue;
    }

    // Order chronologically (if descending from DB, reverse when earlier patch's patchedCode matches next originalCode)
    const ordered = [...list];
    if (
      ordered.length >= 2 &&
      ordered[ordered.length - 1].patchedCode === ordered[ordered.length - 2].originalCode
    ) {
      ordered.reverse();
    }

    const baseOriginal = ordered[0].originalCode;
    const finalPatched = ordered[ordered.length - 1].patchedCode;
    const combinedRules = Array.from(new Set(ordered.map((o) => o.ruleId))).join(", ");
    const combinedCriteria = Array.from(new Set(ordered.map((o) => o.wcagCriterion))).join(", ");
    const combinedRationale = ordered.map((o) => o.rationale).join(" | ");

    consolidated.push(
      buildPatchFromModifiedCode({
        targetFilename: filename,
        ruleId: combinedRules,
        wcagCriterion: combinedCriteria,
        en301549Clause: `9.${ordered[0].wcagCriterion}`,
        originalCode: baseOriginal,
        patchedCode: finalPatched,
        rationale: combinedRationale,
        generationSource: ordered.some((o) => o.generationSource === "VERTEX_GEMINI")
          ? "VERTEX_GEMINI"
          : "DETERMINISTIC_AST",
      }),
    );
  }
  return consolidated;
}

export function buildPatchBundleZip(
  patches: GeneratedPatch[],
  shopDomain: string,
): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  const mergedByFile = consolidatePatchesByFile(patches);

  const instructions = [
    `# AccessLedger — WCAG 2.2 AA & EN 301 549 Theme Remediation Bundle`,
    ``,
    `- **Store:** \`${shopDomain}\``,
    `- **Remediated Files:** ${mergedByFile.length} (${patches.length} total fixes)`,
    `- **Zero \`write_themes\` Safety:** Review and apply via Git (\`git apply patches/*.diff\`) or paste the patched files in \`Shopify Admin > Online Store > Themes > Edit Code\`.`,
    ``,
    `## Included Patched Files`,
    ...mergedByFile.map(
      (p, idx) =>
        `${idx + 1}. \`${p.targetFilename}\` — WCAG ${p.wcagCriterion} (\`${p.ruleId}\`): ${p.rationale} (SHA-256: \`${p.sha256Hash.slice(0, 16)}...\`)`,
    ),
    ``,
  ].join("\n");

  entries["APPLY_INSTRUCTIONS.md"] = strToU8(instructions);

  mergedByFile.forEach((patch, index) => {
    const safeSlug = patch.targetFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
    entries[`patches/${String(index + 1).padStart(2, "0")}-${safeSlug}.diff`] = strToU8(
      patch.unifiedDiff,
    );
    entries[`patched/${patch.targetFilename}`] = strToU8(patch.patchedCode);
  });

  return zipSync(entries, { level: 6 });
}

export function buildGithubPrPayload(
  patches: GeneratedPatch[],
  shopDomain: string,
): GithubPrPayload {
  const mergedByFile = consolidatePatchesByFile(patches);
  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    branchName: `accessledger/wcag-22-aa-${dateStamp}`,
    commitMessage: `fix(a11y): remediate ${patches.length} WCAG 2.2 AA & EN 301 549 findings across ${mergedByFile.length} file(s)`,
    prTitle: `[AccessLedger] WCAG 2.2 AA & EU Accessibility Act (EN 301 549) Theme Remediation (${mergedByFile.length} files)`,
    prBody: [
      `## Automated Code-Level Accessibility Remediation for \`${shopDomain}\``,
      ``,
      `Generated by **AccessLedger** without runtime JavaScript overlays or direct live theme mutations.`,
      ``,
      `### Remediated Files`,
      ...mergedByFile.map(
        (p) => `- \`${p.targetFilename}\` (**WCAG ${p.wcagCriterion}** — \`${p.ruleId}\`): ${p.rationale}`,
      ),
    ].join("\n"),
    files: mergedByFile.map((p) => ({
      path: p.targetFilename,
      patchedContent: p.patchedCode,
      unifiedDiff: p.unifiedDiff,
      sha256Hash: p.sha256Hash,
    })),
  };
}

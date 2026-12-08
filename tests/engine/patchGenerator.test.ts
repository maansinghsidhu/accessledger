import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildGithubPrPayload,
  buildPatchBundleZip,
  generateLiquidPatch,
  renderDiffHtml,
} from "~/engine/patchGenerator";
import type { EngineFinding } from "~/engine/types";

describe("patchGenerator — jsdiff Unified Patches, diff2html Split Rendering, fflate ZIP & GitHub PR Payload", () => {
  it("generates accurate unified .diff patches for Liquid/ARIA/contrast violations and packs verifiable ZIP & PR bundles", () => {
    const originalLiquid = `<div class="header__icons">
  <button class="header__icon">
    {% render 'icon-cart' %}
  </button>
</div>`;

    const finding: EngineFinding = {
      stage: "THEME_LIQUID_AST",
      detectionMethod: "LIQUID_AST",
      ruleId: "liquid-icon-button-label",
      wcagCriterion: "4.1.2",
      wcagLevel: "A",
      en301549Clause: "9.4.1.2",
      pourPrinciple: "ROBUST",
      severity: "SERIOUS",
      targetPath: "sections/header.liquid",
      lineNumber: 2,
      columnNumber: 3,
      htmlSnippet: '<button class="header__icon">',
      title: "Icon-only cart button missing aria-label",
      impactSummary: "Screen readers announce an empty button.",
      remediationHint: 'Add aria-label="Cart".',
    };

    const patch = generateLiquidPatch(finding, originalLiquid);
    expect(patch.patchedCode).toContain("aria-label=");
    expect(patch.unifiedDiff).toContain("--- a/sections/header.liquid");
    expect(patch.unifiedDiff).toContain("+++ b/sections/header.liquid");
    expect(patch.unifiedDiff).toContain("@@");
    expect(patch.sha256Hash).toMatch(/^[0-9a-f]{64}$/);

    const diffHtml = renderDiffHtml(patch.unifiedDiff, "side-by-side");
    expect(diffHtml).toContain("d2h-wrapper");

    const zipBytes = buildPatchBundleZip([patch], "nordic-atelier.myshopify.com");
    const unzipped = unzipSync(zipBytes);
    const fileNames = Object.keys(unzipped);
    expect(fileNames).toContain("APPLY_INSTRUCTIONS.md");
    expect(fileNames.some((n) => n.endsWith(".diff"))).toBe(true);
    expect(fileNames).toContain("patched/sections/header.liquid");
    expect(strFromU8(unzipped["patched/sections/header.liquid"])).toContain("aria-label=");

    const prPayload = buildGithubPrPayload([patch], "nordic-atelier.myshopify.com");
    expect(prPayload.branchName).toContain("accessledger/wcag-22-aa");
    expect(prPayload.files).toHaveLength(1);
    expect(prPayload.files[0].path).toBe("sections/header.liquid");
  });
});

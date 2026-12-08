import { describe, expect, it } from "vitest";
import { analyzeColorContrast } from "~/engine/contrastEngine";

describe("contrastEngine — W3C WCAG 2.2 Contrast Math & Nearest AA/AAA Color Solver (colord)", () => {
  it("computes exact 21:1 contrast for black on white", () => {
    const res = analyzeColorContrast("#000000", "#ffffff");
    expect(res).not.toBeNull();
    expect(res!.ratio).toBeCloseTo(21, 1);
    expect(res!.passesAa).toBe(true);
    expect(res!.passesAaa).toBe(true);
  });

  it("flags low-contrast normal text (#999999 on #ffffff) and recommends valid AA (>=4.5:1) and AAA (>=7.0:1) hex replacements", () => {
    const res = analyzeColorContrast("#999999", "#ffffff");
    expect(res).not.toBeNull();
    expect(res!.ratio).toBeLessThan(3.0);
    expect(res!.passesAa).toBe(false);
    expect(res!.recommendedAaHex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(res!.recommendedAaaHex).toMatch(/^#[0-9a-f]{6}$/i);

    const verifyAa = analyzeColorContrast(res!.recommendedAaHex!, "#ffffff");
    expect(verifyAa!.ratio).toBeGreaterThanOrEqual(4.5);
    expect(verifyAa!.passesAa).toBe(true);

    const verifyAaa = analyzeColorContrast(res!.recommendedAaaHex!, "#ffffff");
    expect(verifyAaa!.ratio).toBeGreaterThanOrEqual(7.0);
    expect(verifyAaa!.passesAaa).toBe(true);
  });

  it("applies 3.0:1 threshold for large text and UI components and composites rgba foreground over background", () => {
    const largePass = analyzeColorContrast("#767676", "#ffffff", { isLargeText: true });
    expect(largePass!.requiredRatio).toBe(3.0);
    expect(largePass!.passesAa).toBe(true);

    const translucentFail = analyzeColorContrast("rgba(15, 23, 42, 0.35)", "#ffffff");
    expect(translucentFail!.passesAa).toBe(false);
    expect(translucentFail!.recommendedAaHex).toBeTruthy();
  });
});

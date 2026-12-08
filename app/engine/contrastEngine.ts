import { colord, extend } from "colord";
import a11yPlugin from "colord/plugins/a11y";
import type { ContrastAnalysisResult } from "./types";

extend([a11yPlugin]);

function compositeOverBackground(fgRaw: string, bgHex: string): string | null {
  const fg = colord(fgRaw);
  const bg = colord(bgHex);
  if (!fg.isValid() || !bg.isValid()) return null;

  const fgRgba = fg.toRgb();
  const bgRgba = bg.toRgb();
  const alpha = fgRgba.a;
  if (alpha >= 0.999) {
    return fg.toHex();
  }
  const r = Math.round(fgRgba.r * alpha + bgRgba.r * (1 - alpha));
  const g = Math.round(fgRgba.g * alpha + bgRgba.g * (1 - alpha));
  const b = Math.round(fgRgba.b * alpha + bgRgba.b * (1 - alpha));
  return colord({ r, g, b }).toHex();
}

function solveAccessibleHex(
  fgHex: string,
  bgHex: string,
  targetRatio: number,
): string {
  const fg = colord(fgHex);
  const bg = colord(bgHex);
  if (fg.contrast(bg) >= targetRatio) {
    return fg.toHex();
  }

  const bgLum = bg.luminance();
  const preferDarker = bgLum >= 0.18;
  const hsl = fg.toHsl();

  const tryDirection = (darken: boolean): string | null => {
    let low = darken ? 0 : hsl.l;
    let high = darken ? hsl.l : 100;
    let best: string | null = null;

    for (let step = 0; step < 26; step++) {
      const mid = (low + high) / 2;
      const candidate = colord({ h: hsl.h, s: hsl.s, l: mid });
      const c = candidate.contrast(bg);
      if (c >= targetRatio) {
        best = candidate.toHex();
        if (darken) {
          // Move closer to original lightness (higher l)
          low = mid;
        } else {
          // Move closer to original lightness (lower l)
          high = mid;
        }
      } else {
        if (darken) {
          high = mid;
        } else {
          low = mid;
        }
      }
    }
    return best;
  };

  const primary = tryDirection(preferDarker);
  if (primary) return primary;

  const opposite = tryDirection(!preferDarker);
  if (opposite) return opposite;

  return colord("#000000").contrast(bg) >= colord("#ffffff").contrast(bg)
    ? "#000000"
    : "#ffffff";
}

export function analyzeColorContrast(
  foregroundRaw: string,
  backgroundRaw: string,
  opts?: { isLargeText?: boolean; isUiComponent?: boolean },
): ContrastAnalysisResult | null {
  const bgParsed = colord(backgroundRaw.trim());
  if (!bgParsed.isValid()) return null;
  const bgHex = bgParsed.alpha(1).toHex();

  const compositedFgHex = compositeOverBackground(foregroundRaw.trim(), bgHex);
  if (!compositedFgHex) return null;

  const fg = colord(compositedFgHex);
  const bg = colord(bgHex);
  const rawRatio = fg.contrast(bg);
  const ratio = Math.round(rawRatio * 100) / 100;

  const isRelaxed = Boolean(opts?.isLargeText || opts?.isUiComponent);
  const requiredAa = isRelaxed ? 3.0 : 4.5;
  const requiredAaa = isRelaxed ? 4.5 : 7.0;

  const passesAa = rawRatio >= requiredAa;
  const passesAaa = rawRatio >= requiredAaa;

  return {
    foregroundHex: compositedFgHex,
    backgroundHex: bgHex,
    ratio,
    requiredRatio: requiredAa,
    passesAa,
    passesAaa,
    recommendedAaHex: passesAa ? compositedFgHex : solveAccessibleHex(compositedFgHex, bgHex, requiredAa + 0.08),
    recommendedAaaHex: passesAaa ? compositedFgHex : solveAccessibleHex(compositedFgHex, bgHex, requiredAaa + 0.08),
  };
}

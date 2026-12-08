import type { AltIssueType } from "./types";

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const CARD_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
const PHONE_REGEX = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]?\d{3,5}\b/g;

export function scrubPotentialPii(input: string): {
  sanitized: string;
  redactedCount: number;
} {
  let redactedCount = 0;
  let text = input.trim();

  text = text.replace(EMAIL_REGEX, () => {
    redactedCount += 1;
    return "[REDACTED_EMAIL]";
  });

  text = text.replace(CARD_REGEX, () => {
    redactedCount += 1;
    return "[REDACTED_NUMBER]";
  });

  text = text.replace(PHONE_REGEX, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 7) return match;
    redactedCount += 1;
    return "[REDACTED_PHONE]";
  });

  return {
    sanitized: text.slice(0, 2000),
    redactedCount,
  };
}

const FILENAME_ALT_REGEX =
  /^(?:img|dsc|photo|image|pic|screenshot|untitled|product|banner|hero|asset)[-_ ]?\d*\.(?:jpe?g|png|webp|gif|avif|svg)$|\.(?:jpe?g|png|webp|gif|avif|svg)$|^(?:IMG|DSC|PXL)_\d+$/i;

const REDUNDANT_PREFIX_REGEX = /^(?:image of|photo of|picture of|graphic of|photograph of)\b/i;

export function classifyAltTextQuality(
  alt: string | null | undefined,
  productTitle?: string,
  isMarkedDecorative = false,
): AltIssueType {
  if (isMarkedDecorative && alt === "") {
    return "DECORATIVE";
  }
  if (alt === null || alt === undefined || alt.trim().length === 0) {
    return "MISSING_ALT";
  }

  const trimmed = alt.trim();
  if (FILENAME_ALT_REGEX.test(trimmed)) {
    return "FILENAME_STUFFED";
  }

  if (REDUNDANT_PREFIX_REGEX.test(trimmed)) {
    return "REDUNDANT_PREFIX";
  }

  // Detect SEO keyword stuffing: excessive length or >=3 repetitions of a content word / phrase
  const words = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const freq = new Map<string, number>();
  for (const w of words) {
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const maxWordRepeat = Math.max(0, ...freq.values());

  if (trimmed.length > 165 || maxWordRepeat >= 4 || (words.length >= 8 && maxWordRepeat >= 3)) {
    return "KEYWORD_STUFFED";
  }

  if (productTitle) {
    const normTitle = productTitle.trim().toLowerCase();
    if (normTitle.length > 4) {
      const occurrences = trimmed.toLowerCase().split(normTitle).length - 1;
      if (occurrences >= 3) {
        return "KEYWORD_STUFFED";
      }
    }
  }

  return "COMPLIANT";
}

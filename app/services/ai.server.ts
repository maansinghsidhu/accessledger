import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import type { ProductMediaAltItem } from "@prisma/client";
import { db } from "~/db.server";
import {
  buildPatchFromModifiedCode,
  generateLiquidPatch,
} from "~/engine/patchGenerator";
import { classifyAltTextQuality } from "~/engine/piiScrubber";
import type { EngineFinding, GeneratedPatch } from "~/engine/types";
import {
  assertAiGenerationAllowance,
  reserveAiPatchQuota,
} from "./billing.server";

export const MAX_AI_ALT_BATCH = 20;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 10;

// Gemini Flash estimated token pricing in micro-dollars ($0.15/1M input, $0.60/1M output)
const INPUT_MICROS_PER_TOKEN = 0.15;
const OUTPUT_MICROS_PER_TOKEN = 0.6;

export class AiRateLimitError extends Error {
  readonly status = 429;
  constructor(
    message = "AI rate limit exceeded (max 10 requests/minute per shop). Please wait a few seconds.",
  ) {
    super(message);
    this.name = "AiRateLimitError";
  }
}

const shopRateLimitBuckets = new Map<string, number[]>();

export function resetAiServiceStateForTests(): void {
  shopRateLimitBuckets.clear();
}

function assertShopRateLimit(shop: string, now = Date.now()): void {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (shopRateLimitBuckets.get(shop) ?? []).filter((ts) => ts > windowStart);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    shopRateLimitBuckets.set(shop, timestamps);
    throw new AiRateLimitError();
  }
  timestamps.push(now);
  shopRateLimitBuckets.set(shop, timestamps);
}

function getConfiguredGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0 ? configured : "gemini-3.8-flash";
}

function createGenAiClient(): GoogleGenAI | null {
  if (process.env.GOOGLE_GENAI_USE_VERTEXAI === "true") {
    return new GoogleGenAI({
      vertexai: true,
      project: process.env.GOOGLE_CLOUD_PROJECT,
      location: process.env.GOOGLE_CLOUD_LOCATION || "global",
    });
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0) {
    return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
  }
  return null;
}

function estimateCostMicros(promptTokens: number, candidatesTokens: number): number {
  return Math.round(
    promptTokens * INPUT_MICROS_PER_TOKEN + candidatesTokens * OUTPUT_MICROS_PER_TOKEN,
  );
}

export function computeMediaContentHash(item: {
  imageUrl: string;
  productTitle: string;
  productType?: string | null;
  vendor?: string | null;
}): string {
  const cleanUrl = item.imageUrl.split("?")[0].trim().toLowerCase();
  const payload = [
    cleanUrl,
    item.productTitle.trim().toLowerCase(),
    (item.productType ?? "").trim().toLowerCase(),
    (item.vendor ?? "").trim().toLowerCase(),
  ].join("|");
  return createHash("sha256").update(payload).digest("hex");
}

function sanitizeGeneratedAltText(rawAlt: string, isDecorative: boolean): string {
  if (isDecorative) return "";
  const stripped = rawAlt
    .replace(/^(?:image of|photo of|picture of|photograph of|graphic of)\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (stripped.length <= 125) return stripped;
  return `${stripped.slice(0, 122).trimEnd()}...`;
}

function buildDeterministicWcagAlt(item: ProductMediaAltItem): {
  suggestedAlt: string;
  isDecorative: boolean;
  confidence: number;
} {
  const lowerUrl = item.imageUrl.toLowerCase();
  const isDecorativeAsset =
    (item.width !== null && item.width <= 32 && item.height !== null && item.height <= 32) ||
    /(?:spacer|divider|ornament|bg-pattern|pixel|separator)/i.test(lowerUrl);

  if (isDecorativeAsset) {
    return {
      suggestedAlt: "",
      isDecorative: true,
      confidence: 0.96,
    };
  }

  // Extract descriptive angle/color cues from URL slug without raw filename noise
  const fileBase = lowerUrl
    .split("?")[0]
    .split("/")
    .pop()
    ?.replace(/\.[a-z0-9]+$/i, "") ?? "";

  const angleCue = /\b(back|side|detail|closeup|flatlay|worn|lifestyle|model|interior)\b/i.exec(
    fileBase,
  )?.[1];
  const colorTokens = [
    "oatmeal",
    "charcoal",
    "navy",
    "ivory",
    "camel",
    "emerald",
    "black",
    "white",
    "sage",
    "terracotta",
    "espresso",
  ].filter((c) => fileBase.includes(c) && !item.productTitle.toLowerCase().includes(c));

  const parts = [
    colorTokens.length > 0
      ? `${colorTokens[0].charAt(0).toUpperCase()}${colorTokens[0].slice(1)}`
      : "",
    item.productTitle.trim(),
    item.productType && !item.productTitle.toLowerCase().includes(item.productType.toLowerCase())
      ? `(${item.productType.trim().toLowerCase()})`
      : "",
    angleCue ? `— ${angleCue.toLowerCase()} view` : "— product studio view",
  ].filter(Boolean);

  const composed = sanitizeGeneratedAltText(parts.join(" "), false);
  return {
    suggestedAlt: composed,
    isDecorative: false,
    confidence: 0.91,
  };
}

export interface GeneratedAltBatchItem {
  mediaItemId: string;
  suggestedAlt: string;
  isDecorative: boolean;
  confidence: number;
  cacheHit: boolean;
  source: "VERTEX_GEMINI" | "DETERMINISTIC_FALLBACK";
}

export async function generateAltTextBatchWithAi(input: {
  shop: string;
  mediaItemIds: string[];
}): Promise<{
  results: GeneratedAltBatchItem[];
  cacheHits: number;
  aiCalls: number;
}> {
  assertShopRateLimit(input.shop);

  const uniqueIds = Array.from(new Set(input.mediaItemIds)).slice(0, MAX_AI_ALT_BATCH);
  if (uniqueIds.length === 0) {
    return { results: [], cacheHits: 0, aiCalls: 0 };
  }

  const items = await db.productMediaAltItem.findMany({
    where: { shop: input.shop, id: { in: uniqueIds } },
  });

  const model = getConfiguredGeminiModel();
  const client = createGenAiClient();
  const results: GeneratedAltBatchItem[] = [];
  const uncachedItems: Array<{ item: ProductMediaAltItem; hash: string }> = [];
  let cacheHits = 0;
  let aiCalls = 0;

  for (const item of items) {
    const hash = computeMediaContentHash(item);
    const cached = await db.aiCacheEntry.findUnique({
      where: {
        shop_cacheKeyHash: {
          shop: input.shop,
          cacheKeyHash: hash,
        },
      },
    });

    if (cached) {
      try {
        const parsed = JSON.parse(cached.responseJson) as {
          suggestedAlt: string;
          isDecorative: boolean;
          confidence: number;
        };
        cacheHits += 1;
        await db.aiUsageLog.create({
          data: {
            shop: input.shop,
            operationType: "ALT_TEXT_VISION",
            model: cached.model,
            itemCount: 1,
            cacheHit: true,
            promptTokens: 0,
            candidatesTokens: 0,
            estimatedCostMicros: 0,
          },
        });
        await db.productMediaAltItem.update({
          where: { id: item.id },
          data: {
            suggestedAlt: parsed.suggestedAlt,
            isDecorative: parsed.isDecorative,
            aiConfidence: parsed.confidence,
            contentSignatureHash: hash,
            syncStatus: item.syncStatus === "SYNCED_TO_SHOPIFY" ? "SYNCED_TO_SHOPIFY" : "SUGGESTED",
          },
        });
        results.push({
          mediaItemId: item.id,
          suggestedAlt: parsed.suggestedAlt,
          isDecorative: parsed.isDecorative,
          confidence: parsed.confidence,
          cacheHit: true,
          source: "VERTEX_GEMINI",
        });
        continue;
      } catch {
        // Recompute on corrupt cache entry
      }
    }

    uncachedItems.push({ item, hash });
  }

  if (uncachedItems.length === 0) {
    return { results, cacheHits, aiCalls };
  }

  await assertAiGenerationAllowance(input.shop, uncachedItems.length);

  // Attempt single batched Vertex AI Gemini call when configured; fall back deterministically otherwise
  let aiMap: Map<
    string,
    { suggestedAlt: string; isDecorative: boolean; confidence: number }
  > | null = null;
  let promptTokens = 0;
  let candidatesTokens = 0;

  if (client) {
    try {
      const promptPayload = uncachedItems.map(({ item }) => ({
        id: item.id,
        productTitle: item.productTitle,
        productType: item.productType,
        vendor: item.vendor,
        imageUrl: item.imageUrl,
        width: item.width,
        height: item.height,
      }));

      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are a WCAG 2.2 Level AA & EN 301 549 e-commerce accessibility specialist.
For each Shopify product media item below, return strict JSON array of objects:
[{"id":"...","isDecorative":boolean,"suggestedAlt":"...","confidence":0.95}]
Rules:
1. Never start with "Image of", "Photo of", or "Picture of".
2. Maximum 120 characters, factual visual description, zero SEO keyword stuffing.
3. If purely decorative spacer/divider/pattern, set isDecorative=true and suggestedAlt="".
Input JSON:
${JSON.stringify(promptPayload)}`,
              },
            ],
          },
        ],
        config: {
          maxOutputTokens: 1200,
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      });

      aiCalls += 1;
      promptTokens = response.usageMetadata?.promptTokenCount ?? 250;
      candidatesTokens = response.usageMetadata?.candidatesTokenCount ?? 120;

      const rawText = response.text ?? "[]";
      const parsedArr = JSON.parse(rawText) as Array<{
        id: string;
        isDecorative?: boolean;
        suggestedAlt?: string;
        confidence?: number;
      }>;

      if (Array.isArray(parsedArr)) {
        aiMap = new Map();
        for (const row of parsedArr) {
          if (row && typeof row.id === "string") {
            const dec = Boolean(row.isDecorative);
            const clean = sanitizeGeneratedAltText(String(row.suggestedAlt ?? ""), dec);
            if (dec || classifyAltTextQuality(clean) === "COMPLIANT") {
              aiMap.set(row.id, {
                suggestedAlt: clean,
                isDecorative: dec,
                confidence: typeof row.confidence === "number" ? row.confidence : 0.94,
              });
            }
          }
        }
      }
    } catch {
      aiMap = null;
    }
  }

  for (const { item, hash } of uncachedItems) {
    const fromAi = aiMap?.get(item.id);
    const chosen = fromAi ?? buildDeterministicWcagAlt(item);
    const source = fromAi ? "VERTEX_GEMINI" : "DETERMINISTIC_FALLBACK";

    await db.aiCacheEntry.upsert({
      where: {
        shop_cacheKeyHash: {
          shop: input.shop,
          cacheKeyHash: hash,
        },
      },
      create: {
        shop: input.shop,
        cacheKeyHash: hash,
        operationType: "ALT_TEXT_VISION",
        responseJson: JSON.stringify(chosen),
        model,
      },
      update: {
        responseJson: JSON.stringify(chosen),
        model,
      },
    });

    await db.productMediaAltItem.update({
      where: { id: item.id },
      data: {
        suggestedAlt: chosen.suggestedAlt,
        isDecorative: chosen.isDecorative,
        aiConfidence: chosen.confidence,
        contentSignatureHash: hash,
        syncStatus: item.syncStatus === "SYNCED_TO_SHOPIFY" ? "SYNCED_TO_SHOPIFY" : "SUGGESTED",
      },
    });

    results.push({
      mediaItemId: item.id,
      suggestedAlt: chosen.suggestedAlt,
      isDecorative: chosen.isDecorative,
      confidence: chosen.confidence,
      cacheHit: false,
      source,
    });
  }

  await db.aiUsageLog.create({
    data: {
      shop: input.shop,
      operationType: "ALT_TEXT_VISION",
      model,
      itemCount: uncachedItems.length,
      cacheHit: false,
      promptTokens,
      candidatesTokens,
      estimatedCostMicros: estimateCostMicros(promptTokens, candidatesTokens),
    },
  });

  return { results, cacheHits, aiCalls };
}

export async function refineLiquidPatchWithAi(input: {
  shop: string;
  finding: EngineFinding;
  originalSource: string;
  findingId?: string;
}): Promise<GeneratedPatch> {
  assertShopRateLimit(input.shop);

  const cacheHash = createHash("sha256")
    .update(`${input.finding.ruleId}|${input.finding.targetPath}|${input.originalSource}`)
    .digest("hex");

  const cached = await db.aiCacheEntry.findUnique({
    where: {
      shop_cacheKeyHash: {
        shop: input.shop,
        cacheKeyHash: cacheHash,
      },
    },
  });

  if (cached) {
    return JSON.parse(cached.responseJson) as GeneratedPatch;
  }

  await reserveAiPatchQuota(input.shop, 1);
  const deterministic = generateLiquidPatch(input.finding, input.originalSource);
  const client = createGenAiClient();
  const model = getConfiguredGeminiModel();

  let finalPatch: GeneratedPatch = deterministic;

  if (client) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Fix this Shopify Online Store 2.0 Liquid accessibility violation (${input.finding.wcagCriterion} / EN ${input.finding.en301549Clause}: ${input.finding.title}).
Return strict JSON: {"patchedCode":"...","rationale":"..."} preserving all valid Liquid tags.
Original (${input.finding.targetPath}):
${input.originalSource}`,
              },
            ],
          },
        ],
        config: {
          maxOutputTokens: 1500,
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      });

      const parsed = JSON.parse(response.text ?? "{}") as {
        patchedCode?: string;
        rationale?: string;
      };
      if (parsed.patchedCode && parsed.patchedCode.trim().length > 0 && parsed.patchedCode !== input.originalSource) {
        const targetFilename = input.finding.targetPath.startsWith("/")
          ? `snippets/accessledger-override-${input.finding.ruleId}.liquid`
          : input.finding.targetPath;
        finalPatch = buildPatchFromModifiedCode({
          targetFilename,
          ruleId: input.finding.ruleId,
          wcagCriterion: input.finding.wcagCriterion,
          en301549Clause: input.finding.en301549Clause,
          originalCode: input.originalSource,
          patchedCode: parsed.patchedCode,
          rationale: parsed.rationale || deterministic.rationale,
          generationSource: "VERTEX_GEMINI",
        });
      }
    } catch {
      finalPatch = deterministic;
    }
  }

  await db.aiCacheEntry.upsert({
    where: {
      shop_cacheKeyHash: {
        shop: input.shop,
        cacheKeyHash: cacheHash,
      },
    },
    create: {
      shop: input.shop,
      cacheKeyHash: cacheHash,
      operationType: "LIQUID_PATCH",
      responseJson: JSON.stringify(finalPatch),
      model,
    },
    update: {
      responseJson: JSON.stringify(finalPatch),
      model,
    },
  });

  await db.liquidPatchArtifact.create({
    data: {
      shop: input.shop,
      findingId: input.findingId ?? null,
      targetFilename: finalPatch.targetFilename,
      ruleId: finalPatch.ruleId,
      wcagCriterion: finalPatch.wcagCriterion,
      originalCode: finalPatch.originalCode,
      patchedCode: finalPatch.patchedCode,
      unifiedDiff: finalPatch.unifiedDiff,
      rationale: finalPatch.rationale,
      generationSource: finalPatch.generationSource,
      sha256Hash: finalPatch.sha256Hash,
    },
  });

  return finalPatch;
}

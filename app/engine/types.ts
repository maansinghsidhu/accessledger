export type PourPrinciple = "PERCEIVABLE" | "OPERABLE" | "UNDERSTANDABLE" | "ROBUST";

export type FindingSeverity = "CRITICAL" | "SERIOUS" | "MODERATE" | "MINOR";

export type AuditStage = "STOREFRONT_DOM" | "THEME_LIQUID_AST";

export type DetectionMethod = "LIVE_DOM_VIOLATION" | "LIQUID_AST" | "APP_EMBED_SIGNATURE";

export type FindingSourceType = "THEME_CODE" | "THIRD_PARTY_APP";

export type AltIssueType =
  | "COMPLIANT"
  | "MISSING_ALT"
  | "FILENAME_STUFFED"
  | "KEYWORD_STUFFED"
  | "REDUNDANT_PREFIX"
  | "DECORATIVE";

export interface ContrastAnalysisResult {
  foregroundHex: string;
  backgroundHex: string;
  ratio: number;
  requiredRatio: number;
  passesAa: boolean;
  passesAaa: boolean;
  recommendedAaHex: string | null;
  recommendedAaaHex: string | null;
}

export interface EngineFinding {
  stage: AuditStage;
  detectionMethod: DetectionMethod;
  ruleId: string;
  wcagCriterion: string;
  wcagLevel: "A" | "AA";
  en301549Clause: string;
  pourPrinciple: PourPrinciple;
  severity: FindingSeverity;
  targetPath: string;
  lineNumber?: number;
  columnNumber?: number;
  cssSelector?: string;
  htmlSnippet: string;
  foregroundHex?: string;
  backgroundHex?: string;
  measuredContrastRatio?: number;
  recommendedAaHex?: string;
  recommendedAaaHex?: string;
  title: string;
  impactSummary: string;
  remediationHint: string;
}

export interface AttributedFinding extends EngineFinding {
  sourceType: FindingSourceType;
  attributedAppSlug: string | null;
  attributedAppName: string | null;
  attributedAppCategory: string | null;
  isOverlayMultiplier: boolean;
}

export interface DetectedAppEmbed {
  blockId: string;
  appSlug: string;
  blockType: string;
  rawTypeUri: string;
}

export interface VendorEscalationDraft {
  appSlug: string;
  appName: string;
  appCategory: string;
  isOverlayWidget: boolean;
  violationCount: number;
  scoreImpactPoints: number;
  vendorSupportEmail: string | null;
  ticketSubject: string;
  ticketMarkdownBody: string;
}

export interface PourScoreBreakdown {
  perceivable: number;
  operable: number;
  understandable: number;
  robust: number;
}

export interface BlameAttributionReport {
  attributedFindings: AttributedFinding[];
  overallScore: number;
  themeNativeScore: number;
  appAdjustedDrag: number;
  pourScores: PourScoreBreakdown;
  severityCounts: {
    critical: number;
    serious: number;
    moderate: number;
    minor: number;
  };
  themeViolationCount: number;
  thirdPartyAppViolationCount: number;
  overlayDetectedSlug: string | null;
  vendorTickets: VendorEscalationDraft[];
}

export interface GeneratedPatch {
  targetFilename: string;
  ruleId: string;
  wcagCriterion: string;
  originalCode: string;
  patchedCode: string;
  unifiedDiff: string;
  rationale: string;
  generationSource: "DETERMINISTIC_AST" | "VERTEX_GEMINI";
  sha256Hash: string;
}

export interface GithubPrPayload {
  branchName: string;
  commitMessage: string;
  prTitle: string;
  prBody: string;
  files: Array<{
    path: string;
    patchedContent: string;
    unifiedDiff: string;
    sha256Hash: string;
  }>;
}

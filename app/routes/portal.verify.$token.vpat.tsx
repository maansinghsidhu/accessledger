import type { LoaderFunctionArgs } from "react-router";
import { db } from "~/db.server";
import { generateVpatPdf } from "~/engine/exporters/vpatPdfExporter";
import { normalizePlanTier } from "~/services/billing.server";
import { PortalTokenError, verifyPublicPortalToken } from "~/services/portal.server";
import { resolvePublicOrigin } from "~/services/security.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const rawToken = params.token?.trim() ?? "";
  try {
    const verified = await verifyPublicPortalToken(rawToken, "LEGAL_VERIFICATION");
    const [settings, latestRun, findings] = await Promise.all([
      db.shopSettings.findUnique({ where: { shop: verified.shop } }),
      db.auditRun.findFirst({
        where: { shop: verified.shop },
        orderBy: { startedAt: "desc" },
      }),
      db.auditFinding.findMany({
        where: { shop: verified.shop },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const tier = normalizePlanTier(settings?.planTier);
    const origin = resolvePublicOrigin(request);
    const hasCompletedAudit = Boolean(latestRun || settings?.latestAuditedAt);

    const { pdfBytes, sha256Hash } = await generateVpatPdf({
      shopDomain: verified.shop,
      companyLegalName: settings?.companyLegalName || verified.shop,
      verificationUrl: `${origin}/portal/verify/${rawToken}`,
      overallScore: latestRun?.overallScore ?? settings?.latestOverallScore ?? 0,
      themeNativeScore: latestRun?.themeNativeScore ?? settings?.latestThemeScore ?? 0,
      appAdjustedDrag: latestRun?.appAdjustedDrag ?? settings?.latestAppDragPoints ?? 0,
      pourScores: {
        perceivable: latestRun?.pourPerceivable ?? 0,
        operable: latestRun?.pourOperable ?? 0,
        understandable: latestRun?.pourUnderstandable ?? 0,
        robust: latestRun?.pourRobust ?? 0,
      },
      findings: findings.map((f) => ({
        wcagCriterion: f.wcagCriterion,
        en301549Clause: f.en301549Clause,
        severity: f.severity,
        sourceType: f.sourceType,
        attributedAppName: f.attributedAppName,
        title: f.title,
        targetPath: f.targetPath,
        status: f.status,
      })),
      isWatermarked: tier === "FREE",
      hasCompletedAudit,
    });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="AccessLedger-VPAT-EN301549-${verified.shop}.pdf"`,
        "X-AccessLedger-SHA256": sha256Hash,
      },
    });
  } catch (err) {
    if (err instanceof PortalTokenError) {
      return new Response(err.message, { status: err.status });
    }
    return new Response("Failed to generate VPAT PDF.", { status: 500 });
  }
};

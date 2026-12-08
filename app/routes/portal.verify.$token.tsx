import QRCode from "qrcode";
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { PourRadarChart } from "~/components/PourRadarChart";
import { db } from "~/db.server";
import { PortalTokenError, verifyPublicPortalToken } from "~/services/portal.server";
import { resolvePublicOrigin } from "~/services/security.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const rawToken = params.token?.trim() ?? "";
  try {
    const verified = await verifyPublicPortalToken(rawToken, "LEGAL_VERIFICATION");
    const [settings, latestRun, findings, vendorTickets, patchesCount, mediaCount, syncedMediaCount] =
      await Promise.all([
        db.shopSettings.findUnique({ where: { shop: verified.shop } }),
        db.auditRun.findFirst({
          where: { shop: verified.shop },
          orderBy: { startedAt: "desc" },
        }),
        db.auditFinding.findMany({
          where: { shop: verified.shop },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        db.vendorEscalationTicket.findMany({
          where: { shop: verified.shop },
          orderBy: { scoreImpactPoints: "desc" },
        }),
        db.liquidPatchArtifact.count({ where: { shop: verified.shop } }),
        db.productMediaAltItem.count({ where: { shop: verified.shop } }),
        db.productMediaAltItem.count({
          where: { shop: verified.shop, syncStatus: "SYNCED_TO_SHOPIFY" },
        }),
      ]);

    const origin = resolvePublicOrigin(request);
    const selfUrl = `${origin}/portal/verify/${rawToken}`;
    const qrDataUrl = await QRCode.toDataURL(selfUrl, {
      width: 156,
      margin: 1,
      errorCorrectionLevel: "M",
    });

    return {
      rawToken,
      dossierLabel: verified.link.label,
      recipientOrg: verified.link.recipientOrg,
      expiresAt: verified.link.expiresAt.toISOString(),
      accessCount: verified.link.accessCount,
      shopDomain: verified.shop,
      companyLegalName: settings?.companyLegalName || verified.shop,
      contactEmail: settings?.accessibilityContactEmail || "Not specified",
      slaDays: settings?.eaaResponseSlaDays ?? 14,
      overallScore: latestRun?.overallScore ?? settings?.latestOverallScore ?? 0,
      themeNativeScore: latestRun?.themeNativeScore ?? settings?.latestThemeScore ?? 0,
      appAdjustedDrag: latestRun?.appAdjustedDrag ?? settings?.latestAppDragPoints ?? 0,
      pourScores: {
        perceivable: latestRun?.pourPerceivable ?? 0,
        operable: latestRun?.pourOperable ?? 0,
        understandable: latestRun?.pourUnderstandable ?? 0,
        robust: latestRun?.pourRobust ?? 0,
      },
      sha256Digest: latestRun?.sha256Digest ?? settings?.latestAuditHash ?? "pending",
      auditedAt: latestRun?.startedAt.toISOString() ?? new Date().toISOString(),
      patchesCount,
      mediaCount,
      syncedMediaCount,
      qrDataUrl,
      vendorTickets: vendorTickets.map((vt) => ({
        id: vt.id,
        appName: vt.appName,
        appCategory: vt.appCategory,
        isOverlayWidget: vt.isOverlayWidget,
        violationCount: vt.violationCount,
        scoreImpactPoints: vt.scoreImpactPoints,
        status: vt.status,
      })),
      findings: findings.slice(0, 12).map((f) => ({
        id: f.id,
        wcagCriterion: f.wcagCriterion,
        en301549Clause: f.en301549Clause,
        severity: f.severity,
        sourceType: f.sourceType,
        attributedAppName: f.attributedAppName,
        title: f.title,
        targetPath: f.targetPath,
        status: f.status,
      })),
    };
  } catch (err) {
    if (err instanceof PortalTokenError) {
      throw new Response(err.message, { status: err.status });
    }
    throw new Response("Unable to load verification dossier.", { status: 500 });
  }
};

export default function LegalVerificationDossierPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <div className="al-legal-dossier">
      <header className="al-legal-banner">
        <div style={{ maxWidth: 1080, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 24 }}>
          <div style={{ maxWidth: 700 }}>
            <div className="al-glass-pill" style={{ marginBottom: 12 }}>
              ✓ VERIFIED CONFORMANCE DOSSIER · DIRECTIVE (EU) 2019/882 &amp; WCAG 2.2 AA
            </div>
            <h1 style={{ margin: "0 0 8px", fontSize: 28, fontWeight: 800 }}>
              {data.companyLegalName}
            </h1>
            <p style={{ margin: 0, color: "#cbd5e1", fontSize: 14 }}>
              Storefront: <code>{data.shopDomain}</code> · Prepared for:{" "}
              <strong>{data.recipientOrg || data.dossierLabel}</strong> · Accesses: {data.accessCount}
            </p>
            <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: 12.5 }}>
              SHA-256 Cryptographic Audit Fingerprint: <code>{data.sha256Digest}</code>
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16, background: "#ffffff", padding: 14, borderRadius: 12, color: "#0f172a" }}>
            <img
              src={data.qrDataUrl}
              alt="Cryptographic Verification QR Code"
              width={108}
              height={108}
              style={{ display: "block" }}
            />
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#047857", textTransform: "uppercase" }}>
                Audit Grade PDF
              </div>
              <div style={{ fontSize: 24, fontWeight: 800 }}>{data.overallScore}/100</div>
              <div style={{ fontSize: 12, color: "#475569", marginBottom: 8 }}>
                Theme: {data.themeNativeScore}/100
              </div>
              <a
                href={`/portal/verify/${data.rawToken}/vpat`}
                style={{
                  display: "inline-block",
                  background: "#047857",
                  color: "#ffffff",
                  padding: "7px 13px",
                  borderRadius: 7,
                  fontSize: 12.5,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Download VPAT PDF
              </a>
            </div>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: "28px auto 0", padding: "0 24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 20, marginBottom: 22 }}>
          <section style={{ background: "#ffffff", borderRadius: 14, padding: 24, border: "1px solid #cbd5e1" }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>
              1. Code-Level Conformance &amp; 3rd-Party Vendor Exception Summary
            </h2>
            <p style={{ fontSize: 14, color: "#334155", lineHeight: 1.6 }}>
              Evaluated against Harmonised European Standard <strong>EN 301 549 v3.2.1 Chapter 9</strong>,{" "}
              <strong>WCAG 2.2 Level AA</strong>, and <strong>Directive (EU) 2019/882 Annex V</strong> using
              zero-overlay AST &amp; DOM inspection (Deque <code>axe-core</code> + Shopify{" "}
              <code>@shopify/liquid-html-parser</code>).
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginTop: 16 }}>
              <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>NATIVE THEME</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "#047857" }}>{data.themeNativeScore}/100</div>
              </div>
              <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>3RD-PARTY DRAG</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "#be123c" }}>-{data.appAdjustedDrag} pts</div>
              </div>
              <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>LIQUID PATCHES</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{data.patchesCount}</div>
              </div>
              <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>VERIFIED ALT MEDIA</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>
                  {data.syncedMediaCount}/{data.mediaCount}
                </div>
              </div>
            </div>
          </section>

          <section style={{ background: "#ffffff", borderRadius: 14, padding: 18, border: "1px solid #cbd5e1", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <strong style={{ fontSize: 13, color: "#334155" }}>4-Axis POUR Conformance</strong>
            <PourRadarChart
              perceivable={data.pourScores.perceivable}
              operable={data.pourScores.operable}
              understandable={data.pourScores.understandable}
              robust={data.pourScores.robust}
              darkSurface={false}
            />
          </section>
        </div>

        <section style={{ background: "#ffffff", borderRadius: 14, padding: 24, border: "1px solid #cbd5e1", marginBottom: 22 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>
            2. Isolated 3rd-Party Vendor Blame &amp; Escalation Ledger ({data.vendorTickets.length})
          </h2>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
                <th style={{ padding: "10px 12px" }}>Vendor / Injected Widget</th>
                <th style={{ padding: "10px 12px" }}>Category</th>
                <th style={{ padding: "10px 12px" }}>Violations</th>
                <th style={{ padding: "10px 12px" }}>Score Drag</th>
                <th style={{ padding: "10px 12px" }}>Escalation State</th>
              </tr>
            </thead>
            <tbody>
              {data.vendorTickets.map((vt) => (
                <tr key={vt.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "10px 12px", fontWeight: 700 }}>
                    {vt.appName}{" "}
                    {vt.isOverlayWidget ? (
                      <span style={{ background: "#ffe4e6", color: "#be123c", fontSize: 11, padding: "2px 7px", borderRadius: 999 }}>
                        JS OVERLAY RISK
                      </span>
                    ) : null}
                  </td>
                  <td style={{ padding: "10px 12px" }}>{vt.appCategory}</td>
                  <td style={{ padding: "10px 12px" }}>{vt.violationCount}</td>
                  <td style={{ padding: "10px 12px", color: "#be123c", fontWeight: 700 }}>
                    -{vt.scoreImpactPoints} pts
                  </td>
                  <td style={{ padding: "10px 12px" }}>{vt.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section style={{ background: "#ffffff", borderRadius: 14, padding: 24, border: "1px solid #cbd5e1" }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>
            3. Criterion-Level Audit Ledger Snapshot
          </h2>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
                <th style={{ padding: "9px 10px" }}>WCAG / EN 301 549</th>
                <th style={{ padding: "9px 10px" }}>Severity</th>
                <th style={{ padding: "9px 10px" }}>Attribution</th>
                <th style={{ padding: "9px 10px" }}>Finding &amp; Target</th>
                <th style={{ padding: "9px 10px" }}>Remediation</th>
              </tr>
            </thead>
            <tbody>
              {data.findings.map((f) => (
                <tr key={f.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "9px 10px", fontWeight: 700 }}>
                    {f.wcagCriterion} / {f.en301549Clause}
                  </td>
                  <td style={{ padding: "9px 10px" }}>{f.severity}</td>
                  <td style={{ padding: "9px 10px" }}>
                    {f.sourceType === "THIRD_PARTY_APP"
                      ? `3rd-Party (${f.attributedAppName})`
                      : "Native OS 2.0 Theme"}
                  </td>
                  <td style={{ padding: "9px 10px" }}>
                    {f.title} (<code>{f.targetPath}</code>)
                  </td>
                  <td style={{ padding: "9px 10px", fontWeight: 600 }}>{f.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

import { getEaaStatementTranslation } from "~/engine/eaaTranslations";

interface EaaSealPreviewProps {
  locale: string;
  tone: "EMERALD" | "COBALT" | "SLATE";
  shopName: string;
  overallScore: number;
  sha256Short: string;
}

export function EaaSealPreview({
  locale,
  tone,
  shopName,
  overallScore,
  sha256Short,
}: EaaSealPreviewProps) {
  const t = getEaaStatementTranslation(locale);
  const palette =
    tone === "COBALT"
      ? { bg: "#eff6ff", border: "#1d4ed8", badge: "#1e40af", text: "#0f172a" }
      : tone === "SLATE"
        ? { bg: "#f8fafc", border: "#0f172a", badge: "#0f172a", text: "#0f172a" }
        : { bg: "#ecfdf5", border: "#047857", badge: "#065f46", text: "#064e3b" };

  return (
    <aside
      aria-label={t.conformanceBadgeLabel}
      style={{
        background: palette.bg,
        border: `2px solid ${palette.border}`,
        borderRadius: 12,
        padding: "16px 20px",
        color: palette.text,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span
              style={{
                background: palette.badge,
                color: "#ffffff",
                fontSize: 11,
                fontWeight: 700,
                padding: "3px 9px",
                borderRadius: 999,
                letterSpacing: "0.03em",
              }}
            >
              EU-24 · {t.locale.toUpperCase()} ({t.languageName}) · 0 KB JS
            </span>
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              {t.directiveCitation}
            </span>
          </div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>
            ✓ {t.conformanceBadgeLabel} — {shopName}
          </div>
          <div style={{ fontSize: 12.5, opacity: 0.88, marginTop: 2 }}>
            {t.scoreSummaryLabel}: <strong>{overallScore}/100</strong> · SHA-256: <code>{sha256Short}</code>
          </div>
        </div>
        <span
          style={{
            border: `1.5px solid ${palette.border}`,
            padding: "7px 14px",
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            background: "#ffffff",
            color: palette.badge,
          }}
        >
          {t.statementTitle.slice(0, 34)}... →
        </span>
      </div>
    </aside>
  );
}

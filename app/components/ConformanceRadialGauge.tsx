interface ConformanceRadialGaugeProps {
  overallScore: number;
  themeNativeScore: number;
  size?: number;
}

export function ConformanceRadialGauge({
  overallScore,
  themeNativeScore,
  size = 196,
}: ConformanceRadialGaugeProps) {
  const center = size / 2;
  const outerRadius = center - 16;
  const innerRadius = outerRadius - 15;

  const outerCirc = 2 * Math.PI * outerRadius;
  const innerCirc = 2 * Math.PI * innerRadius;

  const clampedOverall = Math.max(0, Math.min(100, overallScore));
  const clampedTheme = Math.max(0, Math.min(100, themeNativeScore));

  const outerOffset = outerCirc * (1 - clampedOverall / 100);
  const innerOffset = innerCirc * (1 - clampedTheme / 100);

  const ringColor =
    clampedOverall >= 85
      ? "#10b981"
      : clampedOverall >= 65
        ? "#f59e0b"
        : "#f43f5e";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Live Storefront Conformance Score ${clampedOverall} out of 100; Native Theme Score ${clampedTheme} out of 100`}
      >
        {/* Outer Track (Live Storefront) */}
        <circle
          cx={center}
          cy={center}
          r={outerRadius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.2)"
          strokeWidth="11"
        />
        <circle
          cx={center}
          cy={center}
          r={outerRadius}
          fill="none"
          stroke={ringColor}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={outerCirc}
          strokeDashoffset={outerOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />

        {/* Inner Track (Native OS 2.0 Theme Score) */}
        <circle
          cx={center}
          cy={center}
          r={innerRadius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="7"
        />
        <circle
          cx={center}
          cy={center}
          r={innerRadius}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={innerCirc}
          strokeDashoffset={innerOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />

        <text
          x={center}
          y={center - 6}
          textAnchor="middle"
          fontSize="36"
          fontWeight="800"
          fill="#ffffff"
          fontFamily="Inter, system-ui, sans-serif"
        >
          {clampedOverall}
        </text>
        <text
          x={center}
          y={center + 15}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="#94a3b8"
          fontFamily="Inter, system-ui, sans-serif"
        >
          LIVE WCAG 2.2 AA
        </text>
        <text
          x={center}
          y={center + 33}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#38bdf8"
          fontFamily="Inter, system-ui, sans-serif"
        >
          Theme: {clampedTheme}/100
        </text>
      </svg>
    </div>
  );
}

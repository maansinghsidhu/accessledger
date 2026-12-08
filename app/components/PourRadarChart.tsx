import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
} from "recharts";

interface PourRadarChartProps {
  perceivable: number;
  operable: number;
  understandable: number;
  robust: number;
  darkSurface?: boolean;
}

export function PourRadarChart({
  perceivable,
  operable,
  understandable,
  robust,
  darkSurface = true,
}: PourRadarChartProps) {
  const data = [
    { axis: "Perceivable", score: perceivable, fullMark: 100 },
    { axis: "Operable", score: operable, fullMark: 100 },
    { axis: "Understandable", score: understandable, fullMark: 100 },
    { axis: "Robust", score: robust, fullMark: 100 },
  ];

  const textFill = darkSurface ? "#cbd5e1" : "#334155";
  const gridStroke = darkSurface ? "rgba(148, 163, 184, 0.28)" : "#cbd5e1";

  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
      aria-label={`POUR Accessibility Radar: Perceivable ${perceivable}%, Operable ${operable}%, Understandable ${understandable}%, Robust ${robust}%`}
    >
      <RadarChart width={300} height={215} cx={150} cy={108} outerRadius={72} data={data}>
        <PolarGrid stroke={gridStroke} />
        <PolarAngleAxis
          dataKey="axis"
          tick={{ fill: textFill, fontSize: 11, fontWeight: 600 }}
        />
        <PolarRadiusAxis
          angle={45}
          domain={[0, 100]}
          tick={{ fill: textFill, fontSize: 9 }}
          axisLine={false}
        />
        <Radar
          name="WCAG 2.2 AA"
          dataKey="score"
          stroke="#10b981"
          strokeWidth={2.5}
          fill="#10b981"
          fillOpacity={0.32}
          isAnimationActive={false}
        />
      </RadarChart>
    </div>
  );
}

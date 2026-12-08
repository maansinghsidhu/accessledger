import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface BlameChartItem {
  name: string;
  dragPoints: number;
  violations: number;
  isOverlay: boolean;
}

export function BlameStackedBar({ items }: { items: BlameChartItem[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div style={{ overflowX: "auto", paddingTop: 6 }}>
      <BarChart
        width={620}
        height={230}
        data={items}
        layout="vertical"
        margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis
          type="number"
          unit=" pts"
          tick={{ fontSize: 11, fill: "#475569" }}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={175}
          tick={{ fontSize: 12, fontWeight: 600, fill: "#0f172a" }}
        />
        <Tooltip />
        <Bar dataKey="dragPoints" name="Score Drag (pts)" radius={[0, 6, 6, 0]} isAnimationActive={false}>
          {items.map((entry, idx) => (
            <Cell
              key={`cell-${idx}`}
              fill={entry.isOverlay ? "#e11d48" : "#2563eb"}
            />
          ))}
        </Bar>
      </BarChart>
    </div>
  );
}

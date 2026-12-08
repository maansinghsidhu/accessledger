import { Badge, BlockStack, Button, InlineStack, Text, TextField } from "@shopify/polaris";
import { useMemo, useState } from "react";
import { analyzeColorContrast } from "~/engine/contrastEngine";

interface ContrastSwatchLabProps {
  initialForeground?: string;
  initialBackground?: string;
  selectorLabel?: string;
}

export function ContrastSwatchLab({
  initialForeground = "#94a3b8",
  initialBackground = "#ffffff",
  selectorLabel = ".seasonal-tag",
}: ContrastSwatchLabProps) {
  const [fg, setFg] = useState(initialForeground);
  const [bg, setBg] = useState(initialBackground);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const analysis = useMemo(() => analyzeColorContrast(fg, bg), [fg, bg]);

  const copyHex = (hex: string) => {
    setCopiedHex(hex);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(hex).catch(() => {});
    }
  };

  const aaHex = analysis?.recommendedAaHex ?? "#475569";
  const aaaHex = analysis?.recommendedAaaHex ?? "#1e293b";
  const bgHex = analysis?.backgroundHex ?? "#ffffff";
  const fgHex = analysis?.foregroundHex ?? "#94a3b8";

  const aaRatio = useMemo(() => analyzeColorContrast(aaHex, bgHex)?.ratio ?? 4.6, [aaHex, bgHex]);
  const aaaRatio = useMemo(() => analyzeColorContrast(aaaHex, bgHex)?.ratio ?? 7.1, [aaaHex, bgHex]);

  return (
    <BlockStack gap="300">
      <InlineStack align="space-between" blockAlign="center">
        <BlockStack gap="050">
          <Text as="h3" variant="headingSm">
            Interactive WCAG 1.4.3 / EN 9.1.4.3 Contrast Swatch Lab (<code>{selectorLabel}</code>)
          </Text>
          <Text as="p" variant="bodySm" tone="subdued">
            Live W3C relative luminance math + hue-preserving AA (≥4.5:1) &amp; AAA (≥7.0:1) color solver.
          </Text>
        </BlockStack>
        {analysis ? (
          <Badge tone={analysis.passesAa ? "success" : "critical"}>
            {`${analysis.ratio}:1 ${analysis.passesAa ? "WCAG AA PASS" : "WCAG AA FAIL"}`}
          </Badge>
        ) : null}
      </InlineStack>

      <InlineStack gap="300">
        <div style={{ flex: 1 }}>
          <TextField
            label="Foreground Hex / RGB"
            value={fg}
            onChange={setFg}
            autoComplete="off"
          />
        </div>
        <div style={{ flex: 1 }}>
          <TextField
            label="Background Hex"
            value={bg}
            onChange={setBg}
            autoComplete="off"
          />
        </div>
      </InlineStack>

      <div className="al-contrast-swatch-grid">
        <div className="al-swatch-card">
          <div className="al-swatch-preview" style={{ background: bgHex, color: fgHex }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>Current Theme Pair</span>
            <span style={{ fontSize: 13 }}>Add to Bag · €185.00</span>
          </div>
          <div className="al-swatch-meta">
            <span>
              <code>{fgHex}</code> on <code>{bgHex}</code>
            </span>
            <Badge tone={analysis?.passesAa ? "success" : "critical"}>
              {`${analysis?.ratio ?? "—"}:1`}
            </Badge>
          </div>
        </div>

        <div className="al-swatch-card">
          <div className="al-swatch-preview" style={{ background: bgHex, color: aaHex }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>Nearest WCAG AA Fix</span>
            <span style={{ fontSize: 13 }}>Add to Bag · €185.00</span>
          </div>
          <div className="al-swatch-meta">
            <span>
              <code>{aaHex}</code> ({aaRatio}:1)
            </span>
            <Button size="micro" onClick={() => copyHex(aaHex)}>
              {copiedHex === aaHex ? "Copied" : "Copy AA"}
            </Button>
          </div>
        </div>

        <div className="al-swatch-card">
          <div className="al-swatch-preview" style={{ background: bgHex, color: aaaHex }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>Enhanced WCAG AAA</span>
            <span style={{ fontSize: 13 }}>Add to Bag · €185.00</span>
          </div>
          <div className="al-swatch-meta">
            <span>
              <code>{aaaHex}</code> ({aaaRatio}:1)
            </span>
            <Button size="micro" onClick={() => copyHex(aaaHex)}>
              {copiedHex === aaaHex ? "Copied" : "Copy AAA"}
            </Button>
          </div>
        </div>
      </div>
    </BlockStack>
  );
}

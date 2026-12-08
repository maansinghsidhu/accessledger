import { Button, ButtonGroup, InlineStack, Text } from "@shopify/polaris";
import { html as diff2htmlRender } from "diff2html";
import { useMemo, useState } from "react";

interface SplitDiffViewerProps {
  unifiedDiff: string;
  targetFilename: string;
  sha256Hash: string;
}

export function SplitDiffViewer({
  unifiedDiff,
  targetFilename,
  sha256Hash,
}: SplitDiffViewerProps) {
  const [mode, setMode] = useState<"side-by-side" | "line-by-line">("side-by-side");

  const renderedHtml = useMemo(
    () =>
      diff2htmlRender(unifiedDiff, {
        drawFileList: false,
        matching: "lines",
        outputFormat: mode,
      }),
    [unifiedDiff, mode],
  );

  const downloadSingleDiff = () => {
    const blob = new Blob([unifiedDiff], { type: "text/x-diff;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${targetFilename.replace(/[^a-zA-Z0-9._-]/g, "_")}.diff`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <InlineStack align="space-between" blockAlign="center">
          <Text as="span" variant="bodySm" tone="subdued">
            File: <code>{targetFilename}</code> · SHA-256: <code>{sha256Hash.slice(0, 14)}...</code>
          </Text>
          <InlineStack gap="200">
            <ButtonGroup variant="segmented">
              <Button
                size="micro"
                pressed={mode === "side-by-side"}
                onClick={() => setMode("side-by-side")}
              >
                Split Diff
              </Button>
              <Button
                size="micro"
                pressed={mode === "line-by-line"}
                onClick={() => setMode("line-by-line")}
              >
                Unified
              </Button>
            </ButtonGroup>
            <Button size="micro" onClick={downloadSingleDiff}>
              Download .diff
            </Button>
          </InlineStack>
        </InlineStack>
      </div>

      <div
        className="al-diff-container"
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />
    </div>
  );
}

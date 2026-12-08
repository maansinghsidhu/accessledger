import { escapeCsvCell } from "./csvSafety";

export interface VendorEscalationExportRow {
  appSlug: string;
  appName: string;
  appCategory: string;
  isOverlayWidget: boolean;
  violationCount: number;
  scoreImpactPoints: number;
  vendorSupportEmail?: string | null;
  ticketSubject: string;
  ticketMarkdownBody: string;
}

export function exportVendorEscalationCsv(rows: VendorEscalationExportRow[]): string {
  const headers = [
    "AppSlug",
    "AppName",
    "Category",
    "IsOverlayLitigationRisk",
    "ViolationCount",
    "ScoreDragPoints",
    "VendorSupportEmail",
    "EscalationSubject",
    "EscalationMarkdown",
  ];

  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(
      [
        escapeCsvCell(r.appSlug),
        escapeCsvCell(r.appName),
        escapeCsvCell(r.appCategory),
        escapeCsvCell(r.isOverlayWidget ? "YES_REMOVE_IMMEDIATELY" : "NO"),
        escapeCsvCell(r.violationCount),
        escapeCsvCell(r.scoreImpactPoints),
        escapeCsvCell(r.vendorSupportEmail ?? ""),
        escapeCsvCell(r.ticketSubject),
        escapeCsvCell(r.ticketMarkdownBody),
      ].join(","),
    );
  }
  return lines.join("\n");
}

export function exportVendorEscalationMarkdownPack(
  rows: VendorEscalationExportRow[],
  shopDomain: string,
): string {
  const blocks = [
    `# AccessLedger — 3rd-Party Shopify App Accessibility & EAA Vendor Escalation Pack`,
    `**Storefront:** \`${shopDomain}\` · **Vendors Flagged:** ${rows.length}`,
    ``,
    `---`,
    ``,
  ];

  for (const r of rows) {
    blocks.push(
      `## Vendor: ${r.appName} (\`${r.appSlug}\`) — ${r.ticketSubject}`,
      `- **Category:** \`${r.appCategory}\` · **Violations:** ${r.violationCount} · **Score Drag:** -${r.scoreImpactPoints} pts`,
      "",
      r.ticketMarkdownBody,
      "",
      "---",
      "",
    );
  }

  return blocks.join("\n");
}

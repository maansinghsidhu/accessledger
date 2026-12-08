import {
  escapeCsvCell,
  parseCsvRows,
  unneutralizeSpreadsheetFormula,
} from "./csvSafety";

export interface CatalogAltCsvRow {
  shopifyMediaId: string;
  shopifyProductId: string;
  productTitle: string;
  imageUrl: string;
  currentShopifyAlt: string | null;
  suggestedAlt: string | null;
  altIssueType: string;
  isDecorative: boolean;
  syncStatus: string;
}

export function exportCatalogAltCsv(items: CatalogAltCsvRow[]): string {
  const headers = [
    "ShopifyMediaId",
    "ShopifyProductId",
    "ProductTitle",
    "ImageUrl",
    "CurrentShopifyAlt",
    "TargetWcagAlt",
    "AltIssueType",
    "IsDecorative",
    "SyncStatus",
  ];

  const lines = [headers.join(",")];
  for (const item of items) {
    lines.push(
      [
        escapeCsvCell(item.shopifyMediaId),
        escapeCsvCell(item.shopifyProductId),
        escapeCsvCell(item.productTitle),
        escapeCsvCell(item.imageUrl),
        escapeCsvCell(item.currentShopifyAlt ?? ""),
        escapeCsvCell(item.suggestedAlt ?? item.currentShopifyAlt ?? ""),
        escapeCsvCell(item.altIssueType),
        escapeCsvCell(item.isDecorative ? "TRUE" : "FALSE"),
        escapeCsvCell(item.syncStatus),
      ].join(","),
    );
  }
  return lines.join("\n");
}

export interface ParsedAltCsvImportItem {
  shopifyMediaId: string;
  targetAlt: string;
  isDecorative: boolean;
}

export function parseCatalogAltCsvImport(csvText: string): ParsedAltCsvImportItem[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const mediaIdx = header.findIndex((h) => h === "shopifymediaid" || h === "media_id" || h === "mediaid");
  const targetIdx = header.findIndex(
    (h) => h === "targetwcagalt" || h === "alt" || h === "alt_text" || h === "suggestedalt",
  );
  const decorativeIdx = header.findIndex((h) => h === "isdecorative" || h === "decorative");

  if (mediaIdx < 0 || targetIdx < 0) {
    throw new Error("CSV must include ShopifyMediaId and TargetWcagAlt (or Alt) columns.");
  }

  const results: ParsedAltCsvImportItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const shopifyMediaId = unneutralizeSpreadsheetFormula((r[mediaIdx] ?? "").trim());
    if (!shopifyMediaId) continue;

    const rawAlt = unneutralizeSpreadsheetFormula((r[targetIdx] ?? "").trim());
    const decCell = decorativeIdx >= 0 ? (r[decorativeIdx] ?? "").trim().toUpperCase() : "";
    const isDecorative = decCell === "TRUE" || decCell === "1" || decCell === "YES";

    results.push({
      shopifyMediaId,
      targetAlt: isDecorative ? "" : rawAlt.slice(0, 250),
      isDecorative,
    });
  }
  return results;
}

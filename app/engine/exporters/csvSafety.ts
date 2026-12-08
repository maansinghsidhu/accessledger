const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

export function neutralizeSpreadsheetFormula(value: string): string {
  if (!value) return "";
  if (FORMULA_PREFIX_REGEX.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const str = neutralizeSpreadsheetFormula(String(raw));
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function unneutralizeSpreadsheetFormula(value: string): string {
  if (value.length >= 2 && value.startsWith("'") && FORMULA_PREFIX_REGEX.test(value.slice(1))) {
    return value.slice(1);
  }
  return value;
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, "");

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && normalized[i + 1] === "\n") {
        i++;
      }
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row);
  }
  return rows;
}

import type { DataRow } from '../types/hygiene';

export interface ParsedDataset {
  columns: string[];
  rows: DataRow[];
}

function detectDelimiter(sampleLine: string): string {
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = -1;
  for (const delim of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < sampleLine.length; i++) {
      const ch = sampleLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

export function parseDelimitedText(text: string, forcedDelimiter?: string): ParsedDataset {
  const cleanText = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines: string[][] = [];
  const firstNewline = cleanText.indexOf('\n');
  const firstLine = firstNewline === -1 ? cleanText : cleanText.slice(0, firstNewline);
  const delimiter = forcedDelimiter ?? detectDelimiter(firstLine);

  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) {
        lines.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) {
      lines.push(row);
    }
  }

  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }

  const rawHeaders = lines[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  const seen = new Map<string, number>();
  const columns = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const rows: DataRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cells = lines[r];
    const obj: DataRow = {};
    for (let c = 0; c < columns.length; c++) {
      obj[columns[c]] = cells[c] !== undefined ? cells[c] : '';
    }
    rows.push(obj);
  }

  return { columns, rows };
}

export function parseJsonDataset(text: string): ParsedDataset {
  const parsed = JSON.parse(text);
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { data?: unknown[] })?.data)
      ? (parsed as { data: unknown[] }).data
      : [];

  if (arr.length === 0) {
    return { columns: [], rows: [] };
  }

  const colSet = new Set<string>();
  const rows: DataRow[] = arr.map((item) => {
    const rec = (typeof item === 'object' && item !== null ? item : { value: item }) as Record<
      string,
      unknown
    >;
    const row: DataRow = {};
    for (const [k, v] of Object.entries(rec)) {
      colSet.add(k);
      if (v === null || v === undefined) {
        row[k] = null;
      } else if (typeof v === 'object') {
        row[k] = JSON.stringify(v);
      } else {
        row[k] = v as string | number | boolean;
      }
    }
    return row;
  });

  return { columns: Array.from(colSet), rows };
}

export function toCsv(rows: DataRow[], columns?: string[]): string {
  if (rows.length === 0 && (!columns || columns.length === 0)) {
    return '';
  }
  const cols = columns && columns.length > 0 ? columns : Object.keys(rows[0] ?? {});
  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = cols.map(escapeCell).join(',');
  const dataLines = rows.map((r) => cols.map((c) => escapeCell(r[c])).join(','));
  return [headerLine, ...dataLines].join('\n');
}

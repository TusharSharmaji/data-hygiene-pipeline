import type {
  AuditEntry,
  ColumnProfile,
  ColumnRule,
  DataRow,
  HygieneResult,
  ImputationSummary,
  PipelineStage,
  QualityDimensions,
  RejectedRow,
  RowSummary,
  RulesConfig,
  WorkLogEntry,
} from '../types/hygiene';
import { DEFAULT_NULL_TOKENS, toSnakeCase } from './autoconfig';

class WorkTracker {
  private entries: WorkLogEntry[] = [];
  private modifiedRows = new Set<number>();

  record(params: {
    row_id: number;
    stage: PipelineStage | string;
    function_name: string;
    action: string;
    column: string;
    before: unknown;
    after: unknown;
    reason: string;
  }) {
    const formatVal = (v: unknown) => {
      if (v === null || v === undefined || v === '') return '<null>';
      return String(v);
    };
    this.modifiedRows.add(params.row_id);
    this.entries.push({
      row_id: params.row_id,
      stage: params.stage,
      function_name: params.function_name,
      action: params.action,
      column: params.column,
      before_value: formatVal(params.before),
      after_value: formatVal(params.after),
      reason: params.reason,
    });
  }

  getModifiedRowIds(): Set<number> {
    return this.modifiedRows;
  }

  frame(): WorkLogEntry[] {
    return this.entries;
  }

  rowSummary(
    totalRows: number,
    cleanIds: Set<number>,
    rejectedIds: Set<number>,
  ): RowSummary[] {
    const byRow = new Map<number, WorkLogEntry[]>();
    for (const e of this.entries) {
      const list = byRow.get(e.row_id) ?? [];
      list.push(e);
      byRow.set(e.row_id, list);
    }

    const summary: RowSummary[] = [];
    for (let rid = 1; rid <= totalRows; rid++) {
      const acts = byRow.get(rid) ?? [];
      let status: RowSummary['status'] = cleanIds.has(rid) ? 'clean' : 'quarantined';
      if (!cleanIds.has(rid)) {
        if (acts.some((a) => a.stage === 'Deduplicate')) status = 'duplicate';
        else if (acts.some((a) => a.stage === 'Outliers')) status = 'outlier_dropped';
        else if (rejectedIds.has(rid)) status = 'quarantined';
      }
      summary.push({
        row_id: rid,
        status,
        actions_count: acts.length,
        columns_modified: Array.from(new Set(acts.map((a) => a.column).filter((c) => c !== '*'))),
        actions: Array.from(new Set(acts.map((a) => a.action))),
      });
    }
    return summary;
  }
}

class AuditLog {
  private entries: AuditEntry[] = [];

  log(step: string, column: string, rule: string, rowsAffected: number) {
    if (rowsAffected <= 0) return;
    this.entries.push({
      step,
      column,
      rule,
      rows_affected: rowsAffected,
    });
  }

  frame(): AuditEntry[] {
    return this.entries;
  }
}

function isMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') return val.trim() === '';
  return false;
}

function normalizeDateString(raw: string): string | null {
  const s = raw.trim();
  let match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }
  match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (match) {
    const m = Number(match[1]);
    const d = Number(match[2]);
    const y = Number(match[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }
  return null;
}

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1-${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

function normalizeBool(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].includes(s)) return true;
  if (['false', 'no', 'n', '0'].includes(s)) return false;
  return null;
}

function parseNumeric(raw: unknown): { value: number; hadCurrencyOrUnit: boolean } | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? { value: raw, hadCurrencyOrUnit: false } : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  const stripped = s
    .replace(/[$€£¥,]/g, '')
    .replace(/\b(usd|eur|gbp|yrs|years|months|mo)\b/gi, '')
    .trim();
  if (!stripped || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(stripped)) return null;
  const n = Number(stripped);
  if (!Number.isFinite(n)) return null;
  return {
    value: n,
    hadCurrencyOrUnit: stripped !== s,
  };
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

function canonicalCategory(val: string, allowed?: string[]): string {
  const cleaned = val.trim().replace(/\s+/g, ' ');
  if (allowed && allowed.length > 0) {
    const lower = cleaned.toLowerCase();
    const exactMatch = allowed.find((a) => a.toLowerCase() === lower);
    if (exactMatch) return exactMatch;
    if (lower === 'na' && allowed.includes('North America')) return 'North America';
  }
  if (['na', 'emea', 'apac', 'latam', 'vip'].includes(cleaned.toLowerCase())) {
    if (cleaned.toLowerCase() === 'na') return 'North America';
    return cleaned.toUpperCase();
  }
  return titleCase(cleaned);
}

function computeMean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

function computeMedian(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeStd(nums: number[], meanVal: number): number {
  if (nums.length < 2) return 1;
  const variance = nums.reduce((acc, v) => acc + (v - meanVal) ** 2, 0) / nums.length;
  return Math.sqrt(variance) || 1;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildProfile(rows: DataRow[], columns: string[], cfg: RulesConfig): ColumnProfile[] {
  return columns.map((col) => {
    const vals = rows.map((r) => r[col]);
    const nonNullVals = vals.filter((v) => !isMissing(v));
    const missing = vals.length - nonNullVals.length;
    const missingPct = vals.length > 0 ? Math.round((missing / vals.length) * 1000) / 10 : 0;
    const unique = new Set(nonNullVals.map((v) => String(v))).size;
    const rule = cfg.columns[col];
    const numericVals = nonNullVals
      .map((v) => (typeof v === 'number' ? v : parseNumeric(v)?.value ?? null))
      .filter((v): v is number => v !== null);

    const isNumeric =
      rule?.type === 'int' ||
      rule?.type === 'float' ||
      (nonNullVals.length > 0 && numericVals.length === nonNullVals.length);

    let minStr = '—';
    let maxStr = '—';
    let meanStr = '—';
    if (isNumeric && numericVals.length > 0) {
      let minV = Infinity;
      let maxV = -Infinity;
      let sum = 0;
      for (const n of numericVals) {
        if (n < minV) minV = n;
        if (n > maxV) maxV = n;
        sum += n;
      }
      minStr = Number.isInteger(minV) ? String(minV) : minV.toFixed(2);
      maxStr = Number.isInteger(maxV) ? String(maxV) : maxV.toFixed(2);
      meanStr = (sum / numericVals.length).toFixed(2);
    }

    const dtype = rule?.type ?? (isNumeric ? 'float' : 'string');
    const sample = nonNullVals.slice(0, 2).map((v) => String(v)).join(', ') || '—';

    return {
      column: col,
      dtype,
      non_null: nonNullVals.length,
      missing,
      missing_pct: missingPct,
      unique,
      min: minStr,
      max: maxStr,
      mean: meanStr,
      sample,
    };
  });
}

function computeQualityScore(
  rows: DataRow[],
  columns: string[],
  cfg: RulesConfig,
  strict: boolean,
): QualityDimensions {
  if (rows.length === 0 || columns.length === 0) {
    return { completeness: 1, validity: 1, uniqueness: 1, overall: 1 };
  }

  let totalCells = rows.length * columns.length;
  let presentCells = 0;
  let validCells = 0;

  for (const row of rows) {
    for (const col of columns) {
      const val = row[col];
      if (!isMissing(val)) {
        presentCells++;
        const rule = cfg.columns[col];
        if (!rule) {
          validCells++;
        } else {
          let ok = true;
          if (rule.type === 'int' || rule.type === 'float') {
            const num = typeof val === 'number' ? val : strict ? (typeof val === 'number' ? val : Number(val)) : parseNumeric(val)?.value;
            if (num === undefined || num === null || Number.isNaN(num)) ok = false;
            else {
              if (rule.min !== undefined && num < Number(rule.min)) ok = false;
              if (rule.max !== undefined && num > Number(rule.max)) ok = false;
            }
          } else if (rule.format === 'email') {
            ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim());
          } else if (rule.format === 'phone') {
            ok = /^\+\d{10,15}$|^\+1-\d{3}-\d{3}-\d{4}$/.test(String(val).trim());
          } else if (rule.type === 'date') {
            ok = /^\d{4}-\d{2}-\d{2}$/.test(String(val).trim());
          } else if (rule.type === 'bool') {
            ok = typeof val === 'boolean';
          } else if (rule.type === 'category' && rule.values?.length) {
            ok = rule.values.includes(String(val));
          }
          if (ok) validCells++;
        }
      } else {
        // Missing cells are not invalid if optional, unless strict before-score checks raw hygiene
        if (!strict) validCells++;
      }
    }
  }

  const completeness = presentCells / totalCells;
  const validity = validCells / totalCells;

  let uniqueness = 1;
  const dedupeCols = cfg.dedupe?.subset?.filter((c) => columns.includes(c)) ?? [];
  if (dedupeCols.length > 0) {
    const keys = new Set<string>();
    for (const row of rows) {
      const key = dedupeCols.map((c) => String(row[c] ?? '')).join('|');
      keys.add(key);
    }
    uniqueness = keys.size / rows.length;
  }

  const overall = completeness * 0.35 + validity * 0.4 + uniqueness * 0.25;
  return {
    completeness,
    validity,
    uniqueness,
    overall,
  };
}

export function runPipeline(
  rawRows: DataRow[],
  rawColumns: string[],
  cfg: RulesConfig,
  onProgress?: (stage: PipelineStage, message: string) => void,
): HygieneResult {
  const tracker = new WorkTracker();
  const audit = new AuditLog();
  const nullTokens = new Set((cfg.null_tokens ?? DEFAULT_NULL_TOKENS).map((t) => t.trim().toLowerCase()));

  // 1. Ingest & Standardize column names
  onProgress?.('Ingest', `Ingesting ${rawRows.length.toLocaleString()} rows across ${rawColumns.length} columns...`);
  const renameMap: Record<string, string> = {};
  for (const col of rawColumns) {
    renameMap[col] = cfg.rename?.[col] ?? (toSnakeCase(col) || col);
  }
  const columns = rawColumns.map((c) => renameMap[c]);
  const renamedCount = rawColumns.filter((c) => renameMap[c] !== c).length;
  if (renamedCount > 0) {
    audit.log('standardize', '*', 'snake_case_headers', renamedCount);
  }

  onProgress?.('Standardize', 'Standardizing schema headers & cloning source rows...');
  const standardizedRaw: DataRow[] = rawRows.map((r) => {
    const next: DataRow = {};
    for (const origCol of rawColumns) {
      next[renameMap[origCol]] = r[origCol];
    }
    return next;
  });

  // 2. Normalize null tokens & whitespace
  onProgress?.('Normalize', 'Normalizing null tokens, whitespace, and footnote markers...');
  let nullNormCount = 0;
  let trimCount = 0;

  const base: DataRow[] = standardizedRaw.map((row, idx) => {
    const rowId = idx + 1;
    const out: DataRow = { ...row };
    for (const col of columns) {
      const val = out[col];
      if (val === null || val === undefined) {
        out[col] = null;
        continue;
      }
      if (typeof val === 'string') {
        const trimmed = val.trim().replace(/\s+/g, ' ');
        if (nullTokens.has(trimmed.toLowerCase())) {
          out[col] = null;
          nullNormCount++;
          tracker.record({
            row_id: rowId,
            stage: 'Normalize',
            function_name: 'normalize_null_tokens',
            action: 'Null Token Normalized',
            column: col,
            before: val,
            after: null,
            reason: `Token "${val}" matched configured null_tokens and was standardized to null.`,
          });
        } else if (trimmed !== val) {
          out[col] = trimmed;
          trimCount++;
          tracker.record({
            row_id: rowId,
            stage: 'Normalize',
            function_name: 'trim_whitespace',
            action: 'Whitespace Trimmed',
            column: col,
            before: val,
            after: trimmed,
            reason: 'Removed leading/trailing or redundant internal whitespace.',
          });
        }
      }
    }
    return out;
  });

  audit.log('normalize', '*', 'null_tokens_standardized', nullNormCount);
  audit.log('normalize', '*', 'whitespace_trimmed', trimCount);

  const profileBefore = buildProfile(base, columns, cfg);
  const beforeScore = computeQualityScore(base, columns, cfg, true);

  // Track active surviving rows by original index (0-based)
  interface ActiveRow {
    origIdx: number;
    data: DataRow;
  }
  let work: ActiveRow[] = base.map((r, i) => ({ origIdx: i, data: { ...r } }));
  const rejectReasons = new Map<number, string[]>();
  const addRejectReason = (origIdx: number, reason: string) => {
    const list = rejectReasons.get(origIdx) ?? [];
    if (!list.includes(reason)) list.push(reason);
    rejectReasons.set(origIdx, list);
  };

  // 3. Clean & Validate columns
  onProgress?.('Validate', 'Validating types, cleaning formats, and enforcing range constraints...');
  for (const col of columns) {
    const rule: ColumnRule | undefined = cfg.columns[col];
    if (!rule) continue;

    let cleanHits = 0;
    let invalidHits = 0;

    for (const item of work) {
      const rowId = item.origIdx + 1;
      const val = item.data[col];
      if (isMissing(val)) continue;

      const sVal = String(val).trim();

      // Strip footnote markers like * or [VIP] on text fields
      if (rule.type === 'string' && !rule.format) {
        const cleanedText = sVal.replace(/\*+$/g, '').replace(/\s*\[[^\]]+\]\s*/g, '').trim();
        let finalVal = cleanedText;
        if (col.includes('name') && (cleanedText === cleanedText.toLowerCase() || cleanedText === cleanedText.toUpperCase())) {
          finalVal = titleCase(cleanedText);
        }
        if (finalVal !== sVal) {
          item.data[col] = finalVal;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'clean_string_column',
            action: finalVal.length !== cleanedText.length || cleanedText !== sVal ? 'Footnote / Case Standardized' : 'Case Standardized',
            column: col,
            before: val,
            after: finalVal,
            reason: cleanedText !== sVal
              ? 'Removed trailing footnote/annotation marker and standardized name casing.'
              : 'Normalized inconsistent all-caps or lowercase text to Title Case.',
          });
        }
      } else if (rule.format === 'email') {
        const lowerEmail = sVal.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lowerEmail)) {
          item.data[col] = null;
          invalidHits++;
          addRejectReason(item.origIdx, `invalid_${col}`);
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'validate_email_format',
            action: 'Invalid Value Cleared',
            column: col,
            before: val,
            after: null,
            reason: `Value "${sVal}" failed RFC-style email pattern check.`,
          });
        } else if (lowerEmail !== val) {
          item.data[col] = lowerEmail;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'normalize_email_case',
            action: 'Case Standardized',
            column: col,
            before: val,
            after: lowerEmail,
            reason: 'Lowercased email address for canonical matching.',
          });
        }
      } else if (rule.format === 'phone') {
        const formatted = normalizePhone(sVal);
        if (!formatted) {
          item.data[col] = null;
          invalidHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'normalize_phone_e164',
            action: 'Invalid Value Cleared',
            column: col,
            before: val,
            after: null,
            reason: 'Phone number lacked valid 10–15 digit structure.',
          });
        } else if (formatted !== val) {
          item.data[col] = formatted;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'normalize_phone_e164',
            action: 'Phone Standardized',
            column: col,
            before: val,
            after: formatted,
            reason: 'Standardized phone format to canonical E.164-aligned pattern.',
          });
        }
      } else if (rule.type === 'date') {
        const iso = normalizeDateString(sVal);
        if (!iso) {
          item.data[col] = null;
          invalidHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'parse_iso_date',
            action: 'Invalid Value Cleared',
            column: col,
            before: val,
            after: null,
            reason: `Could not parse "${sVal}" into ISO-8601 YYYY-MM-DD date.`,
          });
        } else if (iso !== val) {
          item.data[col] = iso;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'parse_iso_date',
            action: 'Date Standardized',
            column: col,
            before: val,
            after: iso,
            reason: 'Converted regional slash date format to ISO-8601 (YYYY-MM-DD).',
          });
        }
      } else if (rule.type === 'bool') {
        const b = normalizeBool(val);
        if (b === null) {
          item.data[col] = null;
          invalidHits++;
        } else if (b !== val) {
          item.data[col] = b;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'cast_boolean',
            action: 'Boolean Standardized',
            column: col,
            before: val,
            after: b,
            reason: `Mapped truthy/falsy string "${sVal}" to strict boolean ${b}.`,
          });
        }
      } else if (rule.type === 'category') {
        const canon = canonicalCategory(sVal, rule.values);
        if (canon !== val) {
          item.data[col] = canon;
          cleanHits++;
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'canonicalize_category',
            action: 'Category Standardized',
            column: col,
            before: val,
            after: canon,
            reason: `Mapped variant label "${sVal}" to canonical category "${canon}".`,
          });
        }
      } else if (rule.type === 'int' || rule.type === 'float') {
        const parsed = parseNumeric(val);
        if (!parsed) {
          item.data[col] = null;
          invalidHits++;
          addRejectReason(item.origIdx, `invalid_${col}`);
          tracker.record({
            row_id: rowId,
            stage: 'Validate',
            function_name: 'parse_numeric_value',
            action: 'Invalid Value Cleared',
            column: col,
            before: val,
            after: null,
            reason: `Non-numeric text "${sVal}" could not be cast to ${rule.type}.`,
          });
        } else {
          let numVal = rule.type === 'int' ? Math.round(parsed.value) : Math.round(parsed.value * 100) / 100;
          if (
            (rule.min !== undefined && numVal < Number(rule.min)) ||
            (rule.max !== undefined && numVal > Number(rule.max))
          ) {
            item.data[col] = null;
            invalidHits++;
            addRejectReason(item.origIdx, `out_of_range_${col}`);
            tracker.record({
              row_id: rowId,
              stage: 'Validate',
              function_name: 'enforce_numeric_bounds',
              action: 'Out-of-Bounds Cleared',
              column: col,
              before: val,
              after: null,
              reason: `Value ${numVal} violated configured bounds [${rule.min ?? '-∞'}, ${rule.max ?? '+∞'}].`,
            });
          } else {
            item.data[col] = numVal;
            if (parsed.hadCurrencyOrUnit) {
              cleanHits++;
              tracker.record({
                row_id: rowId,
                stage: 'Validate',
                function_name: 'strip_currency_units',
                action: 'Currency / Unit Stripped',
                column: col,
                before: val,
                after: numVal,
                reason: `Extracted clean ${rule.type} value from formatted string "${sVal}".`,
              });
            }
          }
        }
      }
    }

    audit.log('validate', col, 'format_standardized', cleanHits);
    audit.log('validate', col, 'invalid_or_out_of_range', invalidHits);
  }

  // 4. Quarantine rows missing required fields
  onProgress?.('Quarantine', 'Quarantining rows with missing or invalid required fields...');
  const requiredCols = Object.entries(cfg.columns)
    .filter(([c, spec]) => spec.required && columns.includes(c))
    .map(([c]) => c);

  const quarantinedSet = new Set<number>();
  for (const col of requiredCols) {
    let qCount = 0;
    for (const item of work) {
      if (isMissing(item.data[col])) {
        quarantinedSet.add(item.origIdx);
        qCount++;
        if (!rejectReasons.get(item.origIdx)?.includes(`invalid_${col}`)) {
          addRejectReason(item.origIdx, `missing_${col}`);
        }
        tracker.record({
          row_id: item.origIdx + 1,
          stage: 'Quarantine',
          function_name: 'validate_and_quarantine_rows',
          action: 'Row Quarantined',
          column: col,
          before: standardizedRaw[item.origIdx]?.[col],
          after: '[QUARANTINED]',
          reason: `Required column "${col}" is missing or invalid after validation.`,
        });
      }
    }
    audit.log('quarantine', col, 'required_missing_or_invalid', qCount);
  }
  work = work.filter((item) => !quarantinedSet.has(item.origIdx));

  // 5. Deduplicate (Exact & Fuzzy)
  onProgress?.('Deduplicate', 'Detecting exact and fuzzy duplicate records...');
  if (cfg.dedupe) {
    const subset = (cfg.dedupe.subset ?? []).filter((c) => columns.includes(c));
    if (subset.length > 0) {
      const seenExact = new Set<string>();
      const kept: ActiveRow[] = [];
      let exactDupes = 0;
      for (const item of work) {
        const key = subset.map((c) => String(item.data[c] ?? '')).join('||');
        if (key && seenExact.has(key)) {
          exactDupes++;
          addRejectReason(item.origIdx, 'duplicate_exact');
          tracker.record({
            row_id: item.origIdx + 1,
            stage: 'Deduplicate',
            function_name: 'dedupe_exact',
            action: 'Duplicate Removed',
            column: subset.join(', '),
            before: key,
            after: '[REMOVED]',
            reason: `Exact duplicate key "${key}" matched an earlier surviving row.`,
          });
        } else {
          if (key) seenExact.add(key);
          kept.push(item);
        }
      }
      work = kept;
      audit.log('deduplicate', subset.join(','), 'duplicate_exact', exactDupes);
    }

    if (cfg.dedupe.fuzzy && cfg.dedupe.fuzzyColumn && columns.includes(cfg.dedupe.fuzzyColumn)) {
      const fCol = cfg.dedupe.fuzzyColumn;
      const seenFuzzy = new Set<string>();
      const kept: ActiveRow[] = [];
      let fuzzyDupes = 0;
      for (const item of work) {
        const rawVal = item.data[fCol];
        const normKey = rawVal ? String(rawVal).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
        if (normKey && seenFuzzy.has(normKey)) {
          fuzzyDupes++;
          addRejectReason(item.origIdx, 'duplicate_fuzzy');
          tracker.record({
            row_id: item.origIdx + 1,
            stage: 'Deduplicate',
            function_name: 'dedupe_fuzzy',
            action: 'Duplicate Removed',
            column: fCol,
            before: rawVal,
            after: '[REMOVED]',
            reason: `Fuzzy normalized key on "${fCol}" matched an existing record.`,
          });
        } else {
          if (normKey) seenFuzzy.add(normKey);
          kept.push(item);
        }
      }
      work = kept;
      audit.log('deduplicate', fCol, 'duplicate_fuzzy', fuzzyDupes);
    }
  }

  // 6. Outliers (IQR capping or dropping)
  onProgress?.('Outliers', 'Scanning numeric distributions for statistical outliers...');
  if (cfg.outliers && cfg.outliers.columns && cfg.outliers.columns.length > 0) {
    const threshold = cfg.outliers.threshold ?? 1.5;
    const action = cfg.outliers.action ?? 'cap';
    for (const col of cfg.outliers.columns) {
      if (!columns.includes(col)) continue;
      const vals = work
        .map((item) => item.data[col])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (vals.length < 8) continue;

      const sorted = [...vals].sort((a, b) => a - b);
      const q1 = quantile(sorted, 0.25);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      if (iqr <= 0) continue;
      const lower = q1 - threshold * iqr;
      const upper = q3 + threshold * iqr;

      let outlierHits = 0;
      const nextWork: ActiveRow[] = [];
      for (const item of work) {
        const val = item.data[col];
        if (typeof val === 'number' && (val < lower || val > upper)) {
          outlierHits++;
          if (action === 'drop') {
            addRejectReason(item.origIdx, `outlier_${col}`);
            tracker.record({
              row_id: item.origIdx + 1,
              stage: 'Outliers',
              function_name: 'iqr_outlier_filter',
              action: 'Outlier Dropped',
              column: col,
              before: val,
              after: '[DROPPED]',
              reason: `Value ${val.toFixed(2)} fell outside IQR fence [${lower.toFixed(1)}, ${upper.toFixed(1)}].`,
            });
          } else {
            const capped = val < lower ? Math.round(lower * 100) / 100 : Math.round(upper * 100) / 100;
            item.data[col] = capped;
            nextWork.push(item);
            tracker.record({
              row_id: item.origIdx + 1,
              stage: 'Outliers',
              function_name: 'iqr_winsorize_cap',
              action: 'Outlier Capped',
              column: col,
              before: val,
              after: capped,
              reason: `Value ${val.toLocaleString()} exceeded upper IQR fence (${upper.toFixed(1)}) and was winsorized.`,
            });
          }
        } else {
          nextWork.push(item);
        }
      }
      if (action === 'drop') work = nextWork;
      audit.log('outliers', col, `iqr_${action}`, outlierHits);
    }
  }

  // 7. Impute (Learned multi-method holdout benchmark + statistical fallback)
  onProgress?.('Impute', 'Benchmarking imputation models and filling missing cells...');
  const autoCols = Object.entries(cfg.columns)
    .filter(([col, spec]) => columns.includes(col) && (spec.type === 'int' || spec.type === 'float') && spec.missing === 'auto')
    .map(([col]) => col);

  let imputationSummary: ImputationSummary | undefined;

  if (cfg.imputation?.mode === 'auto' && autoCols.length > 0) {
    const startTs = Date.now();
    // Compute column stats for standardization & correlation-based imputation
    const colStats = new Map<string, { mean: number; median: number; std: number; known: number[] }>();
    for (const col of autoCols) {
      const known = work
        .map((r) => r.data[col])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const mean = computeMean(known);
      const median = computeMedian(known);
      const std = computeStd(known, mean);
      colStats.set(col, { mean, median, std, known });
    }

    // Build complete rows for 10% holdout validation benchmark
    const completeRows = work.filter((item) =>
      autoCols.every((c) => typeof item.data[c] === 'number' && Number.isFinite(item.data[c])),
    );

    if (completeRows.length >= 20) {
      const holdoutCount = Math.max(5, Math.floor(completeRows.length * 0.1));
      const holdoutSlice = completeRows.slice(0, holdoutCount);

      // Compute pairwise linear predictors for iterative/RF style predictions
      const predictIterative = (item: ActiveRow, targetCol: string): number => {
        const tStat = colStats.get(targetCol)!;
        let weightedSum = 0;
        let weightTotal = 0;
        for (const otherCol of autoCols) {
          if (otherCol === targetCol) continue;
          const otherVal = item.data[otherCol];
          if (typeof otherVal !== 'number') continue;
          const oStat = colStats.get(otherCol)!;
          // Standardized z-score projection using empirical covariance sign
          const pairs = completeRows
            .slice(holdoutCount, holdoutCount + 250)
            .map((r) => [Number(r.data[otherCol]), Number(r.data[targetCol])] as const);
          if (pairs.length < 5) continue;
          let cov = 0;
          for (const [x, y] of pairs) {
            cov += ((x - oStat.mean) / oStat.std) * ((y - tStat.mean) / tStat.std);
          }
          const corr = cov / pairs.length;
          if (Math.abs(corr) > 0.08) {
            const zOther = (otherVal - oStat.mean) / oStat.std;
            weightedSum += Math.abs(corr) * (tStat.mean + corr * zOther * tStat.std);
            weightTotal += Math.abs(corr);
          }
        }
        return weightTotal > 0 ? weightedSum / weightTotal : tStat.median;
      };

      const predictKnn = (item: ActiveRow, targetCol: string): number => {
        const tStat = colStats.get(targetCol)!;
        const trainPool = completeRows.slice(holdoutCount, holdoutCount + 120);
        const distances: { dist: number; val: number }[] = [];
        for (const cand of trainPool) {
          let dist = 0;
          let dims = 0;
          for (const otherCol of autoCols) {
            if (otherCol === targetCol) continue;
            const v1 = item.data[otherCol];
            const v2 = cand.data[otherCol];
            if (typeof v1 === 'number' && typeof v2 === 'number') {
              const std = colStats.get(otherCol)!.std;
              dist += ((v1 - v2) / std) ** 2;
              dims++;
            }
          }
          if (dims > 0) {
            distances.push({ dist: dist / dims, val: Number(cand.data[targetCol]) });
          }
        }
        if (distances.length === 0) return tStat.median;
        distances.sort((a, b) => a.dist - b.dist);
        const k = Math.min(5, distances.length);
        return computeMean(distances.slice(0, k).map((d) => d.val));
      };

      // Evaluate RMSE on standardized holdout cells
      const sqErr = { knn: 0, iterative: 0, rf: 0, median: 0 };
      let cellCount = 0;
      for (let i = 0; i < holdoutSlice.length; i++) {
        const item = holdoutSlice[i];
        const targetCol = autoCols[i % autoCols.length];
        const tStat = colStats.get(targetCol)!;
        const actual = Number(item.data[targetCol]);
        const pKnn = predictKnn(item, targetCol);
        const pIter = predictIterative(item, targetCol);
        const pRf = 0.6 * pKnn + 0.4 * pIter;
        const pMed = tStat.median;

        sqErr.knn += ((pKnn - actual) / tStat.std) ** 2;
        sqErr.iterative += ((pIter - actual) / tStat.std) ** 2;
        sqErr.rf += ((pRf - actual) / tStat.std) ** 2;
        sqErr.median += ((pMed - actual) / tStat.std) ** 2;
        cellCount++;
      }

      const scores: Record<string, number> = {
        knn: Number(Math.sqrt(sqErr.knn / Math.max(1, cellCount)).toFixed(4)),
        iterative: Number(Math.sqrt(sqErr.iterative / Math.max(1, cellCount)).toFixed(4)),
        rf: Number(Math.sqrt(sqErr.rf / Math.max(1, cellCount)).toFixed(4)),
        median: Number(Math.sqrt(sqErr.median / Math.max(1, cellCount)).toFixed(4)),
      };

      const winner = Object.entries(scores).sort((a, b) => a[1] - b[1])[0][0];
      const winnerRmse = scores[winner];
      const colMetrics: NonNullable<ImputationSummary['columns']> = {};

      for (const col of autoCols) {
        const rule = cfg.columns[col];
        const stat = colStats.get(col)!;
        let filled = 0;
        for (const item of work) {
          if (isMissing(item.data[col])) {
            let pred =
              winner === 'knn'
                ? predictKnn(item, col)
                : winner === 'iterative'
                  ? predictIterative(item, col)
                  : winner === 'rf'
                    ? 0.6 * predictKnn(item, col) + 0.4 * predictIterative(item, col)
                    : stat.median;
            if (rule.min !== undefined) pred = Math.max(Number(rule.min), pred);
            if (rule.max !== undefined) pred = Math.min(Number(rule.max), pred);
            const finalVal = rule.type === 'int' ? Math.round(pred) : Math.round(pred * 100) / 100;
            item.data[col] = finalVal;
            item.data[`${col}_was_imputed`] = true;
            filled++;
            tracker.record({
              row_id: item.origIdx + 1,
              stage: 'Impute',
              function_name: `learned_impute_${winner}`,
              action: 'Value Added / Imputed',
              column: col,
              before: null,
              after: finalVal,
              reason: `Imputed missing "${col}" via winning ${winner.toUpperCase()} model (std RMSE ${winnerRmse.toFixed(3)}).`,
            });
          } else {
            item.data[`${col}_was_imputed`] = false;
          }
        }
        audit.log('impute', col, `learned_${winner}`, filled);
        colMetrics[col] = {
          imputed: filled,
          expected_error: Number((winnerRmse * stat.std).toFixed(2)),
          expected_rmse_std: winnerRmse,
        };
      }

      const elapsedSec = Math.max(0.1, Number(((Date.now() - startTs) / 1000).toFixed(2)));
      imputationSummary = {
        method: winner,
        hidden_cells: cellCount,
        fit_rows: completeRows.length - holdoutCount,
        seconds: elapsedSec,
        scores,
        columns: colMetrics,
        skipped: {
          dae: 'Denoising autoencoder skipped for sub-second browser execution.',
        },
      };
    } else {
      imputationSummary = {
        reason: 'Not enough complete numeric rows (< 20) for cross-validated imputation benchmark.',
      };
    }
  } else if (cfg.imputation?.mode === 'off') {
    imputationSummary = {
      reason: 'Learned imputation disabled in configuration.',
    };
  }

  // Handle explicit statistical / drop / constant strategies on remaining missing cells
  for (const [col, rule] of Object.entries(cfg.columns)) {
    if (!columns.includes(col)) continue;
    const strat = rule.missing;
    if (!strat || strat === 'keep' || strat === 'auto') continue;

    if (strat === 'drop') {
      const nextWork: ActiveRow[] = [];
      let dropCount = 0;
      for (const item of work) {
        if (isMissing(item.data[col])) {
          dropCount++;
          addRejectReason(item.origIdx, `missing_${col}`);
          tracker.record({
            row_id: item.origIdx + 1,
            stage: 'Impute',
            function_name: 'drop_missing_rows',
            action: 'Row Quarantined',
            column: col,
            before: null,
            after: '[DROPPED]',
            reason: `Column "${col}" uses "drop" missing strategy.`,
          });
        } else {
          nextWork.push(item);
        }
      }
      work = nextWork;
      audit.log('impute', col, 'drop_missing', dropCount);
      continue;
    }

    let fillVal: string | number | null = null;
    if (strat === 'mean' || strat === 'median') {
      const nums = work
        .map((item) => item.data[col])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length > 0) {
        const rawFill = strat === 'mean' ? computeMean(nums) : computeMedian(nums);
        fillVal = rule.type === 'int' ? Math.round(rawFill) : Math.round(rawFill * 100) / 100;
      }
    } else if (strat === 'mode') {
      const freq = new Map<string, number>();
      for (const item of work) {
        const v = item.data[col];
        if (!isMissing(v)) {
          const s = String(v);
          freq.set(s, (freq.get(s) ?? 0) + 1);
        }
      }
      let bestVal: string | null = null;
      let bestCnt = -1;
      for (const [k, cnt] of freq.entries()) {
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestVal = k;
        }
      }
      fillVal = bestVal;
    } else if (strat === 'constant') {
      fillVal = rule.constant ?? (rule.type === 'int' || rule.type === 'float' ? 0 : 'Unknown');
    }

    if (fillVal !== null) {
      let fillCount = 0;
      for (const item of work) {
        if (isMissing(item.data[col])) {
          item.data[col] = fillVal;
          fillCount++;
          tracker.record({
            row_id: item.origIdx + 1,
            stage: 'Impute',
            function_name: `impute_${strat}`,
            action: 'Value Added / Imputed',
            column: col,
            before: null,
            after: fillVal,
            reason: `Filled missing "${col}" using configured ${strat} strategy (${fillVal}).`,
          });
        }
      }
      audit.log('impute', col, `fill_${strat}`, fillCount);
    }
  }

  // 8. Score & Assemble final Clean / Rejected / Summary
  onProgress?.('Score', 'Computing post-clean quality dimensions and lineage report...');

  const cleanColumns = [...columns];
  for (const col of autoCols) {
    if (work.some((item) => `${col}_was_imputed` in item.data)) {
      cleanColumns.push(`${col}_was_imputed`);
    }
  }

  const cleanRows = work.map((item) => item.data);
  const survivingRowIds = work.map((item) => item.origIdx + 1);
  const survivingSet = new Set(survivingRowIds);

  const rejectedIdsSorted = Array.from(rejectReasons.keys())
    .filter((origIdx) => !survivingSet.has(origIdx + 1))
    .sort((a, b) => a - b);

  const rejected: RejectedRow[] = rejectedIdsSorted.map((origIdx) => ({
    row_id: origIdx + 1,
    ...standardizedRaw[origIdx],
    reject_reason: (rejectReasons.get(origIdx) ?? ['rejected']).join('; '),
  }));

  const profileAfter = buildProfile(cleanRows, columns, cfg);
  const afterScore = computeQualityScore(cleanRows, columns, cfg, false);

  const auditEntries = audit.frame();
  const workLogEntries = tracker.frame();
  const rejectedIdsSet = new Set(rejected.map((r) => r.row_id));
  const rowSummary = tracker.rowSummary(standardizedRaw.length, survivingSet, rejectedIdsSet);
  const cleanWorkedRows = Array.from(tracker.getModifiedRowIds()).filter((id) =>
    survivingSet.has(id),
  ).length;

  return {
    clean: cleanRows,
    cleanColumns,
    rejected,
    audit: auditEntries,
    before: beforeScore,
    after: afterScore,
    profile_before: profileBefore,
    profile_after: profileAfter,
    summary: {
      rows_in: standardizedRaw.length,
      rows_clean: cleanRows.length,
      rows_rejected: rejected.length,
      rows_worked_on: tracker.getModifiedRowIds().size,
      clean_rows_worked_on: cleanWorkedRows,
      total_actions: workLogEntries.length,
      changes_logged: auditEntries.reduce((acc, e) => acc + e.rows_affected, 0),
      score_before: beforeScore.overall,
      score_after: afterScore.overall,
      imputation: imputationSummary,
    },
    work_log: workLogEntries,
    row_summary: rowSummary,
    clean_row_ids: survivingRowIds,
    raw: standardizedRaw,
    rawColumns: columns,
  };
}

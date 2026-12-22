import type { ColumnRule, ColumnType, MissingStrategy, RulesConfig } from '../types/hygiene';
import { DEFAULT_NULL_TOKENS } from './autoconfig';

function formatScalar(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  const s = String(val);
  if (s === '' || /[:#\[\]{}&*!|>'"%@`,?]|^\s|\s$/.test(s)) {
    return JSON.stringify(s);
  }
  return s;
}

export function dumpRulesYaml(cfg: RulesConfig): string {
  const lines: string[] = [];

  lines.push('rename:');
  const renameEntries = Object.entries(cfg.rename ?? {});
  if (renameEntries.length === 0) {
    lines.push('  {}');
  } else {
    for (const [k, v] of renameEntries) {
      lines.push(`  ${formatScalar(k)}: ${formatScalar(v)}`);
    }
  }

  lines.push('null_tokens:');
  for (const tok of cfg.null_tokens ?? DEFAULT_NULL_TOKENS) {
    lines.push(`  - ${formatScalar(tok)}`);
  }

  lines.push('columns:');
  for (const [col, spec] of Object.entries(cfg.columns ?? {})) {
    lines.push(`  ${formatScalar(col)}:`);
    lines.push(`    type: ${spec.type}`);
    if (spec.required) lines.push(`    required: true`);
    if (spec.missing && spec.missing !== 'keep') lines.push(`    missing: ${spec.missing}`);
    if (spec.min !== undefined) lines.push(`    min: ${formatScalar(spec.min)}`);
    if (spec.max !== undefined) lines.push(`    max: ${formatScalar(spec.max)}`);
    if (spec.format) lines.push(`    format: ${spec.format}`);
    if (spec.values && spec.values.length > 0) {
      lines.push(`    values: [${spec.values.map(formatScalar).join(', ')}]`);
    }
  }

  lines.push('dedupe:');
  if (!cfg.dedupe) {
    lines.push('  null');
  } else {
    if (cfg.dedupe.subset) {
      lines.push(`  subset: [${cfg.dedupe.subset.map(formatScalar).join(', ')}]`);
    }
    if (cfg.dedupe.keep) lines.push(`  keep: ${cfg.dedupe.keep}`);
    if (cfg.dedupe.fuzzy !== undefined) lines.push(`  fuzzy: ${cfg.dedupe.fuzzy}`);
    if (cfg.dedupe.fuzzyColumn) lines.push(`  fuzzyColumn: ${formatScalar(cfg.dedupe.fuzzyColumn)}`);
    if (cfg.dedupe.fuzzyThreshold !== undefined) lines.push(`  fuzzyThreshold: ${cfg.dedupe.fuzzyThreshold}`);
  }

  lines.push('outliers:');
  if (!cfg.outliers) {
    lines.push('  null');
  } else {
    if (cfg.outliers.columns) {
      lines.push(`  columns: [${cfg.outliers.columns.map(formatScalar).join(', ')}]`);
    }
    lines.push(`  method: ${cfg.outliers.method ?? 'iqr'}`);
    lines.push(`  action: ${cfg.outliers.action ?? 'cap'}`);
    lines.push(`  threshold: ${cfg.outliers.threshold ?? 1.5}`);
  }

  lines.push('imputation:');
  lines.push(`  mode: ${cfg.imputation?.mode ?? 'auto'}`);
  lines.push(`  max_seconds: ${cfg.imputation?.max_seconds ?? 120}`);
  if (cfg.imputation?.impute_categorical !== undefined) {
    lines.push(`  impute_categorical: ${cfg.imputation.impute_categorical}`);
  }

  return lines.join('\n');
}

function unquote(val: string): string {
  const s = val.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.startsWith('"')) {
      try {
        return JSON.parse(s);
      } catch {
        return s.slice(1, -1);
      }
    }
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function parseScalar(raw: string): string | number | boolean | null {
  const s = raw.trim();
  if (s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return unquote(s);
  }
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) {
    return Number(s);
  }
  return s;
}

function parseInlineArray(raw: string): string[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];
  const items: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      if (ch === quote && inner[i - 1] !== '\\') quote = null;
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ',') {
      items.push(String(parseScalar(cur) ?? ''));
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim() !== '') {
    items.push(String(parseScalar(cur) ?? ''));
  }
  return items;
}

function splitKeyValue(line: string): [string, string] {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && line[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ':' && (line[i + 1] === ' ' || line[i + 1] === undefined)) {
      return [unquote(line.slice(0, i)), line.slice(i + 1).trim()];
    }
  }
  throw new Error(`Invalid YAML key-value syntax: "${line.trim()}"`);
}

export function parseRulesYaml(text: string): RulesConfig {
  const cfg: RulesConfig = {
    rename: {},
    null_tokens: [...DEFAULT_NULL_TOKENS],
    columns: {},
    dedupe: null,
    outliers: null,
    imputation: { mode: 'auto', max_seconds: 120 },
  };

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let section: string | null = null;
  let currentColumn: string | null = null;
  let customNullTokens = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const indent = rawLine.search(/\S/);
    if (indent === 0) {
      currentColumn = null;
      const [key, val] = splitKeyValue(trimmed);
      section = key;
      if (section === 'null_tokens' && val === '[]') {
        cfg.null_tokens = [];
        customNullTokens = true;
      } else if (section === 'dedupe' && val === 'null') {
        cfg.dedupe = null;
      } else if (section === 'outliers' && val === 'null') {
        cfg.outliers = null;
      }
      continue;
    }

    if (!section) {
      throw new Error(`Line ${idx + 1}: Unexpected indented line outside a section`);
    }

    if (section === 'rename') {
      if (trimmed === '{}') continue;
      const [k, v] = splitKeyValue(trimmed);
      cfg.rename[k] = String(parseScalar(v) ?? k);
    } else if (section === 'null_tokens') {
      if (trimmed.startsWith('-')) {
        if (!customNullTokens) {
          cfg.null_tokens = [];
          customNullTokens = true;
        }
        const item = trimmed.slice(1).trim();
        cfg.null_tokens.push(String(parseScalar(item) ?? ''));
      }
    } else if (section === 'columns') {
      if (indent <= 2) {
        const [colName, val] = splitKeyValue(trimmed);
        currentColumn = colName;
        cfg.columns[colName] = cfg.columns[colName] ?? { type: 'string' };
        if (val && val !== '{}') {
          throw new Error(`Line ${idx + 1}: Expected nested properties under column "${colName}"`);
        }
      } else {
        if (!currentColumn) {
          throw new Error(`Line ${idx + 1}: Column property without a parent column`);
        }
        const [prop, rawVal] = splitKeyValue(trimmed);
        const colRule: ColumnRule = cfg.columns[currentColumn];
        if (prop === 'type') {
          const t = String(parseScalar(rawVal)) as ColumnType;
          if (!['string', 'category', 'int', 'float', 'date', 'bool'].includes(t)) {
            throw new Error(`Line ${idx + 1}: Unsupported type "${t}"`);
          }
          colRule.type = t;
        } else if (prop === 'required') {
          colRule.required = Boolean(parseScalar(rawVal));
        } else if (prop === 'missing') {
          colRule.missing = String(parseScalar(rawVal)) as MissingStrategy;
        } else if (prop === 'min') {
          const parsed = parseScalar(rawVal);
          if (parsed !== null && typeof parsed !== 'boolean') colRule.min = parsed;
        } else if (prop === 'max') {
          const parsed = parseScalar(rawVal);
          if (parsed !== null && typeof parsed !== 'boolean') colRule.max = parsed;
        } else if (prop === 'format') {
          colRule.format = String(parseScalar(rawVal)) as ColumnRule['format'];
        } else if (prop === 'values' && rawVal.startsWith('[')) {
          colRule.values = parseInlineArray(rawVal);
        }
      }
    } else if (section === 'dedupe') {
      if (trimmed === 'null') {
        cfg.dedupe = null;
        continue;
      }
      cfg.dedupe = cfg.dedupe ?? {};
      const [prop, rawVal] = splitKeyValue(trimmed);
      if (prop === 'subset' && rawVal.startsWith('[')) {
        cfg.dedupe.subset = parseInlineArray(rawVal);
      } else if (prop === 'keep') {
        cfg.dedupe.keep = String(parseScalar(rawVal)) as 'first' | 'last';
      } else if (prop === 'fuzzy') {
        cfg.dedupe.fuzzy = Boolean(parseScalar(rawVal));
      } else if (prop === 'fuzzyColumn') {
        cfg.dedupe.fuzzyColumn = String(parseScalar(rawVal));
      } else if (prop === 'fuzzyThreshold') {
        cfg.dedupe.fuzzyThreshold = Number(parseScalar(rawVal));
      }
    } else if (section === 'outliers') {
      if (trimmed === 'null') {
        cfg.outliers = null;
        continue;
      }
      cfg.outliers = cfg.outliers ?? {};
      const [prop, rawVal] = splitKeyValue(trimmed);
      if (prop === 'columns' && rawVal.startsWith('[')) {
        cfg.outliers.columns = parseInlineArray(rawVal);
      } else if (prop === 'method') {
        cfg.outliers.method = String(parseScalar(rawVal)) as 'iqr' | 'zscore';
      } else if (prop === 'action') {
        cfg.outliers.action = String(parseScalar(rawVal)) as 'cap' | 'drop';
      } else if (prop === 'threshold') {
        cfg.outliers.threshold = Number(parseScalar(rawVal));
      }
    } else if (section === 'imputation') {
      const [prop, rawVal] = splitKeyValue(trimmed);
      if (prop === 'mode') {
        cfg.imputation.mode = String(parseScalar(rawVal)) as 'auto' | 'off';
      } else if (prop === 'max_seconds') {
        cfg.imputation.max_seconds = Number(parseScalar(rawVal)) || 120;
      } else if (prop === 'impute_categorical') {
        cfg.imputation.impute_categorical = Boolean(parseScalar(rawVal));
      }
    }
  }

  return cfg;
}

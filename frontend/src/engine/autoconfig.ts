import type { ColumnRule, ColumnType, DataRow, RulesConfig } from '../types/hygiene';

export const DEFAULT_NULL_TOKENS = [
  '',
  'na',
  'n/a',
  'null',
  'none',
  'nan',
  'nil',
  '-',
  '--',
  'unknown',
  'missing',
  'undefined',
];

export function toSnakeCase(name: string): string {
  return name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isNullish(val: unknown, tokens: Set<string>): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  const s = String(val).trim().toLowerCase();
  return tokens.has(s);
}

function cleanNumericString(s: string): number | null {
  const stripped = s
    .replace(/[$€£¥,]/g, '')
    .replace(/\b(usd|eur|gbp|yrs|years|months|mo)\b/gi, '')
    .trim();
  if (!stripped || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(stripped)) return null;
  const n = Number(stripped);
  return Number.isFinite(n) ? n : null;
}

function looksLikeDate(s: string): boolean {
  const t = s.trim();
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(t)) return true;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(t)) return true;
  return false;
}

function looksLikeBool(s: string): boolean {
  const t = s.trim().toLowerCase();
  return ['true', 'false', 'yes', 'no', 'y', 'n', '1', '0'].includes(t);
}

export function inferConfig(
  rows: DataRow[],
  columns: string[],
  useImpute = true,
  imputeCategorical = false,
): RulesConfig {
  const tokenSet = new Set(DEFAULT_NULL_TOKENS);
  const rename: Record<string, string> = {};
  const colRules: Record<string, ColumnRule> = {};
  const numericCols: string[] = [];

  for (const rawCol of columns) {
    const snake = toSnakeCase(rawCol) || rawCol;
    if (snake !== rawCol) {
      rename[rawCol] = snake;
    }

    const sampleVals: unknown[] = [];
    for (let i = 0; i < Math.min(rows.length, 300); i++) {
      const v = rows[i]?.[rawCol];
      if (!isNullish(v, tokenSet)) sampleVals.push(v);
    }

    let inferredType: ColumnType = 'string';
    let format: ColumnRule['format'];

    if (sampleVals.length > 0) {
      const strVals = sampleVals.map((v) => String(v).trim());
      const boolHits = strVals.filter(looksLikeBool).length;
      const dateHits = strVals.filter(looksLikeDate).length;
      const emailHits = strVals.filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)).length;
      const phoneHits = strVals.filter((s) => {
        const digits = s.replace(/\D/g, '');
        return digits.length >= 10 && digits.length <= 15 && /[()\-.+\s]|\d{10}/.test(s);
      }).length;
      const numParsed = strVals.map(cleanNumericString).filter((n): n is number => n !== null);

      const total = strVals.length;
      if (boolHits / total >= 0.8) {
        inferredType = 'bool';
      } else if (emailHits / total >= 0.6 || snake.includes('email')) {
        inferredType = 'string';
        format = 'email';
      } else if (phoneHits / total >= 0.6 || snake.includes('phone')) {
        inferredType = 'string';
        format = 'phone';
      } else if (dateHits / total >= 0.7 || snake.includes('date')) {
        inferredType = 'date';
        format = 'date';
      } else if (numParsed.length / total >= 0.7) {
        const allInts = numParsed.every((n) => Number.isInteger(n));
        inferredType = allInts ? 'int' : 'float';
        if (strVals.some((s) => /[$€£¥]|usd/i.test(s)) || snake.includes('income') || snake.includes('spend')) {
          format = 'currency';
        }
        numericCols.push(snake);
      } else {
        const distinct = new Set(strVals.map((s) => s.toLowerCase())).size;
        if (distinct <= Math.max(12, Math.floor(total * 0.15)) && !snake.includes('id') && !snake.includes('name')) {
          inferredType = 'category';
        } else {
          inferredType = 'string';
        }
      }
    }

    const isId = snake === 'id' || snake.endsWith('_id');
    const rule: ColumnRule = {
      type: inferredType,
      required: isId || snake === 'email_address' || snake === 'email',
    };
    if (format) rule.format = format;

    if (inferredType === 'int' || inferredType === 'float') {
      if (snake === 'age') {
        rule.min = 18;
        rule.max = 110;
      } else if (snake.includes('income') || snake.includes('spend') || snake.includes('tenure')) {
        rule.min = 0;
      }
      if (!isId) {
        rule.missing = useImpute ? 'auto' : 'median';
      }
    } else if (inferredType === 'category' && imputeCategorical) {
      rule.missing = 'mode';
    }

    colRules[snake] = rule;
  }

  return {
    rename,
    null_tokens: DEFAULT_NULL_TOKENS,
    columns: colRules,
    dedupe: {
      subset: columns.length > 0 ? [toSnakeCase(columns[0]) || columns[0]] : undefined,
      keep: 'first',
      fuzzy: Boolean(colRules.email_address || colRules.full_name),
      fuzzyThreshold: 0.9,
      fuzzyColumn: colRules.email_address ? 'email_address' : colRules.full_name ? 'full_name' : undefined,
    },
    outliers: numericCols.length > 0
      ? {
          columns: numericCols.filter((c) => !c.endsWith('_id') && c !== 'age'),
          method: 'iqr',
          action: 'cap',
          threshold: 1.5,
        }
      : null,
    imputation: {
      mode: useImpute ? 'auto' : 'off',
      max_seconds: 120,
      impute_categorical: imputeCategorical,
    },
  };
}

export function getSampleRulesConfig(useImpute = true, imputeCategorical = false): RulesConfig {
  return {
    rename: {
      'Customer ID': 'customer_id',
      'Full Name': 'full_name',
      'Email Address': 'email_address',
      'Phone Number': 'phone_number',
      Age: 'age',
      'Annual Income': 'annual_income',
      'Monthly Spend': 'monthly_spend',
      'Tenure Months': 'tenure_months',
      Segment: 'segment',
      Region: 'region',
      'Signup Date': 'signup_date',
      'Is Active': 'is_active',
    },
    null_tokens: DEFAULT_NULL_TOKENS,
    columns: {
      customer_id: { type: 'string', required: true },
      full_name: { type: 'string', required: true },
      email_address: { type: 'string', required: true, format: 'email' },
      phone_number: { type: 'string', format: 'phone' },
      age: { type: 'int', min: 18, max: 110, missing: useImpute ? 'auto' : 'median' },
      annual_income: { type: 'float', min: 0, format: 'currency', missing: useImpute ? 'auto' : 'median' },
      monthly_spend: { type: 'float', min: 0, format: 'currency', missing: useImpute ? 'auto' : 'median' },
      tenure_months: { type: 'int', min: 0, max: 240, missing: useImpute ? 'auto' : 'median' },
      segment: {
        type: 'category',
        values: ['Enterprise', 'Growth', 'Pro', 'Starter'],
        missing: imputeCategorical ? 'mode' : 'keep',
      },
      region: {
        type: 'category',
        values: ['North America', 'EMEA', 'APAC', 'LATAM'],
        missing: imputeCategorical ? 'mode' : 'keep',
      },
      signup_date: { type: 'date', format: 'date' },
      is_active: { type: 'bool' },
    },
    dedupe: {
      subset: ['customer_id'],
      keep: 'first',
      fuzzy: true,
      fuzzyThreshold: 0.9,
      fuzzyColumn: 'email_address',
    },
    outliers: {
      columns: ['annual_income', 'monthly_spend'],
      method: 'iqr',
      action: 'cap',
      threshold: 1.5,
    },
    imputation: {
      mode: useImpute ? 'auto' : 'off',
      max_seconds: 120,
      impute_categorical: imputeCategorical,
    },
  };
}

export function explainUntouched(
  rows: DataRow[],
  rawColumns: string[],
  cfg: RulesConfig,
): Record<string, string> {
  const tokenSet = new Set((cfg.null_tokens ?? DEFAULT_NULL_TOKENS).map((t) => t.toLowerCase()));
  const reverseRename = new Map<string, string>();
  for (const [orig, renamed] of Object.entries(cfg.rename ?? {})) {
    reverseRename.set(renamed, orig);
  }

  const notes: Record<string, string> = {};
  for (const [col, spec] of Object.entries(cfg.columns ?? {})) {
    const origCol = reverseRename.get(col) ?? (rawColumns.includes(col) ? col : undefined);
    const missingCount = origCol
      ? rows.filter((r) => isNullish(r[origCol], tokenSet)).length
      : 0;

    if (col === 'id' || col.endsWith('_id')) {
      notes[col] = 'Identifier column — never imputed to avoid fabricating keys.';
    } else if (spec.required && (!spec.missing || spec.missing === 'keep')) {
      notes[col] = 'Required field — missing or invalid rows are quarantined rather than guessed.';
    } else if (spec.type === 'string' || spec.type === 'date' || spec.type === 'bool') {
      if (!spec.missing || spec.missing === 'keep') {
        notes[col] = `Non-numeric (${spec.type}) column preserved as-is when missing (${missingCount} missing).`;
      }
    } else if (spec.type === 'category' && (!spec.missing || spec.missing === 'keep')) {
      notes[col] = 'Categorical imputation disabled — enable "Impute missing categoricals" to fill with mode.';
    } else if ((spec.type === 'int' || spec.type === 'float') && spec.missing !== 'auto' && !spec.missing) {
      notes[col] = 'Missing strategy set to "keep" — nulls remain untouched.';
    }
  }
  return notes;
}

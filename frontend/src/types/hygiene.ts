export type ColumnType = 'string' | 'category' | 'int' | 'float' | 'date' | 'bool';

export type MissingStrategy =
  | 'keep'
  | 'auto'
  | 'drop'
  | 'mean'
  | 'median'
  | 'mode'
  | 'constant';

export interface ColumnRule {
  type: ColumnType;
  missing?: MissingStrategy;
  constant?: string | number;
  required?: boolean;
  min?: number | string;
  max?: number | string;
  pattern?: string;
  values?: string[];
  format?: 'email' | 'phone' | 'currency' | 'date';
}

export interface DedupeConfig {
  subset?: string[];
  keep?: 'first' | 'last';
  fuzzy?: boolean;
  fuzzyThreshold?: number;
  fuzzyColumn?: string;
}

export interface OutlierConfig {
  columns?: string[];
  method?: 'iqr' | 'zscore';
  action?: 'cap' | 'drop';
  threshold?: number;
}

export interface ImputationConfig {
  mode: 'auto' | 'off';
  max_seconds: number;
  impute_categorical?: boolean;
}

export interface RulesConfig {
  rename: Record<string, string>;
  null_tokens: string[];
  columns: Record<string, ColumnRule>;
  dedupe: DedupeConfig | null;
  outliers: OutlierConfig | null;
  imputation: ImputationConfig;
}

export type PipelineStage =
  | 'Ingest'
  | 'Standardize'
  | 'Normalize'
  | 'Validate'
  | 'Quarantine'
  | 'Deduplicate'
  | 'Outliers'
  | 'Impute'
  | 'Score';

export interface WorkLogEntry {
  row_id: number;
  stage: PipelineStage | string;
  function_name: string;
  action: string;
  column: string;
  before_value: string;
  after_value: string;
  reason: string;
}

export interface RowSummary {
  row_id: number;
  status: 'clean' | 'quarantined' | 'duplicate' | 'outlier_dropped';
  actions_count: number;
  columns_modified: string[];
  actions: string[];
}

export interface AuditEntry {
  step: string;
  column: string;
  rule: string;
  rows_affected: number;
}

export interface QualityDimensions {
  completeness: number;
  validity: number;
  uniqueness: number;
  overall: number;
}

export interface ColumnProfile {
  column: string;
  dtype: string;
  non_null: number;
  missing: number;
  missing_pct: number;
  unique: number;
  min: string;
  max: string;
  mean: string;
  sample: string;
}

export interface ImputationColumnMetric {
  imputed: number;
  expected_error: number;
  expected_rmse_std: number;
}

export interface ImputationSummary {
  method?: string;
  reason?: string;
  hidden_cells?: number;
  fit_rows?: number;
  seconds?: number;
  scores?: Record<string, number>;
  columns?: Record<string, ImputationColumnMetric>;
  skipped?: Record<string, string>;
  dae_note?: string;
}

export interface RejectedRow {
  row_id: number;
  reject_reason: string;
  [key: string]: string | number | boolean | null | undefined;
}

export interface PipelineSummary {
  rows_in: number;
  rows_clean: number;
  rows_rejected: number;
  rows_worked_on: number;
  clean_rows_worked_on: number;
  total_actions: number;
  changes_logged: number;
  score_before: number;
  score_after: number;
  imputation?: ImputationSummary;
}

export interface DataRow {
  [key: string]: string | number | boolean | null | undefined;
}

export interface HygieneResult {
  clean: DataRow[];
  cleanColumns: string[];
  rejected: RejectedRow[];
  audit: AuditEntry[];
  before: QualityDimensions;
  after: QualityDimensions;
  profile_before: ColumnProfile[];
  profile_after: ColumnProfile[];
  summary: PipelineSummary;
  work_log: WorkLogEntry[];
  row_summary: RowSummary[];
  clean_row_ids: number[];
  raw: DataRow[];
  rawColumns: string[];
}

export type DatasetSource = 'upload' | 'sample';
export type ConfigMode = 'auto' | 'sample' | 'yaml';

export type StudioTab =
  | 'quality'
  | 'showcase'
  | 'clean'
  | 'audit'
  | 'quarantined'
  | 'profile'
  | 'imputation'
  | 'download';

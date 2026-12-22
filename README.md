# Data Hygiene Pipeline

Config-driven pipeline that profiles, cleans, validates, deduplicates and audits tabular data, then produces clean data, a quarantine file, an audit log and an HTML quality report. Ships with a CLI and a Streamlit app.

On the bundled synthetic dataset (5,250 messy rows): quality score 87.1% → 99.3%, validity 74.8% → 100%, uniqueness 92.8% → 100%. 210,000 rows process in about 9 seconds.

## Quick start

```bash
python -m venv .venv && source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu   # CPU-only, ~200 MB
pip install -r requirements.txt
python -m pytest -q                                                   # 39 tests
```

Generate demo data and run the pipeline:

```bash
python main.py generate --rows 5000
python main.py run --input data/raw/customers_messy.csv --config config/rules.yaml --out outputs
```

Run on any file without a config and rules are inferred:

```bash
python main.py run --input yourfile.xlsx
python main.py run --input yourfile.xlsx --sheet Sheet2         # pick a specific Excel sheet
python main.py infer --input yourfile.csv --out config/my_rules.yaml
```

Run with learned imputation (numeric and optionally categorical):

```bash
python main.py run --input data/demo/wine_messy.csv --impute --out outputs
python main.py run --input data.xlsx --impute --impute-categorical --parquet --out outputs
```

Use `--min-score 95` to exit with code 1 when the final quality score is below 95%, so the pipeline can gate CI or scheduled jobs. Use `--parquet` to also write Parquet.

Launch the Streamlit app:

```bash
streamlit run app/streamlit_app.py
```

Docker:

```bash
docker build -t hygiene . && docker run -p 8501:8501 hygiene
```

## Pipeline stages

1. Ingest (CSV, TSV, Excel with sheet selection, JSON, Parquet; read as text so nothing is silently coerced; raw input is never modified)
2. Standardize column names, apply `rename`
3. Trim whitespace, convert null tokens (`N/A`, `null`, `-`, empty) to missing
4. Per column: case, email lowercase, phone to E.164, mapping tables, fuzzy match to canonical values, strip currency symbols, parse numbers, multi-format dates, booleans, range and regex validation
5. Quarantine rows missing or invalid in `required` columns
6. Exact deduplication (normalized keys, survivorship by most complete or latest), fuzzy deduplication (RapidFuzz within exact-match blocks)
7. Outliers: IQR, z-score or Isolation Forest, action `flag`, `cap`, `null` or `remove`
8. Imputation: mean, median, mode, constant, drop, optional group-wise and missing-indicator flag
9. Learned imputation: hide 10% of known values, evaluate Mean / KNN / MICE / DAE, apply the best per dataset
10. Categorical mode imputation with `<col>_was_missing` flag (opt-in via `--impute-categorical`)
11. Type casting, final profile, quality score

## Outputs (`outputs/`)

| File | Content |
|---|---|
| `<name>_clean.csv` | Cleaned data with `<col>_was_imputed` / `<col>_was_missing` flags on filled cells |
| `<name>_rejected.csv` | Quarantined raw rows with `row_id` and `reject_reason` |
| `<name>_audit.csv` | Every change: step, column, rule, rows affected, detail |
| `<name>_report.html` | Before/after scores, actions, rejections, imputation section, profiles |
| `<name>_summary.json` | Machine-readable scores, counts, and imputation records |

## Quality score

Weighted blend (default completeness 0.3, validity 0.4, uniqueness 0.3, overridable under `weights`). Before-scores use the first listed date format and case-sensitive canonical values, so format inconsistency counts against the raw data.

## Learned imputation

Numeric columns with missing values can be filled by an imputer chosen per dataset. The pipeline hides 10% of the known values, scores Mean, KNN, MICE and a denoising autoencoder (DAE) on them, and applies the method with the lowest RMSE.

**Benchmark results** (216 runs across 12 datasets, MCAR and MAR, 10/25/40% missingness, 3 seeds): the selector achieves **0.690 mean RMSE**, matching the Oracle best method 81.9% of the time. It significantly outperforms always-DAE (Wilcoxon p = 7.5 × 10⁻⁷) by switching to KNN on datasets like ionosphere and MICE on glass/cancer where they perform better. Full results are in `experiments/selector_evaluation.csv`.

```bash
python main.py run --input data/demo/wine_messy.csv --impute
```

- Every filled cell is flagged in a `<column>_was_imputed` column and logged in the audit with the method and expected error.
- Switch it off with `imputation: {mode: off}` in the YAML, `infer_config(raw, impute=False)`, or by unticking the box in the app.
- Fits on at most 3,000 rows and 40 numeric columns, with a time limit (default 120 s, adjustable via `--max-seconds`). Without torch the DAE is skipped and the rest still work.
- If the time limit stops the DAE early, the CLI prints an explicit notice (e.g. `time limit stopped DAE early after 45/500 epochs`).
- Missing columns that look like IDs or are more than 50% empty are left alone by auto-config; the Streamlit UI explains why each column was skipped.

## Streamlit app features

- **Editable rules table**: interactive `st.data_editor` table showing column name, detected type, missing strategy, required flag, min, and max. Edits directly update the pipeline configuration.
- **Custom YAML upload**: paste or upload a `rules.yaml` for full control.
- **Multi-sheet Excel**: sheet dropdown for `.xlsx`/`.xls` files.
- **Untouched column explanations**: one-sentence reasons for columns skipped from imputation (>50% empty, ID-like, constant, or <30 rows).
- **Imputation section in HTML report**: winning method, per-method RMSE scores, per-column expected error, and a random-missingness caveat.
- **Progress feedback**: real-time progress messages during validation and imputation.

## rules.yaml reference

```yaml
rename: {e_mail: email}
null_tokens: [...]
defaults: {phone_country_code: "91", fuzzy_threshold: 85, iqr_k: 1.5, zscore: 3.0}
weights: {completeness: 0.3, validity: 0.4, uniqueness: 0.3}
columns:
  <name>:
    type: string | category | int | float | date | bool
    required: true
    case: lower | upper | title
    validate: email | phone
    regex: "^[A-Z]{2}\\d{4}$"
    min / max: numbers, or dates (max: today)
    allowed / canonical: [values]
    mapping: {raw: Canonical}  or  path/to/two_column.csv
    fuzzy_threshold: 85
    format: ["%Y-%m-%d", "%d/%m/%Y"]
    missing: keep | drop | mean | median | mode | constant | auto
    fill_value: ...
    group_by: other_column
    flag: true
dedupe:
  keys: [email]            # omit for whole-row duplicates, false to disable
  keep: most_complete | latest
  order_by: updated_at
  fuzzy: {columns: [full_name], block_on: [phone], threshold: 90}
outliers: {method: iqr | zscore | isolation, columns: [...], action: flag | cap | null | remove}
imputation: {mode: auto | off, max_seconds: 120}
```

## Design notes

- Raw data is immutable; the run is deterministic and idempotent (re-running on clean output changes nothing, covered by a test).
- Nothing disappears silently: invalid values become missing with an audit entry, and removed rows go to the quarantine file with a reason.
- Fuzzy dedupe compares only within blocks (exact phone, or first two characters) and only rows where every compared column is present, which avoids merging different people who share a name.
- The imputation selector's advantage is modest and dataset-dependent; on 6 of 12 benchmark datasets all four methods tie, and the Oracle still outperforms the selector on 18% of runs.

## Limitations

- **Date ambiguity**: `dd/mm/yyyy` vs `mm/dd/yyyy` is ambiguous; list formats in priority order and confirm against your source.
- **Imputation invents values**: median, mode, KNN, MICE and DAE imputation all invent values; use `flag: true` and check the `_was_imputed`/`_was_missing` columns so downstream consumers know which cells were filled.
- **Numeric imputation only by default**: the learned selector works only on numeric columns. Categorical mode imputation is available via `--impute-categorical` but uses simple mode fill, not a learned method.
- **MCAR assumption**: the learned selector's held-out evaluation hides values at random (MCAR). Under MNAR (not missing at random) missingness, the selected method may not be optimal. The HTML report includes a caveat about this.
- **Scale limits**: the learned imputer caps at 3,000 rows and 40 columns. Larger datasets are sampled, which can reduce imputation quality.
- **DAE requires PyTorch**: without `torch` installed, the DAE candidate is skipped. The remaining three methods (Mean, KNN, MICE) still work.
- **Fuzzy blocking**: blocking on the first two characters misses typos in those characters; block on a stable key where you have one.
- **Auto-detected rules**: inferred rules are a starting point; review them before production use.

## Running tests

```bash
python -m pytest -q                      # 39 tests, ~3 seconds
python -m pytest tests/test_pipeline.py  # pipeline and integration tests
python -m pytest tests/test_learned.py   # learned imputation tests
```

## Reproducing the benchmark evaluation

```bash
.venv/bin/python experiments/evaluate_selector.py
```

This downloads 12 datasets from OpenML/scikit-learn, runs 216 experiments (12 datasets × 2 mechanisms × 3 fractions × 3 seeds), and writes results to `experiments/selector_evaluation.csv`.

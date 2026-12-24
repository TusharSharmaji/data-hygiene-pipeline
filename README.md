<<<<<<< HEAD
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
=======
Data Hygiene Pipeline

An end-to-end, explainable data hygiene framework for mission-critical tabular data workflows.

This pipeline addresses three fundamental flaws of traditional data-cleaning tools:

* Statistical distortion: Caused by naive imputation techniques.
* Algorithmic opacity: Black-box data mutations without explanations.
* Brittle pipelines: Systems that crash when processing dirty or inconsistent data.

⸻

🏆 Key Contributions

1. Multi-Paradigm Imputation Tournament

Automated benchmarking of a 4-layer PyTorch Deep Denoising AutoEncoder (DAE) against:

* MICE (Bayesian Ridge)
* KNN (k=5)
* Mean imputation

Uses a reserved 10% validation holdout and selects the optimal imputation method based on minimum RMSE.

2. WorkTracker Lineage Engine

Cell- and row-level provenance logging.

Every mutation is recorded as an immutable tuple:

⟨RowID, Stage, Function, Action, Column, V_before, V_after, Reason⟩

Enables complete auditability, traceability, and regulatory compliance.

3. Self-Healing Cleaning Firewall

Includes:

* Domain-aware regex repairs.
* Email typo correction (@gamil.com → @gmail.com).
* Postal code zero-padding.
* Winsorized IQR outlier capping.
* RapidFuzz token-sort deduplication.
* Zero-crash quarantine firewall.

⸻

📊 Benchmark Results

12 UCI/OpenML Datasets | 864 Runs

Method	Average Rank	Bonferroni vs Mean	Bonferroni vs KNN
DAE	1.25	p = 0.0015 ✓	p = 0.015 ✓
MICE	2.08	—	—
KNN	2.75	—	—
Mean	3.92	—	—

DAE advantage correlates with feature correlation:

Spearman ρ = -0.70, p = 0.011

MICE outperforms DAE on breast cancer and glass datasets, while KNN performs best on ionosphere.

These results demonstrate that no single imputation method dominates every dataset, validating the tournament-based selection approach.

⸻

📈 Case Study: 184 × 13 Dataset

Metric	Before	After	Improvement
Completeness	87.7%	100.0%	+12.3%
Validity	99.7%	100.0%	+0.3%
Uniqueness	96.7%	100.0%	+3.3%
Overall Quality	95.2%	100.0%	+4.8%
DAE Validation RMSE	—	0.7652	—
DAE vs Mean Improvement	—	21.4%	—
Total Actions Performed	—	697	—
Changes Logged	—	881	—
Rows Rejected (Duplicates)	—	6	—

⸻

⚙️ Pipeline Architecture

The pipeline follows a nine-stage processing architecture:

Ingest → Standardize → Normalize → Validate → Quarantine → Deduplicate → Outliers → Impute → Score

Stage Breakdown

Stage	Function
Ingest	CSV, TSV, Excel (multi-sheet), JSON, Parquet. Raw data is never modified.
Standardize	Column renaming, whitespace trimming, and null token conversion (N/A, null, -, ?, empty → NaN).
Normalize	Email lowercase, phone E.164 formatting, postal code zero-padding, citation and footnote stripping.
Validate	Type checks, range validation, regex validation, and required column enforcement.
Quarantine	Isolates rows violating constraints using a zero-crash, non-blocking mechanism.
Deduplicate	Exact deduplication (hashing) and fuzzy deduplication (RapidFuzz Token-Sort, τ ≥ 85%).
Outliers	Winsorized IQR capping (k=1.5) with WorkTracker logging.
Impute	Tournament selector: DAE vs MICE vs KNN vs Mean. Applies the best-performing method.
Score	Weighted quality score based on completeness (0.3), validity (0.4), and uniqueness (0.3).

⸻

🚀 Quick Start

1. Clone the Repository

git clone https://github.com/TusharSharmaji/data-hygiene-pipeline.git
cd data-hygiene-pipeline

2. Create and Activate Virtual Environment

python -m venv .venv
source .venv/bin/activate

3. Install Dependencies

pip install -r requirements.txt

4. Install PyTorch

For CPU-only installation (recommended for reproducibility):

pip install torch --index-url https://download.pytorch.org/whl/cpu

Alternatively, install the standard PyTorch package:

pip install torch

5. Generate Demo Data

python main.py generate --rows 5000

6. Run the Pipeline

python main.py run --input data/demo/wine_messy.csv --impute --out outputs

7. Launch the Streamlit Application

streamlit run app/streamlit_app.py

⸻

📂 Run on Your Own Data

Process your own dataset:

python main.py run --input yourfile.csv --impute --out outputs

Automatically infer cleaning rules:

python main.py infer --input yourfile.csv --out config/my_rules.yaml

⸻

📦 Output Files

File	Content
<name>_clean.csv	Cleaned data with <col>_was_imputed / <col>_was_missing flags.
<name>_rejected.csv	Quarantined raw rows with row_id and reject_reason.
<name>_audit.csv	Every change: step, column, rule, rows affected, and detail.
<name>_report.html	Before/after scores, actions, rejections, imputation section, and profiles.
<name>_summary.json	Machine-readable scores, counts, and imputation records.
<name>_work_log.csv	WorkTracker lineage log containing row_id, stage, function, action, and before/after values.

⸻

🧪 Testing

Run the test suite:

python -m pytest -q

The project includes unit and integration tests covering pipeline execution, learned imputation, and data operations.

⸻

🛠️ Technology Stack

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.9+-blue.svg" alt="Python 3.9+">
  <img src="https://img.shields.io/badge/PyTorch-2.1+-red.svg" alt="PyTorch 2.1+">
  <img src="https://img.shields.io/badge/scikit--learn-1.3+-green.svg" alt="scikit-learn 1.3+">
  <img src="https://img.shields.io/badge/RapidFuzz-3.0+-orange.svg" alt="RapidFuzz 3.0+">
  <img src="https://img.shields.io/badge/pandas-2.1+-purple.svg" alt="pandas 2.1+">
</p>

Core Technologies

* Language: Python
* Deep Learning: PyTorch
* Machine Learning: scikit-learn
* Data Processing: pandas, NumPy
* Fuzzy Matching: RapidFuzz
* Visualization: Streamlit
* Testing: pytest
* Configuration: YAML

⸻

⚠️ Limitations

The following limitations are acknowledged:

1. Date ambiguity: Dates such as dd/mm/yyyy and mm/dd/yyyy can be ambiguous. Date formats should be specified in priority order.
2. Imputation invents values: All imputation methods estimate missing values. Users should inspect _was_imputed and _was_missing flags.
3. Numeric imputation by default: The learned selector works on numeric columns. Categorical mode imputation is available through --impute-categorical.
4. MCAR assumption: The held-out evaluation hides values randomly (Missing Completely At Random). Under Missing Not At Random (MNAR), the selected method may not be optimal.
5. Scale limits: The system caps processing at 3,000 rows and 40 columns; larger datasets are sampled.
6. DAE dependency: DAE requires PyTorch. Without PyTorch installed, DAE is skipped, and the remaining three methods continue to work.
7. Auto-detected rules: Automatically inferred rules provide a starting point and should be reviewed before production use.

⸻

📝 Research Citation

If you use this pipeline in your research, please cite:

@article{sharma2025datahygiene,
  title={An Explainable, Multi-Paradigm Data Hygiene Pipeline with Deep Denoising Autoencoders and Fine-Grained Lineage Tracking},
  author={Sharma, Tushar},
  year={2025},
  url={https://github.com/TusharSharmaji/data-hygiene-pipeline}
}

For the complete academic write-up, refer to RESEARCH_PAPER.md.

⸻

📄 License

MIT License.

⸻

👥 Authors

Tushar Sharma
Primary Researcher and Developer

Dr. Jyoti Khandelwal
Mentor and Guidance

⸻

💡 Need Help?

<<<<<<< HEAD
- Open an issue on GitHub for bugs or feature requests
- Check the Streamlit app (http://share.streamlit.io) for interactive rule editing
- Review tests/ directory: python -m pytest -q (39 tests, ~3 seconds)
- Read the RESEARCH_PAPER.md for the full academic write-up
>>>>>>> a4b1c3f1d8941918d7c4be953a82db4a4bf44977
=======
* Open a GitHub issue for bug reports or feature requests.
* Explore the Streamlit application for interactive rule editing.
* Run the test suite using python -m pytest -q.
* Refer to RESEARCH_PAPER.md for the complete academic write-up.

⸻

Building trustworthy, explainable, and reliable data pipelines.
>>>>>>> origin/main

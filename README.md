Data Hygiene Pipeline

An end-to-end, explainable data hygiene framework for mission-critical tabular data workflows.

This pipeline profiles, cleans, validates, deduplicates and audits tabular data, producing cleaned datasets, quarantine files, audit logs and HTML quality reports.

It addresses three fundamental challenges in traditional data-cleaning tools:

* Statistical distortion: Caused by naive imputation techniques.
* Algorithmic opacity: Black-box data mutations without explanations.
* Brittle pipelines: Systems that crash when processing dirty or inconsistent data.

The project includes a command-line interface (CLI), an interactive Streamlit application and an explainable data-cleaning engine.

⸻

🏆 Key Contributions

1. Multi-Paradigm Imputation Tournament

Automated benchmarking of four imputation approaches:

* Deep Denoising AutoEncoder (DAE), implemented using PyTorch.
* MICE (Bayesian Ridge).
* KNN (k=5).
* Mean imputation.

The system hides 10% of known values for validation, evaluates candidate methods using RMSE and selects the best-performing imputer for each dataset.

2. WorkTracker Lineage Engine

Cell- and row-level provenance logging.

Every mutation is recorded using:

⟨RowID, Stage, Function, Action, Column, V_before, V_after, Reason⟩

This enables detailed traceability, reproducibility and auditability of data transformations.

3. Self-Healing Cleaning Firewall

Includes:

* Domain-aware regex repairs.
* Email typo correction (@gamil.com → @gmail.com).
* Postal code zero-padding.
* Winsorized IQR outlier capping.
* RapidFuzz token-sort deduplication.
* Row-level quarantine for invalid records.

⸻

📊 Learned Imputation and Benchmark Results

The imputation selector evaluates multiple approaches rather than assuming that one algorithm works best for every dataset.

Benchmark methodology:

* 12 UCI/OpenML datasets.
* Mean, KNN, MICE and DAE.
* 10%, 25% and 40% missingness.
* MCAR and MAR missingness mechanisms.
* Three random seeds.
* 216 benchmark experiments.

The selector achieves:

* Mean RMSE: 0.690.
* Matches the Oracle best method in 81.9% of experiments.
* Significantly outperforms always-DAE (Wilcoxon p = 7.5 × 10⁻⁷).

The selector adapts to dataset characteristics, switching to KNN or MICE when those methods perform better.

Full experimental results are available in:

experiments/selector_evaluation.csv

Run learned imputation

python main.py run --input data/demo/wine_messy.csv --impute --out outputs

Every imputed cell is flagged and recorded in the audit log.

⸻

⚙️ Pipeline Architecture

The pipeline follows these processing stages:

Ingest → Standardize → Normalize → Validate → Quarantine → Deduplicate → Outliers → Impute → Score

Stage Breakdown

Stage	Function
Ingest	CSV, TSV, Excel, JSON and Parquet ingestion. Raw input is never modified.
Standardize	Column renaming, whitespace trimming and null-token conversion.
Normalize	Email lowercase, phone E.164 formatting, postal code normalization and citation stripping.
Validate	Type checks, range validation, regex validation and required-column enforcement.
Quarantine	Isolates rows violating constraints with rejection reasons.
Deduplicate	Exact deduplication and fuzzy deduplication using RapidFuzz.
Outliers	IQR, z-score and Isolation Forest detection with configurable actions.
Impute	Mean, median, mode, constant, group-wise and learned imputation.
Score	Calculates completeness, validity and uniqueness-based quality scores.

⸻

🚀 Quick Start

1. Clone the Repository

git clone https://github.com/TusharSharmaji/data-hygiene-pipeline.git
cd data-hygiene-pipeline

2. Create a Virtual Environment

python -m venv .venv
source .venv/bin/activate

3. Install Dependencies

pip install -r requirements.txt

4. Install PyTorch

For CPU-only installation:

pip install torch --index-url https://download.pytorch.org/whl/cpu

5. Generate Demo Data

python main.py generate --rows 5000

6. Run the Pipeline

python main.py run --input data/demo/wine_messy.csv --impute --out outputs

7. Launch the Streamlit Application

streamlit run app/streamlit_app.py

⸻

📂 Run on Your Own Data

Process a CSV file:

python main.py run --input yourfile.csv --impute --out outputs

Process an Excel file:

python main.py run --input yourfile.xlsx

Select a specific Excel sheet:

python main.py run --input yourfile.xlsx --sheet Sheet2

Automatically infer cleaning rules:

python main.py infer --input yourfile.csv --out config/my_rules.yaml

Enable categorical imputation:

python main.py run --input data.xlsx --impute --impute-categorical --out outputs

Use --min-score 95 to make the pipeline return exit code 1 when the final quality score falls below 95%.

Use --parquet to additionally export Parquet files.

⸻

📦 Output Files

All generated files are stored in the outputs/ directory.

File	Description
<name>_clean.csv	Cleaned data with imputation and missing-value flags.
<name>_rejected.csv	Quarantined raw rows with row IDs and rejection reasons.
<name>_audit.csv	Detailed record of every cleaning operation.
<name>_report.html	Interactive quality report with before/after metrics and profiles.
<name>_summary.json	Machine-readable scores, counts and imputation records.
<name>_work_log.csv	WorkTracker lineage log containing row-level and cell-level changes.

⸻

📈 Quality Scoring

The pipeline calculates an overall quality score using a weighted combination of:

Metric	Default Weight
Completeness	0.3
Validity	0.4
Uniqueness	0.3

The weights can be customized through the YAML configuration.

The quality report includes before-and-after measurements to help evaluate the impact of cleaning operations.

⸻

🧠 Learned Imputation

Numeric columns containing missing values can be processed using an automatically selected imputation algorithm.

The system:

1. Identifies eligible numeric columns.
2. Hides 10% of known values for validation.
3. Evaluates Mean, KNN, MICE and DAE.
4. Calculates RMSE for each candidate.
5. Selects the method with the lowest validation RMSE.
6. Applies the selected method to missing values.
7. Records imputation operations in the audit log.

Additional Features

* Each imputed cell receives a corresponding _was_imputed flag.
* Supports missing-indicator flags.
* Supports optional categorical mode imputation.
* Provides per-method RMSE comparisons.
* Records expected imputation errors in the HTML report.
* Supports disabling imputation through configuration.

Computational Limits

* Maximum 3,000 rows for learned imputation.
* Maximum 40 numeric columns.
* Configurable execution time limit.
* DAE is skipped when PyTorch is unavailable.

⸻

🖥️ Streamlit Application

The project includes an interactive Streamlit interface for configuring and executing data-cleaning workflows.

Features

1. Editable Rules Table

Interactive st.data_editor interface for modifying:

* Column names.
* Detected data types.
* Missing-value strategies.
* Required-column settings.
* Minimum and maximum values.

2. Custom YAML Configuration

Upload or edit custom rules.yaml configurations.

3. Multi-Sheet Excel Support

Select individual sheets from Excel workbooks.

4. Imputation Explanations

Understand why specific columns are excluded from imputation.

5. HTML Quality Reports

View:

* Winning imputation method.
* Individual RMSE scores.
* Per-column expected errors.
* Data quality profiles.

6. Progress Feedback

Real-time progress updates during validation and imputation.

⸻

⚙️ Configuration Reference

Cleaning rules are defined through YAML.

Example:

rename:
  e_mail: email
null_tokens:
  - N/A
  - null
  - "-"
  - ""
defaults:
  phone_country_code: "91"
  fuzzy_threshold: 85
  iqr_k: 1.5
  zscore: 3.0
weights:
  completeness: 0.3
  validity: 0.4
  uniqueness: 0.3
columns:
  email:
    type: string
    required: true
    case: lower
    validate: email
  age:
    type: int
    min: 18
    max: 100
    missing: median
    flag: true
dedupe:
  keys:
    - email
  keep: most_complete
outliers:
  method: iqr
  action: cap
imputation:
  mode: auto
  max_seconds: 120

The configuration supports column renaming, validation, canonical mappings, fuzzy matching, date formats, missing-value strategies, deduplication and outlier handling.

⸻

🧪 Testing

Run the complete test suite:

python -m pytest -q

Run individual test modules:

python -m pytest tests/test_pipeline.py
python -m pytest tests/test_learned.py
python -m pytest tests/test_operations.py

⸻

🐳 Docker Deployment

Build the Docker image:

docker build -t hygiene .

Run the application:

docker run -p 8501:8501 hygiene

Access the Streamlit application through:

http://localhost:8501

⸻

🔬 Reproducing Benchmark Experiments

Execute:

.venv/bin/python experiments/evaluate_selector.py

The evaluation script downloads the benchmark datasets and generates experimental results in:

experiments/selector_evaluation.csv

⸻

⚠️ Limitations

1. Date ambiguity: Formats such as dd/mm/yyyy and mm/dd/yyyy can be ambiguous. Specify formats in priority order.
2. Imputation invents values: All imputation methods estimate missing values. Inspect _was_imputed and _was_missing flags.
3. Numeric imputation: The learned selector works on numeric columns. Categorical mode imputation is available through --impute-categorical.
4. Missingness assumptions: The held-out evaluation includes MCAR and MAR experiments. Performance under MNAR conditions is not guaranteed.
5. Scale limits: Learned imputation is limited to 3,000 rows and 40 numeric columns.
6. PyTorch dependency: Without PyTorch, DAE is skipped. Mean, KNN and MICE remain available.
7. Fuzzy blocking: Blocking strategies can miss certain duplicates. Stable identifiers should be preferred when available.
8. Auto-detected rules: Inferred rules are a starting point and should be reviewed before production use.
9. Imputation uncertainty: The selected method may not always be the optimal method for the underlying missing-data mechanism.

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

🛠️ Technology Stack

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.9+-blue.svg" alt="Python">
  <img src="https://img.shields.io/badge/PyTorch-2.1+-red.svg" alt="PyTorch">
  <img src="https://img.shields.io/badge/scikit--learn-1.3+-green.svg" alt="scikit-learn">
  <img src="https://img.shields.io/badge/RapidFuzz-3.0+-orange.svg" alt="RapidFuzz">
  <img src="https://img.shields.io/badge/pandas-2.1+-purple.svg" alt="pandas">
</p>

* Language: Python
* Deep Learning: PyTorch
* Machine Learning: scikit-learn
* Data Processing: pandas, NumPy
* Fuzzy Matching: RapidFuzz
* Visualization: Streamlit
* Testing: pytest
* Configuration: YAML
* Containerization: Docker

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

* Open a GitHub issue for bugs or feature requests.
* Explore the Streamlit application for interactive rule editing.
* Run python -m pytest -q to execute the test suite.
* Read RESEARCH_PAPER.md for the complete academic write-up.

⸻

Building trustworthy, explainable and reliable data pipelines.

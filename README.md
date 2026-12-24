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

* Open a GitHub issue for bug reports or feature requests.
* Explore the Streamlit application for interactive rule editing.
* Run the test suite using python -m pytest -q.
* Refer to RESEARCH_PAPER.md for the complete academic write-up.

⸻

Building trustworthy, explainable, and reliable data pipelines.

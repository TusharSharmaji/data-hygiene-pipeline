Data Hygiene Pipeline

An end-to-end, explainable data hygiene framework for mission-critical tabular data workflows. This pipeline addresses the three fundamental flaws of traditional cleaning tools: statistical distortion from naive imputation, algorithmic opacity (black-box mutations), and brittle pipelines that crash on dirty data.

🏆 Key Contributions

┌─────┬────────────────────────────────┬───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│  #  │          Contribution          │                                                                              Description                                                                              │
├─────┼────────────────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 1️⃣  │ Multi-Paradigm Imputation      │ Automated benchmarking of a 4-layer PyTorch Deep Denoising AutoEncoder (DAE) against MICE (Bayesian Ridge), KNN (k=5), and Mean baselines on a reserved 10%           │
│     │ Tournament                     │ validation holdout. Selects the optimal imputer by minimum RMSE.                                                                                                      │
├─────┼────────────────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 2️⃣  │ WorkTracker Lineage Engine     │ Cell- and row-level provenance logging. Every mutation recorded as immutable tuple ⟨RowID, Stage, Function, Action, Column, V_before, V_after, Reason⟩ enabling full  │
│     │                                │ auditability and regulatory compliance.                                                                                                                               │
├─────┼────────────────────────────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ 3️⃣  │ Self-Healing Cleaning Firewall │ Domain-aware regex repairs (email typo correction: @gamil.com → @gmail.com, postal code zero-padding), Winsorized IQR outlier capping, RapidFuzz token-sort           │
│     │                                │ deduplication, and a zero-crash quarantine firewall.                                                                                                                  │
└─────┴────────────────────────────────┴───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

📊 Benchmark Results (12 UCI/OpenML Datasets, 864 Runs)

┌────────┬───────────┬────────────────────┬───────────────────┐
│ Method │ Avg. Rank │ Bonferroni vs Mean │ Bonferroni vs KNN │
├────────┼───────────┼────────────────────┼───────────────────┤
│ DAE    │ 1.25      │ p = 0.0015 ✓       │ p = 0.015 ✓       │
├────────┼───────────┼────────────────────┼───────────────────┤
│ MICE   │ 2.08      │ —                  │ —                 │
├────────┼───────────┼────────────────────┼───────────────────┤
│ KNN    │ 2.75      │ —                  │ —                 │
├────────┼───────────┼────────────────────┼───────────────────┤
│ Mean   │ 3.92      │ —                  │ —                 │
└────────┴───────────┴────────────────────┴───────────────────┘

DAE advantage correlates with feature correlation (Spearman ρ = -0.70, p = 0.011). MICE beats DAE on breast cancer & glass; KNN wins on ionosphere — no single imputer dominates, validating the tournament approach.

184×13 Case Study (Your Dataset)

┌────────────────────────────┬────────┬────────┬─────────────┐
│           Metric           │ Before │ After  │ Improvement │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Completeness               │ 87.7%  │ 100.0% │ +12.3%      │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Validity                   │ 99.7%  │ 100.0% │ +0.3%       │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Uniqueness                 │ 96.7%  │ 100.0% │ +3.3%       │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Overall Quality            │ 95.2%  │ 100.0% │ +4.8%       │
├────────────────────────────┼────────┼────────┼─────────────┤
│ DAE Validation RMSE        │ —      │ 0.7652 │ —           │
├────────────────────────────┼────────┼────────┼─────────────┤
│ DAE vs Mean Improvement    │ —      │ 21.4%  │ —           │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Total Actions Performed    │ —      │ 697    │ —           │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Changes Logged             │ —      │ 881    │ —           │
├────────────────────────────┼────────┼────────┼─────────────┤
│ Rows Rejected (Duplicates) │ —      │ 6      │ —           │
└────────────────────────────┴────────┴────────┴─────────────┘

⚙️ Pipeline Stages

Ingest → Standardize → Normalize → Validate → Quarantine → Deduplicate → Outliers → Impute → Score

Stage Breakdown

┌─────────────┬────────────────────────────────────────────────────────────────────────────────────────────┐
│    Stage    │                                          Function                                          │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Ingest      │ CSV, TSV, Excel (multi-sheet), JSON, Parquet — raw data never modified                     │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Standardize │ Column renaming, whitespace trimming, null token conversion (N/A, null, -, ?, empty → NaN) │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Normalize   │ Email lowercase, phone E.164 format, postal code zero-padding, citation/footnote stripping │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Validate    │ Type checks, range validation, regex validation, required column enforcement               │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Quarantine  │ Isolates rows violating constraints — zero-crash, non-blocking                             │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Deduplicate │ Exact deduplication (hashing) + Fuzzy deduplication (RapidFuzz Token-Sort, τ ≥ 85%)        │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Outliers    │ Winsorized IQR capping (k=1.5) with WorkTracker logging                                    │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Impute      │ Tournament selector: DAE vs. MICE vs. KNN vs. Mean → applies best per dataset              │
├─────────────┼────────────────────────────────────────────────────────────────────────────────────────────┤
│ Score       │ Weighted blend: completeness (0.3) + validity (0.4) + uniqueness (0.3) + quality score     │
└─────────────┴────────────────────────────────────────────────────────────────────────────────────────────┘

🚀 Quick Start

# 1. Create and activate virtual environment
python -m venv .venv && source .venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Install PyTorch (for DAE imputation)
# CPU-only (recommended for reproducibility):
pip install torch --index-url https://download.pytorch.org/whl/cpu
# Or GPU: pip install torch

# 4. Generate demo data and run pipeline
python main.py generate --rows 5000
python main.py run --input data/demo/wine_messy.csv --impute --out outputs

# 5. Launch Streamlit app (interactive rule editing)
streamlit run app/streamlit_app.py

Run on Your own data:

python main.py run --input yourfile.csv --impute --out outputs
python main.py infer --input yourfile.csv --out config/my_rules.yaml

📦 Output Files

┌─────────────────────┬─────────────────────────────────────────────────────────────────────────┐
│        File         │                                 Content                                 │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_clean.csv    │ Cleaned data with <col>_was_imputed / <col>_was_missing flags           │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_rejected.csv │ Quarantined raw rows with row_id and reject_reason                      │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_audit.csv    │ Every change: step, column, rule, rows affected, detail                 │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_report.html  │ Before/after scores, actions, rejections, imputation section, profiles  │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_summary.json │ Machine-readable scores, counts, and imputation records                 │
├─────────────────────┼─────────────────────────────────────────────────────────────────────────┤
│ <name>_work_log.csv │ WorkTracker lineage log (row_id, stage, function, action, before/after) │
└─────────────────────┴─────────────────────────────────────────────────────────────────────────┘

📝 Citation

If you use this pipeline in your research, please cite:

bibtex
@article{sharma2025datahygiene,
  title={An Explainable, Multi-Paradigm Data Hygiene Pipeline with Deep Denoising Autoencoders and Fine-Grained Lineage Tracking},
  author={Sharma, Tushar},
  journal={IEEE/ACM ...},  % Fill in your target venue
  year={2025},
  url={https://github.com/your-username/data-hygiene-pipeline}
}

⚠️ Limitations (Be Honest — Good for Reviews!)

- Date ambiguity: dd/mm/yyyy vs mm/dd/yyyy is ambiguous; list formats in priority order
- Imputation invents values: All methods invent values; use flag: true and check _was_imputed/_was_missing columns
- Numeric imputation only by default: Learned selector works only on numeric columns; categorical mode imputation via --impute-categorical uses simple mode fill
- MCAR assumption: The held-out evaluation hides values at random (MCAR). Under MNAR, the selected method may not be optimal
- Scale limits: Caps at 3,000 rows and 40 columns; larger datasets are sampled
- DAE requires PyTorch: Without torch installed, DAE is skipped; remaining three methods still work
- Auto-detected rules: Inferred rules are a starting point; review before production use

🛠️ Technology Stack

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.9+-blue.svg" alt="Python 3.9+">
  <img src="https://img.shields.io/badge/PyTorch-2.1+-red.svg" alt="PyTorch 2.1+">
  <img src="https://img.shields.io/badge/scikit--learn-1.3+-green.svg" alt="scikit-learn 1.3+">
  <img src="https://img.shields.io/badge/rapidfuzz-3.0+-orange.svg" alt="RapidFuzz 3.0+">
  <img src="https://img.shields.io/badge/pandas-2.1+-purple.svg" alt="pandas 2.1+">
</p>

📄 License

MIT License — see LICENSE for details.

👥 Authors

Tushar Sharma — Primary researcher and developer
Dr. Jyoti Khandelwal — Mentor and guidance 


---

💡 Need Help?

- Open an issue on GitHub for bugs or feature requests
- Check the Streamlit app (http://share.streamlit.io) for interactive rule editing
- Review tests/ directory: python -m pytest -q (39 tests, ~3 seconds)
- Read the RESEARCH_PAPER.md for the full academic write-up

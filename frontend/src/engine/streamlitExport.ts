export const REDESIGNED_CONFIG_TOML = `[theme]
primaryColor = "#06d6a0"
backgroundColor = "#0a0e1a"
secondaryBackgroundColor = "#111827"
textColor = "#f1f5f9"
font = "sans serif"

[browser]
gatherUsageStats = false

[server]
headless = true
port = 8501
enableCORS = false
enableXsrfProtection = false
`;

export const REDESIGNED_REPORT_PY = `import html
from datetime import datetime

CSS = """
:root{
  --bg:#0a0e1a;--surface:#111827;--glass:rgba(255,255,255,0.035);
  --border:rgba(255,255,255,0.08);--text:#f1f5f9;--muted:#94a3b8;
  --cyan:#06d6a0;--blue:#4361ee;--pink:#f72585;
}
*{box-sizing:border-box}
body{font-family:"DM Sans",system-ui,-apple-system,sans-serif;margin:0;background:var(--bg);color:var(--text);line-height:1.55}
.wrap{max-width:1200px;margin:0 auto;padding:40px 24px 72px}
header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:24px;border-bottom:1px solid var(--border)}
h1{margin:0;font-size:28px;font-weight:800;letter-spacing:-0.02em}
h2{margin:0 0 14px;font-size:18px;font-weight:700}
h3{margin:0 0 10px;font-size:14px;color:var(--muted)}
.muted{color:var(--muted);font-size:13px}
.mono{font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:12.5px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:14px;margin:28px 0}
.card{background:var(--glass);border:1px solid var(--border);border-top:2px solid var(--cyan);border-radius:12px;padding:16px 18px}
.card b{display:block;font-size:24px;margin-top:6px;font-variant-numeric:tabular-nums}
.panel{background:var(--glass);border:1px solid var(--border);border-radius:14px;padding:22px;margin-top:24px}
.up{color:var(--cyan);font-weight:600}
.del{color:#fda4af}.ins{color:#6ee7b7;font-weight:600}
.scroll{overflow-x:auto;border:1px solid var(--border);border-radius:10px}
table{border-collapse:collapse;width:100%;background:rgba(10,14,26,0.55);font-size:13px}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--border)}
th{background:rgba(255,255,255,0.03);color:var(--muted);font-weight:600;font-size:12px}
tr:last-child td{border-bottom:none}
"""


def pct(x):
    return f"{x * 100:.1f}%"


def table(df, limit=500):
    return f'<div class="scroll">{df.head(limit).to_html(index=False, border=0, escape=True)}</div>'


def build_imputation_section(im):
    if not im or not im.get("method"):
        if im and im.get("reason"):
            return f'<section class="panel"><h2>Imputation</h2><p class="muted">Skipped: {html.escape(im.get("reason", ""))}</p></section>'
        return ""
    method_name = html.escape(str(im["method"]).upper())
    scores_rows = "".join(
        f"<tr><td class='mono'>{html.escape(m.upper())}</td><td class='mono'>{v:.4f}</td></tr>"
        for m, v in sorted(im.get("scores", {}).items(), key=lambda x: x[1])
    )
    scores_table = f'<div class="scroll"><table><tr><th>Method</th><th>Held-out RMSE</th></tr>{scores_rows}</table></div>' if scores_rows else ""
    cols_rows = "".join(
        f"<tr><td class='mono'>{html.escape(c)}</td><td class='mono'>{data.get('imputed', 0)}</td><td class='mono'>{data.get('expected_error', 0.0):.4g}</td><td class='mono'>{data.get('expected_rmse_std', 0.0):.4f}</td></tr>"
        for c, data in im.get("columns", {}).items()
    )
    cols_table = f'<div class="scroll"><table><tr><th>Column</th><th>Imputed</th><th>Expected Error</th><th>Std. RMSE</th></tr>{cols_rows}</table></div>' if cols_rows else ""
    return f"""<section class="panel">
<h2>Learned Imputation Benchmark</h2>
<p class="muted">Selected model: <strong class="up">{method_name}</strong> &middot; {im.get('hidden_cells', 0)} cells &middot; {im.get('fit_rows', 0)} fit rows &middot; {im.get('seconds', 0)}s</p>
<div style="display:grid;grid-template-columns:1fr 2fr;gap:18px">
<div><h3>Model RMSE Scores</h3>{scores_table}</div>
<div><h3>Expected Error per Column</h3>{cols_table}</div>
</div>
</section>"""


def build_work_showcase_section(work_log, row_summary):
    if work_log is None or len(work_log) == 0:
        return ""
    actions_counts = work_log["action"].value_counts()
    meta_items = " &middot; ".join(f"<strong>{html.escape(act)}</strong>: {cnt:,}" for act, cnt in actions_counts.items())
    top_recs = work_log.head(150)
    rows_html = "".join(
        f"<tr>"
        f"<td class='mono'>#{r['row_id']}</td>"
        f"<td class='mono muted'>{html.escape(str(r.get('stage', '')))}</td>"
        f"<td class='mono'>{html.escape(str(r['function_name']))}</td>"
        f"<td><strong>{html.escape(str(r['action']))}</strong></td>"
        f"<td class='mono'>{html.escape(str(r['column']))}</td>"
        f"<td class='mono del'>{html.escape(str(r['before_value']))}</td>"
        f"<td class='mono ins'>{html.escape(str(r['after_value']))}</td>"
        f"<td>{html.escape(str(r['reason']))}</td>"
        f"</tr>"
        for _, r in top_recs.iterrows()
    )
    return f"""<section class="panel">
<h2>Row-Level Work Showcase &amp; Rationale</h2>
<p class="muted">{meta_items}</p>
<div class="scroll"><table>
<tr><th>Row</th><th>Stage</th><th>Function</th><th>Action</th><th>Column</th><th>Original</th><th>Cleaned</th><th>Reason</th></tr>
{rows_html}
</table></div>
</section>"""


def build_html(r, title="dataset"):
    s = r.summary
    dims = [(k, r.before[k], r.after[k]) for k in ("completeness", "validity", "uniqueness", "overall")]
    dim_rows = "".join(
        f"<tr><td><strong>{k.title()}</strong></td><td class='mono'>{pct(b)}</td><td class='mono'>{pct(a)}</td><td class='mono up'>{(a - b) * 100:+.1f} pts</td></tr>"
        for k, b, a in dims
    )
    reasons = (
        r.rejected["reject_reason"].astype(str).str.split("; ").explode().value_counts().rename_axis("reason").reset_index(name="rows")
        if len(r.rejected) else None
    )
    summary_audit = (
        r.audit.groupby(["step", "rule", "column"], as_index=False)["rows_affected"].sum().sort_values("rows_affected", ascending=False)
        if len(r.audit) else r.audit
    )
    return f"""<!doctype html><html><head><meta charset="utf-8"><title>Data Quality Report - {html.escape(title)}</title>
<style>{CSS}</style></head><body><div class="wrap">
<header>
  <div><h1>Data Hygiene Quality Report</h1><div class="muted">{html.escape(title)} &middot; generated {datetime.now():%Y-%m-%d %H:%M}</div></div>
  <div class="mono muted">Score: {pct(s['score_before'])} &rarr; <span class="up">{pct(s['score_after'])}</span></div>
</header>
<div class="cards">
<div class="card"><span class="muted">Quality score</span><b class="up">{pct(s['score_after'])}</b></div>
<div class="card"><span class="muted">Rows in</span><b>{s['rows_in']:,}</b></div>
<div class="card"><span class="muted">Clean rows</span><b>{s['rows_clean']:,}</b></div>
<div class="card"><span class="muted">Rows worked on</span><b>{s.get('rows_worked_on', 0):,}</b></div>
<div class="card"><span class="muted">Quarantined</span><b>{s['rows_rejected']:,}</b></div>
<div class="card"><span class="muted">Total actions</span><b>{s.get('total_actions', s['changes_logged']):,}</b></div>
</div>
<section class="panel"><h2>Quality Dimensions</h2><div class="scroll"><table><tr><th>Dimension</th><th>Before</th><th>After</th><th>Change</th></tr>{dim_rows}</table></div></section>
{build_work_showcase_section(r.work_log, r.row_summary)}
{build_imputation_section(s.get("imputation"))}
<section class="panel"><h2>Actions Taken (Summary)</h2>{table(summary_audit)}</section>
<section class="panel"><h2>Quarantined Rows by Reason</h2>{table(reasons) if reasons is not None else '<p class="muted">No rows quarantined.</p>'}</section>
<section class="panel"><h2>Profile Before</h2>{table(r.profile_before)}</section>
<section class="panel"><h2>Profile After</h2>{table(r.profile_after)}</section>
</div></body></html>"""
`;

export const REDESIGNED_STREAMLIT_PY = `import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pandas as pd
import streamlit as st
import yaml

from hygiene.autoconfig import explain_untouched, infer_config
from hygiene.config import DEFAULT_RULES_PATH, load_config
from hygiene.ingest import excel_sheets, load
from hygiene.pipeline import run
from hygiene.report import build_html
from hygiene.synth import generate

st.set_page_config(
    page_title="Data Hygiene Studio",
    page_icon="🧬",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── Modern Dark Glassmorphism CSS (Obsidian + Cyan/Green Accent System) ───────
st.markdown(
    """
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');

:root {
    --bg-primary: #0a0e1a;
    --bg-secondary: #111827;
    --bg-glass: rgba(255, 255, 255, 0.035);
    --border-glass: rgba(255, 255, 255, 0.08);
    --accent-cyan: #06d6a0;
    --accent-blue: #4361ee;
    --accent-pink: #f72585;
    --accent-orange: #fb8500;
    --text-primary: #f1f5f9;
    --text-secondary: #94a3b8;
    --text-muted: #64748b;
    --radius: 14px;
}

html, body, [data-testid="stAppViewContainer"] {
    background: var(--bg-primary) !important;
    color: var(--text-primary) !important;
    font-family: 'DM Sans', system-ui, sans-serif !important;
}

h1, h2, h3, h4 {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif !important;
    letter-spacing: -0.02em;
}

[data-testid="stHeader"] { background: transparent !important; }

[data-testid="stSidebar"] {
    background: linear-gradient(180deg, #0d1321 0%, #0a0e1a 100%) !important;
    border-right: 1px solid var(--border-glass) !important;
}

.studio-hero {
    background: linear-gradient(135deg, rgba(17, 24, 39, 0.85) 0%, rgba(10, 14, 26, 0.92) 100%);
    backdrop-filter: blur(18px);
    border: 1px solid var(--border-glass);
    border-radius: 18px;
    padding: 28px 32px;
    margin-bottom: 20px;
}

.studio-rail {
    display: grid;
    grid-template-columns: repeat(9, minmax(0, 1fr));
    gap: 8px;
    margin-top: 18px;
}

.rail-step {
    background: rgba(255,255,255,0.03);
    border: 1px solid var(--border-glass);
    border-radius: 10px;
    padding: 8px 10px;
    font-size: 12px;
    color: var(--text-secondary);
    text-align: center;
    font-weight: 500;
}

.rail-step.active {
    border-color: rgba(6, 214, 160, 0.4);
    background: rgba(6, 214, 160, 0.08);
    color: #06d6a0;
}

.kpi-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 14px;
    margin: 22px 0;
}

.kpi-card {
    background: var(--bg-glass);
    backdrop-filter: blur(16px);
    border: 1px solid var(--border-glass);
    border-top: 2px solid var(--accent-cyan);
    border-radius: var(--radius);
    padding: 18px 16px;
    font-variant-numeric: tabular-nums;
}

.kpi-label { font-size: 12px; color: var(--text-muted); font-weight: 500; }
.kpi-value { font-size: 26px; font-weight: 800; color: var(--text-primary); margin-top: 6px; font-family: 'Plus Jakarta Sans', sans-serif; }
.kpi-delta { font-size: 12px; color: var(--accent-cyan); margin-top: 4px; font-family: 'JetBrains Mono', monospace; }

.timeline-card {
    background: rgba(255,255,255,0.025);
    border: 1px solid var(--border-glass);
    border-radius: 12px;
    padding: 14px 18px;
    margin-bottom: 10px;
}

[data-testid="stTabs"] button {
    font-family: 'DM Sans', sans-serif !important;
    font-weight: 600 !important;
    font-size: 14px !important;
    color: var(--text-muted) !important;
    padding: 10px 18px !important;
}

[data-testid="stTabs"] button[aria-selected="true"] {
    color: #06d6a0 !important;
    border-bottom: 2px solid #06d6a0 !important;
}

.stButton > button[kind="primary"] {
    background: linear-gradient(135deg, #06d6a0 0%, #0ea5e9 100%) !important;
    color: #06131a !important;
    font-weight: 700 !important;
    border: none !important;
    border-radius: 10px !important;
    padding: 12px 24px !important;
}

#MainMenu, footer { visibility: hidden; }
</style>
""",
    unsafe_allow_html=True,
)

STAGES = [
    "Ingest", "Standardize", "Normalize", "Validate",
    "Quarantine", "Deduplicate", "Outliers", "Impute", "Score",
]

st.markdown(
    f"""
    <div class="studio-hero">
      <div style="font-size:12px;color:#06d6a0;font-weight:600;margin-bottom:6px;">Data Hygiene Studio &middot; Automated Profiling &amp; Lineage</div>
      <h1 style="margin:0;font-size:32px;font-weight:800;">Profile, Clean &amp; Audit Tabular Data</h1>
      <p style="margin:8px 0 0;color:#94a3b8;max-width:680px;font-size:15px;">
        Inspect every transformation at cell granularity, benchmark learned imputation models on held-out known values, and export production-ready datasets.
      </p>
      <div class="studio-rail">
        {"".join(f'<div class="rail-step active">{i}. {s}</div>' for i, s in enumerate(STAGES, 1))}
      </div>
    </div>
    """,
    unsafe_allow_html=True,
)


@st.cache_data(show_spinner=False)
def sample_frame(rows):
    return generate(rows)


with st.sidebar:
    st.markdown("### Data Source")
    source = st.radio("Source", ["Upload file", "Sample messy dataset"], label_visibility="collapsed")
    raw, name = None, "dataset"
    if source == "Upload file":
        up = st.file_uploader(
            "CSV, TSV, Excel, JSON or Parquet",
            type=["csv", "tsv", "txt", "xlsx", "xls", "json", "parquet"],
        )
        if up is not None:
            ext = Path(up.name).suffix.lower()
            sheet = None
            if ext in (".xlsx", ".xls"):
                sheets = excel_sheets(up, up.name)
                sheet = st.selectbox("Choose sheet", sheets) if len(sheets) > 1 else (sheets[0] if sheets else None)
            raw = load(up, up.name, sheet=sheet)
            name = f"{Path(up.name).stem}_{sheet}" if sheet else Path(up.name).stem
    else:
        rows = st.slider("Rows", 500, 20000, 3000, 500)
        raw, name = sample_frame(rows), "customers_messy"

    st.markdown("---")
    st.markdown("### Configuration")
    mode = st.radio(
        "Rules",
        ["Auto-detect", "Custom YAML"] if source == "Upload file" else ["Sample rules", "Custom YAML"],
        label_visibility="collapsed",
    )
    use_impute = st.checkbox("Learned imputation (auto-select best)", value=True)
    impute_categorical = st.checkbox("Impute missing categoricals (mode)", value=False)
    max_seconds = st.slider("Imputation time limit (s)", 20, 300, 120, 10)

if raw is None:
    st.info("Upload a CSV, TSV, Excel, JSON, or Parquet file, or choose the sample messy dataset in the sidebar.")
    st.stop()

st.markdown("#### Raw Data Preview")
st.dataframe(raw.head(100), use_container_width=True)

if mode != "Custom YAML":
    base_cfg = (
        infer_config(raw, use_impute, impute_categorical=impute_categorical)
        if mode == "Auto-detect"
        else load_config(DEFAULT_RULES_PATH)
    )
    cfg = copy.deepcopy(base_cfg)
    if use_impute and "imputation" in cfg:
        cfg["imputation"]["max_seconds"] = max_seconds

    st.markdown("#### Rules Configuration")
    rules_df = pd.DataFrame(
        [
            {
                "column": col,
                "detected type": spec.get("type", "string"),
                "missing strategy": spec.get("missing", "keep"),
                "required": bool(spec.get("required", False)),
                "min": "" if spec.get("min") is None else str(spec.get("min")),
                "max": "" if spec.get("max") is None else str(spec.get("max")),
            }
            for col, spec in cfg.get("columns", {}).items()
        ]
    )
    edited_df = st.data_editor(
        rules_df,
        column_config={
            "column": st.column_config.TextColumn("Column", disabled=True),
            "detected type": st.column_config.SelectboxColumn("Type", options=["string", "category", "int", "float", "date", "bool"], required=True),
            "missing strategy": st.column_config.SelectboxColumn("Missing", options=["keep", "auto", "drop", "mean", "median", "mode", "constant"], required=True),
            "required": st.column_config.CheckboxColumn("Required"),
            "min": st.column_config.TextColumn("Min"),
            "max": st.column_config.TextColumn("Max"),
        },
        hide_index=True,
        use_container_width=True,
        key=f"rules_editor_{name}",
    )
    for _, r in edited_df.iterrows():
        c = str(r["column"])
        if c in cfg.get("columns", {}):
            cfg["columns"][c]["type"] = str(r["detected type"])
            m_strat = str(r["missing strategy"])
            if m_strat == "keep":
                cfg["columns"][c].pop("missing", None)
            else:
                cfg["columns"][c]["missing"] = m_strat
            cfg["columns"][c]["required"] = bool(r["required"])
            min_v = str(r["min"]).strip() if pd.notna(r["min"]) else ""
            if min_v == "":
                cfg["columns"][c].pop("min", None)
            else:
                try:
                    cfg["columns"][c]["min"] = float(min_v) if "." in min_v else int(min_v)
                except ValueError:
                    cfg["columns"][c]["min"] = min_v
            max_v = str(r["max"]).strip() if pd.notna(r["max"]) else ""
            if max_v == "":
                cfg["columns"][c].pop("max", None)
            else:
                try:
                    cfg["columns"][c]["max"] = float(max_v) if "." in max_v else int(max_v)
                except ValueError:
                    cfg["columns"][c]["max"] = max_v
    if any(s.get("missing") == "auto" for s in cfg.get("columns", {}).values()):
        cfg.setdefault("imputation", {"mode": "auto"})["max_seconds"] = max_seconds
else:
    seed_cfg = infer_config(raw, use_impute, impute_categorical=impute_categorical) if source == "Upload file" else load_config(DEFAULT_RULES_PATH)
    text = st.text_area("rules.yaml", yaml.safe_dump(seed_cfg, sort_keys=False), height=380, key=f"yaml_{name}")
    cfg = yaml.safe_load(text) or {}

if st.button("Run Hygiene Pipeline", type="primary"):
    with st.status("Running 9-stage hygiene pipeline...", expanded=True) as status:
        st.session_state["result"] = run(raw, cfg, progress_fn=status.write)
        st.session_state["name"] = name
        status.update(label="Pipeline completed", state="complete", expanded=False)

res = st.session_state.get("result")
if res is None:
    st.stop()

s = res.summary
score_delta = (s["score_after"] - s["score_before"]) * 100
rows_worked = s.get("rows_worked_on", 0)
total_actions = s.get("total_actions", s["changes_logged"])

st.markdown(
    f"""
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Quality Score</div><div class="kpi-value">{s['score_after']*100:.1f}%</div><div class="kpi-delta">{score_delta:+.1f} pts</div></div>
      <div class="kpi-card"><div class="kpi-label">Rows In</div><div class="kpi-value">{s['rows_in']:,}</div></div>
      <div class="kpi-card"><div class="kpi-label">Clean Rows</div><div class="kpi-value">{s['rows_clean']:,}</div></div>
      <div class="kpi-card"><div class="kpi-label">Rows Worked On</div><div class="kpi-value">{rows_worked:,}</div><div class="kpi-delta">{rows_worked/max(1,s['rows_in'])*100:.1f}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Quarantined</div><div class="kpi-value">{s['rows_rejected']:,}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Actions</div><div class="kpi-value">{total_actions:,}</div></div>
    </div>
    """,
    unsafe_allow_html=True,
)

tabs = st.tabs(["Quality", "Row Work Showcase", "Clean Data", "Audit Log", "Quarantined", "Profile", "Imputation", "Download"])

with tabs[0]:
    dims = pd.DataFrame({
        "Before (%)": {k: round(v * 100, 1) for k, v in res.before.items()},
        "After (%)": {k: round(v * 100, 1) for k, v in res.after.items()},
    })
    dims["Delta"] = (dims["After (%)"] - dims["Before (%)"]).round(1)
    c1, c2 = st.columns([1, 1])
    c1.dataframe(dims, use_container_width=True)
    try:
        import plotly.graph_objects as go
        fig = go.Figure()
        fig.add_trace(go.Scatterpolar(r=list(dims["Before (%)"]), theta=list(dims.index), fill="toself", name="Before", line=dict(color="#f72585", width=2), fillcolor="rgba(247,37,133,0.12)"))
        fig.add_trace(go.Scatterpolar(r=list(dims["After (%)"]), theta=list(dims.index), fill="toself", name="After", line=dict(color="#06d6a0", width=2), fillcolor="rgba(6,214,160,0.16)"))
        fig.update_layout(
            polar=dict(bgcolor="rgba(0,0,0,0)", radialaxis=dict(visible=True, range=[0, 100], gridcolor="rgba(255,255,255,0.08)"), angularaxis=dict(gridcolor="rgba(255,255,255,0.08)")),
            paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", font=dict(color="#94a3b8"), height=360, margin=dict(l=40, r=40, t=20, b=30),
        )
        c2.plotly_chart(fig, use_container_width=True)
    except ImportError:
        c2.bar_chart(dims[["Before (%)", "After (%)"]])

with tabs[1]:
    work_log = res.work_log if res.work_log is not None else pd.DataFrame()
    if len(work_log) == 0:
        st.success("All rows passed cleanly with zero modifications needed.")
    else:
        act_counts = work_log["action"].value_counts()
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Values Imputed", f"{sum(v for k,v in act_counts.items() if 'impute' in k.lower() or 'added' in k.lower()):,}")
        c2.metric("Duplicates Removed", f"{sum(v for k,v in act_counts.items() if 'duplicate' in k.lower()):,}")
        c3.metric("Outliers Handled", f"{sum(v for k,v in act_counts.items() if 'outlier' in k.lower()):,}")
        c4.metric("Formats Standardized", f"{sum(v for k,v in act_counts.items() if any(x in k.lower() for x in ['trim','case','phone','category','currency','date'])):,}")

        f1, f2, f3 = st.columns(3)
        sel_action = f1.selectbox("Action", ["All Actions"] + sorted(work_log["action"].unique().tolist()))
        sel_col = f2.selectbox("Column", ["All Columns"] + sorted([c for c in work_log["column"].unique().tolist() if c != "*"]))
        q = f3.text_input("Search reason or value", "")
        filtered = work_log.copy()
        if sel_action != "All Actions":
            filtered = filtered[filtered["action"] == sel_action]
        if sel_col != "All Columns":
            filtered = filtered[filtered["column"] == sel_col]
        if q.strip():
            ql = q.strip().lower()
            filtered = filtered[filtered["reason"].astype(str).str.lower().str.contains(ql, na=False) | filtered["before_value"].astype(str).str.lower().str.contains(ql, na=False)]
        st.dataframe(filtered[["row_id", "stage", "function_name", "action", "column", "before_value", "after_value", "reason"]], use_container_width=True, hide_index=True)

        row_ids = sorted(work_log["row_id"].unique().tolist())
        sel_rid = st.selectbox("Single Row Deep-Dive Inspector", row_ids, format_func=lambda rid: f"Row #{rid}")
        if sel_rid:
            row_acts = work_log[work_log["row_id"] == sel_rid]
            for idx, (_, act_row) in enumerate(row_acts.iterrows(), 1):
                st.markdown(
                    f'<div class="timeline-card"><div style="display:flex;justify-content:space-between;"><strong style="color:#06d6a0;">Step {idx}: {act_row["action"]}</strong><span style="color:#64748b;font-family:monospace;">{act_row["function_name"]}</span></div>'
                    f'<div style="font-size:13px;color:#94a3b8;margin:4px 0;">Column: <code>{act_row["column"]}</code> &middot; {act_row["before_value"]} &rarr; {act_row["after_value"]}</div>'
                    f'<div style="font-size:13px;color:#f1f5f9;">{act_row["reason"]}</div></div>',
                    unsafe_allow_html=True,
                )

with tabs[2]:
    clean_df = res.clean.copy()
    if res.clean_row_ids and len(res.clean_row_ids) == len(clean_df):
        clean_df.insert(0, "row_id", res.clean_row_ids)
    st.dataframe(clean_df.head(1000), use_container_width=True)

with tabs[3]:
    if len(res.audit):
        st.dataframe(res.audit.groupby(["step", "rule", "column"], as_index=False)["rows_affected"].sum().sort_values("rows_affected", ascending=False), use_container_width=True)
    else:
        st.success("No audit changes logged.")

with tabs[4]:
    if len(res.rejected):
        st.dataframe(res.rejected, use_container_width=True)
    else:
        st.success("No rows quarantined.")

with tabs[5]:
    a, b = st.columns(2)
    a.dataframe(res.profile_before.astype(str), use_container_width=True)
    b.dataframe(res.profile_after.astype(str), use_container_width=True)

with tabs[6]:
    im = s.get("imputation")
    if im and "scores" in im:
        st.success(f"Selected: {im['method'].upper()} ({im['hidden_cells']} cells, {im['seconds']}s)")
        st.bar_chart(pd.Series(im["scores"], name="RMSE"))
        st.dataframe(pd.DataFrame(im["columns"]).T.round(4), use_container_width=True)
    else:
        st.info("Enable learned imputation in the sidebar to benchmark numeric models.")

with tabs[7]:
    stem = st.session_state["name"]
    d1, d2 = st.columns(2)
    d1.download_button("Clean CSV", res.clean.to_csv(index=False).encode(), f"{stem}_clean.csv", "text/csv", use_container_width=True)
    if res.work_log is not None:
        d1.download_button("Row Work Log CSV", res.work_log.to_csv(index=False).encode(), f"{stem}_work_log.csv", "text/csv", use_container_width=True)
    d2.download_button("Quarantined CSV", res.rejected.to_csv(index=False).encode(), f"{stem}_rejected.csv", "text/csv", use_container_width=True)
    d2.download_button("HTML Report", build_html(res, stem).encode(), f"{stem}_report.html", "text/html", use_container_width=True)
`;

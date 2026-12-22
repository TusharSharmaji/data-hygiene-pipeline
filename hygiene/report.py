import html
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
h1{margin:0;font-size:28px;font-weight:800;letter-spacing:-0.02em;font-family:"Plus Jakarta Sans",system-ui,sans-serif}
h2{margin:0 0 14px;font-size:18px;font-weight:700;font-family:"Plus Jakarta Sans",system-ui,sans-serif}
h3{margin:0 0 10px;font-size:14px;color:var(--muted)}
.muted{color:var(--muted);font-size:13px}
.mono{font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:12.5px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:14px;margin:28px 0}
.card{background:var(--glass);border:1px solid var(--border);border-top:2px solid var(--cyan);border-radius:12px;padding:16px 18px}
.card span{display:block}
.card b{display:block;font-size:24px;margin-top:6px;font-family:"Plus Jakarta Sans",sans-serif}
.up{color:var(--cyan)}
.panel{background:var(--glass);border:1px solid var(--border);border-radius:14px;padding:24px;margin:22px 0}
.del{color:#f72585;text-decoration:line-through}
.ins{color:var(--cyan);font-weight:600}
.badge{display:inline-block;padding:3px 10px;border-radius:16px;font-size:11px;font-weight:600;background:rgba(6,214,160,0.12);color:var(--cyan);margin-right:6px}
table{border-collapse:collapse;width:100%;background:var(--glass);border:1px solid var(--border);border-radius:10px;font-size:13px}
th,td{padding:8px 12px;text-align:left;border-bottom:1px solid var(--border)}
th{background:rgba(255,255,255,0.03);color:var(--muted);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:0.05em}
.scroll{overflow-x:auto}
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
        if len(r.rejected)
        else None
    )
    summary_audit = (
        r.audit.groupby(["step", "rule", "column"], as_index=False)["rows_affected"].sum().sort_values("rows_affected", ascending=False)
        if len(r.audit)
        else r.audit
    )
    imputation_html = build_imputation_section(s.get("imputation"))
    work_showcase_html = build_work_showcase_section(r.work_log, r.row_summary)

    return f"""<!doctype html><html><head><meta charset="utf-8"><title>Data Quality Report - {html.escape(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body><div class="wrap">
<header><div><h1>Data Quality Report</h1><div class="muted">{html.escape(title)} &middot; generated {datetime.now():%Y-%m-%d %H:%M} &middot; Built by <strong>Tushar</strong></div></div></header>
<div class="cards">
<div class="card"><span class="muted">Quality score</span><b class="up">{pct(s['score_after'])}</b></div>
<div class="card"><span class="muted">Rows in</span><b>{s['rows_in']:,}</b></div>
<div class="card"><span class="muted">Clean rows</span><b>{s['rows_clean']:,}</b></div>
<div class="card"><span class="muted">Rows worked on</span><b>{s.get('rows_worked_on', 0):,}</b></div>
<div class="card"><span class="muted">Quarantined</span><b>{s['rows_rejected']:,}</b></div>
<div class="card"><span class="muted">Total actions</span><b>{s.get('total_actions', s['changes_logged']):,}</b></div>
</div>
<section class="panel"><h2>Quality Dimensions</h2><div class="scroll"><table><tr><th>Dimension</th><th>Before</th><th>After</th><th>Change</th></tr>{dim_rows}</table></div></section>
{work_showcase_html}
{imputation_html}
<section class="panel"><h2>Actions Taken (Summary)</h2>{table(summary_audit)}</section>
<section class="panel"><h2>Quarantined Rows by Reason</h2>{table(reasons) if reasons is not None else '<p class="muted">No rows quarantined.</p>'}</section>
<section class="panel"><h2>Profile Before</h2>{table(r.profile_before)}</section>
<section class="panel"><h2>Profile After</h2>{table(r.profile_after)}</section>
<section class="panel"><h2>Full Audit Log</h2>{table(r.audit)}</section>
</div></body></html>"""

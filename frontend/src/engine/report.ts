import type { HygieneResult } from '../types/hygiene';

function esc(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

export function buildHtmlReport(res: HygieneResult, title = 'dataset'): string {
  const s = res.summary;
  const generatedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const dims = (['completeness', 'validity', 'uniqueness', 'overall'] as const).map((k) => ({
    name: k.charAt(0).toUpperCase() + k.slice(1),
    before: res.before[k],
    after: res.after[k],
    delta: (res.after[k] - res.before[k]) * 100,
  }));

  const dimRows = dims
    .map(
      (d) => `
      <tr>
        <td><strong>${esc(d.name)}</strong></td>
        <td class="mono">${pct(d.before)}</td>
        <td class="mono">${pct(d.after)}</td>
        <td class="mono ${d.delta >= 0 ? 'pos' : 'neg'}">${d.delta >= 0 ? '+' : ''}${d.delta.toFixed(1)} pts</td>
      </tr>`,
    )
    .join('');

  // Action breakdown
  const actionCounts = new Map<string, number>();
  for (const w of res.work_log) {
    actionCounts.set(w.action, (actionCounts.get(w.action) ?? 0) + 1);
  }
  const actionSummaryHtml = Array.from(actionCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([act, cnt]) => `<span class="meta-item"><strong>${esc(act)}</strong>: ${cnt.toLocaleString()}</span>`)
    .join('<span class="sep">&middot;</span>');

  const workRowsHtml = res.work_log
    .slice(0, 150)
    .map(
      (r) => `
      <tr>
        <td class="mono">#${r.row_id}</td>
        <td class="mono muted">${esc(r.stage)}</td>
        <td class="mono">${esc(r.function_name)}</td>
        <td><strong>${esc(r.action)}</strong></td>
        <td class="mono">${esc(r.column)}</td>
        <td class="mono del">${esc(r.before_value)}</td>
        <td class="mono ins">${esc(r.after_value)}</td>
        <td>${esc(r.reason)}</td>
      </tr>`,
    )
    .join('');

  const reasonCounts = new Map<string, number>();
  for (const r of res.rejected) {
    for (const part of String(r.reject_reason).split('; ')) {
      if (part) reasonCounts.set(part, (reasonCounts.get(part) ?? 0) + 1);
    }
  }
  const rejectedReasonHtml =
    reasonCounts.size > 0
      ? `<table><thead><tr><th>Rejection Reason</th><th>Rows</th></tr></thead><tbody>${Array.from(
          reasonCounts.entries(),
        )
          .sort((a, b) => b[1] - a[1])
          .map(
            ([reason, count]) =>
              `<tr><td class="mono">${esc(reason)}</td><td class="mono">${count.toLocaleString()}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '<p class="muted">No rows quarantined during this run.</p>';

  const auditRowsHtml =
    res.audit.length > 0
      ? res.audit
          .slice()
          .sort((a, b) => b.rows_affected - a.rows_affected)
          .map(
            (a) =>
              `<tr><td class="mono">${esc(a.step)}</td><td class="mono">${esc(a.column)}</td><td class="mono">${esc(a.rule)}</td><td class="mono">${a.rows_affected.toLocaleString()}</td></tr>`,
          )
          .join('')
      : '<tr><td colspan="4" class="muted">No modifications logged.</td></tr>';

  let impHtml = '';
  const im = s.imputation;
  if (im && im.method) {
    const scoreRows = Object.entries(im.scores ?? {})
      .sort((a, b) => a[1] - b[1])
      .map(
        ([m, v]) =>
          `<tr><td class="mono">${esc(m.toUpperCase())}${m === im.method ? ' (Selected)' : ''}</td><td class="mono">${v.toFixed(4)}</td></tr>`,
      )
      .join('');
    const colRows = Object.entries(im.columns ?? {})
      .map(
        ([c, m]) =>
          `<tr><td class="mono">${esc(c)}</td><td class="mono">${m.imputed}</td><td class="mono">${m.expected_error}</td><td class="mono">${m.expected_rmse_std.toFixed(4)}</td></tr>`,
      )
      .join('');
    impHtml = `
      <section class="panel">
        <h2>Learned Imputation Benchmark</h2>
        <p class="muted">Selected model: <strong class="pos">${esc(im.method.toUpperCase())}</strong> &middot; ${im.hidden_cells ?? 0} holdout cells &middot; ${im.fit_rows ?? 0} fit rows &middot; ${im.seconds ?? 0}s</p>
        <div class="grid-2">
          <div>
            <h3>Model RMSE Scores</h3>
            <table><thead><tr><th>Method</th><th>Held-out RMSE</th></tr></thead><tbody>${scoreRows}</tbody></table>
          </div>
          <div>
            <h3>Column Fill Summary</h3>
            <table><thead><tr><th>Column</th><th>Imputed</th><th>Est. Error</th><th>Std. RMSE</th></tr></thead><tbody>${colRows}</tbody></table>
          </div>
        </div>
      </section>`;
  }

  const profileAfterRows = res.profile_after
    .map(
      (p) => `
      <tr>
        <td class="mono">${esc(p.column)}</td>
        <td class="mono">${esc(p.dtype)}</td>
        <td class="mono">${p.non_null.toLocaleString()}</td>
        <td class="mono">${p.missing.toLocaleString()} (${p.missing_pct}%)</td>
        <td class="mono">${p.unique.toLocaleString()}</td>
        <td class="mono">${esc(p.min)}</td>
        <td class="mono">${esc(p.max)}</td>
        <td class="mono">${esc(p.mean)}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Data Quality Report — ${esc(title)}</title>
<style>
  :root {
    --bg: #0a0e1a;
    --surface: #111827;
    --glass: rgba(255,255,255,0.035);
    --border: rgba(255,255,255,0.08);
    --text: #f1f5f9;
    --muted: #94a3b8;
    --cyan: #06d6a0;
    --blue: #4361ee;
    --pink: #f72585;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: "DM Sans", system-ui, -apple-system, sans-serif;
    line-height: 1.55;
  }
  .wrap { max-width: 1200px; margin: 0 auto; padding: 40px 24px 72px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end;
    gap: 16px; padding-bottom: 24px; border-bottom: 1px solid var(--border);
  }
  h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.02em; }
  h2 { margin: 0 0 14px; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
  h3 { margin: 0 0 10px; font-size: 14px; color: var(--muted); font-weight: 600; }
  .muted { color: var(--muted); font-size: 13px; }
  .mono { font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; font-size: 12.5px; }
  .kpi-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 14px; margin: 28px 0;
  }
  .kpi {
    background: var(--glass); border: 1px solid var(--border);
    border-top: 2px solid var(--cyan); border-radius: 12px; padding: 16px 18px;
  }
  .kpi-label { font-size: 12px; color: var(--muted); }
  .kpi-val { font-size: 24px; font-weight: 800; margin-top: 6px; font-variant-numeric: tabular-nums; }
  .panel {
    background: var(--glass); border: 1px solid var(--border);
    border-radius: 14px; padding: 22px; margin-top: 24px;
  }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; }
  .meta-line { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 14px; font-size: 13px; color: var(--muted); }
  .sep { opacity: 0.4; }
  .scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; background: rgba(10,14,26,0.55); }
  th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); }
  th { background: rgba(255,255,255,0.03); color: var(--muted); font-weight: 600; font-size: 12px; }
  tr:last-child td { border-bottom: none; }
  .pos { color: var(--cyan); font-weight: 600; }
  .neg { color: var(--pink); font-weight: 600; }
  .del { color: #fda4af; }
  .ins { color: #6ee7b7; font-weight: 600; }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>Data Hygiene Quality Report</h1>
        <div class="muted">${esc(title)} &middot; Generated ${esc(generatedAt)}</div>
      </div>
      <div class="mono muted">Overall Score: ${pct(s.score_before)} &rarr; <span class="pos">${pct(s.score_after)}</span></div>
    </header>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Quality Score</div><div class="kpi-val pos">${pct(s.score_after)}</div></div>
      <div class="kpi"><div class="kpi-label">Rows In</div><div class="kpi-val">${s.rows_in.toLocaleString()}</div></div>
      <div class="kpi"><div class="kpi-label">Clean Rows</div><div class="kpi-val">${s.rows_clean.toLocaleString()}</div></div>
      <div class="kpi"><div class="kpi-label">Rows Worked On</div><div class="kpi-val">${s.rows_worked_on.toLocaleString()}</div></div>
      <div class="kpi"><div class="kpi-label">Quarantined</div><div class="kpi-val">${s.rows_rejected.toLocaleString()}</div></div>
      <div class="kpi"><div class="kpi-label">Total Actions</div><div class="kpi-val">${s.total_actions.toLocaleString()}</div></div>
    </div>

    <section class="panel">
      <h2>Quality Dimensions</h2>
      <div class="scroll">
        <table>
          <thead><tr><th>Dimension</th><th>Before</th><th>After</th><th>Delta</th></tr></thead>
          <tbody>${dimRows}</tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2>Row-Level Work Showcase &amp; Rationale</h2>
      <div class="meta-line">${actionSummaryHtml || '<span class="muted">No transformations needed.</span>'}</div>
      <div class="scroll">
        <table>
          <thead><tr><th>Row</th><th>Stage</th><th>Function</th><th>Action</th><th>Column</th><th>Original</th><th>Cleaned</th><th>Reason</th></tr></thead>
          <tbody>${workRowsHtml || '<tr><td colspan="8" class="muted">No row changes recorded.</td></tr>'}</tbody>
        </table>
      </div>
    </section>

    ${impHtml}

    <section class="panel">
      <div class="grid-2">
        <div>
          <h2>Quarantined Rows by Reason</h2>
          <div class="scroll">${rejectedReasonHtml}</div>
        </div>
        <div>
          <h2>Audit Summary</h2>
          <div class="scroll">
            <table>
              <thead><tr><th>Step</th><th>Column</th><th>Rule</th><th>Rows Affected</th></tr></thead>
              <tbody>${auditRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <section class="panel">
      <h2>Post-Clean Column Profile</h2>
      <div class="scroll">
        <table>
          <thead><tr><th>Column</th><th>Type</th><th>Non-Null</th><th>Missing</th><th>Unique</th><th>Min</th><th>Max</th><th>Mean</th></tr></thead>
          <tbody>${profileAfterRows}</tbody>
        </table>
      </div>
    </section>
  </div>
</body>
</html>`;
}

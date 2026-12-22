import type { PipelineSummary } from '../types/hygiene';

interface MetricStripProps {
  summary: PipelineSummary;
}

export function MetricStrip({ summary }: MetricStripProps) {
  const scoreDelta = (summary.score_after - summary.score_before) * 100;
  const workedPct = ((summary.rows_worked_on / Math.max(1, summary.rows_in)) * 100).toFixed(1);

  const cards = [
    {
      label: 'Quality Score',
      value: `${(summary.score_after * 100).toFixed(1)}%`,
      delta: `${scoreDelta >= 0 ? '+' : ''}${scoreDelta.toFixed(1)} pts`,
      deltaTone: scoreDelta >= 0 ? 'text-[#06d6a0]' : 'text-[#f72585]',
      accent: 'border-t-[#06d6a0]',
    },
    {
      label: 'Rows In',
      value: summary.rows_in.toLocaleString(),
      delta: null,
      deltaTone: '',
      accent: 'border-t-[#4361ee]',
    },
    {
      label: 'Clean Rows',
      value: summary.rows_clean.toLocaleString(),
      delta: `${((summary.rows_clean / Math.max(1, summary.rows_in)) * 100).toFixed(1)}% retained`,
      deltaTone: 'text-slate-400',
      accent: 'border-t-[#06d6a0]',
    },
    {
      label: 'Rows Worked On',
      value: summary.rows_worked_on.toLocaleString(),
      delta: `${workedPct}% touched`,
      deltaTone: 'text-[#38bdf8]',
      accent: 'border-t-[#38bdf8]',
    },
    {
      label: 'Quarantined',
      value: summary.rows_rejected.toLocaleString(),
      delta: summary.rows_rejected > 0 ? 'Isolated' : 'Zero rejected',
      deltaTone: summary.rows_rejected > 0 ? 'text-[#fb8500]' : 'text-[#06d6a0]',
      accent: 'border-t-[#fb8500]',
    },
    {
      label: 'Total Actions',
      value: summary.total_actions.toLocaleString(),
      delta: `${summary.changes_logged.toLocaleString()} audit hits`,
      deltaTone: 'text-slate-400',
      accent: 'border-t-[#7209b7]',
    },
  ];

  return (
    <div
      data-testid="kpi-metric-strip"
      className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5"
    >
      {cards.map((c) => (
        <div
          key={c.label}
          className={`glass-panel rounded-xl p-4 border-t-2 ${c.accent} transition-transform duration-200 hover:-translate-y-0.5`}
        >
          <div className="text-xs font-medium text-slate-400">{c.label}</div>
          <div className="font-display text-2xl font-extrabold text-slate-100 tabular-nums mt-1.5">
            {c.value}
          </div>
          {c.delta && (
            <div className={`font-mono text-xs tabular-nums mt-1 ${c.deltaTone}`}>{c.delta}</div>
          )}
        </div>
      ))}
    </div>
  );
}

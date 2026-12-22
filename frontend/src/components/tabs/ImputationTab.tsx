import { Trophy, Lock, Info } from 'lucide-react';
import type { HygieneResult } from '../../types/hygiene';
import { HorizontalBarChart } from '../charts/HorizontalBarChart';

interface ImputationTabProps {
  result: HygieneResult;
  untouchedNotes: Record<string, string>;
}

export function ImputationTab({ result, untouchedNotes }: ImputationTabProps) {
  const im = result.summary.imputation;
  const untouchedEntries = Object.entries(untouchedNotes);

  const scoreBars = im?.scores
    ? Object.entries(im.scores)
        .sort((a, b) => a[1] - b[1])
        .map(([method, rmse]) => ({
          label: method.toUpperCase(),
          value: rmse,
          highlight: method === im.method,
          formattedValue: rmse.toFixed(4),
        }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">Imputation Results</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Held-out cross-validation benchmark across candidate numeric imputation models.
        </p>
      </div>

      {!im ? (
        <div className="glass-panel rounded-xl p-6 text-xs text-slate-300 flex items-center gap-3">
          <Info className="w-4 h-4 text-[#06d6a0] shrink-0" />
          <span>
            No learned imputation ran. Enable it in the sidebar and ensure numeric columns use the{' '}
            <code className="font-mono text-slate-100">auto</code> missing strategy.
          </span>
        </div>
      ) : !im.scores ? (
        <div className="glass-panel rounded-xl p-6 text-xs text-amber-200 border-[#fb8500]/30 bg-[#fb8500]/[0.07]">
          No learned method used: {im.reason ?? 'Skipped.'}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Winner Summary */}
          <div className="glass-panel rounded-xl p-4 border-[#06d6a0]/35 bg-[#06d6a0]/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 text-[#06d6a0] shrink-0" />
              <div>
                <div className="font-display text-sm font-bold text-slate-100">
                  Selected Model: <span className="text-[#06d6a0]">{im.method?.toUpperCase()}</span>
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                  {im.hidden_cells} cells validated · {im.fit_rows} rows fitted · {im.seconds}s
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Benchmark & Column Fills */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-panel rounded-xl p-5 space-y-4">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-200">
                  Held-Out Standardized RMSE (lower is better)
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Measured on a 10% random holdout of known values (1.0 ≈ predicting column mean).
                </p>
              </div>
              <HorizontalBarChart data={scoreBars} />
            </div>

            <div className="glass-panel rounded-xl p-5 space-y-4">
              <h4 className="font-display text-sm font-bold text-slate-200">
                Cells Filled per Column
              </h4>
              <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
                      <th className="py-2 px-3 font-medium">Column</th>
                      <th className="py-2 px-3 font-medium text-right">Imputed</th>
                      <th className="py-2 px-3 font-medium text-right">Expected Error</th>
                      <th className="py-2 px-3 font-medium text-right">Std. RMSE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {Object.entries(im.columns ?? {}).map(([col, metrics]) => (
                      <tr key={col} className="hover:bg-white/[0.025]">
                        <td className="py-2.5 px-3 font-mono text-slate-200">{col}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#06d6a0] font-semibold">
                          {metrics.imputed.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                          {metrics.expected_error}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                          {metrics.expected_rmse_std.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {im.skipped && Object.keys(im.skipped).length > 0 && (
            <div className="text-xs text-slate-400 space-y-1">
              {Object.entries(im.skipped).map(([k, v]) => (
                <div key={k}>
                  <span className="font-mono text-slate-300">{k}</span> skipped: {v}
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-slate-500 leading-relaxed">
            Every imputed cell is flagged with a corresponding{' '}
            <code className="font-mono text-slate-400">_was_imputed</code> boolean column in the clean output.
          </p>
        </div>
      )}

      {untouchedEntries.length > 0 && (
        <div className="glass-panel rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Columns Left Untouched</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-400">
            {untouchedEntries.map(([col, msg]) => (
              <div key={col} className="py-1">
                <span className="font-mono text-slate-200">{col}</span>: {msg}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

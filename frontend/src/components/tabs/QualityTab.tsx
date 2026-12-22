import type { HygieneResult, QualityDimensions } from '../../types/hygiene';
import { QualityRadarChart } from '../charts/QualityRadarChart';

interface QualityTabProps {
  result: HygieneResult;
}

const DIM_LABELS: { key: keyof QualityDimensions; label: string; desc: string }[] = [
  { key: 'completeness', label: 'Completeness', desc: 'Share of non-null populated cells across the dataset' },
  { key: 'validity', label: 'Validity', desc: 'Values conforming to data types, formats, and bounds' },
  { key: 'uniqueness', label: 'Uniqueness', desc: 'Absence of exact and fuzzy duplicate records' },
  { key: 'overall', label: 'Overall Score', desc: 'Weighted composite quality index' },
];

export function QualityTab({ result }: QualityTabProps) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">Quality Dimensions</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Comparison of baseline hygiene metrics before cleaning versus post-pipeline validated output.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Dimensions Table & Delta Bars */}
        <div className="lg:col-span-7 glass-panel rounded-xl p-5 flex flex-col justify-between space-y-5">
          <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Dimension</th>
                  <th className="py-2.5 px-3 font-medium text-right">Before (%)</th>
                  <th className="py-2.5 px-3 font-medium text-right">After (%)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {DIM_LABELS.map((dim) => {
                  const b = result.before[dim.key] * 100;
                  const a = result.after[dim.key] * 100;
                  const delta = a - b;
                  return (
                    <tr key={dim.key} className="hover:bg-white/[0.025]">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-100">{dim.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{dim.desc}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {b.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-100 font-semibold">
                        {a.toFixed(1)}%
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                          delta >= 0 ? 'text-[#06d6a0]' : 'text-[#f72585]'
                        }`}
                      >
                        {delta >= 0 ? '+' : ''}
                        {delta.toFixed(1)} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Visual Delta Bars */}
          <div className="space-y-3 pt-1">
            {DIM_LABELS.map((dim) => {
              const b = result.before[dim.key] * 100;
              const a = result.after[dim.key] * 100;
              return (
                <div key={`bar-${dim.key}`} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-medium">{dim.label}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {b.toFixed(1)}% &rarr; <span className="text-[#06d6a0]">{a.toFixed(1)}%</span>
                    </span>
                  </div>
                  <div className="relative h-2 rounded-full bg-white/[0.05] overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[#f72585]/45"
                      style={{ width: `${Math.min(100, b)}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[#06d6a0]/85 transition-all duration-500"
                      style={{ width: `${Math.min(100, a)}%`, opacity: 0.78 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Interactive Radar Chart */}
        <div className="lg:col-span-5 glass-panel rounded-xl p-5 flex flex-col justify-center">
          <div className="text-xs font-medium text-slate-400 mb-2 text-center">
            Multi-Axis Hygiene Footprint
          </div>
          <QualityRadarChart before={result.before} after={result.after} />
        </div>
      </div>
    </div>
  );
}

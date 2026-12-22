import type { ColumnProfile, HygieneResult } from '../../types/hygiene';

interface ProfileTabProps {
  result: HygieneResult;
}

function ProfileTable({ title, tone, rows }: { title: string; tone: string; rows: ColumnProfile[] }) {
  return (
    <div className="glass-panel rounded-xl p-4 space-y-3">
      <div className={`text-xs font-semibold ${tone}`}>{title}</div>
      <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
              <th className="py-2 px-2.5 font-medium">Column</th>
              <th className="py-2 px-2.5 font-medium">Type</th>
              <th className="py-2 px-2.5 font-medium text-right">Non-Null</th>
              <th className="py-2 px-2.5 font-medium text-right">Missing</th>
              <th className="py-2 px-2.5 font-medium text-right">Unique</th>
              <th className="py-2 px-2.5 font-medium text-right">Min</th>
              <th className="py-2 px-2.5 font-medium text-right">Max</th>
              <th className="py-2 px-2.5 font-medium text-right">Mean</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((p) => (
              <tr key={p.column} className="hover:bg-white/[0.025]">
                <td className="py-2 px-2.5 font-mono text-slate-200 whitespace-nowrap">{p.column}</td>
                <td className="py-2 px-2.5 font-mono text-slate-400">{p.dtype}</td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-300">
                  {p.non_null.toLocaleString()}
                </td>
                <td
                  className={`py-2 px-2.5 text-right font-mono tabular-nums ${
                    p.missing > 0 ? 'text-[#fda4af]' : 'text-[#06d6a0]'
                  }`}
                >
                  {p.missing.toLocaleString()} ({p.missing_pct}%)
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-300">
                  {p.unique.toLocaleString()}
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-400">
                  {p.min}
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-400">
                  {p.max}
                </td>
                <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-300">
                  {p.mean}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProfileTab({ result }: ProfileTabProps) {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">Data Profiles</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Side-by-side column completeness, cardinality, and numeric distributions before and after cleaning.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ProfileTable
          title="Before Cleaning"
          tone="text-[#fda4af]"
          rows={result.profile_before}
        />
        <ProfileTable
          title="After Cleaning"
          tone="text-[#06d6a0]"
          rows={result.profile_after}
        />
      </div>
    </div>
  );
}

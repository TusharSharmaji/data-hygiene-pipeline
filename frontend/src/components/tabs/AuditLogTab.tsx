import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, CheckCircle2 } from 'lucide-react';
import type { AuditEntry, HygieneResult } from '../../types/hygiene';

interface AuditLogTabProps {
  result: HygieneResult;
}

export function AuditLogTab({ result }: AuditLogTabProps) {
  const [showFull, setShowFull] = useState(false);

  const aggregated = useMemo(() => {
    const map = new Map<string, AuditEntry>();
    for (const e of result.audit) {
      const key = `${e.step}::${e.rule}::${e.column}`;
      const existing = map.get(key);
      if (existing) {
        existing.rows_affected += e.rows_affected;
      } else {
        map.set(key, { ...e });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.rows_affected - a.rows_affected);
  }, [result.audit]);

  if (result.audit.length === 0) {
    return (
      <div className="glass-panel rounded-xl p-10 text-center space-y-2">
        <CheckCircle2 className="w-8 h-8 text-[#06d6a0] mx-auto" />
        <h3 className="font-display text-base font-bold text-slate-100">
          Clean Baseline — No Audit Changes Logged
        </h3>
        <p className="text-xs text-slate-400">Your dataset required no rule-level interventions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">Audit Log</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Aggregated pipeline operations grouped by stage, rule, and column.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
              <th className="py-2.5 px-4 font-medium">Step</th>
              <th className="py-2.5 px-4 font-medium">Rule</th>
              <th className="py-2.5 px-4 font-medium">Column</th>
              <th className="py-2.5 px-4 font-medium text-right">Rows Affected</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {aggregated.map((entry, idx) => (
              <tr
                key={`${entry.step}-${entry.rule}-${entry.column}-${idx}`}
                className="hover:bg-white/[0.025]"
              >
                <td className="py-2.5 px-4 font-mono text-[#06d6a0]">{entry.step}</td>
                <td className="py-2.5 px-4 font-mono text-slate-200">{entry.rule}</td>
                <td className="py-2.5 px-4 font-mono text-slate-300">{entry.column}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-100">
                  {entry.rows_affected.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
        <button
          type="button"
          onClick={() => setShowFull((v) => !v)}
          aria-expanded={showFull}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
        >
          <span>Full chronological audit entries ({result.audit.length})</span>
          {showFull ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {showFull && (
          <div className="border-t border-white/[0.06] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-slate-500">
                  <th className="py-2 px-4 font-medium">Step</th>
                  <th className="py-2 px-4 font-medium">Column</th>
                  <th className="py-2 px-4 font-medium">Rule</th>
                  <th className="py-2 px-4 font-medium text-right">Rows Affected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {result.audit.map((entry, idx) => (
                  <tr key={`full-${idx}`}>
                    <td className="py-2 px-4 font-mono text-slate-300">{entry.step}</td>
                    <td className="py-2 px-4 font-mono text-slate-400">{entry.column}</td>
                    <td className="py-2 px-4 font-mono text-slate-300">{entry.rule}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-200">
                      {entry.rows_affected.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { HygieneResult } from '../../types/hygiene';
import { HorizontalBarChart } from '../charts/HorizontalBarChart';

interface QuarantinedTabProps {
  result: HygieneResult;
}

export function QuarantinedTab({ result }: QuarantinedTabProps) {
  const [page, setPage] = useState(0);
  const [reasonFilter, setReasonFilter] = useState<string>('All Reasons');

  const reasonCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of result.rejected) {
      for (const part of String(r.reject_reason).split('; ')) {
        if (part) map.set(part, (map.get(part) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value }));
  }, [result.rejected]);

  const filteredRows = useMemo(() => {
    if (reasonFilter === 'All Reasons') return result.rejected;
    return result.rejected.filter((r) => String(r.reject_reason).includes(reasonFilter));
  }, [result.rejected, reasonFilter]);

  if (result.rejected.length === 0) {
    return (
      <div className="glass-panel rounded-xl p-10 text-center space-y-2">
        <CheckCircle2 className="w-8 h-8 text-[#06d6a0] mx-auto" />
        <h3 className="font-display text-base font-bold text-slate-100">
          Zero Rows Quarantined
        </h3>
        <p className="text-xs text-slate-400">
          All rows passed validation, uniqueness, and required-field checks.
        </p>
      </div>
    );
  }

  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-100">Quarantined Rows</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {result.rejected.length.toLocaleString()} rows isolated due to missing required fields, duplicates, or rule violations.
          </p>
        </div>

        <select
          aria-label="Filter quarantined rows by reason"
          value={reasonFilter}
          onChange={(e) => {
            setReasonFilter(e.target.value);
            setPage(0);
          }}
          className="bg-[#0a0e1a] border border-white/[0.12] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
        >
          <option value="All Reasons">All Reasons</option>
          {reasonCounts.map((r) => (
            <option key={r.label} value={r.label}>
              {r.label} ({r.value})
            </option>
          ))}
        </select>
      </div>

      {/* Horizontal Bar Chart of Rejection Reasons */}
      <div className="glass-panel rounded-xl p-5 space-y-3">
        <h4 className="font-display text-sm font-bold text-slate-200">
          Quarantine Breakdown by Reason
        </h4>
        <HorizontalBarChart data={reasonCounts} valueSuffix=" rows" />
      </div>

      {/* Quarantined Rows Table */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
              <th className="py-2.5 px-3 font-mono font-medium">row_id</th>
              <th className="py-2.5 px-3 font-medium">reject_reason</th>
              {result.rawColumns.map((col) => (
                <th key={col} className="py-2.5 px-3 font-medium whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {visibleRows.map((row) => (
              <tr key={row.row_id} className="hover:bg-white/[0.025]">
                <td className="py-2 px-3 font-mono tabular-nums text-slate-300">{row.row_id}</td>
                <td className="py-2 px-3 font-mono text-[#fda4af] whitespace-nowrap">
                  {row.reject_reason}
                </td>
                {result.rawColumns.map((col) => {
                  const val = row[col];
                  return (
                    <td
                      key={`${row.row_id}-${col}`}
                      className="py-2 px-3 font-mono text-slate-300 whitespace-nowrap max-w-[180px] truncate"
                    >
                      {val === null || val === undefined || val === '' ? '<null>' : String(val)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-mono tabular-nums">
          Showing {safePage * pageSize + 1}–
          {Math.min((safePage + 1) * pageSize, filteredRows.length)} of{' '}
          {filteredRows.length.toLocaleString()}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="px-2.5 py-1 rounded-md border border-white/[0.08] hover:border-white/[0.2] disabled:opacity-40 cursor-pointer"
          >
            Prev
          </button>
          <span className="font-mono tabular-nums">
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="px-2.5 py-1 rounded-md border border-white/[0.08] hover:border-white/[0.2] disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

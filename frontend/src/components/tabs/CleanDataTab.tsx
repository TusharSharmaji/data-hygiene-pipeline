import { useMemo, useState } from 'react';
import type { HygieneResult, WorkLogEntry } from '../../types/hygiene';

interface CleanDataTabProps {
  result: HygieneResult;
}

type CellKind = 'imputed' | 'outlier' | 'format';

function getCellKind(action: string): CellKind {
  const low = action.toLowerCase();
  if (low.includes('impute') || low.includes('value added')) return 'imputed';
  if (low.includes('outlier')) return 'outlier';
  return 'format';
}

export function CleanDataTab({ result }: CleanDataTabProps) {
  const [highlightModified, setHighlightModified] = useState(true);
  const [page, setPage] = useState(0);
  const [inspectedEntry, setInspectedEntry] = useState<WorkLogEntry | null>(null);

  const cellWorkMap = useMemo(() => {
    const map = new Map<string, WorkLogEntry>();
    for (const w of result.work_log) {
      map.set(`${w.row_id}::${w.column}`, w);
    }
    return map;
  }, [result.work_log]);

  const pageSize = 14;
  const maxRows = Math.min(result.clean.length, 1000);
  const totalPages = Math.max(1, Math.ceil(maxRows / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * pageSize;
  const visibleRows = result.clean.slice(start, start + pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-100">Clean Output Dataset</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {result.clean.length.toLocaleString()} validated rows ·{' '}
            {result.cleanColumns.length} columns (including imputation audit flags)
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={highlightModified}
            onChange={(e) => setHighlightModified(e.target.checked)}
            className="rounded accent-[#06d6a0] cursor-pointer"
          />
          <span>Highlight modified cells</span>
        </label>
      </div>

      {highlightModified && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 glass-panel rounded-xl px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#06d6a0]/35 border border-[#06d6a0]/60" />
              <span>Imputed / Added Value</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#fb8500]/35 border border-[#fb8500]/60" />
              <span>Outlier Capped</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#4361ee]/35 border border-[#4361ee]/60" />
              <span>Formatted / Standardized</span>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            Click any highlighted cell to inspect its transformation
          </span>
        </div>
      )}

      {inspectedEntry && (
        <div className="rounded-xl border border-[#06d6a0]/35 bg-[#06d6a0]/[0.07] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#06d6a0]">
              Row #{inspectedEntry.row_id} · {inspectedEntry.column} · {inspectedEntry.action}
            </div>
            <div className="text-slate-300 font-mono">
              {inspectedEntry.before_value} &rarr; {inspectedEntry.after_value}{' '}
              <span className="font-sans text-slate-400">({inspectedEntry.reason})</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInspectedEntry(null)}
            className="text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
              <th className="py-2.5 px-3 font-mono font-medium">row_id</th>
              {result.cleanColumns.map((col) => (
                <th key={col} className="py-2.5 px-3 font-medium whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {visibleRows.map((row, idx) => {
              const rid = result.clean_row_ids[start + idx];
              return (
                <tr key={rid} className="hover:bg-white/[0.025]">
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-400">{rid}</td>
                  {result.cleanColumns.map((col) => {
                    const val = row[col];
                    const workEntry = highlightModified
                      ? cellWorkMap.get(`${rid}::${col}`)
                      : undefined;
                    const kind = workEntry ? getCellKind(workEntry.action) : null;

                    let cellClass = 'text-slate-200';
                    if (kind === 'imputed') {
                      cellClass =
                        'bg-[#06d6a0]/20 text-white font-semibold cursor-pointer hover:bg-[#06d6a0]/30';
                    } else if (kind === 'outlier') {
                      cellClass =
                        'bg-[#fb8500]/20 text-white font-semibold cursor-pointer hover:bg-[#fb8500]/30';
                    } else if (kind === 'format') {
                      cellClass =
                        'bg-[#4361ee]/20 text-white cursor-pointer hover:bg-[#4361ee]/30';
                    }

                    return (
                      <td
                        key={`${rid}-${col}`}
                        onClick={() => {
                          if (workEntry) setInspectedEntry(workEntry);
                        }}
                        title={
                          workEntry
                            ? `${workEntry.action}: ${workEntry.before_value} → ${workEntry.after_value}`
                            : val === null || val === undefined
                              ? '<null>'
                              : String(val)
                        }
                        className={`py-2 px-3 font-mono whitespace-nowrap max-w-[190px] truncate transition-colors ${cellClass}`}
                      >
                        {val === null || val === undefined ? '—' : String(val)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-mono tabular-nums">
          Showing rows {start + 1}–{Math.min(start + pageSize, maxRows)} of {maxRows.toLocaleString()}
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

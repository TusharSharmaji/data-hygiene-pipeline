import { useState } from 'react';
import { ChevronDown, ChevronRight, Table2 } from 'lucide-react';
import type { DataRow } from '../types/hygiene';
import { DEFAULT_NULL_TOKENS } from '../engine/autoconfig';

interface RawPreviewCardProps {
  rows: DataRow[];
  columns: string[];
  datasetName: string;
}

const NULL_SET = new Set(DEFAULT_NULL_TOKENS);

function isRawMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  return NULL_SET.has(String(val).trim().toLowerCase());
}

export function RawPreviewCard({ rows, columns, datasetName }: RawPreviewCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 8;
  const previewRows = rows.slice(0, 100);
  const totalPages = Math.max(1, Math.ceil(previewRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = previewRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <section id="preview-section" className="glass-surface rounded-2xl overflow-hidden">
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
          aria-expanded={expanded}
        >
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
          <Table2 className="w-4 h-4 text-[#06d6a0]" />
          <h2 className="font-display text-base font-bold text-slate-100">Raw Data Preview</h2>
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="font-mono text-slate-300">{datasetName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Showing {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, previewRows.length)} of{' '}
            {rows.length.toLocaleString()} rows
          </span>
        </div>
      </div>

      {expanded && (
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.025]">
                  <th className="py-2.5 px-3 font-mono text-slate-500 font-medium w-12">#</th>
                  {columns.map((col) => (
                    <th
                      key={col}
                      className="py-2.5 px-3 font-medium text-slate-300 whitespace-nowrap"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {visibleRows.map((row, rIdx) => {
                  const rowNum = safePage * pageSize + rIdx + 1;
                  return (
                    <tr key={rowNum} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{rowNum}</td>
                      {columns.map((col) => {
                        const val = row[col];
                        const missing = isRawMissing(val);
                        return (
                          <td
                            key={col}
                            className={`py-2 px-3 font-mono whitespace-nowrap max-w-[200px] truncate ${
                              missing ? 'text-[#f72585]/80 italic bg-[#f72585]/[0.05]' : 'text-slate-200'
                            }`}
                            title={val === null || val === undefined ? '' : String(val)}
                          >
                            {missing ? (val === '' || val === null || val === undefined ? '<empty>' : String(val)) : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-white/[0.07] flex items-center justify-between text-xs text-slate-400">
            <span>Null tokens &amp; empty cells highlighted for inspection</span>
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
      )}
    </section>
  );
}

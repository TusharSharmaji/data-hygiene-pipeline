import { useMemo, useState } from 'react';
import { Search, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { HygieneResult, WorkLogEntry } from '../../types/hygiene';

interface WorkShowcaseTabProps {
  result: HygieneResult;
}

function classifyAction(action: string): 'imputed' | 'duplicate' | 'outlier' | 'format' {
  const low = action.toLowerCase();
  if (low.includes('impute') || low.includes('value added')) return 'imputed';
  if (low.includes('duplicate')) return 'duplicate';
  if (low.includes('outlier')) return 'outlier';
  return 'format';
}

export function WorkShowcaseTab({ result }: WorkShowcaseTabProps) {
  const workLog = result.work_log;

  const [selectedAction, setSelectedAction] = useState<string>('All Actions');
  const [selectedColumn, setSelectedColumn] = useState<string>('All Columns');
  const [selectedStage, setSelectedStage] = useState<string>('All Stages');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(0);

  const uniqueRowIds = useMemo(() => {
    const ids = new Set<number>();
    for (const w of workLog) ids.add(w.row_id);
    return Array.from(ids).sort((a, b) => a - b);
  }, [workLog]);

  const defaultInspectRowId = useMemo(() => {
    const cleanSet = new Set(result.clean_row_ids);
    return uniqueRowIds.find((id) => cleanSet.has(id)) ?? uniqueRowIds[0] ?? 1;
  }, [uniqueRowIds, result.clean_row_ids]);

  const [selectedRowId, setSelectedRowId] = useState<number>(defaultInspectRowId);

  const activeRowId = uniqueRowIds.includes(selectedRowId)
    ? selectedRowId
    : uniqueRowIds[0] ?? 1;

  const breakdown = useMemo(() => {
    let imputed = 0;
    let duplicates = 0;
    let outliers = 0;
    let formatted = 0;
    for (const w of workLog) {
      const cat = classifyAction(w.action);
      if (cat === 'imputed') imputed++;
      else if (cat === 'duplicate') duplicates++;
      else if (cat === 'outlier') outliers++;
      else formatted++;
    }
    return { imputed, duplicates, outliers, formatted };
  }, [workLog]);

  const actionOptions = useMemo(
    () => ['All Actions', ...Array.from(new Set(workLog.map((w) => w.action))).sort()],
    [workLog],
  );
  const columnOptions = useMemo(
    () => [
      'All Columns',
      ...Array.from(new Set(workLog.map((w) => w.column).filter((c) => c !== '*'))).sort(),
    ],
    [workLog],
  );
  const stageOptions = useMemo(
    () => ['All Stages', ...Array.from(new Set(workLog.map((w) => w.stage)))],
    [workLog],
  );

  const filteredLog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workLog.filter((w) => {
      if (selectedAction !== 'All Actions' && w.action !== selectedAction) return false;
      if (selectedColumn !== 'All Columns' && w.column !== selectedColumn) return false;
      if (selectedStage !== 'All Stages' && w.stage !== selectedStage) return false;
      if (q) {
        const hay = `${w.row_id} ${w.reason} ${w.before_value} ${w.after_value} ${w.function_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workLog, selectedAction, selectedColumn, selectedStage, searchQuery]);

  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredLog.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = filteredLog.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const filteredUniqueRowCount = useMemo(() => {
    const s = new Set<number>();
    for (const w of filteredLog) s.add(w.row_id);
    return s.size;
  }, [filteredLog]);

  const rowActions: WorkLogEntry[] = useMemo(
    () => workLog.filter((w) => w.row_id === activeRowId),
    [workLog, activeRowId],
  );

  const rawRow = result.raw[activeRowId - 1] ?? null;
  const cleanIdx = result.clean_row_ids.indexOf(activeRowId);
  const cleanRow = cleanIdx >= 0 ? result.clean[cleanIdx] : null;
  const modifiedColsForRow = useMemo(
    () => new Set(rowActions.map((a) => a.column)),
    [rowActions],
  );

  if (workLog.length === 0) {
    return (
      <div className="glass-panel rounded-xl p-10 text-center space-y-2">
        <CheckCircle2 className="w-8 h-8 text-[#06d6a0] mx-auto" />
        <h3 className="font-display text-base font-bold text-slate-100">
          Zero Modifications Required
        </h3>
        <p className="text-xs text-slate-400">
          Every row in this dataset already conformed to the configured schema and quality bounds.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">
          Row-Level Work Showcase &amp; Operational Rationale
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Inspect every cell transformation, imputed value, duplicate removal, and outlier cap with full lineage.
        </p>
      </div>

      {/* Action Breakdown Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="glass-panel rounded-xl p-4 border-t-2 border-t-[#06d6a0]">
          <div className="text-xs text-slate-400">Values Added / Imputed</div>
          <div className="font-display text-2xl font-bold tabular-nums text-[#06d6a0] mt-1">
            {breakdown.imputed.toLocaleString()}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-4 border-t-2 border-t-[#f72585]">
          <div className="text-xs text-slate-400">Duplicates Removed</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-100 mt-1">
            {breakdown.duplicates.toLocaleString()}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-4 border-t-2 border-t-[#fb8500]">
          <div className="text-xs text-slate-400">Outliers Handled</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-100 mt-1">
            {breakdown.outliers.toLocaleString()}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-4 border-t-2 border-t-[#4361ee]">
          <div className="text-xs text-slate-400">Formats Standardized</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-100 mt-1">
            {breakdown.formatted.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filter & Explore Toolbar */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-display text-sm font-bold text-slate-100">
            Filter &amp; Explore Work Log
          </h4>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {filteredLog.length.toLocaleString()} actions across{' '}
            {filteredUniqueRowCount.toLocaleString()} unique rows
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by Action Type"
            value={selectedAction}
            onChange={(e) => {
              setSelectedAction(e.target.value);
              setPage(0);
            }}
            className="bg-[#0a0e1a] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
          >
            {actionOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Column"
            value={selectedColumn}
            onChange={(e) => {
              setSelectedColumn(e.target.value);
              setPage(0);
            }}
            className="bg-[#0a0e1a] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
          >
            {columnOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Stage"
            value={selectedStage}
            onChange={(e) => {
              setSelectedStage(e.target.value);
              setPage(0);
            }}
            className="bg-[#0a0e1a] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
          >
            {stageOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search reasons or values"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search reason, value, or row..."
              className="w-full bg-[#0a0e1a] border border-white/[0.1] rounded-lg pl-8 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-[#06d6a0]"
            />
          </div>
        </div>

        {/* Work Log Table */}
        <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
                <th className="py-2.5 px-3 font-medium">Row</th>
                <th className="py-2.5 px-3 font-medium">Stage</th>
                <th className="py-2.5 px-3 font-medium">Action</th>
                <th className="py-2.5 px-3 font-medium">Column</th>
                <th className="py-2.5 px-3 font-medium">Before</th>
                <th className="py-2.5 px-3 font-medium">After</th>
                <th className="py-2.5 px-3 font-medium">Operational Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {visibleRows.map((entry, idx) => {
                const isSelected = entry.row_id === activeRowId;
                return (
                  <tr
                    key={`${entry.row_id}-${entry.column}-${entry.function_name}-${idx}`}
                    onClick={() => setSelectedRowId(entry.row_id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#06d6a0]/[0.08]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#06d6a0] whitespace-nowrap">
                      #{entry.row_id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {entry.stage}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-200 whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {entry.column}
                    </td>
                    <td
                      className="py-2.5 px-3 font-mono text-[#fda4af] max-w-[140px] truncate"
                      title={entry.before_value}
                    >
                      {entry.before_value}
                    </td>
                    <td
                      className="py-2.5 px-3 font-mono text-[#6ee7b7] max-w-[140px] truncate"
                      title={entry.after_value}
                    >
                      {entry.after_value}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 min-w-[240px]">{entry.reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Click any row above to load it in the Single Row Deep-Dive Inspector</span>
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

      {/* Single Row Deep-Dive Inspector */}
      <div
        data-testid="single-row-inspector"
        className="glass-surface rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h4 className="font-display text-base font-bold text-slate-100">
              Single Row Deep-Dive Inspector
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Row #{activeRowId} · {rowActions.length} transformation{rowActions.length === 1 ? '' : 's'} logged ·{' '}
              {cleanRow ? 'Survived to clean output' : 'Removed / Quarantined'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="row-inspector-select" className="text-xs text-slate-400">
              Inspect Row:
            </label>
            <select
              id="row-inspector-select"
              value={activeRowId}
              onChange={(e) => setSelectedRowId(Number(e.target.value))}
              className="bg-[#0a0e1a] border border-white/[0.14] rounded-lg px-3 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:border-[#06d6a0]"
            >
              {uniqueRowIds.slice(0, 500).map((rid) => (
                <option key={rid} value={rid}>
                  Row #{rid}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Side-by-side Original vs Clean Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#0a0e1a]/60 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-300">Original Input Row</div>
            {rawRow ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {result.rawColumns.map((col) => {
                  const modified = modifiedColsForRow.has(col);
                  const val = rawRow[col];
                  return (
                    <div key={`raw-${col}`} className="flex flex-col py-1 border-b border-white/[0.04]">
                      <span className="font-mono text-[11px] text-slate-500">{col}</span>
                      <span
                        className={`font-mono truncate ${
                          modified ? 'text-[#fda4af]' : 'text-slate-300'
                        }`}
                        title={val === null || val === undefined ? '<null>' : String(val)}
                      >
                        {val === null || val === undefined || val === '' ? '<null>' : String(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Original row unavailable.</p>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0a0e1a]/60 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#06d6a0]">Clean Output Row</div>
            {cleanRow ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {result.rawColumns.map((col) => {
                  const modified = modifiedColsForRow.has(col);
                  const val = cleanRow[col];
                  return (
                    <div key={`clean-${col}`} className="flex flex-col py-1 border-b border-white/[0.04]">
                      <span className="font-mono text-[11px] text-slate-500">{col}</span>
                      <span
                        className={`font-mono truncate ${
                          modified ? 'text-[#6ee7b7] font-semibold' : 'text-slate-200'
                        }`}
                        title={val === null || val === undefined ? '<null>' : String(val)}
                      >
                        {val === null || val === undefined || val === '' ? '<null>' : String(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg bg-[#fb8500]/10 border border-[#fb8500]/25 p-3 text-xs text-amber-200">
                This row was quarantined or removed as a duplicate/outlier during pipeline execution.
              </div>
            )}
          </div>
        </div>

        {/* Step-by-Step Operational Timeline */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-300">
            Action Timeline &amp; Operational Reasons
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rowActions.map((act, idx) => (
              <div
                key={`${act.function_name}-${act.column}-${idx}`}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#06d6a0]">
                    Step {idx + 1}: {act.action}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {act.stage} · {act.function_name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="text-slate-400">{act.column}:</span>
                  <span className="text-[#fda4af]">{act.before_value}</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="text-[#6ee7b7] font-semibold">{act.after_value}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{act.reason}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Download, Eye, Code2, Copy, Check, X } from 'lucide-react';
import type { HygieneResult } from '../../types/hygiene';
import { toCsv } from '../../engine/csv';
import { buildHtmlReport } from '../../engine/report';
import {
  REDESIGNED_CONFIG_TOML,
  REDESIGNED_REPORT_PY,
  REDESIGNED_STREAMLIT_PY,
} from '../../engine/streamlitExport';

interface DownloadTabProps {
  result: HygieneResult;
  datasetName: string;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function DownloadTab({ result, datasetName }: DownloadTabProps) {
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [activeSourceFile, setActiveSourceFile] = useState<'streamlit' | 'report' | 'toml'>(
    'streamlit',
  );
  const [copied, setCopied] = useState(false);

  const stem = datasetName || 'dataset';

  const handleDownloadCleanCsv = () => {
    triggerDownload(toCsv(result.clean, result.cleanColumns), `${stem}_clean.csv`, 'text/csv;charset=utf-8');
  };

  const handleDownloadWorkLogCsv = () => {
    const cols = [
      'row_id',
      'stage',
      'function_name',
      'action',
      'column',
      'before_value',
      'after_value',
      'reason',
    ];
    triggerDownload(
      toCsv(result.work_log as unknown as Record<string, string | number>[], cols),
      `${stem}_work_log.csv`,
      'text/csv;charset=utf-8',
    );
  };

  const handleDownloadQuarantinedCsv = () => {
    const cols = ['row_id', 'reject_reason', ...result.rawColumns];
    triggerDownload(
      toCsv(result.rejected, cols),
      `${stem}_rejected.csv`,
      'text/csv;charset=utf-8',
    );
  };

  const handleDownloadAuditCsv = () => {
    const cols = ['step', 'column', 'rule', 'rows_affected'];
    triggerDownload(
      toCsv(result.audit as unknown as Record<string, string | number>[], cols),
      `${stem}_audit.csv`,
      'text/csv;charset=utf-8',
    );
  };

  const handleDownloadHtmlReport = () => {
    const html = buildHtmlReport(result, stem);
    triggerDownload(html, `${stem}_report.html`, 'text/html;charset=utf-8');
  };

  const handlePreviewHtmlReport = () => {
    setPreviewHtml(buildHtmlReport(result, stem));
  };

  const sourceCode =
    activeSourceFile === 'streamlit'
      ? REDESIGNED_STREAMLIT_PY
      : activeSourceFile === 'report'
        ? REDESIGNED_REPORT_PY
        : REDESIGNED_CONFIG_TOML;

  const sourceFileName =
    activeSourceFile === 'streamlit'
      ? 'streamlit_app.py'
      : activeSourceFile === 'report'
        ? 'report.py'
        : 'config.toml';

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(sourceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const exports = [
    {
      title: 'Clean Dataset CSV',
      desc: `${result.clean.length.toLocaleString()} validated rows with _was_imputed audit flags.`,
      actionLabel: 'Download Clean CSV',
      onClick: handleDownloadCleanCsv,
    },
    {
      title: 'Row Work Log CSV',
      desc: `${result.work_log.length.toLocaleString()} granular cell transformations & rationales.`,
      actionLabel: 'Download Work Log',
      onClick: handleDownloadWorkLogCsv,
    },
    {
      title: 'Quarantined Rows CSV',
      desc: `${result.rejected.length.toLocaleString()} isolated records with rejection reasons.`,
      actionLabel: 'Download Quarantined',
      onClick: handleDownloadQuarantinedCsv,
    },
    {
      title: 'Audit Summary CSV',
      desc: `${result.audit.length.toLocaleString()} stage-by-stage rule impact records.`,
      actionLabel: 'Download Audit CSV',
      onClick: handleDownloadAuditCsv,
    },
  ];

  return (
    <div id="export-section" className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-100">
          Download Results &amp; Reports
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Export production-ready datasets, row-level lineage logs, and standalone HTML quality reports.
        </p>
      </div>

      {/* Dataset Exports Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {exports.map((ex) => (
          <div key={ex.title} className="glass-panel rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h4 className="font-display text-sm font-bold text-slate-100">{ex.title}</h4>
              <p className="text-xs text-slate-400 leading-relaxed">{ex.desc}</p>
            </div>
            <button
              type="button"
              onClick={ex.onClick}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-100 bg-white/[0.06] hover:bg-[#06d6a0]/15 border border-white/[0.1] hover:border-[#06d6a0]/40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#06d6a0]" />
              <span>{ex.actionLabel}</span>
            </button>
          </div>
        ))}
      </div>

      {/* Interactive HTML Report Card */}
      <div className="glass-surface rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h4 className="font-display text-base font-bold text-slate-100">
            Standalone HTML Quality Report
          </h4>
          <p className="text-xs text-slate-400">
            Self-contained dark-theme executive report with quality dimensions, row showcase, imputation benchmark, and column profiles.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handlePreviewHtmlReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Report</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-[#06131a] bg-[#06d6a0] hover:bg-[#10e8af] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download HTML</span>
          </button>
        </div>
      </div>

      {/* Redesigned Streamlit & Python Source Export */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-[#06d6a0]" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-100">
                Redesigned Streamlit Source Files
              </h4>
              <p className="text-xs text-slate-400">
                Updated Python frontend, HTML report generator, and theme configuration matching this redesign.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySource}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#06d6a0]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerDownload(sourceCode, sourceFileName, 'text/plain;charset=utf-8')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#06d6a0]" />
              <span>Download {sourceFileName}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.07] w-fit">
          {(
            [
              ['streamlit', 'streamlit_app.py'],
              ['report', 'report.py'],
              ['toml', '.streamlit/config.toml'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveSourceFile(key)}
              className={`px-3 py-1.5 rounded-md font-mono text-xs transition-colors whitespace-nowrap cursor-pointer ${
                activeSourceFile === key
                  ? 'bg-[#06d6a0]/15 text-[#06d6a0] border border-[#06d6a0]/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <pre className="rounded-xl bg-[#070b15] border border-white/[0.08] p-4 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-80 leading-relaxed">
          {sourceCode}
        </pre>
      </div>

      {/* Live HTML Report Preview Modal */}
      {previewHtml && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="HTML Report Preview"
        >
          <div className="w-full max-w-6xl h-[85vh] rounded-2xl bg-[#0a0e1a] border border-white/[0.12] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-100">
                HTML Quality Report Preview — {stem}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadHtmlReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#06131a] bg-[#06d6a0] hover:bg-[#10e8af] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewHtml(null)}
                  aria-label="Close report preview"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title="HTML Quality Report"
              srcDoc={previewHtml}
              className="w-full flex-1 bg-[#0a0e1a] border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}

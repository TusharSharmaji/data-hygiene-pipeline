import { useRef } from 'react';
import { Upload, Database, Sliders, X, FileSpreadsheet } from 'lucide-react';
import type { ConfigMode, DatasetSource } from '../types/hygiene';

interface SidebarControlsProps {
  source: DatasetSource;
  onSourceChange: (s: DatasetSource) => void;
  sampleRows: number;
  onSampleRowsChange: (n: number) => void;
  uploadedFileName: string | null;
  onFileUpload: (file: File) => void;
  uploadError: string | null;
  datasetName: string;
  rowCount: number;
  columnCount: number;
  configMode: ConfigMode;
  onConfigModeChange: (m: ConfigMode) => void;
  useImpute: boolean;
  onUseImputeChange: (v: boolean) => void;
  imputeCategorical: boolean;
  onImputeCategoricalChange: (v: boolean) => void;
  maxSeconds: number;
  onMaxSecondsChange: (v: number) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarControls({
  source,
  onSourceChange,
  sampleRows,
  onSampleRowsChange,
  uploadedFileName,
  onFileUpload,
  uploadError,
  datasetName,
  rowCount,
  columnCount,
  configMode,
  onConfigModeChange,
  useImpute,
  onUseImputeChange,
  imputeCategorical,
  onImputeCategoricalChange,
  maxSeconds,
  onMaxSecondsChange,
  mobileOpen,
  onCloseMobile,
}: SidebarControlsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const content = (
    <div className="flex flex-col h-full justify-between p-5 space-y-6">
      <div className="space-y-6">
        <div className="flex items-center justify-between lg:hidden">
          <span className="font-display font-bold text-sm text-slate-100">Configuration</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close configuration sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Data Source Section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Database className="w-3.5 h-3.5 text-[#06d6a0]" />
            <span>Data Source</span>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => onSourceChange('sample')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                source === 'sample'
                  ? 'bg-[#06d6a0]/15 text-[#06d6a0] border border-[#06d6a0]/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Sample Data
            </button>
            <button
              type="button"
              onClick={() => onSourceChange('upload')}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                source === 'upload'
                  ? 'bg-[#06d6a0]/15 text-[#06d6a0] border border-[#06d6a0]/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Upload File
            </button>
          </div>

          {source === 'sample' ? (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="sample-rows-slider" className="text-slate-400">
                  Sample rows
                </label>
                <span className="font-mono tabular-nums text-slate-200">
                  {sampleRows.toLocaleString()}
                </span>
              </div>
              <input
                id="sample-rows-slider"
                type="range"
                min={500}
                max={10000}
                step={500}
                value={sampleRows}
                onChange={(e) => onSampleRowsChange(Number(e.target.value))}
                className="w-full accent-[#06d6a0] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-500">
                <span>500</span>
                <span>10,000</span>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json"
                className="sr-only"
                aria-label="Upload CSV, TSV, or JSON file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onFileUpload(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-white/[0.15] hover:border-[#06d6a0]/50 bg-white/[0.02] hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5 text-[#06d6a0]" />
                <span className="text-xs font-medium text-slate-200">
                  {uploadedFileName ? 'Replace dataset file' : 'Choose CSV, TSV, or JSON'}
                </span>
                <span className="text-[11px] text-slate-500">
                  {uploadedFileName ?? 'Client-side private parsing'}
                </span>
              </button>
              {uploadError && (
                <p className="text-xs text-[#f72585] bg-[#f72585]/10 border border-[#f72585]/25 rounded-lg p-2.5">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {rowCount > 0 && (
            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate font-mono text-slate-300">{datasetName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {rowCount.toLocaleString()} × {columnCount}
              </span>
            </div>
          )}
        </section>

        <div className="border-t border-white/[0.07]" />

        {/* Rules & Imputation Configuration */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Sliders className="w-3.5 h-3.5 text-[#06d6a0]" />
            <span>Configuration</span>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-slate-400 block">Rule Mode</span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.07]">
              <button
                type="button"
                onClick={() => onConfigModeChange(source === 'upload' ? 'auto' : 'sample')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  configMode !== 'yaml'
                    ? 'bg-[#06d6a0]/15 text-[#06d6a0] border border-[#06d6a0]/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {source === 'upload' ? 'Auto-detect' : 'Sample rules'}
              </button>
              <button
                type="button"
                onClick={() => onConfigModeChange('yaml')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  configMode === 'yaml'
                    ? 'bg-[#06d6a0]/15 text-[#06d6a0] border border-[#06d6a0]/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                Custom YAML
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useImpute}
                onChange={(e) => onUseImputeChange(e.target.checked)}
                className="mt-0.5 rounded accent-[#06d6a0] cursor-pointer"
              />
              <span className="text-xs text-slate-300 leading-relaxed">
                Learned imputation (auto-select best model)
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={imputeCategorical}
                onChange={(e) => onImputeCategoricalChange(e.target.checked)}
                className="mt-0.5 rounded accent-[#06d6a0] cursor-pointer"
              />
              <span className="text-xs text-slate-300 leading-relaxed">
                Impute missing categoricals (mode)
              </span>
            </label>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="impute-timeout-slider" className="text-slate-400">
                Imputation time limit
              </label>
              <span className="font-mono tabular-nums text-slate-200">{maxSeconds}s</span>
            </div>
            <input
              id="impute-timeout-slider"
              type="range"
              min={20}
              max={300}
              step={10}
              value={maxSeconds}
              onChange={(e) => onMaxSecondsChange(Number(e.target.value))}
              className="w-full accent-[#06d6a0] cursor-pointer"
            />
          </div>
        </section>
      </div>

      <div className="pt-4 border-t border-white/[0.07] text-[11px] text-slate-500">
        Data Hygiene Studio · 9-Stage Pipeline
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[272px] shrink-0 border-r border-white/[0.08] bg-[#0d1321]/75 backdrop-blur-xl">
        <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">{content}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[#0d1321] border-r border-white/[0.1] overflow-y-auto">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, AlertCircle, Play } from 'lucide-react';
import type {
  ColumnType,
  ConfigMode,
  DataRow,
  DatasetSource,
  HygieneResult,
  MissingStrategy,
  PipelineStage,
  RulesConfig,
  StudioTab,
} from './types/hygiene';
import { generateSampleDataset } from './engine/synth';
import { parseDelimitedText, parseJsonDataset } from './engine/csv';
import { explainUntouched, getSampleRulesConfig, inferConfig } from './engine/autoconfig';
import { dumpRulesYaml, parseRulesYaml } from './engine/yaml';
import { runPipeline } from './engine/pipeline';
import { HeaderBar } from './components/HeaderBar';
import { SidebarControls } from './components/SidebarControls';
import { HeroPipelineBanner } from './components/HeroPipelineBanner';
import { RawPreviewCard } from './components/RawPreviewCard';
import { RulesConfigurator } from './components/RulesConfigurator';
import { MetricStrip } from './components/MetricStrip';
import { StudioTabs } from './components/StudioTabs';

const ALL_STAGES: PipelineStage[] = [
  'Ingest',
  'Standardize',
  'Normalize',
  'Validate',
  'Quarantine',
  'Deduplicate',
  'Outliers',
  'Impute',
  'Score',
];

export default function App() {
  const [source, setSource] = useState<DatasetSource>('sample');
  const [sampleRowsCount, setSampleRowsCount] = useState<number>(3000);
  const [uploadedDataset, setUploadedDataset] = useState<{
    name: string;
    columns: string[];
    rows: DataRow[];
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [configMode, setConfigMode] = useState<ConfigMode>('sample');
  const [useImpute, setUseImpute] = useState<boolean>(true);
  const [imputeCategorical, setImputeCategorical] = useState<boolean>(false);
  const [maxSeconds, setMaxSeconds] = useState<number>(120);

  const [columnOverrides, setColumnOverrides] = useState<
    Record<
      string,
      {
        type?: ColumnType;
        missing?: MissingStrategy;
        required?: boolean;
        min?: string;
        max?: string;
      }
    >
  >({});

  const [customYamlText, setCustomYamlText] = useState<string>('');
  const [yamlError, setYamlError] = useState<string | null>(null);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completedStages, setCompletedStages] = useState<PipelineStage[]>([]);
  const [activeStage, setActiveStage] = useState<PipelineStage | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [result, setResult] = useState<HygieneResult | null>(null);
  const [resultName, setResultName] = useState<string>('customers_messy');
  const [activeTab, setActiveTab] = useState<StudioTab>('quality');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const dropFileInputRef = useRef<HTMLInputElement>(null);

  // Sample dataset memoized cleanly
  const sampleDataset = useMemo(
    () => generateSampleDataset(sampleRowsCount),
    [sampleRowsCount],
  );

  const activeData = useMemo(() => {
    if (source === 'sample') {
      return {
        name: 'customers_messy',
        columns: sampleDataset.columns,
        rows: sampleDataset.rows,
      };
    }
    return uploadedDataset;
  }, [source, sampleDataset, uploadedDataset]);

  // Base rules config derived from source & toggles
  const baseConfig: RulesConfig = useMemo(() => {
    if (!activeData) {
      return getSampleRulesConfig(useImpute, imputeCategorical);
    }
    const cfg =
      source === 'upload'
        ? inferConfig(activeData.rows, activeData.columns, useImpute, imputeCategorical)
        : getSampleRulesConfig(useImpute, imputeCategorical);

    if (useImpute && cfg.imputation) {
      cfg.imputation.max_seconds = maxSeconds;
    }
    return cfg;
  }, [activeData, source, useImpute, imputeCategorical, maxSeconds]);

  // Apply interactive table edits over baseConfig
  const effectiveConfig: RulesConfig = useMemo(() => {
    const cloned: RulesConfig = JSON.parse(JSON.stringify(baseConfig));
    for (const [col, patch] of Object.entries(columnOverrides)) {
      if (!cloned.columns[col]) continue;
      if (patch.type !== undefined) cloned.columns[col].type = patch.type;
      if (patch.required !== undefined) cloned.columns[col].required = patch.required;
      if (patch.missing !== undefined) {
        if (patch.missing === 'keep') delete cloned.columns[col].missing;
        else cloned.columns[col].missing = patch.missing;
      }
      if (patch.min !== undefined) {
        const trimmed = patch.min.trim();
        if (trimmed === '') delete cloned.columns[col].min;
        else {
          const num = Number(trimmed);
          cloned.columns[col].min = Number.isFinite(num) ? num : trimmed;
        }
      }
      if (patch.max !== undefined) {
        const trimmed = patch.max.trim();
        if (trimmed === '') delete cloned.columns[col].max;
        else {
          const num = Number(trimmed);
          cloned.columns[col].max = Number.isFinite(num) ? num : trimmed;
        }
      }
    }
    if (Object.values(cloned.columns).some((s) => s.missing === 'auto')) {
      cloned.imputation = {
        mode: 'auto',
        max_seconds: maxSeconds,
        impute_categorical: imputeCategorical,
      };
    }
    return cloned;
  }, [baseConfig, columnOverrides, maxSeconds, imputeCategorical]);

  // Sync YAML editor seed when switching to YAML mode or changing dataset
  useEffect(() => {
    if (configMode !== 'yaml') {
      setCustomYamlText(dumpRulesYaml(effectiveConfig));
      setYamlError(null);
    }
  }, [configMode, effectiveConfig]);

  const parsedYamlConfig = useMemo(() => {
    if (configMode !== 'yaml') return effectiveConfig;
    try {
      const parsed = parseRulesYaml(customYamlText);
      return parsed;
    } catch {
      return null;
    }
  }, [configMode, customYamlText, effectiveConfig]);

  const handleYamlChange = (text: string) => {
    setCustomYamlText(text);
    try {
      parseRulesYaml(text);
      setYamlError(null);
    } catch (err) {
      setYamlError(err instanceof Error ? err.message : 'Invalid YAML syntax');
    }
  };

  const untouchedNotes = useMemo(() => {
    if (!activeData) return {};
    return explainUntouched(
      activeData.rows,
      activeData.columns,
      parsedYamlConfig ?? effectiveConfig,
    );
  }, [activeData, parsedYamlConfig, effectiveConfig]);

  const handleSourceChange = (nextSource: DatasetSource) => {
    setSource(nextSource);
    setColumnOverrides({});
    setPipelineError(null);
    if (configMode !== 'yaml') {
      setConfigMode(nextSource === 'upload' ? 'auto' : 'sample');
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const parsed = lower.endsWith('.json')
        ? parseJsonDataset(text)
        : parseDelimitedText(text, lower.endsWith('.tsv') ? '\t' : undefined);

      if (parsed.columns.length === 0 || parsed.rows.length === 0) {
        setUploadError('The uploaded file contains no recognizable columns or rows.');
        return;
      }

      const stem = file.name.replace(/\.[^.]+$/, '');
      setUploadedDataset({
        name: stem,
        columns: parsed.columns,
        rows: parsed.rows,
      });
      setColumnOverrides({});
      setResult(null);
      setCompletedStages([]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse dataset file.');
    }
  };

  const handleRunPipeline = () => {
    if (!activeData || isRunning) return;
    if (configMode === 'yaml' && (!parsedYamlConfig || yamlError)) {
      setPipelineError('Fix the YAML syntax error before running the pipeline.');
      return;
    }

    const runCfg = parsedYamlConfig ?? effectiveConfig;
    setPipelineError(null);
    setIsRunning(true);
    setCompletedStages([]);
    setActiveStage('Ingest');
    setStatusMessage('Initializing 9-stage hygiene pipeline...');

    // Brief staged progression so the user sees the pipeline execute smoothly
    let stepIdx = 0;
    const stepTimer = window.setInterval(() => {
      if (stepIdx < ALL_STAGES.length - 1) {
        setCompletedStages((prev) => [...prev, ALL_STAGES[stepIdx]]);
        stepIdx++;
        setActiveStage(ALL_STAGES[stepIdx]);
      }
    }, 35);

    window.setTimeout(() => {
      try {
        const res = runPipeline(
          activeData.rows,
          activeData.columns,
          runCfg,
          (_stage, msg) => {
            setStatusMessage(msg);
          },
        );
        window.clearInterval(stepTimer);
        setCompletedStages(ALL_STAGES);
        setActiveStage(null);
        setResult(res);
        setResultName(activeData.name);
        setStatusMessage(
          `Completed · ${res.summary.rows_clean.toLocaleString()} clean rows · ${res.summary.total_actions.toLocaleString()} actions logged`,
        );
        setIsRunning(false);
      } catch (err) {
        window.clearInterval(stepTimer);
        setIsRunning(false);
        setActiveStage(null);
        setPipelineError(err instanceof Error ? err.message : 'Pipeline execution failed.');
      }
    }, 340);
  };

  // Support ?autostart=1 for automated quick verification
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && !result && !isRunning && activeData) {
        handleRunPipeline();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleJumpSection = (id: string) => {
    if (id === 'export-section' && result) {
      setActiveTab('download');
      window.setTimeout(() => {
        document.getElementById('export-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#0a0e1a] text-[#f1f5f9]">
      <HeaderBar
        hasResult={Boolean(result)}
        isRunning={isRunning}
        onRunPipeline={handleRunPipeline}
        onJumpSection={handleJumpSection}
        onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
      />

      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        <SidebarControls
          source={source}
          onSourceChange={handleSourceChange}
          sampleRows={sampleRowsCount}
          onSampleRowsChange={(n) => {
            setSampleRowsCount(n);
            setResult(null);
            setCompletedStages([]);
          }}
          uploadedFileName={uploadedDataset ? `${uploadedDataset.name} (${uploadedDataset.rows.length} rows)` : null}
          onFileUpload={handleFileUpload}
          uploadError={uploadError}
          datasetName={activeData?.name ?? 'No dataset'}
          rowCount={activeData?.rows.length ?? 0}
          columnCount={activeData?.columns.length ?? 0}
          configMode={configMode}
          onConfigModeChange={setConfigMode}
          useImpute={useImpute}
          onUseImputeChange={setUseImpute}
          imputeCategorical={imputeCategorical}
          onImputeCategoricalChange={setImputeCategorical}
          maxSeconds={maxSeconds}
          onMaxSecondsChange={setMaxSeconds}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          <HeroPipelineBanner
            completedStages={completedStages}
            activeStage={activeStage}
          />

          {!activeData ? (
            <section className="glass-surface rounded-2xl p-12 text-center space-y-4">
              <input
                ref={dropFileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json"
                className="sr-only"
                aria-label="Upload CSV, TSV, or JSON dataset"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
              <div className="w-12 h-12 rounded-2xl bg-[#06d6a0]/10 border border-[#06d6a0]/30 flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6 text-[#06d6a0]" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display text-xl font-bold text-slate-100">
                  Upload a Dataset or Switch to Sample Data
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Drop a CSV, TSV, or JSON file to auto-detect column types, validation rules, and imputation candidates in your browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => dropFileInputRef.current?.click()}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-[#06131a] bg-[#06d6a0] hover:bg-[#10e8af] transition-colors cursor-pointer"
                >
                  Choose Dataset File
                </button>
                <button
                  type="button"
                  onClick={() => handleSourceChange('sample')}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] transition-colors cursor-pointer"
                >
                  Load Sample Messy Dataset
                </button>
              </div>
            </section>
          ) : (
            <>
              <RawPreviewCard
                rows={activeData.rows}
                columns={activeData.columns}
                datasetName={activeData.name}
              />

              <RulesConfigurator
                configMode={configMode}
                config={effectiveConfig}
                onUpdateColumnRule={(col, patch) =>
                  setColumnOverrides((prev) => ({
                    ...prev,
                    [col]: { ...prev[col], ...patch },
                  }))
                }
                yamlText={customYamlText}
                onYamlTextChange={handleYamlChange}
                yamlError={yamlError}
                untouchedNotes={untouchedNotes}
              />

              {/* Primary Pipeline Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 glass-panel rounded-xl px-5 py-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-100">
                    {result ? 'Pipeline Execution Complete' : 'Ready to Clean & Audit Dataset'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {statusMessage ??
                      `${activeData.rows.length.toLocaleString()} rows × ${activeData.columns.length} columns queued`}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRunPipeline}
                  disabled={isRunning}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-[#06131a] bg-[#06d6a0] hover:bg-[#10e8af] disabled:opacity-60 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isRunning ? 'Running Pipeline...' : result ? 'Re-Run Pipeline' : 'Run Pipeline'}</span>
                </button>
              </div>

              {pipelineError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f72585]/35 bg-[#f72585]/10 px-4 py-3 text-xs text-[#fda4af] flex items-center gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pipelineError}</span>
                </div>
              )}

              {result && (
                <div className="space-y-6">
                  <MetricStrip summary={result.summary} />
                  <StudioTabs
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    result={result}
                    datasetName={resultName}
                    untouchedNotes={untouchedNotes}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

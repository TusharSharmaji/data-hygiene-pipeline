import { useState } from 'react';
import { ChevronDown, ChevronRight, Code2, Lock, Settings2 } from 'lucide-react';
import type {
  ColumnType,
  ConfigMode,
  MissingStrategy,
  RulesConfig,
} from '../types/hygiene';
import { dumpRulesYaml } from '../engine/yaml';

interface RulesConfiguratorProps {
  configMode: ConfigMode;
  config: RulesConfig;
  onUpdateColumnRule: (
    col: string,
    patch: {
      type?: ColumnType;
      missing?: MissingStrategy;
      required?: boolean;
      min?: string;
      max?: string;
    },
  ) => void;
  yamlText: string;
  onYamlTextChange: (text: string) => void;
  yamlError: string | null;
  untouchedNotes: Record<string, string>;
}

const TYPE_OPTIONS: ColumnType[] = ['string', 'category', 'int', 'float', 'date', 'bool'];
const MISSING_OPTIONS: MissingStrategy[] = ['keep', 'auto', 'drop', 'mean', 'median', 'mode', 'constant'];

export function RulesConfigurator({
  configMode,
  config,
  onUpdateColumnRule,
  yamlText,
  onYamlTextChange,
  yamlError,
  untouchedNotes,
}: RulesConfiguratorProps) {
  const [showUntouched, setShowUntouched] = useState(false);
  const [showYamlPreview, setShowYamlPreview] = useState(false);

  const untouchedEntries = Object.entries(untouchedNotes);
  const columnEntries = Object.entries(config.columns ?? {});

  return (
    <section id="rules-section" className="glass-surface rounded-2xl overflow-hidden">
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <Settings2 className="w-4 h-4 text-[#06d6a0]" />
          <h2 className="font-display text-base font-bold text-slate-100">
            Rules Configuration
          </h2>
        </div>
        <div className="text-xs text-slate-400">
          {configMode === 'yaml'
            ? 'Custom YAML editor'
            : `${columnEntries.length} column rules · Edit types, missing strategies & bounds`}
        </div>
      </div>

      {configMode !== 'yaml' ? (
        <div className="p-5 space-y-4">
          <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.025] text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Column</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">Missing Strategy</th>
                  <th className="py-2.5 px-3 font-medium text-center">Required</th>
                  <th className="py-2.5 px-3 font-medium">Min</th>
                  <th className="py-2.5 px-3 font-medium">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {columnEntries.map(([col, spec]) => (
                  <tr key={col} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-2 px-3 font-mono text-slate-200 whitespace-nowrap">{col}</td>
                    <td className="py-2 px-3">
                      <select
                        aria-label={`Type for ${col}`}
                        value={spec.type}
                        onChange={(e) =>
                          onUpdateColumnRule(col, { type: e.target.value as ColumnType })
                        }
                        className="bg-[#0a0e1a] border border-white/[0.12] rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
                      >
                        {TYPE_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <select
                        aria-label={`Missing strategy for ${col}`}
                        value={spec.missing ?? 'keep'}
                        onChange={(e) =>
                          onUpdateColumnRule(col, { missing: e.target.value as MissingStrategy })
                        }
                        className="bg-[#0a0e1a] border border-white/[0.12] rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-[#06d6a0]"
                      >
                        {MISSING_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Required for ${col}`}
                        checked={Boolean(spec.required)}
                        onChange={(e) =>
                          onUpdateColumnRule(col, { required: e.target.checked })
                        }
                        className="rounded accent-[#06d6a0] cursor-pointer"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`Minimum value for ${col}`}
                        value={spec.min === undefined ? '' : String(spec.min)}
                        placeholder="—"
                        onChange={(e) => onUpdateColumnRule(col, { min: e.target.value })}
                        className="w-20 bg-[#0a0e1a] border border-white/[0.12] rounded-md px-2 py-1 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#06d6a0]"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`Maximum value for ${col}`}
                        value={spec.max === undefined ? '' : String(spec.max)}
                        placeholder="—"
                        onChange={(e) => onUpdateColumnRule(col, { max: e.target.value })}
                        className="w-20 bg-[#0a0e1a] border border-white/[0.12] rounded-md px-2 py-1 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#06d6a0]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Expandable Disclosures */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {untouchedEntries.length > 0 && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setShowUntouched((v) => !v)}
                  aria-expanded={showUntouched}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Columns untouched by imputation ({untouchedEntries.length})</span>
                  </span>
                  {showUntouched ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                {showUntouched && (
                  <div className="px-4 pb-3 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs text-slate-400">
                    {untouchedEntries.map(([col, msg]) => (
                      <div key={col}>
                        <span className="font-mono text-slate-200">{col}</span>: {msg}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
              <button
                type="button"
                onClick={() => setShowYamlPreview((v) => !v)}
                aria-expanded={showYamlPreview}
                className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Code2 className="w-3.5 h-3.5 text-[#06d6a0]" />
                  <span>Generated Rules YAML</span>
                </span>
                {showYamlPreview ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                )}
              </button>
              {showYamlPreview && (
                <pre className="px-4 pb-4 pt-2 border-t border-white/[0.06] text-[11px] font-mono text-slate-300 overflow-x-auto max-h-64">
                  {dumpRulesYaml(config)}
                </pre>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-5 space-y-3">
          <label htmlFor="custom-yaml-editor" className="block text-xs font-mono text-slate-400">
            rules.yaml
          </label>
          <textarea
            id="custom-yaml-editor"
            value={yamlText}
            onChange={(e) => onYamlTextChange(e.target.value)}
            rows={16}
            spellCheck={false}
            className="w-full rounded-xl bg-[#070b15] border border-white/[0.12] focus:border-[#06d6a0] focus:outline-none p-4 font-mono text-xs text-slate-200 leading-relaxed"
          />
          {yamlError && (
            <div
              role="alert"
              className="rounded-lg bg-[#f72585]/10 border border-[#f72585]/30 px-4 py-2.5 text-xs text-[#fda4af]"
            >
              Invalid YAML: {yamlError}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

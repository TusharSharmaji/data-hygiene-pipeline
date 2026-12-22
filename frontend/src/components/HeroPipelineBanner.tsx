import { Check } from 'lucide-react';
import type { PipelineStage } from '../types/hygiene';

const STAGES: PipelineStage[] = [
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

interface HeroPipelineBannerProps {
  completedStages: PipelineStage[];
  activeStage: PipelineStage | null;
}

export function HeroPipelineBanner({
  completedStages,
  activeStage,
}: HeroPipelineBannerProps) {
  const completedSet = new Set(completedStages);

  return (
    <section className="relative overflow-hidden rounded-2xl glass-surface p-6 sm:p-8">
      {/* Subtle ambient glow without heavy rainbow gradients */}
      <div
        className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, #06d6a0 0%, transparent 70%)' }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 left-12 w-72 h-72 rounded-full opacity-15 blur-3xl"
        style={{ background: 'radial-gradient(circle, #4361ee 0%, transparent 70%)' }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="text-xs font-medium text-[#06d6a0]">
            Automated Data Profiling · Lineage Tracking · Learned Imputation
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-100 text-balance">
            Profile, Clean, Validate, and Audit Tabular Datasets
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed">
            Inspect every transformation down to individual cells, benchmark numeric imputation models on held-out known values, and export clean CSVs and interactive reports.
          </p>
        </div>

        {/* Geometric Data Crystal SVG */}
        <svg
          width="116"
          height="116"
          viewBox="0 0 120 120"
          className="hidden md:block shrink-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="crystalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06d6a0" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#4361ee" stopOpacity="0.7" />
            </linearGradient>
          </defs>
          <circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="url(#crystalGrad)"
            strokeWidth="1"
            strokeDasharray="4 6"
            opacity="0.45"
          />
          <polygon
            points="60,18 96,39 96,81 60,102 24,81 24,39"
            fill="rgba(6,214,160,0.06)"
            stroke="url(#crystalGrad)"
            strokeWidth="1.5"
          />
          <polygon
            points="60,32 84,46 84,74 60,88 36,74 36,46"
            fill="rgba(67,97,238,0.12)"
            stroke="#06d6a0"
            strokeWidth="1"
            opacity="0.85"
          />
          <circle cx="60" cy="60" r="10" fill="#06d6a0" opacity="0.75" />
        </svg>
      </div>

      {/* 9-Stage Pipeline Rail */}
      <div className="relative z-10 mt-6 pt-5 border-t border-white/[0.07]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-slate-400">Pipeline Stages</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {completedStages.length}/{STAGES.length} completed
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {STAGES.map((stage, idx) => {
            const isDone = completedSet.has(stage);
            const isCurrent = activeStage === stage;
            return (
              <div
                key={stage}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'bg-[#4361ee]/20 border-[#4361ee]/50 text-slate-100'
                    : isDone
                      ? 'bg-[#06d6a0]/10 border-[#06d6a0]/35 text-[#06d6a0]'
                      : 'bg-white/[0.025] border-white/[0.07] text-slate-400'
                }`}
              >
                {isDone ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="font-mono text-[11px] opacity-70">{idx + 1}.</span>
                )}
                <span>{stage}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

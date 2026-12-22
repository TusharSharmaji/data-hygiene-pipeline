import { Play, Menu } from 'lucide-react';

interface HeaderBarProps {
  hasResult: boolean;
  isRunning: boolean;
  onRunPipeline: () => void;
  onJumpSection: (id: string) => void;
  onToggleMobileSidebar: () => void;
}

export function HeaderBar({
  hasResult,
  isRunning,
  onRunPipeline,
  onJumpSection,
  onToggleMobileSidebar,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0a0e1a]/85 backdrop-blur-xl">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 md:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            aria-label="Toggle configuration sidebar"
            className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#top"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Data Hygiene Studio
          </a>
        </div>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => onJumpSection('preview-section')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Raw Data
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('rules-section')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Rules
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('results-section')}
            disabled={!hasResult}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              hasResult ? 'hover:text-slate-100 cursor-pointer' : 'opacity-40 cursor-not-allowed'
            }`}
          >
            Results
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('export-section')}
            disabled={!hasResult}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              hasResult ? 'hover:text-slate-100 cursor-pointer' : 'opacity-40 cursor-not-allowed'
            }`}
          >
            Export
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRunPipeline}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-[#06131a] bg-[#06d6a0] hover:bg-[#10e8af] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            <span>{isRunning ? 'Running...' : 'Run Pipeline'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

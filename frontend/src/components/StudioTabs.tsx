import type { HygieneResult, StudioTab } from '../types/hygiene';
import { QualityTab } from './tabs/QualityTab';
import { WorkShowcaseTab } from './tabs/WorkShowcaseTab';
import { CleanDataTab } from './tabs/CleanDataTab';
import { AuditLogTab } from './tabs/AuditLogTab';
import { QuarantinedTab } from './tabs/QuarantinedTab';
import { ProfileTab } from './tabs/ProfileTab';
import { ImputationTab } from './tabs/ImputationTab';
import { DownloadTab } from './tabs/DownloadTab';

interface StudioTabsProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  result: HygieneResult;
  datasetName: string;
  untouchedNotes: Record<string, string>;
}

const TAB_ITEMS: { id: StudioTab; label: string; badge?: (r: HygieneResult) => string | null }[] = [
  { id: 'quality', label: 'Quality' },
  {
    id: 'showcase',
    label: 'Row Work Showcase',
    badge: (r) => r.work_log.length.toLocaleString(),
  },
  {
    id: 'clean',
    label: 'Clean Data',
    badge: (r) => r.clean.length.toLocaleString(),
  },
  { id: 'audit', label: 'Audit Log' },
  {
    id: 'quarantined',
    label: 'Quarantined',
    badge: (r) => (r.rejected.length > 0 ? r.rejected.length.toLocaleString() : null),
  },
  { id: 'profile', label: 'Profile' },
  { id: 'imputation', label: 'Imputation' },
  { id: 'download', label: 'Download' },
];

export function StudioTabs({
  activeTab,
  onTabChange,
  result,
  datasetName,
  untouchedNotes,
}: StudioTabsProps) {
  return (
    <section id="results-section" className="glass-surface rounded-2xl overflow-hidden">
      {/* Tab Header Strip */}
      <div
        role="tablist"
        aria-label="Pipeline analysis views"
        className="flex items-center gap-1 overflow-x-auto px-4 pt-3 border-b border-white/[0.08] bg-white/[0.015]"
      >
        {TAB_ITEMS.map((tab) => {
          const isActive = activeTab === tab.id;
          const countStr = tab.badge?.(result);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`relative px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-t-lg flex items-center gap-2 ${
                isActive
                  ? 'text-[#06d6a0] bg-white/[0.04]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
              }`}
            >
              <span>{tab.label}</span>
              {countStr && (
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isActive ? 'text-[#06d6a0]' : 'text-slate-500'
                  }`}
                >
                  {countStr}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#06d6a0] rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content Panel */}
      <div role="tabpanel" className="p-5 sm:p-6">
        {activeTab === 'quality' && <QualityTab result={result} />}
        {activeTab === 'showcase' && <WorkShowcaseTab result={result} />}
        {activeTab === 'clean' && <CleanDataTab result={result} />}
        {activeTab === 'audit' && <AuditLogTab result={result} />}
        {activeTab === 'quarantined' && <QuarantinedTab result={result} />}
        {activeTab === 'profile' && <ProfileTab result={result} />}
        {activeTab === 'imputation' && (
          <ImputationTab result={result} untouchedNotes={untouchedNotes} />
        )}
        {activeTab === 'download' && (
          <DownloadTab result={result} datasetName={datasetName} />
        )}
      </div>
    </section>
  );
}

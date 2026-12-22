export interface BarDatum {
  label: string;
  value: number;
  highlight?: boolean;
  formattedValue?: string;
}

interface HorizontalBarChartProps {
  data: BarDatum[];
  valueSuffix?: string;
  emptyText?: string;
}

export function HorizontalBarChart({
  data,
  valueSuffix = '',
  emptyText = 'No chart data available.',
}: HorizontalBarChartProps) {
  if (data.length === 0) {
    return <p className="text-sm text-slate-400 py-4">{emptyText}</p>;
  }

  const maxVal = Math.max(...data.map((d) => d.value), 0.0001);

  return (
    <div className="space-y-3">
      {data.map((item) => {
        const pct = Math.max(4, (item.value / maxVal) * 100);
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-3">
              <span
                className={`font-mono truncate ${
                  item.highlight ? 'text-[#06d6a0] font-semibold' : 'text-slate-300'
                }`}
                title={item.label}
              >
                {item.label}
                {item.highlight ? ' (Selected)' : ''}
              </span>
              <span className="font-mono tabular-nums text-slate-200 shrink-0">
                {item.formattedValue ?? `${item.value.toLocaleString()}${valueSuffix}`}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/[0.05] overflow-hidden border border-white/[0.06]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  background: item.highlight
                    ? 'linear-gradient(90deg, #06d6a0 0%, #38bdf8 100%)'
                    : 'linear-gradient(90deg, #4361ee 0%, #6366f1 100%)',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

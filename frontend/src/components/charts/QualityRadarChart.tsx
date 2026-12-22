import { useState } from 'react';
import type { QualityDimensions } from '../../types/hygiene';

interface QualityRadarChartProps {
  before: QualityDimensions;
  after: QualityDimensions;
}

const AXES: { key: keyof QualityDimensions; label: string }[] = [
  { key: 'completeness', label: 'Completeness' },
  { key: 'validity', label: 'Validity' },
  { key: 'uniqueness', label: 'Uniqueness' },
  { key: 'overall', label: 'Overall' },
];

export function QualityRadarChart({ before, after }: QualityRadarChartProps) {
  const [hoveredAxis, setHoveredAxis] = useState<keyof QualityDimensions | null>(null);

  const size = 380;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 92;
  const rings = [0.25, 0.5, 0.75, 1.0];

  const getPoint = (axisIdx: number, value: number) => {
    const angle = (Math.PI * 2 * axisIdx) / AXES.length - Math.PI / 2;
    const r = Math.max(0.04, Math.min(1, value)) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getLabelPoint = (axisIdx: number) => {
    const angle = (Math.PI * 2 * axisIdx) / AXES.length - Math.PI / 2;
    const r = radius + 34;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const buildPolygon = (dims: QualityDimensions) =>
    AXES.map((ax, i) => {
      const p = getPoint(i, dims[ax.key]);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const beforePts = buildPolygon(before);
  const afterPts = buildPolygon(after);

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[360px] h-auto select-none"
        role="img"
        aria-label="Radar chart comparing data quality dimensions before and after cleaning"
      >
        {/* Concentric grid rings */}
        {rings.map((ring) => {
          const pts = AXES.map((_, i) => {
            const p = getPoint(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={1}
            />
          );
        })}

        {/* Ring percentage labels placed along 45-degree diagonal to avoid axis label overlap */}
        {rings.map((ring) => {
          const diagR = ring * radius * 0.72;
          return (
            <text
              key={`lbl-${ring}`}
              x={cx + diagR * Math.cos(-Math.PI / 4) + 2}
              y={cy + diagR * Math.sin(-Math.PI / 4) - 2}
              fill="#64748b"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {Math.round(ring * 100)}
            </text>
          );
        })}

        {/* Axis spokes & labels */}
        {AXES.map((ax, i) => {
          const end = getPoint(i, 1);
          const lblPos = getLabelPoint(i);
          const isHovered = hoveredAxis === ax.key;
          return (
            <g key={ax.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke={isHovered ? 'rgba(6,214,160,0.45)' : 'rgba(255,255,255,0.09)'}
                strokeWidth={isHovered ? 1.5 : 1}
              />
              <text
                x={lblPos.x}
                y={lblPos.y + 4}
                textAnchor="middle"
                fill={isHovered ? '#f1f5f9' : '#94a3b8'}
                fontSize="12"
                fontWeight={isHovered ? '700' : '500'}
                fontFamily="DM Sans, sans-serif"
              >
                {ax.label}
              </text>
            </g>
          );
        })}

        {/* Before polygon */}
        <polygon
          points={beforePts}
          fill="rgba(247, 37, 133, 0.14)"
          stroke="#f72585"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* After polygon */}
        <polygon
          points={afterPts}
          fill="rgba(6, 214, 160, 0.18)"
          stroke="#06d6a0"
          strokeWidth={2.25}
          strokeLinejoin="round"
        />

        {/* Interactive vertices */}
        {AXES.map((ax, i) => {
          const pBefore = getPoint(i, before[ax.key]);
          const pAfter = getPoint(i, after[ax.key]);
          return (
            <g
              key={`pts-${ax.key}`}
              onMouseEnter={() => setHoveredAxis(ax.key)}
              onMouseLeave={() => setHoveredAxis(null)}
              className="cursor-pointer"
            >
              <circle cx={pBefore.x} cy={pBefore.y} r={4} fill="#f72585" stroke="#0a0e1a" strokeWidth={1.5} />
              <circle cx={pAfter.x} cy={pAfter.y} r={4.5} fill="#06d6a0" stroke="#0a0e1a" strokeWidth={1.5} />
            </g>
          );
        })}
      </svg>

      {/* Legend & hover readout */}
      <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400 mt-1">
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#f72585]" />
          <span>Before Cleaning</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#06d6a0]" />
          <span>After Cleaning</span>
        </span>
        {hoveredAxis && (
          <span className="font-mono text-slate-200 tabular-nums">
            {AXES.find((a) => a.key === hoveredAxis)?.label}: {(before[hoveredAxis] * 100).toFixed(1)}% &rarr;{' '}
            <span className="text-[#06d6a0]">{(after[hoveredAxis] * 100).toFixed(1)}%</span>
          </span>
        )}
      </div>
    </div>
  );
}

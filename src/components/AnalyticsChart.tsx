import React, { useState } from 'react';

interface DataPoint {
  label: string;
  automatedRuns: number;
  hoursSaved: number;
  slaCompliance: number;
}

interface AnalyticsChartProps {
  workflowsCount: number;
  totalTimeSavedMinutes: number;
  completedTasksCount: number;
  totalCommsCount: number;
}

export const AnalyticsChart: React.FC<AnalyticsChartProps> = ({
  workflowsCount,
  totalTimeSavedMinutes,
  completedTasksCount,
  totalCommsCount,
}) => {
  const [range, setRange] = useState<'7d' | '14d' | '30d'>('7d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const scaleFactor = Math.max(1, workflowsCount / 3);
  const baseHours = Math.max(2, Math.round(totalTimeSavedMinutes / 60));

  const seriesMap: Record<'7d' | '14d' | '30d', DataPoint[]> = {
    '7d': [
      { label: 'Mon', automatedRuns: Math.round(14 * scaleFactor), hoursSaved: Math.round(baseHours * 0.65), slaCompliance: 96 },
      { label: 'Tue', automatedRuns: Math.round(19 * scaleFactor), hoursSaved: Math.round(baseHours * 0.78), slaCompliance: 97 },
      { label: 'Wed', automatedRuns: Math.round(23 * scaleFactor), hoursSaved: Math.round(baseHours * 0.92), slaCompliance: 98 },
      { label: 'Thu', automatedRuns: Math.round(18 * scaleFactor), hoursSaved: Math.round(baseHours * 0.85), slaCompliance: 95 },
      { label: 'Fri', automatedRuns: Math.round(27 * scaleFactor), hoursSaved: Math.round(baseHours * 1.12), slaCompliance: 99 },
      { label: 'Sat', automatedRuns: Math.round(12 * scaleFactor), hoursSaved: Math.round(baseHours * 0.55), slaCompliance: 99 },
      { label: 'Sun', automatedRuns: Math.round(16 * scaleFactor) + completedTasksCount, hoursSaved: baseHours + Math.round(totalCommsCount * 0.4), slaCompliance: 98 },
    ],
    '14d': [
      { label: 'D1', automatedRuns: Math.round(12 * scaleFactor), hoursSaved: 4, slaCompliance: 94 },
      { label: 'D3', automatedRuns: Math.round(16 * scaleFactor), hoursSaved: 6, slaCompliance: 95 },
      { label: 'D5', automatedRuns: Math.round(21 * scaleFactor), hoursSaved: 8, slaCompliance: 97 },
      { label: 'D7', automatedRuns: Math.round(20 * scaleFactor), hoursSaved: 7, slaCompliance: 96 },
      { label: 'D9', automatedRuns: Math.round(24 * scaleFactor), hoursSaved: 10, slaCompliance: 98 },
      { label: 'D11', automatedRuns: Math.round(26 * scaleFactor), hoursSaved: 11, slaCompliance: 98 },
      { label: 'D14', automatedRuns: Math.round(29 * scaleFactor) + completedTasksCount, hoursSaved: baseHours + 3, slaCompliance: 99 },
    ],
    '30d': [
      { label: 'W1', automatedRuns: Math.round(58 * scaleFactor), hoursSaved: 22, slaCompliance: 93 },
      { label: 'W2', automatedRuns: Math.round(74 * scaleFactor), hoursSaved: 29, slaCompliance: 95 },
      { label: 'W3', automatedRuns: Math.round(89 * scaleFactor), hoursSaved: 36, slaCompliance: 97 },
      { label: 'W4', automatedRuns: Math.round(104 * scaleFactor) + completedTasksCount * 2, hoursSaved: baseHours * 2 + 18, slaCompliance: 98 },
    ],
  };

  const data = seriesMap[range];
  const width = 680;
  const height = 220;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxRuns = Math.max(...data.map((d) => d.automatedRuns), 10);
  const maxHours = Math.max(...data.map((d) => d.hoursSaved), 5);

  const getX = (i: number) =>
    data.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (data.length - 1)) * plotW;
  const getYRuns = (v: number) => padTop + plotH - (v / maxRuns) * plotH;
  const getYHours = (v: number) => padTop + plotH - (v / maxHours) * plotH;

  const runsPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getYRuns(d.automatedRuns).toFixed(1)}`)
    .join(' ');

  const areaPath = `${runsPath} L ${getX(data.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const hoursPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getYHours(d.hoursSaved).toFixed(1)}`)
    .join(' ');

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Real-Time Workflow Throughput & Effort Saved
          </h2>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            <span>{activePoint.label}</span>
            <span aria-hidden="true">·</span>
            <span className="text-blue-600 dark:text-blue-400 font-medium">
              {activePoint.automatedRuns} automated runs
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              {activePoint.hoursSaved}h saved
            </span>
            <span aria-hidden="true">·</span>
            <span>{activePoint.slaCompliance}% SLA met</span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['7d', '14d', '30d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRange(r);
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                range === r
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {r === '7d' ? '7 Days' : r === '14d' ? '14 Days' : '30 Days'}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 select-none"
          role="img"
          aria-label="Workflow automation throughput and hours saved chart"
        >
          <defs>
            <linearGradient id="meridianArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + plotH * (1 - t);
            const val = Math.round(maxRuns * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#meridianArea)" />
          <path
            d={runsPath}
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={hoursPath}
            fill="none"
            stroke="#16A34A"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {data.map((d, i) => {
            const cx = getX(i);
            const cy = getYRuns(d.automatedRuns);
            const isActive = hoveredIdx === i;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - plotW / (data.length * 2)}
                  y={padTop}
                  width={plotW / data.length}
                  height={plotH}
                  fill="transparent"
                />
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + plotH}
                    className="stroke-slate-300 dark:stroke-slate-700"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5 : 3.5}
                  className="fill-blue-600 stroke-white dark:stroke-slate-900"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center gap-6 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-2">
          <span className="w-3 h-0.5 bg-blue-600 inline-block" />
          Automated Workflow Runs
        </span>
        <span className="flex items-center gap-2">
          <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block" />
          Manual Hours Saved
        </span>
      </div>
    </section>
  );
};

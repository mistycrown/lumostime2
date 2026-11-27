/**
 * @file GoalQuotaCurve.tsx
 * @input Dated stages, allocated quota labels, and weight update callbacks
 * @output Pointer- and keyboard-editable relative allocation curve
 */
import React, { useId } from 'react';
import { RotateCcw } from 'lucide-react';
import type { GoalMetricCheckpoint } from '../types';
import { GOAL_QUOTA_WEIGHT } from '../utils/goalValidation';

interface Props {
  checkpoints: GoalMetricCheckpoint[];
  formatQuota: (value: number) => string;
  onChange: (id: string, weight: number) => void;
  onReset: () => void;
}

const { min, max, baseline, step } = GOAL_QUOTA_WEIGHT;
const padding = 22;
const plotHeight = 120;
const pointY = (weight: number) => padding + (max - weight) / (max - min) * (plotHeight - 2 * padding);
const clampWeight = (weight: number) => Math.min(max, Math.max(min, weight));

export function GoalQuotaCurve({ checkpoints, formatQuota, onChange, onReset }: Props) {
  const headingId = useId();
  const stages = [...checkpoints].sort((left, right) => left.startDate.localeCompare(right.startDate));
  const points = stages.map((stage, index) => (index * 100 + 50) + ',' + pointY(clampWeight(stage.quotaWeight ?? baseline))).join(' ');
  const baselineY = pointY(baseline);

  return <section aria-labelledby={headingId} className="mt-3 min-w-0 border-y border-stone-200 pb-3">
    <div className="flex items-center justify-between gap-3">
      <h5 id={headingId} className="text-sm font-semibold text-stone-800">配额曲线</h5>
      <button type="button" onClick={onReset} disabled={stages.every((stage) => (stage.quotaWeight ?? baseline) === baseline)}
        className="flex min-h-11 items-center gap-1.5 rounded-sm text-xs text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500 disabled:opacity-50">
        <RotateCcw size={13} aria-hidden="true" />恢复默认
      </button>
    </div>
    <div className="overflow-x-auto">
      <div className="relative grid border-b border-stone-200" style={{ gridTemplateColumns: 'repeat(' + stages.length + ', minmax(0, 1fr))', minWidth: stages.length * 76 }}>
        <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 w-full" style={{ height: plotHeight }}
          viewBox={'0 0 ' + stages.length * 100 + ' ' + plotHeight} preserveAspectRatio="none" fill="none">
          <line x1="0" x2={stages.length * 100} y1={baselineY} y2={baselineY} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" className="stroke-stone-300 dark:stroke-stone-600" />
          <polyline points={points} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-stone-600 dark:stroke-stone-300" />
        </svg>
        {stages.map((stage, index) => {
          const weight = clampWeight(stage.quotaWeight ?? baseline);
          const quota = formatQuota(stage.targetValue);
          return <div key={stage.id} className="min-w-0 pb-2 text-center">
            <div className="relative" style={{ height: plotHeight }}>
              <div role="slider" tabIndex={0} aria-label={(stage.title.trim() || '阶段 ' + (index + 1)) + '配额比例'}
                aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={weight} aria-valuetext={weight + '%，配额 ' + quota}
                className="absolute left-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize touch-none select-none place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"
                style={{ top: pointY(weight) }}
                onPointerDown={(event) => {
                  if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  const plot = event.currentTarget.parentElement;
                  if (!plot) return;
                  const y = event.clientY - plot.getBoundingClientRect().top;
                  const next = max - (y - padding) / (plotHeight - 2 * padding) * (max - min);
                  onChange(stage.id, clampWeight(Math.round(next / step) * step));
                }}
                onKeyDown={(event) => {
                  const key = event.key;
                  const next = key === 'Home' ? min : key === 'End' ? max
                    : key === 'ArrowUp' || key === 'ArrowRight' ? weight + step
                      : key === 'ArrowDown' || key === 'ArrowLeft' ? weight - step : undefined;
                  if (next === undefined) return;
                  event.preventDefault();
                  onChange(stage.id, clampWeight(next));
                }}>
                <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-stone-600 bg-white dark:border-stone-300 dark:bg-stone-800" />
              </div>
            </div>
            <p className="break-words px-1 text-xs text-stone-600">{stage.title.trim() || '阶段 ' + (index + 1)}</p>
            <p className="break-words px-1 text-sm font-medium tabular-nums text-stone-800">{quota}</p>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

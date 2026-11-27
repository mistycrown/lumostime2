/**
 * @file GoalHabitPhaseChart.tsx
 * @input A habit goal and evaluated phase counts
 * @output A full-width adherence chart with tap-to-inspect phases
 * @updated 2026-11-27: Marks the target with a short tick on each phase bar.
 * @updated 2026-11-27: Marks the selected phase by bolding its date.
 * @updated 2026-11-27: Shows the quota curve's target for each phase.
 */
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HabitRateGoalItem } from '../types';
import type { GoalItemEvaluation } from '../utils/goalEvaluation';

const pageSize = 8;
const percent = (rate: number) => Number((rate * 100).toFixed(1)) + '%';
const navClass = 'grid h-11 w-11 place-items-center rounded text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500 disabled:opacity-40';

export const GoalHabitPhaseChart: React.FC<{ item: HabitRateGoalItem; result: GoalItemEvaluation; color: string }> = ({ item, result, color }) => {
  const habit = result.details.habit;
  const phases = habit?.phases || [];
  const [selectedId, setSelectedId] = useState<string>();
  const selection = phases.findIndex((phase) => phase.id === selectedId);
  const current = phases.findIndex((phase) => phase.status === 'current');
  const lastEnded = phases.reduce((latest, phase, position) => phase.status === 'ended' ? position : latest, -1);
  const index = selection >= 0 ? selection : current >= 0 ? current : Math.max(0, lastEnded);
  const pageStart = Math.floor(index / pageSize) * pageSize;
  const page = phases.slice(pageStart, pageStart + pageSize);
  const selected = phases[index];
  const target = percent(item.targetRate);
  const summary = <>累计 {result.details.notStarted || habit?.rate == null ? '—' : percent(habit.rate)}<span className="mx-2" aria-hidden="true">·</span>目标 {target}</>;

  if (!selected) return <p className="mt-3 text-xs tabular-nums text-stone-600">{summary}</p>;

  return <section aria-label="日课分阶段统计" className="mt-5 border-t border-stone-200 pt-3">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 className="text-sm font-semibold text-stone-800">阶段达成率</h3>
      <p className="text-xs tabular-nums text-stone-600">{summary}</p>
    </div>
      <div className="mt-4">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(' + page.length + ', minmax(0, 1fr))' }}>
          {page.map((phase) => <button key={phase.id} type="button" aria-pressed={phase.id === selected.id}
            aria-label={phase.title + '，' + phase.startDate + ' 至 ' + phase.endDate + '，' + (phase.rate === null ? '暂无达成率' : percent(phase.rate))}
            onClick={() => setSelectedId(phase.id)} className="min-w-0 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">
            <span aria-hidden="true" className="relative mx-auto block h-20 w-full max-w-24">
              <span className={'absolute inset-0 overflow-hidden rounded-t-sm ' + (phase.rate === null ? 'border border-dashed border-stone-300' : 'bg-stone-100')}>
                {phase.rate !== null && <span className="absolute inset-x-0 bottom-0 block min-h-0.5" style={{ height: percent(phase.rate), backgroundColor: color }} />}
              </span>
              {phase.targetRate !== null && <span className="absolute left-1/2 h-1 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border border-white/90 bg-stone-500 dark:border-stone-900/80 dark:bg-stone-400" style={{ bottom: phase.targetRate * 100 + '%' }} />}
            </span>
            <span className={'block whitespace-nowrap py-1.5 text-[10px] tabular-nums text-stone-600' + (phase.id === selected.id ? ' font-semibold' : '')}>{Number(phase.startDate.slice(5, 7))}/{Number(phase.startDate.slice(8))}</span>
          </button>)}
        </div>
      </div>
      {phases.length > pageSize && <div className="flex items-center justify-between border-t border-stone-200 text-xs tabular-nums text-stone-600">
        <button type="button" className={navClass} aria-label="上一组阶段" disabled={pageStart === 0} onClick={() => setSelectedId(phases[pageStart - pageSize].id)}><ChevronLeft size={16} /></button>
        <span>{pageStart + 1}–{pageStart + page.length} / {phases.length} 阶段</span>
        <button type="button" className={navClass} aria-label="下一组阶段" disabled={pageStart + pageSize >= phases.length} onClick={() => setSelectedId(phases[pageStart + pageSize].id)}><ChevronRight size={16} /></button>
      </div>}
      <div className="mt-1 border-t border-stone-200 pt-3" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 break-words text-sm font-medium text-stone-800">{selected.title}{selected.status === 'current' && <span className="ml-2 text-xs font-normal text-stone-600">当前</span>}</p>
          <p className="shrink-0 text-sm tabular-nums text-stone-800">{selected.status === 'upcoming' ? '尚未开始' : selected.rate === null ? '暂无计划' : percent(selected.rate)}</p>
        </div>
        <p className="mt-1 text-xs tabular-nums text-stone-600">{selected.startDate} 至 {selected.endDate}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-stone-600"><span>完成 {selected.completed} 次</span><span>计划 {selected.scheduled} 次{selected.status === 'current' && '（截至今日 ' + selected.scheduledToDate + ' 次）'}</span>{selected.targetRate !== null && <span>达标需 {selected.required} 次（目标 {percent(selected.targetRate)}）</span>}</p>
      </div>
  </section>;
};

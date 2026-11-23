/**
 * @file GoalSetupSystemPreview.tsx
 * @updated 2026-11-18: Shows changed goals and explicit deletions, with a full hierarchy toggle.
 * @input Complete goal-series preview with exact change and inheritance markers
 * @output Scannable series/stage hierarchy and metric/filter details
 * @pos Component (Settings Assistant Skills)
 */
import { useState } from 'react';
import type { GoalSetupPreview, GoalSetupPreviewEntity } from '../../types/goalSetup';

const targetLabel = (item: GoalSetupPreviewEntity) => {
  if (item.targetUnit === 'seconds') {
    const hours = item.targetValue / 3600;
    const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
    return `${value} 小时（${item.targetValue} 秒）`;
  }
  return `${item.targetValue} ${item.targetUnit === 'days' ? '天' : '次'}`;
};

function GoalRow({ item, depth = 0 }: { item: GoalSetupPreviewEntity; depth?: number }) {
  return <div className={`border-l border-stone-200 py-2 ${depth ? 'ml-3 pl-3' : 'pl-3'}`} data-goal-id={item.id}>
    <div className="flex min-w-0 items-start gap-2">
      <span className="min-w-0 flex-1 break-words text-sm">{item.title}</span>
      {item.status !== 'active' && <span className="shrink-0 text-[10px] text-stone-500">{{ completed: '已完成', archived: '已归档', failed: '未达成' }[item.status]}</span>}
      {item.change && <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] ${item.change === 'create' ? 'border-emerald-300 text-emerald-700' : 'border-sky-300 text-sky-700'}`}>{item.change === 'create' ? '新增' : '修改'}</span>}
      {item.inherited && <span className="shrink-0 text-[10px] text-stone-500">继承更新</span>}
    </div>
    <div className="mt-1 space-y-0.5 break-words text-xs text-stone-500">
      <div>{item.scopeName} · {item.metricLabel} · {targetLabel(item)}</div>
      <div>{item.startDate} 至 {item.endDate}</div>
      {item.missingSeriesId && <div>原系列未找到：{item.missingSeriesId}</div>}
      {item.previousSeries && <div>原归属：{item.previousSeries}</div>}
      <div>{item.filters.length ? item.filters.join('、') : '未限定筛选'}</div>
    </div>
  </div>;
}

export function GoalSetupSystemPreview({ preview }: { preview: GoalSetupPreview }) {
  const [showAll, setShowAll] = useState(false);
  const seriesRows = showAll ? preview.majorGoals : preview.majorGoals
    .map((series) => ({ ...series, goals: series.goals.filter((goal) => goal.change) }))
    .filter((series) => series.change || series.goals.length > 0);
  const standaloneRows = showAll ? preview.standaloneGoals : preview.standaloneGoals.filter((goal) => goal.change);
  return <div className="max-h-[52vh] overflow-y-auto" data-goal-setup-preview>
    <div className="mb-2 flex items-baseline justify-between text-xs text-stone-500">
      <span>{showAll ? '完整目标体系' : '目标更改'}</span>
      <button type="button" aria-pressed={showAll} onClick={() => setShowAll(!showAll)} className="px-2 py-1 underline underline-offset-4">{showAll ? '仅看更改' : '展示全部'}</button>
    </div>
    {Boolean(preview.removed?.length) && <ul className="mb-3 border-t border-stone-200 py-2 text-xs text-red-700 dark:text-red-300">
      {preview.removed?.map((item) => <li key={`${item.kind}:${item.id}`} className="py-1">删除{item.kind === 'series' ? '系列' : '目标'}：{item.title}{item.keptChildren ? ' · 子目标保留为独立目标' : ''}</li>)}
    </ul>}
    {preview.v2Goals?.length ? <section className="border-t border-stone-200 py-2" aria-label="新版目标容器"><h4 className="px-3 py-2 text-xs font-medium text-stone-500">新版目标容器</h4>{preview.v2Goals.map((goal) => <div key={goal.id} className="flex items-center justify-between px-3 py-2 text-sm"><span>{goal.title}</span><span className="text-xs text-stone-500">{goal.itemCount} 条推进项 · {goal.change === 'create' ? '新增' : '更新'}</span></div>)}</section> : null}
    {!seriesRows.length && !standaloneRows.length && !preview.removed?.length && <p className="py-4 text-sm text-stone-500">{showAll ? '当前没有目标。' : '暂无目标变更。'}</p>}
    {seriesRows.map((series) => <section className="border-t border-stone-200 py-2" key={series.id} data-goal-series={series.id}>
      <GoalRow item={series} />
      <div className="ml-3 border-l border-stone-200 pl-3">
        {series.goals.map((goal) => <GoalRow key={goal.id} item={goal} depth={1} />)}
      </div>
    </section>)}
    {standaloneRows.length > 0 && <section className="border-t border-stone-200 py-2" aria-label="独立目标">
      <h4 className="px-3 py-2 text-xs font-medium text-stone-500">独立目标</h4>
      {standaloneRows.map((goal) => <GoalRow key={goal.id} item={goal} />)}
    </section>}
  </div>;
}

/**
 * @file GoalSetupSystemPreview.tsx
 * @input Complete goal-series preview with exact change and inheritance markers
 * @output Scannable series/stage hierarchy and metric/filter details
 * @pos Component (Settings Assistant Skills)
 */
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
      <div>{item.filters.length ? item.filters.join('、') : '未限定筛选'}</div>
    </div>
  </div>;
}

export function GoalSetupSystemPreview({ preview }: { preview: GoalSetupPreview }) {
  return <div className="max-h-[52vh] overflow-y-auto" data-goal-setup-preview>
    <div className="mb-2 flex items-baseline justify-between text-xs text-stone-500">
      <span>完整目标体系</span><span>系列 {preview.majorGoals.length} · 独立目标 {preview.standaloneGoals.length}</span>
    </div>
    {!preview.majorGoals.length && !preview.standaloneGoals.length && <p className="py-4 text-sm text-stone-500">当前没有目标。</p>}
    {preview.majorGoals.map((series) => <section className="border-t border-stone-200 py-2" key={series.id} data-goal-series={series.id}>
      <GoalRow item={series} />
      <div className="ml-3 border-l border-stone-200 pl-3">
        {series.goals.length ? series.goals.map((goal) => <GoalRow key={goal.id} item={goal} depth={1} />) : <p className="py-2 pl-3 text-xs text-stone-400">尚无阶段目标</p>}
      </div>
    </section>)}
    {preview.standaloneGoals.length > 0 && <section className="border-t border-stone-200 py-2" aria-label="独立目标">
      <h4 className="px-3 py-2 text-xs font-medium text-stone-500">独立目标</h4>
      {preview.standaloneGoals.map((goal) => <GoalRow key={goal.id} item={goal} />)}
    </section>}
  </div>;
}

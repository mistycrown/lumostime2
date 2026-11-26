/**
 * @file ScopeGoalList.tsx
 * @input Migrated goal containers, scope ID and the complete evaluation context.
 * @output Responsive goal summaries for the goals overview and scope details.
 * @pos Component (Scope goals)
 * @updated 2026-11-25: Reworks goal summaries into a responsive dashboard with visualizations selected by item type.
 * @updated 2026-11-26: Adds the overview's domain sections and shares item summaries with the scope view.
 */
import React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import type { GoalItem, GoalV2 } from '../types';
import { getGoalProgressColor } from '../utils/goalProgressColor';
import { evaluateGoal, type GoalEvaluation, type GoalEvaluationContext, type GoalItemEvaluation } from '../utils/goalEvaluation';
import { FeatureHint } from './FeatureHint';
import { GOAL_CONTAINER_HINT, GOAL_GUIDE_TITLE } from '../constants/goalHints';

const statusLabels: Record<GoalV2['status'], string> = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' };
const valueLabel = (item: GoalItem, value: number): string => {
  if (item.kind === 'log_metric') {
    if (item.metric.startsWith('duration_') || item.metric === 'duration_limit') return (value / 3600).toFixed(1) + ' h';
    const unit = item.metric === 'frequency_days' ? '天' : item.metric === 'record_count' ? '条' : item.attributeConfig?.unit || '';
    return Number(value.toFixed(1)) + unit;
  }
  return Number(value.toFixed(1)).toString();
};

const itemSummary = (item: GoalItem, result: GoalItemEvaluation): string => {
  if (item.kind === 'log_metric' && item.metric === 'duration_limit') {
    const stage = result.details.stages?.find((entry) => entry.id === result.details.currentStageId);
    const used = stage?.used ?? result.current;
    const limit = stage?.targetValue ?? item.targetValue;
    const usage = limit > 0 ? used / limit : 0;
    const state = usage > 1 ? '已超上限' : usage >= 0.8 ? '接近上限' : '正常';
    return '本阶段 ' + valueLabel(item, used) + ' / ' + valueLabel(item, limit) + ' · ' + state;
  }
  if (item.kind === 'log_metric') return valueLabel(item, result.current) + ' / ' + valueLabel(item, result.target ?? item.targetValue);
  if (item.kind === 'todo_project') return result.current + ' / ' + (result.target || 0) + ' 项完成';
  if (item.kind === 'habit_rate') return result.current + ' / ' + (result.target || 0) + ' 次 · 保持 ' + ((result.details.keepRate || 0) * 100).toFixed(0) + '%';
  return item.inputType === 'stages' ? result.current + ' / ' + (result.target || 0) + ' 个阶段' : item.isCompleted ? '已完成' : '待完成';
};

const GoalProgressMark: React.FC<{ progress: number; color: string }> = ({ progress, color }) => {
  const radius = 8;
  const circumference = radius * 2 * Math.PI;
  const bounded = Math.max(0, Math.min(100, progress));
  return <svg width="19" height="19" viewBox="0 0 20 20" className="shrink-0 -rotate-90" role="img" aria-label={'目标完成 ' + bounded.toFixed(1) + '%'}>
    <circle cx="10" cy="10" r={radius} fill="none" stroke="#e7e5e4" strokeWidth="1.8" />
    <circle cx="10" cy="10" r={radius} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - bounded / 100)} />
  </svg>;
};

const MetricTrend: React.FC<{ item: Extract<GoalItem, { kind: 'log_metric' }>; result: GoalItemEvaluation; color: string }> = ({ item, result, color }) => {
  const buckets = result.details.buckets || [];
  if (!buckets.length) return null;
  const values = buckets.map((bucket) => bucket.value).reduce<number[]>((totals, value) => [...totals, value + (totals.at(-1) || 0)], []);
  const target = result.target ?? item.targetValue;
  const max = Math.max(1, target, ...values);
  const min = Math.min(0, ...values);
  const range = Math.max(1, max - min);
  const points = buckets.map((bucket, index) => ({
    x: buckets.length === 1 ? 120 : 4 + index * 232 / (buckets.length - 1),
    y: 34 - ((values[index] - min) / range) * 27
  }));
  const path = points.map((point, index) => (index ? 'L' : 'M') + point.x + ',' + point.y).join(' ');
  const area = path + ' L' + (points.at(-1)?.x || 236) + ',38 L' + (points[0]?.x || 4) + ',38 Z';
  const baseline = 34 - ((0 - min) / range) * 27;
  const targetY = 34 - ((target - min) / range) * 27;
  const pacePath = 'M4,' + baseline + ' L236,' + targetY;
  const checkpoints = result.details.checkpoints || [];
  const checkpoint = checkpoints.find((entry) => entry.isCurrent) || checkpoints.find((entry) => !entry.behind && entry.progress < 100) || checkpoints.at(-1);
  return <div className="mt-2">
    <svg viewBox="0 0 240 42" preserveAspectRatio="none" className="mt-1 block h-10 w-full overflow-visible" role="img" aria-label={'周期内 ' + buckets.length + ' 段累计进度与目标节奏'}>
      <path d="M4 38 H236" fill="none" stroke="#e7e5e4" strokeWidth="1" />
      <path d={pacePath} fill="none" stroke="#a8a29e" strokeWidth="1.2" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      <path d={area} fill={color} opacity="0.12" />
      <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {points.at(-1) && <circle cx={points.at(-1)?.x} cy={points.at(-1)?.y} r="3" fill={color} />}
      <title>{buckets.map((bucket, index) => bucket.startDate + ': 累计 ' + valueLabel(item, values[index])).join(' · ')}</title>
    </svg>
    <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums text-stone-400"><span>{buckets[0]?.startDate.slice(5)}</span><span className="text-stone-300">虚线为目标节奏</span><span>{buckets.at(-1)?.startDate.slice(5)}</span></div>
    {checkpoint && <div className="mt-1.5 flex items-center gap-2 text-[10px] text-stone-400"><span className="shrink-0">当前 · {checkpoint.title}</span><div className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-stone-100"><span className="block h-full rounded-full" style={{ width: Math.min(100, checkpoint.progress) + '%', backgroundColor: color }} /></div><span className="font-mono tabular-nums">{checkpoint.progress.toFixed(0)}%</span></div>}
  </div>;
};

const MiniItemVisual: React.FC<{ item: GoalItem; result: GoalItemEvaluation; color: string }> = ({ item, result, color }) => {
  if (item.kind === 'log_metric' && item.metric === 'duration_limit') {
    const stages = result.details.stages || [];
    const stage = stages.find((entry) => entry.id === result.details.currentStageId);
    const usage = result.details.waterLevel || 0;
    if (stages.length > 1) return <div className="mt-2 flex gap-1" role="img" aria-label={item.title + '各阶段的时长上限使用情况'}>{stages.map((entry) => <div key={entry.id} title={entry.title + ' · ' + valueLabel(item, entry.used) + ' / ' + valueLabel(item, entry.targetValue)} className={'h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-stone-100 ' + (entry.id === result.details.currentStageId ? 'ring-1 ring-stone-400 ring-offset-1' : '')}><div className="h-full rounded-full" style={{ width: Math.min(100, entry.ratio * 100) + '%', backgroundColor: entry.ratio > 1 ? '#b45353' : entry.ratio >= 0.8 ? '#c28a42' : color }} /></div>)}</div>;
    return <div className="mt-2"><div className="relative h-2 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={'本阶段已用时长为上限的 ' + (usage * 100).toFixed(0) + '%'}><div className="h-full rounded-full" style={{ width: Math.min(100, usage * 100) + '%', backgroundColor: usage > 1 ? '#b45353' : usage >= 0.8 ? '#c28a42' : color }} /><span className="absolute inset-y-0 left-[80%] w-px bg-stone-500/60" /></div>{stage && <p className="mt-1 text-[10px] text-stone-400">{stage.title} · 已用上限 {(usage * 100).toFixed(0)}%</p>}</div>;
  }
  if (item.kind === 'log_metric') return <MetricTrend item={item} result={result} color={color} />;
  if (item.kind === 'todo_project') {
    const checkpoints = item.checkpoints || [];
    const current = result.details.checkpoints?.find((entry) => entry.isCurrent) || result.details.checkpoints?.find((entry) => !entry.behind && entry.progress < 100) || result.details.checkpoints?.at(-1);
    return <>{checkpoints.length > 0 ? <><div className="mt-2 flex gap-1" role="img" aria-label={item.title + '各阶段完成情况'}>{result.details.checkpoints?.map((entry) => <div key={entry.id} title={entry.title + ' · ' + entry.current + ' / ' + entry.targetValue} className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ width: Math.min(100, entry.progress) + '%', backgroundColor: color }} /></div>)}</div>{current && <p className="mt-1 text-[10px] text-stone-400">当前 · {current.title} · {current.progress.toFixed(0)}%</p>}</> : <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={result.current + ' 项完成，共 ' + (result.target || 0) + ' 项'}><span style={{ width: Math.min(100, result.progress) + '%', backgroundColor: color }} /><span className="bg-stone-200" style={{ width: Math.max(0, 100 - Math.min(100, result.progress)) + '%' }} /></div>}</>;
  }
  if (item.kind === 'habit_rate') {
    const days = (result.details.calendar || []).slice(-21);
    return <div className="mt-2 grid grid-cols-[repeat(21,minmax(0,1fr))] gap-[3px]" role="img" aria-label={item.title + '最近 ' + days.length + ' 天的打卡情况'}>{days.map((day) => <span key={day.date} title={day.date + ' · ' + (day.completed ? '已完成' : day.expected ? '未完成' : '非计划日')} className={'aspect-square rounded-[2px] ' + (day.completed ? '' : day.expected ? 'bg-stone-200' : 'bg-transparent')} style={day.completed ? { backgroundColor: color } : undefined} />)}</div>;
  }
  if (item.inputType === 'stages') {
    const stages = item.stages || [];
    const next = stages.find((stage) => !stage.isCompleted);
    return <div className="mt-2"><div className="flex h-2 gap-1" role="img" aria-label={item.title + '按权重划分的里程碑阶段'}>{stages.map((stage) => <span key={stage.id} title={stage.title + ' · ' + (stage.isCompleted ? '已完成' : '待推进') + ' · 权重 ' + stage.weight} className="min-w-0 rounded-full bg-stone-100" style={{ flex: stage.weight, backgroundColor: stage.isCompleted ? color : undefined }} />)}</div>{next && <p className="mt-1 truncate text-[10px] text-stone-400">下一步 · {next.title}</p>}</div>;
  }
  return <div className="mt-2 flex items-center gap-1.5 text-[10px] text-stone-400"><span className={'grid h-4 w-4 place-items-center rounded-full ' + (item.isCompleted ? '' : 'border border-stone-300')} style={item.isCompleted ? { backgroundColor: color, color: '#fff' } : undefined}>{item.isCompleted ? <Check size={10} strokeWidth={2.5} /> : null}</span>{item.isCompleted ? '成果已完成' : '等待完成'}</div>;
};

const goalStatus = (goal: GoalV2, evaluation: GoalEvaluation): string => goal.status === 'archived' && goal.outcomeBeforeArchive
  ? { completed: '已达成', failed: '未完全达成', abandoned: '主动放弃' }[goal.outcomeBeforeArchive]
  : statusLabels[evaluation.status];

const GoalSummary: React.FC<{ goal: GoalV2; evaluation: GoalEvaluation; onOpenGoal?: (goal: GoalV2) => void }> = ({ goal, evaluation, onOpenGoal }) => {
  const color = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
  const status = goalStatus(goal, evaluation);
  return <article className="group min-w-0 border-t border-stone-200 bg-transparent px-3 py-3 transition-colors hover:bg-stone-900/[0.015] sm:px-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><button type="button" onClick={() => onOpenGoal?.(goal)} className="flex min-w-0 items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"><GoalProgressMark progress={evaluation.progress} color={color} /><span className="truncate text-[15px] font-semibold tracking-tight text-stone-800 group-hover:text-stone-950">{goal.title}</span></button><p className="ml-[25px] mt-1 text-[10px] text-stone-400">{goal.endDate} <span className="mx-1">·</span>{status}</p></div>
      <div className="shrink-0 text-right"><p className="font-mono text-sm font-medium tabular-nums text-stone-700">{evaluation.progress.toFixed(1)}%</p><p className="mt-0.5 text-[9px] text-stone-400">{goal.items.length} 项</p></div>
    </div>
    <div className="ml-[25px] mt-2 h-[3px] overflow-hidden rounded-full bg-stone-100" role="img" aria-label={'目标完成 ' + evaluation.progress.toFixed(1) + '%'}><div className="h-full rounded-full" style={{ width: Math.min(100, evaluation.progress) + '%', backgroundColor: color }} /></div>
    <div className="ml-[25px] mt-2 divide-y divide-stone-100">{evaluation.items.map((result) => {
      const item = goal.items.find((candidate) => candidate.id === result.itemId);
      if (!item) return null;
      return <div key={result.itemId} className="py-2 first:pt-0 last:pb-0"><div className="flex items-baseline justify-between gap-3">{item.title !== goal.title && <span className="min-w-0 truncate text-[11px] text-stone-500">{item.title}</span>}<span className={'shrink-0 font-mono text-[10px] tabular-nums text-stone-500 ' + (item.title === goal.title ? 'ml-auto' : '')}>{itemSummary(item, result)}</span></div><MiniItemVisual item={item} result={result} color={color} /></div>;
    })}</div>
    {!goal.items.length && <p className="ml-[23px] mt-3 text-[11px] italic text-stone-400">尚未添加推进项</p>}
  </article>;
};

export const ScopeGoalList = ({ goals, scopeId, context, onOpenGoal, includeArchived = false }: {
  goals: GoalV2[];
  scopeId?: string;
  context: GoalEvaluationContext;
  onOpenGoal?: (goal: GoalV2) => void;
  includeArchived?: boolean;
}) => {
  const rows = goals.filter((goal) => (!scopeId || goal.scopeId === scopeId) && !goal.deletedAt && (includeArchived || goal.status !== 'archived')).sort((left, right) => left.order - right.order).map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, new Date()) }));
  if (!rows.length) return includeArchived ? <p className="py-12 text-center text-sm text-stone-400">还没有设置目标</p> : null;
  return <div className="goal-summary-grid mt-4" aria-label="目标">{rows.map(({ goal, evaluation }) => <GoalSummary key={goal.id} goal={goal} evaluation={evaluation} onOpenGoal={onOpenGoal} />)}</div>;
};

export const GoalOverviewGroups = ({ groups, onOpenGoal }: {
  groups: { id: string; name: string; rows: { goal: GoalV2; evaluation: GoalEvaluation }[] }[];
  onOpenGoal: (goal: GoalV2) => void;
}) => {
  if (!groups.length) return <p className="py-20 text-center text-sm text-stone-600">暂无目标</p>;

  return <div className="space-y-9 pb-4 pt-3">
    {groups.map(({ id, name, rows }, groupIndex) => <section key={id} aria-label={name}>
      <h2 className="flex items-baseline gap-3 border-b border-stone-300 pb-2.5 font-serif text-lg font-semibold text-stone-900">
        <span className="min-w-0 break-words">{name}</span><span className="shrink-0 text-xs font-normal tabular-nums text-stone-600">{rows.length} 个目标</span>
      </h2>
      <div className="grid items-start gap-x-10 lg:grid-cols-2">
        {rows.map(({ goal, evaluation }, index) => {
          const color = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
          return <article key={goal.id} className="min-w-0 border-b border-stone-200 py-4 last:border-b-0">
            <div className="flex items-start gap-2">
              <h3 className="min-w-0 flex-1">
                <button type="button" onClick={() => onOpenGoal(goal)} className="group flex min-h-11 w-full items-center gap-2 rounded-sm text-left font-serif text-base font-semibold text-stone-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500">
                  <span className="min-w-0 break-words group-hover:underline">{goal.title}</span><ChevronRight aria-hidden="true" size={16} className="shrink-0 text-stone-600" />
                </button>
              </h3>
              {groupIndex === 0 && index === 0 && <FeatureHint hintId="goal-overview" title={GOAL_GUIDE_TITLE} message={GOAL_CONTAINER_HINT} className="mt-2 shrink-0 p-1" />}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-stone-600">
                <span className="font-medium text-stone-700">{goalStatus(goal, evaluation)}</span><time dateTime={goal.endDate} className="tabular-nums">{goal.endDate} 截止</time>
              </p>
              <p className="font-mono text-xl leading-none tabular-nums text-stone-900"><span className="sr-only">目标进度 </span>{evaluation.progress.toFixed(1)}<span className="text-xs">%</span></p>
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-sm bg-stone-200">
              <div className="h-full" style={{ width: evaluation.progress + '%', backgroundColor: color }} />
            </div>
            <div className="mt-3 divide-y divide-stone-200">
              {evaluation.items.map((result) => {
                const item = goal.items.find((candidate) => candidate.id === result.itemId);
                if (!item) return null;
                return <div key={item.id} className="min-w-0 py-2.5 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="min-w-0 break-words font-medium text-stone-700">{item.title}</span><span className="max-w-full break-words tabular-nums text-stone-600">{itemSummary(item, result)}</span>
                  </div>
                  <MiniItemVisual item={item} result={result} color={color} />
                </div>;
              })}
            </div>
            {!goal.items.length && <p className="mt-3 text-xs text-stone-600">尚未添加推进项</p>}
          </article>;
        })}
      </div>
    </section>)}
  </div>;
};

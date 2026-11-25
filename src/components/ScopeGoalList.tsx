/**
 * @file ScopeGoalList.tsx
 * @input Migrated goal containers, scope ID and the complete evaluation context.
 * @output One goal row per live container with shared progress and locked archive outcomes.
 * @pos Component (Scope goals)
 * @updated 2026-11-24: Replaces parallel legacy and v2 goal sections in scope views.
 */
import React from 'react';
import type { GoalItem, GoalV2 } from '../types';
import { getGoalProgressColor } from '../utils/goalProgressColor';
import { evaluateGoal, type GoalEvaluationContext, type GoalItemEvaluation } from '../utils/goalEvaluation';

const labels = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档', abandoned: '主动放弃' };
const summary = (item: GoalItem, result: GoalItemEvaluation): string => {
  if (item.kind === 'log_metric') {
    if (item.metric === 'duration_limit') return `本阶段已用 ${(result.current / 3600).toFixed(1)} / ${((result.target || item.targetValue) / 3600).toFixed(1)} 小时 · 阶段进度 ${result.progress.toFixed(0)}%`;
    const duration = item.metric.startsWith('duration_');
    const value = (amount: number) => duration ? `${(amount / 3600).toFixed(1)} 小时` : `${Number(amount.toFixed(1))}${item.metric === 'frequency_days' ? ' 天' : item.metric === 'record_count' ? ' 条' : item.attributeConfig?.unit || ''}`;
    return `${value(result.current)} / ${value(result.target || item.targetValue)} · ${result.details.matchedRecordCount || 0} 条记录`;
  }
  if (item.kind === 'todo_project') return `${result.current} / ${result.target || 0} 项已完成`;
  if (item.kind === 'habit_rate') return `${result.current} / ${result.target || 0} 次 · 今日保持 ${((result.details.keepRate || 0) * 100).toFixed(0)}%`;
  return item.inputType === 'stages' ? `${result.current} / ${result.target || 0} 个阶段` : item.isCompleted ? '已完成' : '待完成';
};

export const ScopeGoalList = ({ goals, scopeId, context, onOpenGoal, includeArchived = false }: {
  goals: GoalV2[];
  scopeId: string;
  context: GoalEvaluationContext;
  onOpenGoal?: (goal: GoalV2) => void;
  includeArchived?: boolean;
}) => {
  const rows = goals.filter((goal) => goal.scopeId === scopeId && !goal.deletedAt && (includeArchived || goal.status !== 'archived'))
    .sort((left, right) => left.order - right.order)
    .map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, new Date()) }));
  if (!rows.length) return includeArchived ? <p className="py-12 text-center text-sm text-stone-400">还没有设置目标</p> : null;
  return <div className="mt-4 divide-y divide-stone-100 border-t border-stone-100" aria-label="目标">
    {rows.map(({ goal, evaluation }) => <button key={goal.id} type="button" onClick={() => onOpenGoal?.(goal)} className="block w-full py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
      <div className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 truncate text-base font-semibold text-stone-700"><span style={{ color: getGoalProgressColor(goal) || '#57534e' }} aria-hidden="true">◌</span>{goal.title}</span><span className="shrink-0 font-mono text-sm text-stone-500">{evaluation.progress.toFixed(1)}%</span></div>
      <div className="mt-1 flex justify-between gap-3 text-[10px] text-stone-400"><span>{goal.startDate} – {goal.endDate} · {labels[goal.status === 'archived' ? goal.outcomeBeforeArchive || 'abandoned' : evaluation.status]}</span></div>
      {goal.motivation && <p className="mt-2 text-xs leading-5 text-stone-500">{goal.motivation}</p>}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ width: `${evaluation.progress}%`, backgroundColor: getGoalProgressColor(goal) || '#57534e' }} /></div>
      <div className="mt-3 space-y-3">{evaluation.items.map((result, index) => { const item = goal.items.find((candidate) => candidate.id === result.itemId); if (!item) return null; const buckets = result.details.buckets || []; const max = Math.max(1, ...buckets.map((bucket) => bucket.value)); const isLimit = item.kind === 'log_metric' && item.metric === 'duration_limit'; const limitStage = isLimit ? result.details.stages?.find((entry) => entry.id === result.details.currentStageId) : undefined; const currentStage = limitStage || result.details.checkpoints?.find((checkpoint) => checkpoint.isCurrent) || result.details.checkpoints?.find((checkpoint) => !checkpoint.behind && checkpoint.progress < 100); const stageProgress = currentStage ? ('score' in currentStage ? currentStage.score : currentStage.progress) : 0; const color = getGoalProgressColor(goal) || '#57534e'; return <div key={result.itemId} className="text-[11px]"><div className="flex justify-between gap-3 text-stone-500"><span className="truncate">{String(index + 1).padStart(2, '0')} · {item.title}</span><span className="shrink-0 font-mono tabular-nums">{summary(item, result)}</span></div>{item.kind === 'log_metric' && item.metric !== 'duration_limit' && <div className="mt-1 flex h-4 items-end gap-0.5" aria-label={item.title + '周期记录分布'}>{buckets.map((bucket, bucketIndex) => <span key={bucket.startDate + bucketIndex} className="min-w-0 flex-1 rounded-t-sm" style={{ height: (bucket.value ? Math.max(12, bucket.value / max * 100) : 5) + '%', backgroundColor: color, opacity: bucket.value ? 0.4 + bucket.value / max * 0.6 : 0.12 }} />)}</div>}{item.kind === 'habit_rate' && <div className="mt-1 flex gap-0.5" aria-label={item.title + '每日打卡'}>{(result.details.calendar || []).slice(-14).map((day) => <span key={day.date} title={day.date + ' · ' + (day.completed ? '已完成' : day.expected ? '未完成' : '非计划日')} className="h-1.5 flex-1 rounded-sm" style={{ backgroundColor: day.completed ? color : day.expected ? '#e7e5e4' : 'transparent' }} />)}</div>}{item.kind === 'manual_milestone' && item.inputType === 'stages' && <div className="mt-1 flex h-1.5 gap-0.5" aria-label={item.title + '里程碑阶段'}>{(item.stages || []).map((stage) => <span key={stage.id} title={stage.title} className="rounded-sm" style={{ flex: stage.weight, backgroundColor: stage.isCompleted ? color : '#e7e5e4' }} />)}</div>}{currentStage && <div className="mt-1 flex items-center gap-2 text-[10px] text-stone-400"><span>{currentStage.title}</span><div className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-stone-100"><div className="h-full" style={{ width: Math.min(100, stageProgress) + '%', backgroundColor: color }} /></div><span>{stageProgress.toFixed(0)}%</span></div>}</div>; })}</div>
    </button>)}
  </div>;
};

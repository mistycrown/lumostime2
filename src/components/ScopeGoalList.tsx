/**
 * @file ScopeGoalList.tsx
 * @input Migrated goal containers, scope ID and the complete evaluation context.
 * @output One goal row per live container with shared progress and locked archive outcomes.
 * @pos Component (Scope goals)
 * @updated 2026-11-24: Replaces parallel legacy and v2 goal sections in scope views.
 */
import React from 'react';
import type { GoalV2 } from '../types';
import { evaluateGoal, type GoalEvaluationContext } from '../utils/goalEvaluation';

const labels = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档', abandoned: '主动放弃' };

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
    {rows.map(({ goal, evaluation }) => <button key={goal.id} type="button" onClick={() => onOpenGoal?.(goal)} className="block w-full py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
      <div className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-stone-700">{goal.title}</span><span className="shrink-0 font-mono text-stone-500">{evaluation.progress.toFixed(1)}%</span></div>
      <div className="mt-1 flex justify-between gap-3 text-[10px] text-stone-400"><span>{labels[goal.status === 'archived' ? goal.outcomeBeforeArchive || 'abandoned' : evaluation.status]}</span><span>{goal.endDate}</span></div>
      <div className="mt-2 h-1 bg-stone-100"><div className="h-full bg-stone-700" style={{ width: `${evaluation.progress}%` }} /></div>
    </button>)}
  </div>;
};

/**
 * @file goalMerge.ts
 * @input V2 goal containers selected for a same-scope consolidation
 * @output A merged primary goal and timestamped soft-delete records
 * @pos Utility (Goal Migration)
 * @description Moves progress items without changing their metric configuration or date windows.
 * @updated 2026-11-23: Adds same-scope legacy goal consolidation.
 */
import type { GoalV2 } from '../types';

export interface GoalMergeResult {
  goals: GoalV2[];
  primaryId: string;
}

export const mergeGoalContainers = (goals: GoalV2[], selectedIds: string[], primaryId: string, now: string): GoalMergeResult | null => {
  const selected = goals.filter((goal) => selectedIds.includes(goal.id) && !goal.deletedAt && goal.status !== 'archived');
  if (selected.length < 2 || new Set(selected.map((goal) => goal.scopeId)).size !== 1) return null;
  const primary = selected.find((goal) => goal.id === primaryId) || selected[0];
  const others = selected.filter((goal) => goal.id !== primary.id);
  const nextPrimary: GoalV2 = {
    ...primary,
    items: [...primary.items, ...others.flatMap((goal) => goal.items.map((item, index) => ({ ...item, order: primary.items.length + index })))],
    updatedAt: now,
    adjustments: [...primary.adjustments, { id: `merge:${now}:${primary.id}`, createdAt: now, type: 'change_items', summary: `合并 ${others.length} 个同领域目标的推进项` }]
  };
  const mergedIds = new Set(others.map((goal) => goal.id));
  return { primaryId: primary.id, goals: goals.map((goal) => goal.id === primary.id ? nextPrimary : mergedIds.has(goal.id) ? { ...goal, deletedAt: now, updatedAt: now } : goal) };
};

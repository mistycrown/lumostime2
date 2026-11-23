/**
 * @file goalSyncMerge.ts
 * @input Local and incoming v2 goal snapshots
 * @output Per-goal updatedAt merge that retains soft-delete tombstones
 * @pos Utility (Goal Synchronization)
 * @description Merges independently edited goal containers without replacing the whole collection.
 * @updated 2026-11-23: Adds deterministic per-ID v2 goal synchronization.
 */
import type { GoalV2 } from '../types';
import { validateGoalV2 } from './goalValidation';

const timestamp = (value: string): number => {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const mergeGoalV2Snapshots = (local: GoalV2[], incoming: unknown[]): GoalV2[] => {
  const merged = new Map(local.map((goal) => [goal.id, goal]));
  incoming.forEach((candidate) => {
    if (!candidate || typeof candidate !== 'object') return;
    const goal = candidate as GoalV2;
    if (goal.schemaVersion !== 2 || typeof goal.id !== 'string' || !goal.id || validateGoalV2(goal, true)) return;
    const current = merged.get(goal.id);
    if (!current || timestamp(goal.updatedAt || '') >= timestamp(current.updatedAt || '')) merged.set(goal.id, goal);
  });
  return [...merged.values()];
};

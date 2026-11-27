import { describe, expect, it } from 'vitest';
import { Goal, MajorGoal } from '../types';
import { addMissingMigratedGoals, migrateLegacyGoals, resolveMigratedGoals } from './goalMigration';

const series: MajorGoal = {
  id: 'series', title: 'Writing', scopeId: 'scope', metric: 'duration_raw', targetValue: 10000,
  startDate: '2026-01-01', endDate: '2026-01-30', status: 'active', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z'
};

const phase = (id: string, startDate: string, endDate: string): Goal => ({
  id, title: `Phase ${id}`, scopeId: 'scope', metric: 'duration_raw', targetValue: 3000,
  startDate, endDate, status: 'active', majorGoalId: 'series', filterExpression: '#ignored', motivation: 'keep'
});

describe('migrateLegacyGoals', () => {
  it('respects an explicit empty v2 collection instead of resurrecting rollback goals', () => {
    expect(resolveMigratedGoals({ goalsV2: [], goals: [], majorGoals: [series] })).toEqual([]);
    expect(resolveMigratedGoals({ goals: [], majorGoals: [series] })).toHaveLength(1);
  });

  it('adds missing legacy containers without overwriting edited or deleted migrated goals', () => {
    const migrated = migrateLegacyGoals({ goals: [], majorGoals: [series] });
    const deleted = { ...migrated[0], deletedAt: '2026-11-24T00:00:00.000Z', title: 'User edit' };
    expect(addMissingMigratedGoals([deleted], migrated)).toEqual([deleted]);
    expect(addMissingMigratedGoals([], migrated)).toEqual(migrated);
    expect(addMissingMigratedGoals(migrated, migrated)).toEqual(migrated);
  });
  it('keeps a major goal as one container and its phases as checkpoints', () => {
    const input = { goals: [phase('p1', '2026-01-02', '2026-01-07'), phase('p2', '2026-01-08', '2026-01-14'), phase('p3', '2026-01-15', '2026-01-21')], majorGoals: [series], now: new Date('2026-01-01T00:00:00.000Z') };
    const [goal] = migrateLegacyGoals(input);
    expect(goal.items).toHaveLength(1);
    expect(goal.items[0].kind).toBe('log_metric');
    expect(goal.items[0].kind === 'log_metric' && goal.items[0].checkpoints).toHaveLength(3);
    expect(goal.startDate).toBe('2026-01-01');
    expect(goal.endDate).toBe('2026-01-30');
    expect(migrateLegacyGoals(input)).toEqual(migrateLegacyGoals(input));
  });

  it('maps legacy task counts and orphan phases into independent containers', () => {
    const taskGoal: Goal = { id: 'tasks', title: 'Tasks', scopeId: 'scope', metric: 'task_count', targetValue: 5, startDate: '2026-01-01', endDate: '2026-01-10', status: 'active', majorGoalId: 'missing' };
    const [goal] = migrateLegacyGoals({ goals: [taskGoal], majorGoals: [] });
    expect(goal.items[0].kind).toBe('todo_project');
    expect(goal.items[0].kind === 'todo_project' && goal.items[0].mode).toBe('filter_count');
  });

  it('preserves legacy ID filters even when their catalog entries are missing', () => {
    const independent: Goal = { id: 'filtered', title: 'Filtered', scopeId: 'scope', metric: 'duration_raw', targetValue: 1, startDate: '20260101', endDate: '20260102', status: 'active', filterActivityIds: ['activity'] };
    const [goal] = migrateLegacyGoals({ goals: [independent], majorGoals: [] });
    expect(goal.startDate).toBe('2026-01-01');
    expect(goal.items[0].kind === 'log_metric' && goal.items[0].filterActivityIds).toEqual(['activity']);
  });

  it('preserves todo-category ID filters when their category cannot be resolved', () => {
    const taskGoal: Goal = { id: 'tasks-filtered', title: 'Filtered tasks', scopeId: 'scope', metric: 'task_count', targetValue: 3, startDate: '20260101', endDate: '20260102', status: 'active', filterTodoCategories: ['missing-category'] };
    const [goal] = migrateLegacyGoals({ goals: [taskGoal], majorGoals: [] });
    expect(goal.items[0].kind === 'todo_project' && goal.items[0].filterTodoCategories).toEqual(['missing-category']);
  });

  it('normalizes impossible legacy calendar days and reversed phase dates before rendering', () => {
    const invalidDate = { ...phase('invalid-date', '20260230', '20260201') };
    const [goal] = migrateLegacyGoals({ goals: [invalidDate], majorGoals: [] });
    expect(goal.startDate).toBe('2026-02-01');
    expect(goal.endDate).toBe('2026-02-28');
    expect(goal.items[0].kind === 'log_metric' && goal.items[0].startDate).toBe('2026-02-01');
    expect(goal.items[0].kind === 'log_metric' && goal.items[0].endDate).toBe('2026-02-28');
  });

  it('locks archived outcomes as abandoned when no historical data context is supplied', () => {
    const archived = { ...series, status: 'archived' as const };
    const [goal] = migrateLegacyGoals({ goals: [], majorGoals: [archived] });
    expect(goal.status).toBe('archived');
    expect(goal.outcomeBeforeArchive).toBe('abandoned');
  });
});

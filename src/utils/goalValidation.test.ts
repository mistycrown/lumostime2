/**
 * @file goalValidation.test.ts
 * @input Goal drafts and legacy data
 * @output Validation coverage for persisted goal items and quota schedules
 * @updated 2026-12-02: Covers zero-task stages and invalid todo allocation weights.
 */
import { describe, expect, it } from 'vitest';
import type { GoalV2 } from '../types';
import { validateGoalV2 } from './goalValidation';

const goal = (items: GoalV2['items']): GoalV2 => ({
  id: 'goal', title: 'Goal', scopeId: 'scope', startDate: '2026-01-01', endDate: '2026-01-31', status: 'active',
  items, order: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2
});

describe('validateGoalV2', () => {
  it('accepts zero whole-task quotas and preserves them when switching to a bound todo', () => {
    const item = {
      id: 'todo', title: 'Todo', kind: 'todo_project', mode: 'filter_count', targetValue: 1, weight: 1, order: 0,
      checkpointAllocation: 'weighted',
      checkpoints: [{ id: 'first', title: 'First', startDate: '2026-01-01', endDate: '2026-01-07', targetValue: 0, quotaWeight: 60 }]
    } satisfies GoalV2['items'][number];
    expect(validateGoalV2(goal([item]))).toBeNull();
    expect(validateGoalV2(goal([{ ...item, mode: 'bound_parent_todo', parentTodoId: 'parent' }]))).toBeNull();
    expect(validateGoalV2(goal([{ ...item, targetValue: 1.5 }]))).toContain('正整数');
    expect(validateGoalV2(goal([{ ...item, checkpoints: [{ ...item.checkpoints[0], quotaWeight: 200 }] }]))).toContain('比例无效');
  });

  it('rejects removed numeric milestones at the data boundary', () => {
    const candidate = { ...goal([]), items: [{ id: 'removed', title: 'Removed', kind: 'manual_milestone', inputType: 'numeric', startValue: 0, currentValue: 4, targetValue: 10, weight: 1, order: 0 }] };
    expect(validateGoalV2(candidate)).toBe('里程碑形态无效');
  });

  it('rejects invalid calendar dates and positive metric targets', () => {
    expect(validateGoalV2({ ...goal([{ id: 'metric', title: 'Metric', kind: 'log_metric', metric: 'duration_raw', targetValue: 1, weight: 1, order: 0 }]), startDate: '2026-02-30' })).toContain('合法日历日');
    expect(validateGoalV2(goal([{ id: 'metric', title: 'Metric', kind: 'log_metric', metric: 'duration_raw', targetValue: Number.POSITIVE_INFINITY, weight: 1, order: 0 }]))).toContain('有限正数');
  });

  it('rejects overlapping new limit phases but permits lossless migrated phases', () => {
    const candidate = goal([{ id: 'limit', title: 'Limit', kind: 'log_metric', metric: 'duration_limit', targetValue: 3600, weight: 1, order: 0, checkpoints: [
      { id: 'one', title: 'One', startDate: '2026-01-01', endDate: '2026-01-08', targetValue: 3600 },
      { id: 'two', title: 'Two', startDate: '2026-01-08', endDate: '2026-01-12', targetValue: 3600 }
    ] }]);
    expect(validateGoalV2(candidate)).toContain('不能重叠');
    expect(validateGoalV2(candidate, true)).toBeNull();
  });

  it('requires a bound parent todo, a valid habit rate and non-empty weighted milestones', () => {
    expect(validateGoalV2(goal([{ id: 'todo', title: 'Todo', kind: 'todo_project', mode: 'bound_parent_todo', weight: 1, order: 0 }]))).toContain('父待办');
    expect(validateGoalV2(goal([{ id: 'habit', title: 'Habit', kind: 'habit_rate', habitId: 'habit', targetRate: 0, weight: 1, order: 0 }]))).toContain('达成率');
    expect(validateGoalV2(goal([{ id: 'milestone', title: 'Milestone', kind: 'manual_milestone', inputType: 'stages', stages: [], weight: 1, order: 0 }]))).toContain('里程碑阶段');
  });

  it('stores actual milestone completion timestamps instead of planned stage dates', () => {
    const item = { id: 'milestone', title: 'Milestone', kind: 'manual_milestone', inputType: 'stages', weight: 1, order: 0, stages: [
      { id: 'stage', title: 'Submit draft', isCompleted: true, completedAt: '2026-01-10T12:00:00.000Z', weight: 1 }
    ] } satisfies GoalV2['items'][number];
    expect(validateGoalV2(goal([item]))).toBeNull();
    expect(validateGoalV2(goal([{ ...item, stages: [{ ...item.stages[0], completedAt: 'not-a-timestamp' }] }]))).toContain('完成日期');
  });

  it('permits gaps between custom routine phases and rejects overlaps', () => {
    const habit = { id: 'habit', title: 'Habit', kind: 'habit_rate', habitId: 'habit-id', targetRate: 0.8, weight: 1, order: 0, phases: [
      { id: 'a', title: 'Phase A', startDate: '2026-01-01', endDate: '2026-01-14' },
      { id: 'b', title: 'Phase B', startDate: '2026-01-15', endDate: '2026-01-31' }
    ] } satisfies GoalV2['items'][number];
    expect(validateGoalV2(goal([habit]))).toBeNull();
    expect(validateGoalV2(goal([{ ...habit, phases: [] }]))).toBeNull();
    expect(validateGoalV2(goal([{ ...habit, phases: [{ ...habit.phases[0], quotaWeight: 150 }, habit.phases[1]] }]))).toBeNull();
    expect(validateGoalV2(goal([{ ...habit, phases: [{ ...habit.phases[0], quotaWeight: 181 }, habit.phases[1]] }]))).toContain('配额比例无效');
    expect(validateGoalV2(goal([{ ...habit, phases: [{ ...habit.phases[0], endDate: '2026-01-13' }, habit.phases[1]] }]))).toBeNull();
    expect(validateGoalV2(goal([{ ...habit, phases: [{ ...habit.phases[0], endDate: '2026-01-16' }, habit.phases[1]] }]))).toContain('不能重叠');
  });
});

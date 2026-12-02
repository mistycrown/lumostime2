/**
 * @file goalEvaluation.test.ts
 * @input Goals and their time records, todos and habits
 * @output Goal and stage progress regression coverage
 * @updated 2026-12-02: Covers optional goal scope matching for filtered todos.
 * @updated 2026-12-02: Checks zero-quota stages and the effective statistics range.
 */
import { describe, expect, it } from 'vitest';
import { GoalV2, Log } from '../types';
import { evaluateGoal, previewTodoProjectMatches } from './goalEvaluation';
import { buildGoalLogAssociations } from './goalLogAssociations';
import { splitGoalMetricCheckpoints } from './goalMetricCheckpoints';

const makeGoal = (items: GoalV2['items'], dates = ['2026-01-01', '2026-01-28']): GoalV2 => ({
  id: 'goal', title: 'Test', scopeId: 'scope', startDate: dates[0], endDate: dates[1], status: 'active',
  items, order: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2
});

const metric = (id: string, overrides: Partial<Extract<GoalV2['items'][number], { kind: 'log_metric' }>> = {}) => ({
  id, title: id, kind: 'log_metric' as const, metric: 'duration_raw' as const, targetValue: 3600, weight: 1, order: 0, ...overrides
});

const log = (id: string, startTime: string, endTime: string, duration: number): Log => ({
  id, activityId: 'activity', categoryId: 'category', startTime: new Date(startTime).getTime(), endTime: new Date(endTime).getTime(), duration, scopeIds: ['scope']
});

describe('evaluateGoal', () => {
  it('clips cross-midnight time to the target window', () => {
    const goal = makeGoal([metric('hours', { startDate: '2026-01-02', endDate: '2026-01-02' })], ['2026-01-02', '2026-01-02']);
    const result = evaluateGoal(goal, { todos: [], logs: [log('overnight', '2026-01-01T23:00:00', '2026-01-02T01:00:00', 7200)] }, new Date('2026-01-02T12:00:00'));
    expect(result.items[0].current).toBe(3600);
    expect(result.items[0].details.buckets?.reduce((sum, bucket) => sum + bucket.value, 0)).toBe(3600);
    expect(result.items[0].details.matchedRecordCount).toBe(1);
    expect('records' in result.items[0].details).toBe(false);
  });

  it('keeps migrated activity ID filters exact when the activity catalog has changed', () => {
    const goal = makeGoal([metric('filtered', { filterActivityIds: ['other-activity'] })]);
    const result = evaluateGoal(goal, { todos: [], logs: [log('record', '2026-01-02T10:00:00', '2026-01-02T11:00:00', 3600)] }, new Date('2026-01-02T12:00:00'));
    expect(result.items[0].current).toBe(0);
  });

  it('applies the optional goal scope requirement per metric while honoring expression filters', () => {
    const goal = makeGoal([
      metric('default', { filterExpression: 'writing' }),
      metric('cross-scope', { requireGoalScope: false, filterExpression: 'writing' }),
      metric('explicit-scope', { requireGoalScope: false, filterExpression: 'writing %Other' })
    ]);
    const record = { ...log('base', '2026-01-02T10:00:00', '2026-01-02T11:00:00', 3600), note: 'writing' };
    const outsidePeriod = log('outside-period', '2026-02-02T10:00:00', '2026-02-02T11:00:00', 3600);
    const logs = [
      { ...record, id: 'goal-scope' },
      { ...record, id: 'other-scope', scopeIds: ['other'] },
      { ...record, id: 'unlinked', scopeIds: undefined },
      { ...record, id: 'wrong-note', note: 'reading' },
      { ...record, id: 'planned', isPlanned: true },
      { ...outsidePeriod, note: 'writing' }
    ];
    const context = { logs, todos: [], scopes: [{ id: 'other', name: 'Other', icon: '', themeColor: '', isArchived: false, order: 0 }] };
    const result = evaluateGoal(goal, context, new Date('2026-01-03T12:00:00'));
    expect(result.items.map((item) => item.current)).toEqual([3600, 10800, 3600]);
    const associations = buildGoalLogAssociations(logs, [goal], context);
    expect([...associations].map(([id, entries]) => [id, entries.map(({ itemId }) => itemId)])).toEqual([
      ['goal-scope', ['default', 'cross-scope']],
      ['other-scope', ['cross-scope', 'explicit-scope']],
      ['unlinked', ['cross-scope']]
    ]);
  });

  it('keeps migrated todo-category ID filters exact when the category catalog has changed', () => {
    const item = { id: 'tasks', title: 'Tasks', kind: 'todo_project' as const, mode: 'filter_count' as const, targetValue: 1, filterTodoCategories: ['other-category'], weight: 1, order: 0 };
    const todos = [{ id: 'done', title: 'Task', categoryId: 'todo-category', isCompleted: true, completedAt: '2026-01-02T12:00:00.000Z', defaultScopeIds: ['scope'] }];
    const result = evaluateGoal(makeGoal([item]), { logs: [], todos }, new Date('2026-01-02T13:00:00'));
    expect(result.items[0].current).toBe(0);
  });

  it('distinguishes expression matches from counted completions and groups them by stage', () => {
    const item = {
      id: 'tasks', title: 'Tasks', kind: 'todo_project', mode: 'filter_count', targetValue: 6, filterExpression: '@写作', weight: 1, order: 0,
      checkpoints: [
        { id: 'first', title: 'First', startDate: '2026-01-01', endDate: '2026-01-07', targetValue: 2 },
        { id: 'second', title: 'Second', startDate: '2026-01-08', endDate: '2026-01-14', targetValue: 3 }
      ]
    } satisfies GoalV2['items'][number];
    const base = { title: '写作', categoryId: 'todo-category', isCompleted: true, completedAt: '2026-01-02T12:00:00', defaultScopeIds: ['scope'] };
    const todos = [
      { ...base, id: 'first' },
      { ...base, id: 'second', completedAt: '2026-01-08T00:00:00' },
      { ...base, id: 'outside', completedAt: '2026-02-01T12:00:00' },
      { ...base, id: 'pending', isCompleted: false, completedAt: undefined },
      { ...base, id: 'other-scope', defaultScopeIds: ['other'] },
      { ...base, id: 'wrong-title', title: '阅读' }
    ];
    const goal = makeGoal([item]);
    expect(previewTodoProjectMatches(goal.scopeId, item, { todos }, goal)).toEqual({ matched: 5, completed: 2 });
    const { items: [result] } = evaluateGoal(goal, { logs: [], todos }, new Date('2026-01-09T12:00:00'));
    expect(result.current).toBe(2);
    expect(result.details.leafTodoIds).toEqual(['first', 'second']);
    expect(result.details.checkpoints).toMatchObject([
      { current: 1, targetValue: 2, isCurrent: false },
      { current: 1, targetValue: 3, isCurrent: true }
    ]);
  });

  it('keeps zero-quota stages neutral and limits their completions to the statistics range', () => {
    const item = {
      id: 'todo', title: 'Todo', kind: 'todo_project', mode: 'filter_count', targetValue: 1, weight: 1, order: 0,
      checkpointAllocation: 'weighted',
      checkpoints: [{ id: 'first', title: 'First', startDate: '2025-12-29', endDate: '2026-01-04', targetValue: 0 }]
    } satisfies GoalV2['items'][number];
    const base = { title: 'Task', categoryId: 'todos', isCompleted: true, defaultScopeIds: ['scope'] };
    const todos = [
      { ...base, id: 'outside', completedAt: '2025-12-31T12:00:00' },
      { ...base, id: 'inside', completedAt: '2026-01-03T12:00:00' }
    ];
    const { items: [result] } = evaluateGoal(makeGoal([item]), { logs: [], todos }, new Date('2026-01-04T12:00:00'));
    expect(result.current).toBe(1);
    expect(result.details.checkpoints).toMatchObject([{ current: 1, targetValue: 0, behind: false }]);
  });

  it('counts completed todos across scopes only when the goal scope requirement is disabled', () => {
    const item = {
      id: 'todo', title: 'Todo', kind: 'todo_project', mode: 'filter_count', targetValue: 5, weight: 1, order: 0,
      filterExpression: '@写作', startDate: '2026-01-03', endDate: '2026-01-04',
      checkpoints: [{ id: 'stage', title: 'Stage', startDate: '2026-01-03', endDate: '2026-01-04', targetValue: 5 }]
    } satisfies GoalV2['items'][number];
    const base = { title: '写作', categoryId: 'todos', isCompleted: true, completedAt: '2026-01-04T23:59:59' };
    const todos = [
      { ...base, id: 'same-scope', defaultScopeIds: ['scope'] },
      { ...base, id: 'unlinked' },
      { ...base, id: 'other-scope', defaultScopeIds: ['other'] },
      { ...base, id: 'wrong-title', title: '阅读' },
      { ...base, id: 'outside', completedAt: '2026-01-05T00:00:00' },
      { ...base, id: 'pending', isCompleted: false },
      { ...base, id: 'abandoned', abandonedAt: base.completedAt }
    ];
    const goal = makeGoal([item]);
    const crossScope = { ...item, requireGoalScope: false };
    const context = {
      logs: [], todos,
      scopes: [{ id: 'other', name: 'Other', icon: '', themeColor: '', isArchived: false, order: 0 }]
    };
    expect(previewTodoProjectMatches(goal.scopeId, item, context, item)).toEqual({ matched: 6, completed: 1 });
    expect(evaluateGoal(goal, context).items[0].details.leafTodoIds).toEqual(['same-scope']);
    expect(previewTodoProjectMatches(goal.scopeId, crossScope, context, item)).toEqual({ matched: 6, completed: 3 });
    const { items: [result, explicitScopeResult] } = evaluateGoal({ ...goal, items: [crossScope,
      { ...crossScope, id: 'explicit-scope', filterExpression: '@写作 %Other' }
    ] }, context);
    expect(result.current).toBe(3);
    expect(result.details.leafTodoIds).toEqual(['same-scope', 'unlinked', 'other-scope']);
    expect(result.details.checkpoints).toMatchObject([{ current: 3 }]);
    expect(explicitScopeResult.details.leafTodoIds).toEqual(['other-scope']);
  });

  it('returns bounded period aggregates rather than retaining one detail row per log', () => {
    const start = new Date('2026-01-01T10:00:00').getTime();
    const logs = Array.from({ length: 120 }, (_, index) => ({
      id: `log-${index}`,
      activityId: 'activity',
      categoryId: 'category',
      startTime: start + index * 86400000,
      endTime: start + index * 86400000 + 1800000,
      duration: 1800,
      scopeIds: ['scope']
    }));
    const goal = makeGoal([metric('hours')], ['2026-01-01', '2026-04-30']);
    const result = evaluateGoal(goal, { todos: [], logs }, new Date('2026-04-30T12:00:00'));
    const detail = result.items[0].details;

    expect(result.items[0].current).toBe(120 * 1800);
    expect(detail.matchedRecordCount).toBe(120);
    expect(detail.activeDays).toBe(120);
    expect(detail.buckets).toHaveLength(12);
    expect(detail.buckets?.reduce((sum, bucket) => sum + bucket.value, 0)).toBe(result.items[0].current);
    expect(detail).not.toHaveProperty('records');
    expect(detail).not.toHaveProperty('matchedLogIds');
  });

  it('does not sum overlapping positive checkpoints into the total', () => {
    const item = metric('hours', {
      targetValue: 7200,
      checkpoints: [
        { id: 'a', title: 'A', startDate: '2026-01-01', endDate: '2026-01-10', targetValue: 3600 },
        { id: 'b', title: 'B', startDate: '2026-01-05', endDate: '2026-01-15', targetValue: 3600 }
      ]
    });
    const goal = makeGoal([item]);
    const result = evaluateGoal(goal, { todos: [], logs: [log('one', '2026-01-06T10:00:00', '2026-01-06T12:00:00', 7200)] }, new Date('2026-01-06T13:00:00'));
    expect(result.items[0].current).toBe(7200);
    expect(result.items[0].progress).toBe(100);
    expect(result.items[0].details.checkpoints).toMatchObject([{ id: 'a', current: 7200 }, { id: 'b', current: 7200 }]);
  });

  it('scores limit phases continuously and weights them by calendar duration', () => {
    const item = metric('limit', {
      metric: 'duration_limit', targetValue: 18000,
      checkpoints: [
        { id: 'w1', title: 'W1', startDate: '2026-01-01', endDate: '2026-01-07', targetValue: 18000 },
        { id: 'w2', title: 'W2', startDate: '2026-01-08', endDate: '2026-01-14', targetValue: 18000 },
        { id: 'w3', title: 'W3', startDate: '2026-01-15', endDate: '2026-01-21', targetValue: 18000 },
        { id: 'w4', title: 'W4', startDate: '2026-01-22', endDate: '2026-01-28', targetValue: 18000 }
      ]
    });
    const another = { id: 'milestone', title: 'Milestone', kind: 'manual_milestone' as const, inputType: 'stages' as const, weight: 1, order: 1, stages: Array.from({ length: 4 }, (_, i) => ({ id: `s${i}`, title: `S${i}`, weight: 1, isCompleted: i < 3 })) };
    const logs = [
      log('w1', '2026-01-02T00:00:00', '2026-01-02T04:00:00', 14400),
      log('w2', '2026-01-09T00:00:00', '2026-01-09T06:00:00', 21600),
      log('w3', '2026-01-16T00:00:00', '2026-01-16T02:30:00', 9000)
    ];
    const goal = makeGoal([item, another]);
    const result = evaluateGoal(goal, { todos: [], logs }, new Date('2026-01-18T12:00:00'));
    expect(result.items[0].progress).toBeCloseTo(57.5);
    expect(result.progress).toBeCloseTo(66.25);
    const zeroed = evaluateGoal(goal, { todos: [], logs: [...logs, log('w2-double', '2026-01-10T00:00:00', '2026-01-10T10:00:00', 36000)] }, new Date('2026-01-18T12:00:00'));
    expect((zeroed.items[0].details.stages as Array<{ id: string; score: number }>).find((stage) => stage.id === 'w2')?.score).toBe(0);
  });

  it('caps each item before weighted aggregation and computes weighted milestones', () => {
    const goal = makeGoal([
      metric('over', { targetValue: 3600 }),
      { id: 'milestone', title: 'Milestone', kind: 'manual_milestone', inputType: 'stages', weight: 1, order: 1, stages: [
        { id: 'a', title: 'A', isCompleted: true, weight: 1 },
        { id: 'b', title: 'B', isCompleted: true, weight: 1 },
        { id: 'c', title: 'C', isCompleted: false, weight: 2 }
      ] }
    ]);
    const result = evaluateGoal(goal, { todos: [], logs: [log('double', '2026-01-02T00:00:00', '2026-01-02T02:00:00', 7200)] }, new Date('2026-01-03T00:00:00'));
    expect(result.items[1].progress).toBe(50);
    expect(result.progress).toBe(75);
  });

  it('counts both local days touched by a cross-midnight log', () => {
    const item = metric('days', { metric: 'frequency_days', targetValue: 2 });
    const goal = makeGoal([item], ['2026-01-01', '2026-01-02']);
    const result = evaluateGoal(goal, { todos: [], logs: [log('overnight', '2026-01-01T23:00:00', '2026-01-02T01:00:00', 7200)] }, new Date('2026-01-02T12:00:00'));
    expect(result.items[0].current).toBe(2);
  });

  it('uses a weekly repeat rule when calculating expected habit check-ins', () => {
    const goal = makeGoal([{ id: 'habit-item', title: 'Weekly habit', kind: 'habit_rate', habitId: 'weekly-check', targetRate: 1, weight: 1, order: 0 }], ['2026-01-01', '2026-01-14']);
    const result = evaluateGoal(goal, {
      logs: [],
      todos: [],
      dailyReviews: [],
      checkTemplates: [{ id: 'template', title: 'Habits', enabled: true, order: 0, isDaily: true, items: [{ id: 'weekly-check', content: 'Weekly', repeatRule: { frequency: 'weekly', weekdays: [1] } }] }]
    }, new Date('2026-01-14T12:00:00'));
    expect(result.items[0].target).toBe(2);
    expect(result.items[0].details.habit?.phases).toEqual([]);
  });

  it('counts only non-abandoned todo leaves and calculates a daily-check target against the full period', () => {
    const parent = { id: 'parent', categoryId: 'todo-category', title: 'Project', isCompleted: false };
    const todos = [
      parent,
      { ...parent, id: 'done', parentTodoId: 'parent', isCompleted: true },
      { ...parent, id: 'open', parentTodoId: 'parent' },
      { ...parent, id: 'abandoned', parentTodoId: 'parent', abandonedAt: '2026-01-01T00:00:00.000Z' }
    ];
    const project = { id: 'project', title: 'Project', kind: 'todo_project' as const, mode: 'bound_parent_todo' as const, parentTodoId: 'parent', weight: 1, order: 0 };
    const habit = { id: 'habit', title: 'Habit', kind: 'habit_rate' as const, habitId: 'check', targetRate: 0.8, weight: 1, order: 1 };
    const goal = makeGoal([project, habit], ['2026-01-01', '2026-01-30']);
    const result = evaluateGoal(goal, {
      todos,
      logs: [],
      dailyReviews: [{ id: 'review', date: '2026-01-01', createdAt: 1, updatedAt: 1, answers: [], checkItems: [{ id: 'check', content: 'Habit', isCompleted: true }] }]
    }, new Date('2026-01-01T12:00:00'));
    expect(result.items[0].current).toBe(1);
    expect(result.items[0].target).toBe(2);
    expect(result.items[0].progress).toBe(50);
    expect(result.items[1].current).toBe(1);
    expect(result.items[1].target).toBe(24);
    expect(result.items[1].progress).toBeCloseTo(100 / 24);
    expect(result.items[1].details.habit?.rate).toBe(1);
  });

  it('covers a full year in twelve saved phases and distinguishes future phases from zero completion', () => {
    const range = { startDate: '2028-01-01', endDate: '2028-12-31' };
    const phases = splitGoalMetricCheckpoints(range, 'month').map((phase) => ({ ...phase, id: phase.startDate }));
    const goal = makeGoal([{ id: 'habit', title: 'Habit', kind: 'habit_rate', habitId: 'check', targetRate: 0.8, weight: 1, order: 0, phases }], [range.startDate, range.endDate]);
    const { target, details } = evaluateGoal(goal, { logs: [], todos: [] }, new Date('2028-03-12T12:00:00')).items[0];
    expect(target).toBe(293);
    expect(details.habit?.phases).toHaveLength(12);
    expect(details.habit?.phases.reduce((total, phase) => total + phase.scheduled, 0)).toBe(366);
    expect(details.habit?.phases[0]).toMatchObject({ status: 'ended', rate: 0 });
    expect(details.habit?.phases[2]).toMatchObject({ status: 'current', scheduledToDate: 12, rate: 0 });
    expect(details.habit?.phases.at(-1)).toMatchObject({ endDate: '2028-12-31', status: 'upcoming', rate: null });
  });

  it('does not generate phase data from an old habit period preference alone', () => {
    const habit = { id: 'habit', title: 'Habit', kind: 'habit_rate' as const, habitId: 'check', targetRate: 0.8, weight: 1, order: 0, phaseMode: 'month' };
    const goal = makeGoal([habit], ['2020-01-01', '2030-12-31']);
    const result = evaluateGoal(goal, { logs: [], todos: [] }, new Date('2025-06-15T12:00:00')).items[0];
    expect(result.details.habit?.phases).toEqual([]);
    expect(result.details.expected).toBe(4018);
  });

  it('moves quota between scheduled habit phases without spending the uncovered share', () => {
    const range = ['2026-01-05', '2026-02-01'] as const;
    const phases = [
      { id: 'early', title: 'Early', startDate: '2026-01-05', endDate: '2026-01-18' },
      { id: 'later', title: 'Later', startDate: '2026-01-19', endDate: '2026-01-25' },
      { id: 'weekend', title: 'Weekend', startDate: '2026-01-31', endDate: '2026-02-01' }
    ];
    const habit = { id: 'habit', title: 'Habit', kind: 'habit_rate' as const, habitId: 'check', targetRate: 0.8, weight: 1, order: 0 };
    const context = { logs: [], todos: [], checkTemplates: [
      { id: 'template', title: 'Habits', enabled: true, order: 0, isDaily: true, items: [{ id: 'check', content: 'Habit', repeatRule: { frequency: 'weekly' as const, weekdays: [1, 3, 5] } }] }
    ] };
    const now = new Date('2026-01-20T12:00:00');
    const results = (item: typeof habit & { phases: Array<(typeof phases)[number] & { quotaWeight?: number }> }) =>
      evaluateGoal(makeGoal([item], [...range]), context, now).items[0];
    const baseline = results({ ...habit, phases });
    const adjusted = results({ ...habit, phases: phases.map((phase, index) => ({ ...phase, quotaWeight: [180, 60, 180][index] })) });
    expect(baseline.details.habit?.phases.map(({ required }) => required)).toEqual([5, 3, 0]);
    expect(adjusted.details.habit?.phases).toMatchObject([
      { scheduled: 6, required: 6, targetRate: 1 },
      { scheduled: 3, required: 2, targetRate: expect.closeTo(0.4) },
      { scheduled: 0, required: 0, targetRate: null }
    ]);
    expect(adjusted.details.expected).toBe(12);
    expect(adjusted.target).toBe(10);
    expect(adjusted.progress).toBe(baseline.progress);
  });

  it('marks the final phase ended after the goal deadline', () => {
    const goal = makeGoal([{ id: 'habit', title: 'Habit', kind: 'habit_rate', habitId: 'check', targetRate: 0.8, weight: 1, order: 0,
      phases: [{ id: 'last', title: 'Last', startDate: '2026-01-01', endDate: '2026-01-14' }]
    }], ['2026-01-01', '2026-01-14']);
    const phase = evaluateGoal(goal, { logs: [], todos: [] }, new Date('2026-01-16T12:00:00')).items[0].details.habit?.phases.at(-1);
    expect(phase).toMatchObject({ endDate: '2026-01-14', status: 'ended' });
  });

  it('keeps the original repeat cadence and overall totals across custom phase boundaries', () => {
    const goal = makeGoal([{ id: 'habit', title: 'Habit', kind: 'habit_rate', habitId: 'check', targetRate: 0.8, weight: 1, order: 0, phases: [
      { id: 'later', title: 'Later', startDate: '2026-01-08', endDate: '2026-01-14' },
      { id: 'first', title: 'First', startDate: '2026-01-01', endDate: '2026-01-07' }
    ] }]);
    const review = (id: string, date: string) => ({ id, date, createdAt: 1, updatedAt: 1, answers: [], checkItems: [{ id: 'check', content: 'Habit', isCompleted: true }] });
    const context = {
      logs: [], todos: [],
      dailyReviews: [review('a', '2026-01-05'), review('duplicate', '2026-01-05'), review('b', '2026-01-12'), review('future', '2026-01-19')],
      checkTemplates: [{ id: 'template', title: 'Habits', enabled: true, order: 0, isDaily: true, items: [{ id: 'check', content: 'Habit', repeatRule: { frequency: 'weekly' as const, interval: 2, weekdays: [1] } }] }]
    };
    const now = new Date('2026-01-16T12:00:00');
    const { current, target, details } = evaluateGoal(goal, context, now).items[0];
    expect({ current, target }).toEqual({ current: 1, target: 2 });
    expect(details.habit?.rate).toBe(1);
    const wide = details.habit?.getRecentDays(30);
    expect(wide).toHaveLength(16);
    expect(wide?.[0]?.date).toBe('2026-01-01');
    expect(wide?.at(-1)?.date).toBe('2026-01-16');
    expect(details.habit?.getRecentDays(7)).toEqual(wide?.slice(-7));
    expect(wide?.filter((day) => day.status === 'completed')).toEqual([{ date: '2026-01-05', status: 'completed' }]);
    expect(wide?.find((day) => day.date === '2026-01-12')?.status).toBe('unscheduled');
    expect(details.habit?.phases).toMatchObject([
      { id: 'first', status: 'ended', scheduled: 1, required: 1, rate: 1 },
      { id: 'later', status: 'ended', scheduled: 0, completed: 0, rate: null }
    ]);
  });

  it('includes nested descendants for project investment but counts only non-abandoned leaves', () => {
    const todos = [
      { id: 'parent', categoryId: 'todo-category', title: 'Project', isCompleted: false },
      { id: 'child', categoryId: 'todo-category', title: 'Child', parentTodoId: 'parent', isCompleted: false },
      { id: 'leaf', categoryId: 'todo-category', title: 'Leaf', parentTodoId: 'child', isCompleted: true },
      { id: 'abandoned', categoryId: 'todo-category', title: 'Abandoned', parentTodoId: 'parent', isCompleted: true, abandonedAt: '2026-01-02T00:00:00Z' }
    ];
    const project = { id: 'project', title: 'Project', kind: 'todo_project' as const, mode: 'bound_parent_todo' as const, parentTodoId: 'parent', weight: 1, order: 0 };
    const result = evaluateGoal(makeGoal([project]), { todos, logs: [
      { ...log('parent-log', '2026-01-02T00:00:00', '2026-01-02T01:00:00', 3600), linkedTodoId: 'parent' },
      { ...log('leaf-log', '2026-01-02T00:00:00', '2026-01-02T02:00:00', 7200), linkedTodoId: 'leaf' }
    ] }, new Date('2026-01-03T00:00:00'));
    expect(result.items[0]).toMatchObject({ current: 1, target: 1, progress: 100 });
    expect(result.items[0].details.investedSeconds).toBe(10800);
    expect(result.items[0].details.abandonedTodoIds).toEqual(['abandoned']);
  });

  it('uses the deadline boundary for failed status and reaches completed as soon as all items finish', () => {
    const goal = makeGoal([metric('hours', { targetValue: 1 })], ['2026-01-01', '2026-01-01']);
    const context = { todos: [], logs: [log('done', '2026-01-01T10:00:00', '2026-01-01T11:00:00', 3600)] };
    expect(evaluateGoal(goal, context, new Date('2026-01-01T12:00:00')).status).toBe('completed');
    expect(evaluateGoal(goal, { todos: [], logs: [] }, new Date('2026-01-02T00:00:00')).status).toBe('failed');
  });

  it('reopens a saved completed goal when its target increases before the deadline', () => {
    const goal: GoalV2 = { ...makeGoal([metric('hours', { targetValue: 7200 })]), status: 'completed', completedAt: '2026-01-02T11:00:00' };
    const context = { todos: [], logs: [log('done', '2026-01-02T10:00:00', '2026-01-02T11:00:00', 3600)] };
    expect(evaluateGoal(goal, context, new Date('2026-01-02T12:00:00'))).toMatchObject({ progress: 50, status: 'active' });
    expect(evaluateGoal(goal, context, new Date('2026-01-29T00:00:00')).status).toBe('failed');
  });

  it('reopens a saved failed goal when its deadline is extended', () => {
    const goal: GoalV2 = { ...makeGoal([metric('hours')]), status: 'failed', failedAt: '2026-01-03T00:00:00' };
    const now = new Date('2026-01-04T12:00:00');
    expect(evaluateGoal(goal, { logs: [], todos: [] }, now).status).toBe('active');
  });
});

/**
 * @file goalLogAssociations.test.ts
 * @input Goal rules, todo hierarchy, and logs
 * @output Behavior coverage for automatically derived timeline goal labels
 * @pos Utility Test (Goal Timeline)
 */
import { describe, expect, it } from 'vitest';
import type { GoalV2, Log, TodoItem } from '../types';
import { buildGoalLogAssociations } from './goalLogAssociations';

const makeGoal = (items: GoalV2['items'], patch: Partial<GoalV2> = {}): GoalV2 => ({
  id: 'goal-1', title: 'Run regularly', scopeId: 'scope-1', startDate: '2026-01-01', endDate: '2026-01-31', status: 'active',
  items, order: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2, ...patch
});

const makeLog = (id: string, patch: Partial<Log> = {}): Log => ({
  id, activityId: 'activity-1', categoryId: 'category-1', startTime: new Date('2026-01-12T10:00:00').getTime(),
  endTime: new Date('2026-01-12T11:00:00').getTime(), duration: 3600, scopeIds: ['scope-1'], ...patch
});

describe('buildGoalLogAssociations', () => {
  it('uses the metric scope, filter, and date window used by goal progress', () => {
    const goal = makeGoal([{
      id: 'metric-1', title: 'Writing hours', kind: 'log_metric', metric: 'duration_raw', targetValue: 3600,
      weight: 1, order: 0, startDate: '2026-01-10', endDate: '2026-01-20'
    }]);
    const logs = [
      makeLog('included'),
      makeLog('wrong-scope', { scopeIds: ['scope-2'] }),
      makeLog('outside-window', { startTime: new Date('2026-01-22T10:00:00').getTime(), endTime: new Date('2026-01-22T11:00:00').getTime() }),
      makeLog('planned', { isPlanned: true })
    ];

    const associations = buildGoalLogAssociations(logs, [goal], { logs, todos: [], scopes: [] });

    expect(associations.get('included')).toMatchObject([{ goalId: goal.id, itemId: 'metric-1' }]);
    expect(associations.has('wrong-scope')).toBe(false);
    expect(associations.has('outside-window')).toBe(false);
    expect(associations.has('planned')).toBe(false);
  });

  it('links logs attached to any descendant of a bound parent todo', () => {
    const goal = makeGoal([{
      id: 'project-1', title: 'Training project', kind: 'todo_project', mode: 'bound_parent_todo', parentTodoId: 'parent', weight: 1, order: 0
    }]);
    const todos = [
      { id: 'parent', title: 'Training', categoryId: 'category-1', isCompleted: false, createdAt: 1 },
      { id: 'child', title: 'Run', categoryId: 'category-1', parentTodoId: 'parent', isCompleted: false, createdAt: 1 },
      { id: 'abandoned', title: 'Old run', categoryId: 'category-1', parentTodoId: 'parent', abandonedAt: '2026-01-12T00:00:00.000Z', isCompleted: false, createdAt: 1 }
    ] satisfies TodoItem[];
    const logs = [makeLog('child-log', { linkedTodoId: 'child' }), makeLog('abandoned-log', { linkedTodoId: 'abandoned' })];

    const associations = buildGoalLogAssociations(logs, [goal], { logs, todos, scopes: [] });

    expect(associations.get('child-log')).toMatchObject([{ goalId: goal.id, itemId: 'project-1' }]);
    expect(associations.get('abandoned-log')).toMatchObject([{ goalId: goal.id, itemId: 'project-1' }]);
  });
});

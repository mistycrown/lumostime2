/**
 * @file goalUtils.test.ts
 * @input Goal date range keys
 * @output Regression coverage for inclusive local-calendar goal boundaries
 * @pos Test (goal utilities)
 * @description Verifies that goal ranges include the full local start and end dates.
 * @updated 2026-07-21: Added inclusive local-day boundary coverage.
 * @updated 2026-11-03: Cover multi-tag OR selection, legacy ID matching, and todo completion boundaries.
 *
 * Once I am updated, be sure to update my header comment and the folder's md.
 */
import { describe, expect, test } from 'vitest';
import { calculateGoalProgress, getGoalDateRange, getGoalFilterExpression, updateGoalFilterTags } from './goalUtils';
import { calculateMajorGoalProgress } from './majorGoalUtils';
import { parseFilterExpression } from './filterUtils';
import type { Category, Goal, Log, MajorGoal, Scope, TodoCategory, TodoItem } from '../types';

describe('getGoalDateRange', () => {
  test('includes the full local start and end dates', () => {
    const { start, end } = getGoalDateRange('2026-07-21', '2026-07-25');

    expect(start).toBe(new Date(2026, 6, 21, 0, 0, 0, 0).getTime());
    expect(end).toBe(new Date(2026, 6, 25, 23, 59, 59, 999).getTime());
    expect(start).toBeLessThanOrEqual(new Date(2026, 6, 21, 0, 0, 0, 0).getTime());
    expect(end).toBeGreaterThanOrEqual(new Date(2026, 6, 25, 23, 59, 59, 999).getTime());
  });
});

describe('goal filter expressions', () => {
  const categories = [{ id: 'cat', name: '工作', icon: '', themeColor: '', activities: [
    { id: 'read', name: '阅读', icon: 'R', color: '' },
    { id: 'write', name: '写作', icon: 'W', color: '' },
    { id: 'speed-read', name: '快速阅读', icon: 'S', color: '' }
  ] }] as Category[];
  const scopes = [{ id: 'scope', name: '学习', themeColor: '' }] as Scope[];
  const todoCategories = [{ id: 'todo-cat', name: '项目', icon: 'T' }, { id: 'personal', name: '个人', icon: 'P' }] as TodoCategory[];
  const goal = (patch: Partial<Goal> = {}): Goal => ({ id: 'g', title: '目标', scopeId: 'scope', metric: 'duration_raw', targetValue: 3600, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active', ...patch });
  const log = (activityId: string, patch: Partial<Log> = {}): Log => ({
    id: activityId, activityId, categoryId: 'cat', scopeIds: ['scope'],
    startTime: new Date(2026, 1, 1).getTime(), endTime: new Date(2026, 1, 1, 1).getTime(), duration: 3600, ...patch
  });

  test('falls back to legacy activity and todo category filters', () => {
    expect(getGoalFilterExpression(goal({ filterActivityIds: ['read'] }), categories, todoCategories)).toBe('#阅读');
    expect(getGoalFilterExpression(goal({ filterTodoCategories: ['todo-cat'] }), categories, todoCategories)).toBe('@项目');
  });

  test('converts each legacy multi-selection to an OR group', () => {
    expect(getGoalFilterExpression(goal({ filterActivityIds: ['read', 'write'], filterTodoCategories: ['todo-cat', 'personal'] }), categories, todoCategories))
      .toBe('#阅读 OR #写作 @项目 OR @个人');
    expect(getGoalFilterExpression(goal({ filterExpression: '#阅读 AND #写作', filterActivityIds: ['read', 'write'] }), categories, todoCategories))
      .toBe('#阅读 AND #写作');
  });

  test('preserves exact legacy activity IDs before editing, even without category metadata', () => {
    const legacy = goal({ filterActivityIds: ['read', 'write'] });
    const logs = [log('read'), log('write'), log('speed-read'), log('read', { id: 'wrong-scope', scopeIds: ['other'] })];
    expect(calculateGoalProgress(legacy, logs, [], categories).current).toBe(7200);
    expect(calculateGoalProgress(legacy, logs, []).current).toBe(7200);
  });

  test('counts either legacy tag after conversion and saving for goals and major goals', () => {
    const legacy = goal({ filterActivityIds: ['read', 'write'] });
    const saved = { ...legacy, filterExpression: getGoalFilterExpression(legacy, categories, todoCategories) };
    const logs = [log('read'), log('write'), log('unrelated'), log('read', { id: 'planned', isPlanned: true })];
    expect(calculateGoalProgress(saved, logs, [], categories, scopes, todoCategories).current).toBe(7200);
    expect(calculateMajorGoalProgress(saved as MajorGoal, [], logs, [], categories, scopes, todoCategories).current).toBe(7200);
    expect(calculateMajorGoalProgress(legacy as MajorGoal, [], logs, [], categories, scopes, todoCategories).current).toBe(7200);
  });

  test('picker selections match either tag while retaining other conditions', () => {
    const expression = updateGoalFilterTags('#阅读 %学习 深度 -草稿', ['read', 'write'], categories);
    const selectedGoal = goal({ filterExpression: expression });
    expect(parseFilterExpression(expression).tags).toEqual([['阅读', '写作']]);
    expect(calculateGoalProgress(selectedGoal, [
      log('read', { note: '深度' }), log('write', { note: '深度' }),
      log('write', { id: 'excluded', note: '深度 草稿' }), log('read', { id: 'missing-note' }),
      log('read', { id: 'wrong-scope', scopeIds: ['other'], note: '深度' })
    ], [], categories, scopes, todoCategories).current).toBe(7200);
  });

  test('deselects and clears tags including inherited OR prefixes without losing manual conditions', () => {
    const expression = '#阅读 OR 写作 %学习 OR %工作 @项目 -#快速阅读 深度 OR 专注 -草稿 ^🌸';
    const initial = parseFilterExpression(expression);
    const deselected = parseFilterExpression(updateGoalFilterTags(expression, ['write'], categories));
    expect(deselected).toEqual({ ...initial, tags: [['写作']] });
    expect(parseFilterExpression(updateGoalFilterTags(expression, [], categories))).toEqual({ ...initial, tags: [] });
    expect(parseFilterExpression(updateGoalFilterTags('#工作 #读', ['write'], categories)).tags).toEqual([['工作', '读', '写作']]);
  });

  test('legacy todo categories remain OR alternatives with completion dates enforced after saving', () => {
    const legacy = goal({ metric: 'task_count', filterTodoCategories: ['todo-cat', 'personal'] });
    const saved = { ...legacy, filterExpression: getGoalFilterExpression(legacy, categories, todoCategories) };
    const todo = (id: string, categoryId: string, patch: Partial<TodoItem> = {}): TodoItem => ({
      id, title: id, categoryId, isCompleted: true, defaultScopeIds: ['scope'],
      completedAt: new Date(2026, 1, 1).toISOString(), ...patch
    } as TodoItem);
    const todos = [todo('project', 'todo-cat'), todo('personal', 'personal'), todo('other', 'other'),
      todo('past', 'todo-cat', { completedAt: new Date(2025, 11, 31).toISOString() }),
      todo('missing-date', 'todo-cat', { completedAt: undefined }), todo('unfinished', 'todo-cat', { isCompleted: false })];
    expect(calculateGoalProgress(legacy, [], todos, categories, scopes, todoCategories).current).toBe(2);
    expect(calculateGoalProgress(saved, [], todos, categories, scopes, todoCategories).current).toBe(2);
    expect(calculateMajorGoalProgress(saved as MajorGoal, [], [], todos, categories, scopes, todoCategories).current).toBe(2);
  });

  test('matches mixed expressions while retaining the base scope', () => {
    const logs = [
      { id: 'match', activityId: 'read', categoryId: 'cat', scopeIds: ['scope'], startTime: new Date(2026, 1, 1).getTime(), endTime: new Date(2026, 1, 1, 1).getTime(), duration: 3600, note: '深度' },
      { id: 'wrong-scope', activityId: 'read', categoryId: 'cat', scopeIds: ['other'], startTime: new Date(2026, 1, 1).getTime(), endTime: new Date(2026, 1, 1, 1).getTime(), duration: 3600, note: '深度' }
    ];
    expect(calculateGoalProgress(goal({ filterExpression: '#阅读 %学习 深度' }), logs, [], categories, scopes, todoCategories).current).toBe(3600);
  });
});

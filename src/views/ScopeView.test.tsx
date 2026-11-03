/**
 * @file ScopeView.test.tsx
 * @input Scope index goals, series rules, records and filter context
 * @output Regression coverage for matching index/detail progress and inherited goal alerts
 * @pos View test
 * @updated 2026-11-03: Verify compact cards use detail-card filter context and current series inheritance.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category, Goal, Log, MajorGoal, Scope, TodoCategory, TodoItem } from '../types';
import { GoalCard } from '../components/GoalCard';
import { applyMajorGoalInheritance } from '../utils/goalInheritanceUtils';
import { ScopeView } from './ScopeView';

const alerts = vi.hoisted(() => ({ items: [] as Array<{ goal: Goal; statusInfo: { progress: { current: number }; isCompleted: boolean } }> }));
vi.mock('../components/IconRenderer', () => ({ IconRenderer: () => null }));
vi.mock('../components/GoalStatusAlert', () => ({ GoalStatusAlert: (props: typeof alerts.items[number]) => {
  alerts.items.push(props);
  return null;
} }));

const scopes = [{ id: 'scope', name: '学习', icon: '', order: 0 }] as Scope[];
const categories = [{ id: 'cat', name: '活动', activities: [
  { id: 'read', name: '阅读' }, { id: 'write', name: '写作' }
] }] as Category[];
const todoCategories = [{ id: 'project', name: '项目' }, { id: 'personal', name: '个人' }] as TodoCategory[];
const todos = [{ id: 'todo', title: '完成文章', categoryId: 'project', isCompleted: true,
  defaultScopeIds: ['scope'], completedAt: new Date(2026, 9, 1).toISOString() }] as TodoItem[];
const record = (id: string, activityId: string, patch: Partial<Log> = {}): Log => ({
  id, activityId, categoryId: 'cat', scopeIds: ['scope'], note: '深度', linkedTodoId: 'todo',
  startTime: new Date(2026, 9, 1, 9).getTime(), endTime: new Date(2026, 9, 1, 9, 30).getTime(), duration: 1800, ...patch
});
const logs = [record('read', 'read'), record('write', 'write'),
  record('excluded', 'read', { note: '深度 草稿' }), record('plan', 'read', { isPlanned: true }),
  record('outside-scope', 'read', { scopeIds: ['other'] })];
const makeGoal = (patch: Partial<Goal> = {}): Goal => ({ id: 'goal', title: '写作目标', scopeId: 'scope',
  metric: 'duration_raw', targetValue: 7200, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active', ...patch });
const renderIndex = (goals: Goal[], majorGoals: MajorGoal[] = []) => renderToStaticMarkup(
  <ScopeView scopes={scopes} categories={categories} todoCategories={todoCategories} logs={logs} todos={todos}
    goals={goals} majorGoals={majorGoals} onScopeClick={vi.fn()} onManageClick={vi.fn()} />
);
const renderDetailCard = (goal: Goal) => renderToStaticMarkup(
  <GoalCard goal={goal} scopes={scopes} categories={categories} todoCategories={todoCategories} logs={logs} todos={todos} />
);

afterEach(() => { vi.restoreAllMocks(); alerts.items = []; });

describe('scope index/detail goal consistency', () => {
  test('shows the same mixed-expression amount, target and bar as the detail card', () => {
    const goal = makeGoal({ filterExpression: '#阅读 OR #写作 %学习 @项目 深度 -草稿' });
    for (const html of [renderIndex([goal]), renderDetailCard(goal)]) {
      expect(html).toContain('写作目标');
      expect(html).toContain('1h 0m / 2h 0m');
      expect(html).toContain('width:50%');
    }
  });

  test('shows the same completed-todo category filtering as the detail card', () => {
    const goal = makeGoal({ metric: 'task_count', targetValue: 2, filterExpression: '@项目 OR @个人 %学习' });
    for (const html of [renderIndex([goal]), renderDetailCard(goal)]) {
      expect(html).toContain('1个 / 2个');
      expect(html).toContain('width:50%');
    }
  });

  test('uses current series metric and filters in both compact cards and expired-goal alerts', () => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 10, 3).getTime());
    const phase = makeGoal({ majorGoalId: 'major', metric: 'task_count', filterExpression: '@失效分类', endDate: '2026-10-31' });
    const majorGoal = { ...makeGoal(), id: 'major', filterExpression: '#阅读 OR #写作 -草稿',
      createdAt: '', updatedAt: '' } as MajorGoal;
    const inherited = applyMajorGoalInheritance(phase, majorGoal);
    for (const html of [renderIndex([phase], [majorGoal]), renderDetailCard(inherited)]) {
      expect(html).toContain('1h 0m / 2h 0m');
      expect(html).toContain('width:50%');
    }
    expect(alerts.items).toHaveLength(1);
    expect(alerts.items[0].goal).toEqual(inherited);
    expect(alerts.items[0].statusInfo.progress.current).toBe(3600);
    expect(alerts.items[0].statusInfo.isCompleted).toBe(false);
  });

  test('retains exact legacy tag IDs and independently defined goal values', () => {
    const goal = makeGoal({ filterActivityIds: ['write'] });
    for (const html of [renderIndex([goal]), renderDetailCard(goal)]) {
      expect(html).toContain('30m / 2h 0m');
      expect(html).toContain('width:25%');
    }
  });
});

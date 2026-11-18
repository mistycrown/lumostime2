/**
 * @file ScopeView.test.tsx
 * @input Scope index goals, series rules, records and filter context
 * @output Regression coverage for matching index/detail progress and inherited goal alerts
 * @pos View test
 * @updated 2026-11-03: Verify compact cards use detail-card filter context and current series inheritance.
 * @updated 2026-11-18: Cover current-period cards, expired alerts and spacing above goal-state prompts.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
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

beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 10, 18, 12).getTime()); });
afterEach(() => { vi.restoreAllMocks(); alerts.items = []; });

describe('scope index current-period goals', () => {
  test('shows current goals and expired goals with pending alerts while hiding future and archived goals', () => {
    const html = renderIndex([
      makeGoal({ id: 'current', title: 'Current goal' }),
      makeGoal({ id: 'future', title: 'Future goal', startDate: '2026-11-19' }),
      makeGoal({ id: 'past', title: 'Past goal', endDate: '2026-11-17' }),
      makeGoal({ id: 'archived', title: 'Archived goal', status: 'archived' })
    ]);

    expect(html).toContain('Current goal');
    expect(html).not.toContain('Future goal');
    expect(html).toContain('Past goal');
    expect(html).not.toContain('Archived goal');
    expect(alerts.items.map(({ goal }) => goal.id)).toEqual(['past']);
    expect(html).toContain('scope-goal-alert-stack mt-4');
  });

  test('retains both successful and failed expired goal cards while their alerts are visible', () => {
    const html = renderIndex([
      makeGoal({ id: 'success', title: 'Successful expired goal', endDate: '2026-11-17', targetValue: 1800 }),
      makeGoal({ id: 'failure', title: 'Failed expired goal', endDate: '2026-11-17' })
    ]);
    expect(html).toContain('Successful expired goal');
    expect(html).toContain('Failed expired goal');
    expect(alerts.items.map(({ goal, statusInfo }) => [goal.id, statusInfo.isCompleted]))
      .toEqual([['success', true], ['failure', false]]);
  });

  test.each([
    new Date(2026, 10, 18, 0, 0, 0, 0),
    new Date(2026, 10, 18, 23, 59, 59, 999)
  ])('includes the full local start and end day at %s', (now) => {
    vi.mocked(Date.now).mockReturnValue(now.getTime());
    expect(renderIndex([makeGoal({ startDate: '2026-11-18', endDate: '2026-11-18' })]))
      .toContain('写作目标');
  });

  test('keeps the scope visible without an empty goals section when all goals are in the future', () => {
    const html = renderIndex([makeGoal({ startDate: '2026-11-19' })]);
    expect(html).toContain('学习');
    expect(html).not.toContain('写作目标');
    expect(html).not.toContain('border-t border-stone-100 my-3');
    expect(html).not.toContain('scope-goal-alert-stack');
    expect(alerts.items).toHaveLength(0);
  });

  test('filters series phases by their own dates', () => {
    const majorGoal: MajorGoal = { ...makeGoal(), id: 'major', createdAt: '', updatedAt: '' };
    const html = renderIndex([
      makeGoal({ id: 'current', title: 'Current phase', majorGoalId: 'major' }),
      makeGoal({ id: 'future', title: 'Future phase', majorGoalId: 'major', startDate: '2026-11-19' })
    ], [majorGoal]);
    expect(html).toContain('Current phase');
    expect(html).not.toContain('Future phase');
  });
});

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
    const phase = makeGoal({ majorGoalId: 'major', metric: 'task_count', filterExpression: '@失效分类' });
    const majorGoal = { ...makeGoal(), id: 'major', filterExpression: '#阅读 OR #写作 -草稿',
      createdAt: '', updatedAt: '' } as MajorGoal;
    const inherited = applyMajorGoalInheritance(phase, majorGoal);
    for (const html of [renderIndex([phase], [majorGoal]), renderDetailCard(inherited)]) {
      expect(html).toContain('1h 0m / 2h 0m');
      expect(html).toContain('width:50%');
    }
    const expiredPhase = { ...phase, endDate: '2026-10-31' };
    expect(renderIndex([expiredPhase], [majorGoal])).toContain('1h 0m / 2h 0m');
    expect(alerts.items).toHaveLength(1);
    expect(alerts.items[0].goal).toEqual(applyMajorGoalInheritance(expiredPhase, majorGoal));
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

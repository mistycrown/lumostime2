/**
 * @file ScopeView.test.tsx
 * @updated 2026-11-30: Checks that domain goal sections keep archived goals and their saved outcomes separate.
 * @updated 2026-11-24: Verifies container-only rendering and locked archive outcomes after migration.
 * @input Scope index goals, series rules, records and filter context
 * @output Regression coverage for matching index/detail progress and inherited goal alerts
 * @pos View test
 * @updated 2026-11-03: Verify compact cards use detail-card filter context and current series inheritance.
 * @updated 2026-11-18: Cover current-period cards, expired alerts and spacing above goal-state prompts.
 * @updated 2026-11-27: Covers current and inactive stages on the goal overview.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category, Goal, GoalV2, Log, MajorGoal, Scope, TodoCategory, TodoItem } from '../types';
import { GoalOverviewGroups, ScopeGoalList } from '../components/ScopeGoalList';
import { evaluateGoal } from '../utils/goalEvaluation';
import { migrateLegacyGoals } from '../utils/goalMigration';
import { ScopeView } from './ScopeView';

vi.mock('../components/IconRenderer', () => ({ IconRenderer: ({ icon, uiIcon }: { icon: string; uiIcon?: string }) => <span data-icon={icon} data-ui-icon={uiIcon} /> }));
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

describe('goal overview current stages', () => {
  const dates = { startDate: '2026-10-01', endDate: '2026-10-07' };
  const base = { weight: 1, order: 0 };
  const goal: GoalV2 = {
    id: 'overview', title: '学习计划', scopeId: 'scope', startDate: '2026-09-01', endDate: '2026-11-30',
    status: 'active', order: 0, createdAt: '2026-09-01', updatedAt: '2026-09-01', schemaVersion: 2,
    items: [
      { ...base, id: 'duration', title: '写作时长', kind: 'log_metric', metric: 'duration_raw', targetValue: 14400, checkpoints: [{ ...dates, id: 'hours', title: '写作阶段', targetValue: 7200 }] },
      { ...base, id: 'limit', title: '时长上限', kind: 'log_metric', metric: 'duration_limit', targetValue: 18000, checkpoints: [{ ...dates, id: 'budget', title: '额度阶段', targetValue: 18000 }] },
      { ...base, id: 'todos', title: '完成复盘待办', kind: 'todo_project', mode: 'filter_count', targetValue: 4, checkpoints: [{ ...dates, id: 'tasks', title: '待办阶段', targetValue: 2 }] },
      { ...base, id: 'habit', title: '日课统计', kind: 'habit_rate', habitId: 'habit', targetRate: 0.8, phases: [{ ...dates, id: 'habit-phase', title: '日课阶段' }] },
      { ...base, id: 'milestone', title: '写作里程碑', kind: 'manual_milestone', inputType: 'stages', stages: [{ ...base, id: 'done', title: '确立提纲', isCompleted: true }, { ...base, id: 'next', title: '交付初稿', isCompleted: false }] },
      { ...base, id: 'plain', title: '未分阶段日课', kind: 'habit_rate', habitId: 'plain-habit', targetRate: 0.8 }
    ]
  };
  const renderOverview = (day: number) => {
    const evaluation = evaluateGoal(goal, { logs: [logs[0]], todos }, new Date(2026, 9, day, 12));
    return renderToStaticMarkup(<GoalOverviewGroups groups={[{ id: 'scope', name: '学习', icon: '📚', uiIcon: 'ui:book', rows: [{ goal, evaluation }] }]} onOpenGoal={vi.fn()} />);
  };

  test('shows evaluated progress for the active stages and the next milestone', () => {
    const html = renderOverview(3);
    expect(html).toContain('data-icon="📚" data-ui-icon="ui:book"');
    for (const title of ['写作阶段', '额度阶段', '待办阶段', '日课阶段']) expect(html).toContain('当前 · ' + title);
    expect(html).toContain('0.5 h / 2.0 h');
    expect(html).toContain('剩余 4.5 小时');
    expect(html).toContain('1 / 2 项');
    expect(html).toContain('保持 0% · 目标 80%');
    expect(html).toContain('下一步 · 交付初稿');
    expect(html).toContain('2026-10-03 未完成');
    expect(html.indexOf('累计进度与目标节奏')).toBeLessThan(html.indexOf('当前 · 写作阶段'));
    expect(html.indexOf('最近的日课完成情况')).toBeLessThan(html.indexOf('当前 · 日课阶段'));
  });

  test('only shows current data while today belongs to a saved phase', () => {
    for (const day of [0, 8]) {
      const html = renderOverview(day);
      expect(html).not.toContain('当前 ·');
      expect(html.match(/暂无进行中的阶段/g)).toHaveLength(4);
    }
  });
});
const logs = [record('read', 'read'), record('write', 'write'),
  record('excluded', 'read', { note: '深度 草稿' }), record('plan', 'read', { isPlanned: true }),
  record('outside-scope', 'read', { scopeIds: ['other'] })];
const makeGoal = (patch: Partial<Goal> = {}): Goal => ({ id: 'goal', title: '写作目标', scopeId: 'scope',
  metric: 'duration_raw', targetValue: 7200, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active', ...patch });
const renderIndex = (goals: Goal[], majorGoals: MajorGoal[] = []) => {
  const goalsV2 = migrateLegacyGoals({ goals, majorGoals, context: { logs, todos, categories, scopes, todoCategories } });
  return renderToStaticMarkup(<ScopeView scopes={scopes} categories={categories} todoCategories={todoCategories} logs={logs} todos={todos} goalsV2={goalsV2} onScopeClick={vi.fn()} onManageClick={vi.fn()} />);
};

afterEach(() => { vi.restoreAllMocks(); });

describe('scope migrated goals', () => {
  test('shows one container for a legacy series and keeps its phases as checkpoints', () => {
    const major: MajorGoal = { ...makeGoal({ id: 'series', title: 'Series container' }), status: 'active', createdAt: '2026-01-01', updatedAt: '2026-01-01' };
    const html = renderIndex([makeGoal({ title: 'Phase only', majorGoalId: 'series' })], [major]);
    expect(html.match(/>Series container</g)).toHaveLength(1);
    expect(html).toContain('Phase only');
    expect(html).not.toContain('新版目标');
    expect(html).not.toContain('延长');
  });

  test('uses the unified evaluator and full expression context after migration', () => {
    const html = renderIndex([makeGoal({ filterExpression: '#阅读 OR #写作 %学习 @项目 深度 -草稿' })]);
    expect(html.match(/>写作目标</g)).toHaveLength(1);
    expect(html).toContain('50.0%');
    expect(html).toContain('width:50%');
  });

  test('never revives legacy goals when the authoritative collection is empty or soft deleted', () => {
    const [goal] = migrateLegacyGoals({ goals: [makeGoal()], majorGoals: [] });
    for (const goalsV2 of [[], [{ ...goal, deletedAt: '2026-11-24T00:00:00.000Z' }]]) {
      const html = renderToStaticMarkup(<ScopeView scopes={scopes} logs={logs} todos={todos} goalsV2={goalsV2} onScopeClick={vi.fn()} onManageClick={vi.fn()} />);
      expect(html).toContain('学习');
      expect(html).not.toContain('写作目标');
    }
  });

  test('excludes archived goals from the index and retains the locked outcome in detail rows', () => {
    const [goal] = migrateLegacyGoals({ goals: [makeGoal({ status: 'archived' })], majorGoals: [] });
    goal.outcomeBeforeArchive = 'completed';
    expect(renderIndex([makeGoal({ status: 'archived' })])).not.toContain('写作目标');
    const html = renderToStaticMarkup(<ScopeGoalList goals={[goal]} scopeId="scope" context={{ logs: [], todos: [] }} includeArchived />);
    expect(html).toContain('已达成');
    expect(html).not.toContain('未完全达成');
  });

  test('groups existing and archived goals separately in the domain detail', () => {
    const goals = migrateLegacyGoals({ goals: [
      makeGoal({ id: 'archived', title: '归档样例', status: 'archived' }),
      makeGoal({ id: 'current', title: '现存样例' })
    ], majorGoals: [] });
    const html = renderToStaticMarkup(<ScopeGoalList goals={goals} scopeId="scope" context={{ logs: [], todos: [] }} includeArchived />);
    const [current, archived] = html.split('</section>');
    expect(current).toContain('aria-label="现存目标"');
    expect(current).toContain('现存样例');
    expect(current).not.toContain('归档样例');
    expect(archived).toContain('aria-label="已归档目标"');
    expect(archived).toContain('归档样例');
    expect(archived).not.toContain('现存样例');
  });
});

/**
 * @file ScopeView.test.tsx
 * @updated 2026-11-24: Verifies container-only rendering and locked archive outcomes after migration.
 * @input Scope index goals, series rules, records and filter context
 * @output Regression coverage for matching index/detail progress and inherited goal alerts
 * @pos View test
 * @updated 2026-11-03: Verify compact cards use detail-card filter context and current series inheritance.
 * @updated 2026-11-18: Cover current-period cards, expired alerts and spacing above goal-state prompts.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category, Goal, Log, MajorGoal, Scope, TodoCategory, TodoItem } from '../types';
import { ScopeGoalList } from '../components/ScopeGoalList';
import { migrateLegacyGoals } from '../utils/goalMigration';
import { ScopeView } from './ScopeView';

vi.mock('../components/IconRenderer', () => ({ IconRenderer: () => null }));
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
const renderIndex = (goals: Goal[], majorGoals: MajorGoal[] = []) => {
  const goalsV2 = migrateLegacyGoals({ goals, majorGoals, context: { logs, todos, categories, scopes, todoCategories } });
  return renderToStaticMarkup(<ScopeView scopes={scopes} categories={categories} todoCategories={todoCategories} logs={logs} todos={todos} goalsV2={goalsV2} onScopeClick={vi.fn()} onManageClick={vi.fn()} />);
};

afterEach(() => { vi.restoreAllMocks(); });

describe('scope migrated goals', () => {
  test('shows one container for a legacy series and keeps its phases as checkpoints', () => {
    const major: MajorGoal = { ...makeGoal({ id: 'series', title: 'Series container' }), status: 'active', createdAt: '2026-01-01', updatedAt: '2026-01-01' };
    const html = renderIndex([makeGoal({ title: 'Phase only', majorGoalId: 'series' })], [major]);
    expect(html.match(/Series container/g)).toHaveLength(1);
    expect(html).not.toContain('Phase only');
    expect(html).not.toContain('新版目标');
    expect(html).not.toContain('延长');
  });

  test('uses the unified evaluator and full expression context after migration', () => {
    const html = renderIndex([makeGoal({ filterExpression: '#阅读 OR #写作 %学习 @项目 深度 -草稿' })]);
    expect(html.match(/写作目标/g)).toHaveLength(1);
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
});

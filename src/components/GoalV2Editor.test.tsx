/**
 * @file GoalV2Editor.test.tsx
 * @updated 2026-12-02: Verifies the whole-task quota labels in the todo curve and phase rows.
 * @input The four-week goal examples
 * @output Rendering regressions for automatic stage quota units
 * @updated 2026-11-27: Verifies that the quota curve and stage rows show the same allocations.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createGoalExamples } from '../constants/goalExamples';
import type { CheckTemplate, GoalV2 } from '../types';
import { evaluateGoal } from '../utils/goalEvaluation';
import { GoalHabitPhaseChart } from './GoalHabitPhaseChart';
import { GoalV2Editor } from './GoalV2Editor';

it.each([
  [0, 'example-writing'],
  [2, 'example-limit']
])('shows a 7-day stage of a four-week, 20-hour target as 5 hours (%s)', (goalIndex, itemId) => {
  const goal = createGoalExamples(new Date(2026, 10, 25))[goalIndex];
  const markup = renderToStaticMarkup(
    <GoalV2Editor goal={goal} focusItemId={itemId} scopes={[]} categories={[]} todos={[]}
      todoCategories={[]} checkTemplates={[]} logs={[]} onSave={() => {}} onCancel={() => {}} />
  );

  expect(markup).toContain('aria-label="自动计算的本阶段配额：5 小时"');
  expect(markup).toContain('>5 小时</strong>');
  expect(markup).not.toContain('18000');
});

it('previews equal quotas for full natural months and prorates partial months', () => {
  const [example] = createGoalExamples(new Date(2026, 10, 25));
  const goal: GoalV2 = {
    ...example, startDate: '2024-01-16', endDate: '2024-04-15',
    items: [{
      id: 'writing', title: '写作', kind: 'log_metric', metric: 'duration_raw', weight: 1, order: 0,
      targetValue: 187 * 1800, checkpointPeriod: 'month',
      checkpoints: [
        { id: 'jan', title: '1 月', startDate: '2024-01-16', endDate: '2024-01-31', targetValue: 1 },
        { id: 'feb', title: '2 月', startDate: '2024-02-01', endDate: '2024-02-29', targetValue: 1 },
        { id: 'mar', title: '3 月', startDate: '2024-03-01', endDate: '2024-03-31', targetValue: 1 },
        { id: 'apr', title: '4 月', startDate: '2024-04-01', endDate: '2024-04-15', targetValue: 1 }
      ]
    }]
  };
  const markup = renderToStaticMarkup(
    <GoalV2Editor goal={goal} focusItemId="writing" scopes={[]} categories={[]} todos={[]}
      todoCategories={[]} checkTemplates={[]} logs={[]} onSave={() => {}} onCancel={() => {}} />
  );

  expect([...markup.matchAll(/aria-label="自动计算的本阶段配额：([^"]+)"/g)].map((match) => match[1]))
    .toEqual(['16 小时', '31 小时', '31 小时', '15.5 小时']);
});

it('previews saved curve weights and uses the same quota label in the date rows', () => {
  const [example] = createGoalExamples(new Date(2026, 10, 25));
  const goal: GoalV2 = { ...example, items: example.items.map((item) => item.kind === 'log_metric'
    ? { ...item, checkpoints: item.checkpoints?.map((checkpoint, index) => ({ ...checkpoint, quotaWeight: [150, 50, 100, 100][index] })) }
    : item) };
  const markup = renderToStaticMarkup(
    <GoalV2Editor goal={goal} focusItemId="example-writing" scopes={[]} categories={[]} todos={[]}
      todoCategories={[]} checkTemplates={[]} logs={[]} onSave={() => {}} onCancel={() => {}} />
  );

  expect(markup).toContain('aria-valuetext="150%，配额 7.5 小时"');
  expect(markup).toContain('aria-label="自动计算的本阶段配额：7.5 小时"');
  expect(markup).toContain('aria-label="自动计算的本阶段配额：2.5 小时"');
});

it('shows the same weighted check-in quotas in the habit curve, date rows and detail chart', () => {
  const [example] = createGoalExamples(new Date(2026, 10, 25));
  const item = {
    id: 'habit', title: '日课', kind: 'habit_rate', habitId: 'check', targetRate: 0.8, weight: 1, order: 0,
    phases: [
      { id: 'early', title: '前段', startDate: '2026-01-05', endDate: '2026-01-18', quotaWeight: 180 },
      { id: 'later', title: '后段', startDate: '2026-01-19', endDate: '2026-01-25', quotaWeight: 60 }
    ]
  } satisfies GoalV2['items'][number];
  const goal: GoalV2 = { ...example, startDate: '2026-01-05', endDate: '2026-01-25', items: [item] };
  const checkTemplates: CheckTemplate[] = [{ id: 'template', title: '日课', enabled: true, order: 0, isDaily: true,
    items: [{ id: 'check', content: '练习', repeatRule: { frequency: 'weekly', weekdays: [1, 3, 5] } }] }];
  const markup = renderToStaticMarkup(
    <GoalV2Editor goal={goal} focusItemId={item.id} scopes={[]} categories={[]} todos={[]}
      todoCategories={[]} checkTemplates={checkTemplates} logs={[]} onSave={() => {}} onCancel={() => {}} />
  );
  expect(markup).toContain('aria-valuetext="180%，配额 6 / 6 次"');
  expect(markup).toContain('aria-valuetext="60%，配额 2 / 3 次"');
  expect(markup).toContain('aria-label="自动计算的本阶段配额：2 / 3 次"');

  const { items: [result] } = evaluateGoal(goal, { logs: [], todos: [], checkTemplates }, new Date(2026, 0, 20));
  const chart = renderToStaticMarkup(<GoalHabitPhaseChart item={item} result={result} color="#507360" />);
  expect(chart).toContain('达标需 2 次（目标 40%）');
});

it('previews integer todo quotas on the curve and stage rows', () => {
  const [example] = createGoalExamples(new Date(2026, 10, 25));
  const item = {
    id: 'todo', title: '待办', kind: 'todo_project', mode: 'filter_count', targetValue: 2, weight: 1, order: 0,
    checkpointAllocation: 'weighted', checkpointPeriod: 'month',
    checkpoints: [
      { id: 'jan', title: '1 月', startDate: '2026-01-01', endDate: '2026-01-31', targetValue: 1, quotaWeight: 180 },
      { id: 'feb', title: '2 月', startDate: '2026-02-01', endDate: '2026-02-28', targetValue: 1, quotaWeight: 20 }
    ]
  } satisfies GoalV2['items'][number];
  const goal: GoalV2 = { ...example, startDate: '2026-01-01', endDate: '2026-02-28', items: [item] };
  const markup = renderToStaticMarkup(
    <GoalV2Editor goal={goal} focusItemId={item.id} scopes={[]} categories={[]} todos={[]}
      todoCategories={[]} checkTemplates={[]} logs={[]} onSave={() => {}} onCancel={() => {}} />
  );
  expect(markup).toContain('aria-valuetext="180%，配额 2 项"');
  expect(markup).toContain('aria-valuetext="20%，配额 0 项"');
  expect(markup).toContain('aria-label="自动计算的本阶段配额：0 项"');
});

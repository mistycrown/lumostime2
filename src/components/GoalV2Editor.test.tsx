/**
 * @file GoalV2Editor.test.tsx
 * @input The four-week goal examples
 * @output Rendering regressions for automatic stage quota units
 * @updated 2026-11-27: Verifies that the quota curve and stage rows show the same allocations.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createGoalExamples } from '../constants/goalExamples';
import type { GoalV2 } from '../types';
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

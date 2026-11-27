/**
 * @file GoalV2Editor.test.tsx
 * @input The four-week goal examples
 * @output Rendering regressions for automatic stage quota units
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createGoalExamples } from '../constants/goalExamples';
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

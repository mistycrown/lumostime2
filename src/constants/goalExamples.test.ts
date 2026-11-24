/**
 * @file goalExamples.test.ts
 * @input Default goals and default linked data
 * @output Valid examples, complete source coverage and protection for personalized edits
 * @updated 2026-11-24: Verifies the shipped v2 examples against the real evaluator.
 */
import { describe, expect, it } from 'vitest';
import { createGoalExamples, isUnmodifiedGoalExample } from './goalExamples';
import { validateGoalV2 } from '../utils/goalValidation';
import { evaluateGoal } from '../utils/goalEvaluation';
import { CATEGORIES, SCOPES, INITIAL_DAILY_REVIEWS, INITIAL_LOGS, INITIAL_TODOS, MOCK_TODO_CATEGORIES, DEFAULT_CHECK_TEMPLATES } from '../constants';

describe('goal examples', () => {
  it('ships valid current examples for every metric, source and milestone shape', () => {
    const now = new Date(2026, 10, 24, 12);
    const examples = createGoalExamples(now);
    expect(examples.every((goal) => validateGoalV2(goal) === null)).toBe(true);
    expect(examples.every((goal) => goal.startDate <= '2026-11-24' && goal.endDate >= '2026-11-24')).toBe(true);
    const items = examples.flatMap((goal) => goal.items);
    expect(new Set(items.map((item) => item.kind)).size).toBe(4);
    expect(new Set(items.flatMap((item) => item.kind === 'log_metric' ? [item.metric] : [])).size).toBe(6);
    expect(new Set(items.flatMap((item) => item.kind === 'manual_milestone' ? [item.inputType] : []))).toEqual(new Set(['stages', 'boolean']));
    const result = evaluateGoal(examples[0], { logs: INITIAL_LOGS, todos: INITIAL_TODOS, categories: CATEGORIES, scopes: SCOPES, todoCategories: MOCK_TODO_CATEGORIES, checkTemplates: DEFAULT_CHECK_TEMPLATES, dailyReviews: INITIAL_DAILY_REVIEWS }, now);
    expect(result.items.find((item) => item.itemId === 'example-project')?.progress).toBe(50);
    expect(result.items.find((item) => item.itemId === 'example-stages')?.progress).toBe(50);
    expect(result.items.find((item) => item.itemId === 'example-writing')?.current).toBeGreaterThan(0);
    expect(result.items.find((item) => item.itemId === 'example-habit')?.current).toBeGreaterThan(0);
    const reading = evaluateGoal(examples[1], { logs: INITIAL_LOGS, todos: INITIAL_TODOS, categories: CATEGORIES, scopes: SCOPES, todoCategories: MOCK_TODO_CATEGORIES, checkTemplates: DEFAULT_CHECK_TEMPLATES, dailyReviews: INITIAL_DAILY_REVIEWS }, now);
    expect(reading.items.find((item) => item.itemId === 'example-pages')?.current).toBeGreaterThan(0);
    const balance = evaluateGoal(examples[2], { logs: INITIAL_LOGS, todos: INITIAL_TODOS, categories: CATEGORIES, scopes: SCOPES, todoCategories: MOCK_TODO_CATEGORIES, checkTemplates: DEFAULT_CHECK_TEMPLATES, dailyReviews: INITIAL_DAILY_REVIEWS }, now);
    expect(balance.items.find((item) => item.itemId === 'example-limit')?.current).toBeGreaterThan(0);
  });
  it('only treats unchanged examples as disposable seeds', () => {
    const [goal] = createGoalExamples(new Date(2026, 10, 24));
    expect(isUnmodifiedGoalExample(goal)).toBe(true);
    expect(isUnmodifiedGoalExample({ ...goal, title: '我的论文计划' })).toBe(false);
    expect(isUnmodifiedGoalExample({ ...goal, items: goal.items.slice(1) })).toBe(false);
  });
});

/**
 * @file searchAllUtils.test.ts
 * @input Search-all records with custom Activity attributes.
 * @output Regression coverage for searching attribute names and stored values.
 */
import { describe, expect, it } from 'vitest';
import { Category, GoalV2, Log } from '../types';
import { runSearchAll } from './searchAllUtils';

const activity: Category['activities'][number] = {
  id: 'activity-reading',
  name: '阅读',
  icon: 'R',
  color: 'bg-stone-100',
  attributes: [
    {
      id: 'format',
      name: '格式',
      type: 'single',
      options: [{ id: 'book', label: '书籍' }, { id: 'paper', label: '论文' }],
      order: 0,
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'remark',
      name: '备注属性',
      type: 'text',
      order: 1,
      createdAt: 1,
      updatedAt: 1
    }
  ]
};

const category: Category = {
  id: 'category-study',
  name: '学习',
  icon: 'S',
  activities: [activity],
  themeColor: '#333333'
};

const log: Log = {
  id: 'log-1',
  categoryId: category.id,
  activityId: activity.id,
  startTime: 1,
  endTime: 2,
  duration: 1,
  attributeValues: [
    { attributeId: 'format', optionId: 'book' },
    { attributeId: 'remark', value: '深度阅读' }
  ]
};

const search = (query: string) => runSearchAll({
  query,
  searchMode: 'all',
  selectedTypes: [],
  logs: [log],
  categories: [category],
  todos: [],
  todoCategories: [],
  scopes: [],
  dailyReviews: [],
  weeklyReviews: [],
  monthlyReviews: []
});

const goal: GoalV2 = {
  id: 'goal-1', title: '完成论文', scopeId: 'scope-1', motivation: '研究方向', startDate: '2026-01-01', endDate: '2026-12-31',
  status: 'active', items: [{ id: 'item-1', title: '阅读文献', kind: 'manual_milestone', inputType: 'stages', weight: 1, order: 0, stages: [{ id: 'stage-1', title: '完成开题', weight: 1, isCompleted: false }] }],
  adjustments: [], order: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2
};

const searchGoal = (query: string, candidate = goal) => runSearchAll({
  query, searchMode: 'all', selectedTypes: [], logs: [], categories: [], todos: [], todoCategories: [], scopes: [],
  dailyReviews: [], weeklyReviews: [], monthlyReviews: [], goalsV2: [candidate]
});

describe('searchAllUtils custom attributes', () => {
  it('matches text values and choice option labels on records', () => {
    expect(search('深度阅读')?.records).toHaveLength(1);
    expect(search('书籍')?.records).toHaveLength(1);
  });

  it('does not match custom attribute names on records', () => {
    expect(search('备注属性')?.records).toHaveLength(0);
  });

  it('matches goal motivations, progress items, and milestone stages', () => {
    expect(searchGoal('研究方向')?.goals).toHaveLength(1);
    expect(searchGoal('阅读文献')?.goals).toHaveLength(1);
    expect(searchGoal('完成开题')?.goals).toHaveLength(1);
  });

  it('does not return soft-deleted goals', () => {
    expect(searchGoal('论文', { ...goal, deletedAt: '2026-01-02T00:00:00.000Z' })?.goals).toHaveLength(0);
  });
});

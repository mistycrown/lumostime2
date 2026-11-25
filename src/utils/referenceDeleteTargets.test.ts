/**
 * @file referenceDeleteTargets.test.ts
 * @input Mixed-order todos, todo categories, completed parents, excluded targets and search queries
 * @output Regression coverage for safe category-grouped hierarchical migration target discovery
 * @pos Test (Reference deletion)
 * @updated 2026-11-25: Covers todo-category sections in the migration picker.
 * @updated 2026-10-16: Covers hierarchy, eligibility, ordering, contextual search and flat scope targets.
 */
import { describe, expect, it } from 'vitest';
import type { TodoCategory, TodoItem } from '../types';
import { getReferenceDeleteTargetGroups, getTodoReferenceDeleteTargets } from './referenceDeleteTargets';

const todo = (id: string, title: string, extra: Partial<TodoItem> = {}): TodoItem => ({
  id, title, categoryId: 'reading', isCompleted: false, ...extra
});
const todos = [
  todo('child-b', '第二章', { parentTodoId: 'parent', childOrder: 2 }),
  todo('other', '散步'),
  todo('parent', '阅读计划'),
  todo('child-a', '第一章', { parentTodoId: 'parent', childOrder: 1 }),
  todo('done-child', '已读章节', { parentTodoId: 'parent', isCompleted: true }),
  todo('source', '即将删除'),
  todo('done-parent', '旧计划', { isCompleted: true }),
  todo('open-child', '待整理', { parentTodoId: 'done-parent' })
];
const categories: TodoCategory[] = [
  { id: 'reading', name: '阅读', icon: '📖' },
  { id: 'life', name: '生活', icon: '🌿' }
];

describe('deletion migration targets', () => {
  it('keeps root order and child order while excluding completed and deleted targets', () => {
    const targets = getTodoReferenceDeleteTargets(todos, ['source', 'parent', 'child-a', 'child-b', 'done-child']);
    expect(targets.map((target) => target.id)).toEqual(['other', 'done-parent', 'open-child']);
    expect(targets.find((target) => target.id === 'done-parent')?.selectable).toBe(false);
    expect(getTodoReferenceDeleteTargets(todos).map((target) => target.id)).toEqual([
      'other', 'parent', 'child-a', 'child-b', 'source', 'done-parent', 'open-child'
    ]);
  });

  it('retains the parent and only matching children when searching for a child', () => {
    const groups = getReferenceDeleteTargetGroups(getTodoReferenceDeleteTargets(todos), ' 第一 ');
    expect(groups.map((group) => [group.target.id, group.children.map((child) => child.id)])).toEqual([
      ['parent', ['child-a']]
    ]);
  });

  it('finds all children by the parent name and handles case-insensitive flat targets', () => {
    const groups = getReferenceDeleteTargetGroups(getTodoReferenceDeleteTargets(todos), '阅读');
    expect(groups[0].children.map((child) => child.id)).toEqual(['child-a', 'child-b']);
    expect(getReferenceDeleteTargetGroups([{ id: 'scope', name: 'Work', icon: '📖' }], ' WORK ')[0].target.id).toBe('scope');
  });

  it('allows unfinished children under completed parents without making the parent selectable', () => {
    const groups = getReferenceDeleteTargetGroups(getTodoReferenceDeleteTargets(todos), '待整理');
    expect(groups[0].target).toMatchObject({ id: 'done-parent', selectable: false });
    expect(groups[0].children).toEqual([{ id: 'open-child', name: '待整理', parentId: 'done-parent' }]);
  });

  it('preserves orphan targets, returns no matches and does not mutate inputs', () => {
    const input = Object.freeze([Object.freeze(todo('orphan', '独立任务', { parentTodoId: 'missing' }))]);
    const targets = getTodoReferenceDeleteTargets([...input]);
    expect(getReferenceDeleteTargetGroups(targets, '')[0].target.id).toBe('orphan');
    expect(getReferenceDeleteTargetGroups(targets, '不存在')).toEqual([]);
    expect(input[0].parentTodoId).toBe('missing');
    expect(getTodoReferenceDeleteTargets([todo('done', '已完成', { isCompleted: true })])).toEqual([]);
  });

  it('groups targets by todo category order while keeping root order within each category', () => {
    const input = [
      todo('life-late', '买牛奶', { categoryId: 'life' }),
      todo('reading-first', '读书', { categoryId: 'reading' }),
      todo('life-early', '散步', { categoryId: 'life' }),
      todo('missing-category', '未归类任务', { categoryId: 'missing' })
    ];
    const targets = getTodoReferenceDeleteTargets(input, [], categories);
    expect(targets.map((target) => target.id)).toEqual([
      'reading-first', 'life-late', 'life-early', 'missing-category'
    ]);
    expect(getReferenceDeleteTargetGroups(targets, '').map((group) => [group.section?.name, group.target.id])).toEqual([
      ['阅读', 'reading-first'],
      ['生活', 'life-late'],
      ['生活', 'life-early'],
      ['未分类', 'missing-category']
    ]);
  });

  it('keeps the category section on filtered and hierarchical search results', () => {
    const input = [
      todo('life-plan', '生活计划', { categoryId: 'life' }),
      todo('life-child', '买牛奶', { parentTodoId: 'life-plan' }),
      todo('reading-plan', '阅读计划', { categoryId: 'reading' }),
      todo('reading-child', '买书', { parentTodoId: 'reading-plan' })
    ];
    const targets = getTodoReferenceDeleteTargets(input, [], categories);

    const childMatch = getReferenceDeleteTargetGroups(targets, '牛奶');
    expect(childMatch.map((group) => [group.section?.name, group.target.id, group.children.map((child) => child.id)])).toEqual([
      ['生活', 'life-plan', ['life-child']]
    ]);

    const rootMatch = getReferenceDeleteTargetGroups(targets, '阅读计划');
    expect(rootMatch.map((group) => [group.section?.name, group.target.id, group.children.map((child) => child.id)])).toEqual([
      ['阅读', 'reading-plan', ['reading-child']]
    ]);
  });
});

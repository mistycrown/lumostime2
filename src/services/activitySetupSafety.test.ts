/**
 * @file activitySetupSafety.test.ts
 * @input Historical IDs, attribute definitions, saved expressions and synthetic setup plans
 * @output Regression coverage for migrations, partial-keyword rules and unchanged history
 * @pos Test (Settings Assistant Safety)
 * @updated 2026-11-09: Verifies that structural or name-filter damage is rejected before persistence.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { assertActivitySetupHistorySafe } from './activitySetupSafety';
import { buildActivitySetupPlan, materializeActivitySetupChanges } from './activitySetupProposal';
import { activitySetupExample, emptyActivitySetupState } from './__tests__/activitySetupFixtures';
import { readWidgetReferenceDependenciesFromStorage } from './widgetService';

const initial = async () => materializeActivitySetupChanges(emptyActivitySetupState(), await buildActivitySetupPlan(emptyActivitySetupState(), activitySetupExample()));

describe('historical activity-system safety', () => {
  it.each([
    ['#阅读', 'category'], ['#读', 'activity'], ['#跑步 OR 阅读', 'activity'],
    ['-#阅读', 'activity'], ['#READ', 'activity'], ['#写作', 'activity'],
    ['%成长', 'scope'], ['@阅读', 'todoCategory'], ['@当前书籍', 'todo']
  ])('rejects a rename that changes matching in %s (%s)', async (expression, kind) => {
    const before = await initial();
    if (kind === 'category') before.categories[0].name = '阅读';
    if (expression === '#READ') before.categories[0].activities[0].name = 'Reading';
    const after = structuredClone(before);
    if (kind === 'category') after.categories[0].name = '工作';
    if (kind === 'activity') after.categories[0].activities[0].name = '写作';
    if (kind === 'scope') after.scopes[0].name = '职业方向';
    if (kind === 'todoCategory') after.todoCategories[0].name = '写作计划';
    if (kind === 'todo') after.todos[0].title = '交付新项目';
    expect(() => assertActivitySetupHistorySafe(before, after, [{ nested: [{ autoConfig: { filterExpression: expression } }] }])).toThrow('历史统计');
  });

  it('allows icon changes and name changes that preserve all relevant keyword matches', async () => {
    const before = await initial(); const after = structuredClone(before);
    after.categories[0].activities[0] = { ...after.categories[0].activities[0], name: '深度阅读', icon: '📚', uiIcon: 'ui:study' };
    expect(() => assertActivitySetupHistorySafe(before, after, [{ filterExpression: '#阅读 -#写作 %成长 @阅读计划' }])).not.toThrow();
  });

  it('does not treat notes and reaction terms as activity-name references', async () => {
    const before = await initial(); const after = structuredClone(before);
    after.categories[0].activities[0].name = '写作';
    expect(() => assertActivitySetupHistorySafe(before, after, [{ filterExpression: '阅读 ^📖' }])).not.toThrow();
  });

  it('preserves existing activity attribute and option IDs during allowed edits and undo', async () => {
    const before = await initial();
    const activity = before.categories[0].activities[0];
    activity.attributes = [{ id: 'attribute', name: '阅读类型', type: 'single', order: 0, createdAt: 1, updatedAt: 2, options: [{ id: 'option', label: '专业书籍' }] }];
    activity.isArchived = true;
    const category = before.categories[0];
    const plan = await buildActivitySetupPlan(before, { title: '更新阅读图标', categories: [{ id: category.id, name: category.name, icon: category.icon, uiIcon: category.uiIcon, ref: 'c', activities: [{ id: activity.id, ref: 'a', name: '深度阅读', icon: '📚', uiIcon: 'ui:book' }] }] });
    const after = materializeActivitySetupChanges(before, plan);
    expect(after.categories[0].activities[0]).toMatchObject({ id: activity.id, attributes: activity.attributes, isArchived: true });
    expect(materializeActivitySetupChanges(after, plan, true)).toEqual(before);
  });

  it.each(['delete', 'move', 'attribute', 'archive', 'progress', 'duplicate'])('rejects a stored-plan structural violation: %s', async (kind) => {
    const before = await initial(); const after = structuredClone(before);
    if (kind === 'delete') after.categories[0].activities = [];
    if (kind === 'move') {
      const activity = after.categories[0].activities.pop()!;
      after.categories.push({ id: 'other', name: '其他', icon: '📖', themeColor: '#78716c', activities: [activity] });
    }
    if (kind === 'attribute') after.categories[0].activities[0].attributes = [];
    if (kind === 'archive') after.categories[0].activities[0].isArchived = true;
    if (kind === 'progress') after.todos[0].completedUnits = 999;
    if (kind === 'duplicate') after.scopes.push({ ...after.scopes[0] });
    expect(() => assertActivitySetupHistorySafe(before, after, [])).toThrow();
  });

  it('blocks removing a new activity on undo when a saved name rule now uses it', async () => {
    const after = await initial();
    expect(() => assertActivitySetupHistorySafe(after, emptyActivitySetupState(), [{ filterExpression: '#阅读' }], true)).toThrow('历史统计');
  });

  it('does not write or migrate widgets while collecting undo dependencies', () => {
    const set = vi.spyOn(localStorage, 'setItem');
    expect(Array.isArray(readWidgetReferenceDependenciesFromStorage())).toBe(true);
    expect(set).not.toHaveBeenCalled(); set.mockRestore();
  });

  it('fails closed on unreadable widget dependencies without attempting repair or migration', () => {
    const get = vi.spyOn(localStorage, 'getItem').mockReturnValue('{');
    const set = vi.spyOn(localStorage, 'setItem');
    expect(() => readWidgetReferenceDependenciesFromStorage()).toThrow();
    expect(set).not.toHaveBeenCalled(); get.mockRestore(); set.mockRestore();
  });
});

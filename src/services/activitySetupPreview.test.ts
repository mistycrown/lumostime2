/**
 * @file activitySetupPreview.test.ts
 * @updated 2026-11-18: Covers change-only selection, hierarchy context and retained full snapshots.
 * @input Existing unchanged structures, sparse proposals and legacy display-less plans
 * @output Complete hierarchical snapshots, precise markers, stable associations and privacy coverage
 * @pos Test (Settings Assistant Presentation)
 * @updated 2026-11-16: Verifies concrete task rows do not invent fallback icons.
 * @updated 2026-11-09: Pins full-system display rather than a flat change-only list.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { buildActivitySetupPreview, selectActivitySetupPreviewChanges } from './activitySetupPreview';
import { buildActivitySetupPlan } from './activitySetupProposal';
import { defaultActivitySetupState, sharedIdActivitySetupExample } from './__tests__/activitySetupFixtures';

describe('complete activity-system previews', () => {
  it('selects only changes and necessary parents without altering the full preview', async () => {
    const plan = await buildActivitySetupPlan(defaultActivitySetupState(), sharedIdActivitySetupExample());
    const full = plan.preview!; const original = structuredClone(full);
    const changes = selectActivitySetupPreviewChanges(full);
    expect(changes.categories.some((item) => item.id === 'life')).toBe(false);
    expect(changes.categories.flatMap((item) => item.activities).every((item) => item.change)).toBe(true);
    expect(changes.scopes).toEqual([]);
    expect(changes.todoCategories.flatMap((item) => item.todos).map((item) => item.name)).toEqual(['整理设计作品集']);
    expect(full).toEqual(original);
  });

  it('keeps ancestor tasks for a changed descendant while hiding unchanged siblings', () => {
    const changes = selectActivitySetupPreviewChanges({ categories: [], scopes: [], links: [],
      todoCategories: [{ id: 'c', name: '项目', todos: [
        { id: 'p', name: '父任务', depth: 0, scopes: [] },
        { id: 's', name: '无关子任务', depth: 1, scopes: [] },
        { id: 'm', name: '中间任务', depth: 1, scopes: [] },
        { id: 'x', name: '修改项', depth: 2, scopes: [], change: 'update' },
        { id: 'other', name: '其他任务', depth: 0, scopes: [] }
      ] }], removed: [{ kind: 'activity', id: 'old', name: '删除项' }] });
    expect(changes.todoCategories[0].todos.map((item) => item.id)).toEqual(['p', 'm', 'x']);
    expect(changes.todoCategories[0].todos[0].change).toBeUndefined();
    expect(changes.removed?.[0].id).toBe('old');
  });

  it('shows only changed automatic relationships and category metadata changes', () => {
    const changes = selectActivitySetupPreviewChanges({ scopes: [], todoCategories: [],
      categories: [{ id: 'c', name: '改名分类', change: 'update', activities: [{ id: 'a', name: '未变活动' }] }],
      links: [{ activity: { id: 'a', name: '活动' }, scopes: [
        { id: 's', name: '旧领域', ruleId: 'r' }, { id: 'n', name: '新领域', ruleId: 'r2', change: 'create' }
      ] }] });
    expect(changes.categories[0].activities).toEqual([]);
    expect(changes.links[0].scopes.map((item) => item.ruleId)).toEqual(['r2']);
  });
  it('includes unchanged entities and uses typed identities for change markers', async () => {
    const state = defaultActivitySetupState(); const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    const preview = plan.preview!;
    expect(preview.categories).toHaveLength(state.categories.length);
    expect(preview.categories.find((item) => item.id === 'life')).toMatchObject({ name: '生活', activities: expect.arrayContaining([expect.objectContaining({ name: '通勤' })]) });
    expect(preview.categories.find((item) => item.id === 'life')?.change).toBeUndefined();
    expect(preview.categories.find((item) => item.id === 'study')?.change).toBe('update');
    expect(preview.todoCategories.find((item) => item.id === 'study')?.change).toBe('update');
    expect(preview.scopes).toHaveLength(state.scopes.length); expect(preview.scopes.every((item) => !item.change)).toBe(true);
    expect(preview.todoCategories.flatMap((item) => item.todos)).toHaveLength(state.todos.length + 1);
    expect(preview.todoCategories.flatMap((item) => item.todos).find((item) => item.id === state.todos[0].id)?.icon).toBeUndefined();
    expect(state.todos[0].icon).toBeUndefined();
    expect(preview.todoCategories.flatMap((item) => item.todos).find((item) => item.name === '整理设计作品集')).toMatchObject({ change: 'create', activity: { id: 'dev', name: '工具开发' }, scopes: [{ id: 's1' }] });
  });

  it('marks a new activity without marking its unchanged parent or siblings as modified', async () => {
    const state = defaultActivitySetupState(); const category = state.categories[0];
    state.categories[0].uiIcon = 'ui:tags';
    const isolated = await buildActivitySetupPlan(state, { title: '增加散步', categories: [{ ref: 'c', id: category.id, name: category.name, icon: category.icon,
      uiIcon: 'ui:tags', activities: [{ ref: 'walk', name: '饭后散步', icon: '🚶', uiIcon: 'ui:tags' }] }] });
    const group = isolated.preview!.categories[0]; expect(group.change).toBeUndefined();
    expect(group.activities.at(-1)).toMatchObject({ name: '饭后散步', change: 'create' });
    expect(group.activities.slice(0, -1).every((item) => !item.change)).toBe(true);
    expect(isolated.preview!.categories.length).toBe(state.categories.length);
  });

  it('keeps the task hierarchy, inherited associations, empty groups and orphan tasks', async () => {
    const state = defaultActivitySetupState(); const parent = state.todos[0];
    state.todos.push({ id: 'child', title: '子任务', categoryId: parent.categoryId, parentTodoId: parent.id, isCompleted: false, note: 'PRIVATE_TASK_NOTE' });
    state.todos.push({ id: 'orphan', title: '未分类任务', categoryId: 'missing', isCompleted: false });
    state.todoCategories.push({ id: 'empty', name: '空分类', icon: '📚' });
    const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    const preview = plan.preview!;
    const child = preview.todoCategories.flatMap((item) => item.todos).find((item) => item.id === 'child')!;
    expect(child).toMatchObject({ depth: 1, activity: { id: parent.linkedActivityId }, scopes: [{ id: parent.defaultScopeIds![0] }] });
    expect(preview.todoCategories.find((item) => item.id === 'empty')?.todos).toEqual([]);
    expect(preview.todoCategories.find((item) => item.id === 'missing')?.todos[0].name).toBe('未分类任务');
    expect(JSON.stringify(preview)).not.toContain('PRIVATE_TASK_NOTE');
    expect(JSON.stringify(preview)).not.toContain('createdAt');
  });

  it('preserves unchanged automatic rules and marks only a newly added relationship', async () => {
    const state = defaultActivitySetupState(); state.autoLinkRules = [{ id: 'existing', activityId: 'reading', scopeId: 's1' }];
    const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    expect(plan.preview!.links.find((item) => item.activity.id === 'reading')?.scopes[0].change).toBeUndefined();
    expect(plan.preview!.links.find((item) => item.activity.id === 'dev')?.scopes[0].change).toBe('create');
  });

  it('reconstructs legacy plans without mutating their live structure or transaction metadata', async () => {
    const state = defaultActivitySetupState(); const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    const expected = structuredClone(plan.preview); delete plan.preview;
    const originalState = JSON.stringify(state); const originalPlan = JSON.stringify(plan);
    expect(buildActivitySetupPreview(state, plan)).toEqual(expected);
    expect(JSON.stringify(state)).toBe(originalState); expect(JSON.stringify(plan)).toBe(originalPlan);
  });

  it('handles cyclic or cross-category parent pointers without omitting or repeating tasks', async () => {
    const state = defaultActivitySetupState(); state.todos[0].parentTodoId = state.todos[1].id; state.todos[1].parentTodoId = state.todos[0].id;
    const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    const ids = plan.preview!.todoCategories.flatMap((item) => item.todos.map((todo) => todo.id));
    expect(ids).toHaveLength(state.todos.length + 1); expect(new Set(ids).size).toBe(ids.length);
  });
});

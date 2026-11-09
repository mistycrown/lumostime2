/**
 * @file activitySetupIdentity.test.ts
 * @input Shipped defaults containing shared category/activity/task-category IDs
 * @output Coverage for typed identity, stable references and genuine duplicate rejection
 * @pos Test (Settings Assistant Identity)
 * @updated 2026-11-09: Reproduces the duplicate-ID false rejection on the actual default data.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { assertActivitySetupHistorySafe } from './activitySetupSafety';
import { buildActivitySetupPlan, materializeActivitySetupChanges } from './activitySetupProposal';
import { defaultActivitySetupState, sharedIdActivitySetupExample } from './__tests__/activitySetupFixtures';

describe('activity-system typed identities', () => {
  it('accepts the existing cross-type study and dev IDs in shipped defaults', () => {
    const state = defaultActivitySetupState();
    expect(state.categories.some((item) => item.id === 'study')).toBe(true);
    expect(state.todoCategories.some((item) => item.id === 'study')).toBe(true);
    expect(state.categories.flatMap((item) => item.activities).some((item) => item.id === 'dev')).toBe(true);
    expect(state.todoCategories.some((item) => item.id === 'dev')).toBe(true);
    expect(() => assertActivitySetupHistorySafe(state, structuredClone(state), [])).not.toThrow();
  });

  it('can edit same-text IDs in different types and resolve raw references despite another type using the same ref', async () => {
    const state = defaultActivitySetupState(); const original = structuredClone(state);
    const plan = await buildActivitySetupPlan(state, sharedIdActivitySetupExample());
    expect(state).toEqual(original);
    const next = materializeActivitySetupChanges(state, plan);
    expect(next.todos.at(-1)).toMatchObject({ categoryId: 'study', linkedCategoryId: 'self', linkedActivityId: 'dev', defaultScopeIds: ['s1'] });
    expect(next.categories.find((item) => item.id === 'study')?.uiIcon).toBe('ui:study');
    expect(next.todoCategories.find((item) => item.id === 'study')?.uiIcon).toBe('ui:study');
    expect(next.categories.flatMap((item) => item.activities).find((item) => item.id === 'dev')?.uiIcon).toBe('ui:tags');
    expect(next.todoCategories.find((item) => item.id === 'dev')?.uiIcon).toBe('ui:tags');
    expect(materializeActivitySetupChanges(next, plan, true)).toEqual(original);
  });

  it('resolves an activity ID even when a task-category proposal uses that string as its ref', async () => {
    const state = defaultActivitySetupState(); const proposal = sharedIdActivitySetupExample();
    proposal.categories = [];
    proposal.todoCategories = [{ ref: 'dev', id: 'dev', name: '开发任务', icon: '⚙️', uiIcon: 'ui:tags' }];
    const next = materializeActivitySetupChanges(state, await buildActivitySetupPlan(state, proposal));
    expect(next.todos.at(-1)).toMatchObject({ linkedActivityId: 'dev', linkedCategoryId: 'self', categoryId: 'study' });
  });

  it('resolves a scope by type while a category ref has the same text', async () => {
    const state = defaultActivitySetupState(); state.scopes[0].id = 'study';
    state.todos.forEach((todo) => { todo.defaultScopeIds = todo.defaultScopeIds?.map((id) => id === 's1' ? 'study' : id); });
    const proposal = sharedIdActivitySetupExample(); proposal.todos[0].scopeRefs = ['study']; proposal.links[0].scopeRef = 'study';
    const next = materializeActivitySetupChanges(state, await buildActivitySetupPlan(state, proposal));
    expect(next.todos.at(-1)?.defaultScopeIds).toEqual(['study']);
    expect(next.autoLinkRules.at(-1)).toMatchObject({ activityId: 'dev', scopeId: 'study' });
  });

  it.each(['category', 'activity', 'scope', 'todoCategory', 'todo'])('still rejects genuine duplicates within the %s type', (kind) => {
    const state = defaultActivitySetupState(); const after = structuredClone(state);
    if (kind === 'category') after.categories.push(structuredClone(after.categories[0]));
    if (kind === 'activity') after.categories[1].activities.push(structuredClone(after.categories[0].activities[0]));
    if (kind === 'scope') after.scopes.push(structuredClone(after.scopes[0]));
    if (kind === 'todoCategory') after.todoCategories.push(structuredClone(after.todoCategories[0]));
    if (kind === 'todo') after.todos.push(structuredClone(after.todos[0]));
    expect(() => assertActivitySetupHistorySafe(state, after, [])).toThrow('中存在重复对象 ID');
  });

  it('still rejects duplicate edits within the same type and temporary refs that hide existing IDs', async () => {
    const state = defaultActivitySetupState(); const proposal = sharedIdActivitySetupExample();
    proposal.todoCategories.push({ ...proposal.todoCategories[0], ref: 'again' });
    await expect(buildActivitySetupPlan(state, proposal)).rejects.toThrow('重复修改');
    const other = sharedIdActivitySetupExample(); other.todos[0].ref = 'reading';
    await expect(buildActivitySetupPlan(state, other)).rejects.toThrow('临时引用');
  });
});

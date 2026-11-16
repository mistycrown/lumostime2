/**
 * @file activitySetupCommands.test.ts
 * @updated 2026-11-16: Verifies concrete tasks are created without per-task icons.
 * @updated 2026-11-15: Covers explicit unused-tag removal, live/persisted reference races and reversible links.
 * @updated 2026-11-09: Confirms legacy preview hydration stays read-only and preserves conditional command execution.
 * @updated 2026-11-09: Verifies confirmation/undo against shipped cross-type IDs and typed removal tracking.
 * @updated 2026-11-09: Covers name-rule races, immutable history and saved-plan migration rejection.
 * @input Synthetic proposals, conflicts and interrupted persistence
 * @output Confirmation, recovery, idempotency and safe undo regression coverage
 * @pos Test (Settings Assistant Skills)
 * @updated 2026-11-09: Verifies durable business changes separately from model generation.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { createActivitySetupCommands, type ActivitySetupPersistence } from './activitySetupCommands';
import { buildActivitySetupPlan, materializeActivitySetupChanges, parseActivitySetupProposal } from './activitySetupProposal';
import { activitySetupExample, defaultActivitySetupState, emptyActivitySetupState, sharedIdActivitySetupExample } from './__tests__/activitySetupFixtures';
import { REPOSITORY_KEYS } from '../repositories/dataRepository';
import type { ActivitySetupState } from '../types/activitySetup';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function setup(initial = emptyActivitySetupState()) {
  let state = structuredClone(initial);
  let dependencies: unknown[] = [];
  const records = new Map<string, unknown>();
  const keys = { categories: REPOSITORY_KEYS.CATEGORIES, scopes: REPOSITORY_KEYS.SCOPES, todoCategories: REPOSITORY_KEYS.TODO_CATEGORIES, todos: REPOSITORY_KEYS.TODOS };
  const persist = () => Object.entries(keys).forEach(([collection, key]) => records.set(`data:${key}`, structuredClone(state[collection as keyof typeof keys])));
  persist();
  const repository: ActivitySetupPersistence = {
    initialize: vi.fn(async () => undefined),
    getData: async <T,>(key: string) => structuredClone(records.get(`data:${key}`) ?? null) as T | null,
    getMeta: async <T,>(key: string) => structuredClone(records.get(`meta:${key}`) ?? null) as T | null,
    setMeta: async (key, value) => { records.set(`meta:${key}`, structuredClone(value)); },
    compareAndSetBatch: vi.fn(async (expected, writes) => {
      if (!expected.every((item) => same(records.get(`${item.namespace}:${item.key}`) ?? null, item.value))) return false;
      writes.forEach((item) => records.set(`${item.namespace}:${item.key}`, structuredClone(item.value)));
      return true;
    })
  };
  const writeRules = vi.fn((_expected, _next) => undefined);
  const applyState = vi.fn((next: ActivitySetupState) => { state = structuredClone(next); });
  const options = { getState: () => state, applyState, getDependencies: () => dependencies, persistence: repository, writeRules };
  return { commands: createActivitySetupCommands(options), options, repository, records, applyState, writeRules,
    get state() { return state; }, persist, setDependencies: (next: unknown[]) => { dependencies = next; } };
}

describe('activity-system proposals', () => {
  it('previews linked dual icons without mutating the original state', async () => {
    const state = emptyActivitySetupState();
    const plan = await buildActivitySetupPlan(state, activitySetupExample());
    expect(state).toEqual(emptyActivitySetupState());
    const next = materializeActivitySetupChanges(state, plan);
    expect(next.todos[0]).toMatchObject({ title: '读完当前书籍', linkedCategoryId: next.categories[0].id, linkedActivityId: next.categories[0].activities[0].id, defaultScopeIds: [next.scopes[0].id], categoryId: next.todoCategories[0].id });
    expect(next.todos[0].icon).toBeUndefined(); expect(next.todos[0].uiIcon).toBeUndefined();
    expect(plan.summary.find((item) => item.label === '待办：读完当前书籍')).toMatchObject({ icon: '📚', uiIcon: 'ui:book' });
    expect(next.autoLinkRules[0]).toMatchObject({ activityId: next.todos[0].linkedActivityId, scopeId: next.scopes[0].id });
    expect(plan.summary).toHaveLength(6);
  });

  it.each([
    (p: any) => { delete p.scopes[0].icon; },
    (p: any) => { p.scopes[0].uiIcon = 'ui:purple:01'; },
    (p: any) => { p.todos[0].icon = '<script>📚</script>'; },
    (p: any) => { p.todos[0].completedAt = '20261109'; },
    (p: any) => { p.scopes[0].ref = p.categories[0].ref; }
  ])('rejects malformed or privileged proposal fields', (mutate) => {
    const proposal = activitySetupExample(); mutate(proposal);
    expect(() => parseActivitySetupProposal(proposal)).toThrow();
  });

  it('rejects missing references and wrong reference types', async () => {
    const proposal = activitySetupExample();
    proposal.todos[0].categoryRef = 'growth';
    await expect(buildActivitySetupPlan(emptyActivitySetupState(), proposal)).rejects.toThrow('类型');
    proposal.todos[0].categoryRef = 'missing';
    await expect(buildActivitySetupPlan(emptyActivitySetupState(), proposal)).rejects.toThrow('不存在');
  });

  it('preserves existing task dates, progress and metadata on explicit updates', async () => {
    const state = materializeActivitySetupChanges(emptyActivitySetupState(), await buildActivitySetupPlan(emptyActivitySetupState(), activitySetupExample()));
    state.todos[0] = { ...state.todos[0], scheduledDate: '2026-11-10', note: 'keep private note', completedUnits: 4, icon: '📖', uiIcon: 'ui:book' };
    const item = state.todos[0];
    const plan = await buildActivitySetupPlan(state, { title: '改名', todos: [{ ref: 't', id: item.id, name: '阅读新标题', categoryRef: item.categoryId, scopeRefs: item.defaultScopeIds }] });
    const updated = materializeActivitySetupChanges(state, plan).todos[0];
    expect(updated).toMatchObject({ title: '阅读新标题', scheduledDate: item.scheduledDate, note: item.note, completedUnits: 4, linkedActivityId: item.linkedActivityId, icon: '📖', uiIcon: 'ui:book' });
    await expect(buildActivitySetupPlan(state, activitySetupExample())).rejects.toThrow('同名');
  });

  it('rejects repeated edits of the same id even when temporary references differ', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    const scope = h.state.scopes[0];
    const item = { id: scope.id, icon: scope.icon, uiIcon: scope.uiIcon };
    await expect(h.commands.prepare({ title: '重复修改', scopes: [{ ...item, ref: 'a', name: '成长甲' }, { ...item, ref: 'b', name: '成长乙' }] })).rejects.toThrow('重复修改');
  });
});

describe('confirmed activity-system commands', () => {
  const unused = (): ActivitySetupState => ({ categories: [{ id: 'unused-cat', name: '不用的分类', icon: '📁', themeColor: '#78716c', activities: [
    { id: 'unused-a', name: '不用的活动', icon: '📖', color: 'bg-stone-100' }
  ] }], scopes: [{ id: 's', name: '方向', icon: '🌱', themeColor: '#78716c', order: 0, isArchived: false }], todos: [], todoCategories: [],
    autoLinkRules: [{ id: 'unused-rule', activityId: 'unused-a', scopeId: 's' }] });
  const removal = { title: '删除不用的分类', deletions: [{ kind: 'category', id: 'unused-cat' }] };
  it('can redesign default tags while keeping referenced activities and restoring everything on undo', async () => {
    const original = defaultActivitySetupState(); const h = setup(original);
    const availability = h.commands.inspectDeletions();
    const deletions = original.categories.flatMap((category) => availability.categories[category.id].canDelete
      ? [{ kind: 'category', id: category.id }]
      : category.activities.filter((activity) => availability.activities[activity.id].canDelete).map((activity) => ({ kind: 'activity', id: activity.id })));
    expect(deletions.length).toBeGreaterThan(0);
    const plan = await h.commands.prepare({ title: '从翻译生活重新拟定', deletions,
      categories: [{ ref: 'translation_work', name: '翻译工作', icon: '📝', uiIcon: 'ui:editing', activities: [{ ref: 'translation', name: '笔译交付', icon: '📝', uiIcon: 'ui:editing' }] }] });
    expect(h.state).toEqual(original);
    await h.commands.confirm(plan.id);
    expect(h.state.categories.some((category) => category.name === '翻译工作')).toBe(true);
    for (const activity of original.categories.flatMap((category) => category.activities).filter((item) => !availability.activities[item.id].canDelete)) {
      expect(h.state.categories.flatMap((category) => category.activities)).toContainEqual(activity);
    }
    await h.commands.undo(plan.id); expect(h.state).toEqual(original);
  });
  it('only removes explicitly reviewed unused tags after confirmation and restores their links on undo', async () => {
    const original = unused(); const h = setup(original);
    const plan = await h.commands.prepare(removal);
    expect(h.state).toEqual(original);
    expect(plan.preview?.removed?.map((item) => item.id)).toEqual(['unused-cat', 'unused-a']);
    expect((await h.commands.confirm(plan.id)).status).toBe('applied');
    expect(h.state.categories).toEqual([]); expect(h.state.autoLinkRules).toEqual([]);
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state).toEqual(original);
  });
  it('blocks deletion of tags used by live records and keeps data unchanged', async () => {
    const original = unused(); const h = setup(original);
    h.setDependencies([{ activityId: 'unused-a', duration: 60 }]);
    await expect(h.commands.prepare(removal)).rejects.toThrow('使用');
    expect(h.state).toEqual(original); expect(h.applyState).not.toHaveBeenCalled();
  });
  it('rechecks stored records even when the UI dependency snapshot is stale', async () => {
    const h = setup(unused()); const plan = await h.commands.prepare(removal);
    h.records.set(`data:${REPOSITORY_KEYS.LOGS}`, [{ activityId: 'unused-a' }]);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('使用');
    expect(h.state.categories).toHaveLength(1); expect(h.applyState).not.toHaveBeenCalled();
  });
  it('does not delete when a reference is committed during the conditional transaction', async () => {
    const h = setup(unused()); const plan = await h.commands.prepare(removal);
    const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => {
      h.records.set(`data:${REPOSITORY_KEYS.LOGS}`, [{ activityId: 'unused-a' }]); return original(...args);
    });
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('没有覆盖写入');
    expect(h.state.categories).toHaveLength(1); expect(h.applyState).not.toHaveBeenCalled();
  });
  it('blocks deletion when an existing task or a newly added scene references the activity', async () => {
    const original = unused(); original.todos.push({ id: 't', title: '保留任务', categoryId: 'tasks', linkedActivityId: 'unused-a', isCompleted: false });
    await expect(setup(original).commands.prepare(removal)).rejects.toThrow('使用');
    const h = setup(unused()); const plan = await h.commands.prepare(removal);
    h.setDependencies([{ groups: [{ cards: [{ action: { activityId: 'unused-a' } }] }] }]);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('使用');
    expect(h.state.categories).toHaveLength(1);
  });
  it('resumes interrupted deletion and undo without losing or duplicating automatic links', async () => {
    const original = unused(); const h = setup(original); const plan = await h.commands.prepare(removal);
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    expect((await h.commands.confirm(plan.id)).status).toBe('partial');
    expect((await h.commands.confirm(plan.id)).status).toBe('applied');
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    expect((await h.commands.undo(plan.id)).status).toBe('partial');
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state).toEqual(original);
  });
  it('does not finish a partial deletion if a new historical reference appeared, but can restore it', async () => {
    const original = unused(); const h = setup(original); const plan = await h.commands.prepare(removal);
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    expect((await h.commands.confirm(plan.id)).status).toBe('partial');
    h.setDependencies([{ activityId: 'unused-a' }]);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('使用');
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state).toEqual(original);
  });
  it('loads a complete legacy preview without writing metadata, then confirms and undoes the original plan', async () => {
    const original = defaultActivitySetupState(); const h = setup(original);
    const plan = await h.commands.prepare(sharedIdActivitySetupExample()); delete plan.preview;
    await h.repository.setMeta(`assistant-activity-setup:${plan.id}`, plan);
    const stored = JSON.stringify([...h.records]);
    const loaded = await h.commands.load(plan.id);
    expect(loaded.preview?.categories).toHaveLength(original.categories.length);
    expect(JSON.stringify([...h.records])).toBe(stored);
    expect((await h.commands.confirm(plan.id)).status).toBe('applied');
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state).toEqual(original);
  });
  it('previews, confirms and undoes the shipped cross-type study/dev IDs without changing history', async () => {
    const original = defaultActivitySetupState(); const h = setup(original);
    const history = [{ id: 'past', categoryId: 'self', activityId: 'dev', duration: 3600, note: '保留历史内容' }];
    h.setDependencies(history); h.records.set(`data:${REPOSITORY_KEYS.LOGS}`, structuredClone(history));
    const plan = await h.commands.prepare(sharedIdActivitySetupExample());
    expect(h.state).toEqual(original); expect(h.applyState).not.toHaveBeenCalled();
    expect((await h.commands.confirm(plan.id)).status).toBe('applied');
    expect(h.state.todos.at(-1)).toMatchObject({ categoryId: 'study', linkedCategoryId: 'self', linkedActivityId: 'dev' });
    expect(h.records.get(`data:${REPOSITORY_KEYS.LOGS}`)).toEqual(history);
    expect((await createActivitySetupCommands(h.options).undo(plan.id)).status).toBe('undone');
    expect(h.state).toEqual(original); expect(h.records.get(`data:${REPOSITORY_KEYS.LOGS}`)).toEqual(history);
  });

  it('does not hide a removed category behind another type with the same ID when undoing', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    const categoryId = h.state.categories[0].id;
    h.state.scopes.push({ id: categoryId, name: '后来新增的领域', icon: '🌱', themeColor: '#78716c', order: 1, isArchived: false });
    h.persist(); h.setDependencies([{ categoryId, activityId: h.state.categories[0].activities[0].id }]);
    await expect(h.commands.undo(plan.id)).rejects.toThrow('使用');
    h.setDependencies([]);
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state.scopes.map((item) => item.id)).toEqual([categoryId]);
  });

  const existing = async () => materializeActivitySetupChanges(emptyActivitySetupState(), await buildActivitySetupPlan(emptyActivitySetupState(), activitySetupExample()));
  const rename = (state: ActivitySetupState, name = '写作') => {
    const category = state.categories[0]; const activity = category.activities[0];
    return { title: '修改活动', categories: [{ id: category.id, ref: 'c', name: category.name, icon: category.icon, uiIcon: category.uiIcon,
      activities: [{ id: activity.id, ref: 'a', name, icon: '📚', uiIcon: 'ui:book' }] }] };
  };

  it('rejects a rule-dependent rename before saving even the preview', async () => {
    const h = setup(await existing()); h.setDependencies([{ filterExpression: '#阅读' }]);
    await expect(h.commands.prepare(rename(h.state))).rejects.toThrow('历史统计');
    expect([...h.records.keys()].some((key) => key.startsWith('meta:'))).toBe(false);
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('rechecks name rules added after preview before confirming', async () => {
    const h = setup(await existing()); const original = structuredClone(h.state);
    const plan = await h.commands.prepare(rename(h.state));
    h.setDependencies([{ targetType: 'filterDuration', filterExpression: '#阅读' }]);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('历史统计');
    expect(h.state).toEqual(original); expect(h.applyState).not.toHaveBeenCalled();
    expect((await h.commands.load(plan.id)).status).toBe('pending');
  });

  it('rechecks dependencies after asynchronous storage reads and before the transaction', async () => {
    const h = setup(await existing()); const plan = await h.commands.prepare(rename(h.state));
    h.repository.initialize = async () => { h.setDependencies([{ autoConfig: { filterExpression: '#阅读' } }]); };
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('历史统计');
    expect(h.repository.compareAndSetBatch).not.toHaveBeenCalled();
  });

  it('blocks undo when a later name rule uses the updated name', async () => {
    const h = setup(await existing()); const plan = await h.commands.prepare(rename(h.state));
    await h.commands.confirm(plan.id); h.setDependencies([{ filterExpression: '#写作' }]);
    await expect(h.commands.undo(plan.id)).rejects.toThrow('历史统计');
    expect(h.state.categories[0].activities[0].name).toBe('写作');
    expect((await h.commands.load(plan.id)).status).toBe('applied');
  });

  it('keeps historical logs, timing, notes, attachments and attribute values untouched', async () => {
    const h = setup(await existing()); const category = h.state.categories[0]; const activity = category.activities[0];
    const history = [{ id: 'historical-log', activityId: activity.id, categoryId: category.id, duration: 3600, startTime: 1, endTime: 3600001,
      note: '历史备注', images: ['photo.webp'], attributeValues: [{ attributeId: 'attribute', optionId: 'option' }] }];
    h.setDependencies(history); h.records.set(`data:${REPOSITORY_KEYS.LOGS}`, structuredClone(history));
    const original = JSON.stringify(history);
    const plan = await h.commands.prepare(rename(h.state)); await h.commands.confirm(plan.id);
    expect(h.state.categories[0].activities[0].id).toBe(activity.id);
    expect(h.records.get(`data:${REPOSITORY_KEYS.LOGS}`)).toEqual(history);
    expect(JSON.stringify(history)).toBe(original);
    await h.commands.undo(plan.id);
    expect(h.records.get(`data:${REPOSITORY_KEYS.LOGS}`)).toEqual(history);
  });

  it('rejects a damaged persisted plan that removes a historical activity', async () => {
    const h = setup(await existing()); const plan = await h.commands.prepare(rename(h.state));
    (plan.changes[0].after as ActivitySetupState['categories'][number]).activities = [];
    await h.repository.setMeta(`assistant-activity-setup:${plan.id}`, plan);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('迁移');
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('preparation and cancellation never write core user data', async () => {
    const h = setup();
    const original = [...h.records].filter(([key]) => key.startsWith('data:'));
    const plan = await h.commands.prepare(activitySetupExample());
    expect(h.state).toEqual(emptyActivitySetupState());
    expect(h.applyState).not.toHaveBeenCalled();
    await h.commands.cancel(plan.id);
    expect([...h.records].filter(([key]) => key.startsWith('data:'))).toEqual(original);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('不能');
  });

  it('commits core objects together and repeated confirmation is idempotent', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    const [first, second] = await Promise.all([h.commands.confirm(plan.id), h.commands.confirm(plan.id)]);
    expect(first.status).toBe('applied'); expect(second.status).toBe('applied');
    expect(h.state.todos).toHaveLength(1); expect(h.state.autoLinkRules).toHaveLength(1);
    expect(h.repository.compareAndSetBatch).toHaveBeenCalledTimes(2);
    expect(h.writeRules).toHaveBeenCalledOnce();
    expect(await h.commands.load(plan.id)).toMatchObject({ status: 'applied' });
    expect(h.records.get(`data:${REPOSITORY_KEYS.TODOS}`)).toEqual(h.state.todos);
  });

  it('rejects changed or expired previews before writing', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    h.state.autoLinkRules.push({ id: 'elsewhere', activityId: 'old', scopeId: 'scope' });
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('已变化');
    expect(h.applyState).not.toHaveBeenCalled();
    const h2 = setup(); const expired = await h2.commands.prepare(activitySetupExample());
    expired.createdAt -= 31 * 60 * 1000;
    await h2.repository.setMeta(`assistant-activity-setup:${expired.id}`, expired);
    await expect(h2.commands.confirm(expired.id)).rejects.toThrow('过期');
  });

  it('rejects external storage edits without overwriting them', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    h.records.set(`data:${REPOSITORY_KEYS.TODOS}`, [{ id: 'external' }]);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('外部变更');
    expect(h.records.get(`data:${REPOSITORY_KEYS.TODOS}`)).toEqual([{ id: 'external' }]);
    expect((await h.commands.load(plan.id)).status).toBe('pending');
  });

  it('does not publish UI state when the conditional transaction fails', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    vi.mocked(h.repository.compareAndSetBatch).mockResolvedValueOnce(false);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('没有覆盖写入');
    expect(h.applyState).not.toHaveBeenCalled(); expect(h.state.todos).toEqual([]);
  });

  it('resumes a rules failure after re-creating the command adapter', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    expect(await h.commands.confirm(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'core_saved' } });
    expect(h.state.todos).toHaveLength(1); expect(h.state.autoLinkRules).toHaveLength(0);
    const restarted = createActivitySetupCommands(h.options);
    expect(await restarted.confirm(plan.id)).toMatchObject({ status: 'applied' });
    expect(h.state.todos).toHaveLength(1); expect(h.state.autoLinkRules).toHaveLength(1);
  });

  it('does not finalize a partially saved plan after a changed object was edited', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    await h.commands.confirm(plan.id);
    h.state.todos[0].title = 'later manual edit'; h.persist();
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('对象发生变化');
    expect((await h.commands.load(plan.id)).status).toBe('core_saved');
    expect(h.state.todos[0].title).toBe('later manual edit');
  });

  it('does not overwrite a UI edit that arrives while the core transaction is committing', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => {
      const result = await original(...args);
      h.state.autoLinkRules.push({ id: 'manual', activityId: 'old', scopeId: 'other' });
      return result;
    });
    expect(await h.commands.confirm(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'core_saved' } });
    expect(h.applyState).not.toHaveBeenCalled();
    expect(h.state.autoLinkRules[0].id).toBe('manual');
  });

  it('resumes completion metadata failure without duplicating objects or links', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample());
    const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    let calls = 0;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementation(async (...args) => ++calls === 2 ? false : original(...args));
    expect(await h.commands.confirm(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'core_saved' } });
    expect(h.state.autoLinkRules).toHaveLength(1);
    expect(await createActivitySetupCommands(h.options).confirm(plan.id)).toMatchObject({ status: 'applied' });
    expect(h.state.todos).toHaveLength(1); expect(h.state.autoLinkRules).toHaveLength(1);
    expect(h.writeRules).toHaveBeenCalledOnce();
  });

  it('undo preserves unrelated new objects and is idempotent', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    h.state.scopes.push({ id: 'unrelated', name: '其他方向', icon: '🌱', themeColor: '#78716c', order: 1, isArchived: false }); h.persist();
    expect(await h.commands.undo(plan.id)).toMatchObject({ status: 'undone' });
    expect(h.state.scopes.map((item) => item.id)).toEqual(['unrelated']);
    expect(h.state.todos).toEqual([]); expect(h.state.autoLinkRules).toEqual([]);
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
  });

  it('blocks undo when new objects are used by logs, scenes or routines', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    h.setDependencies([{ nested: [{ activityId: h.state.categories[0].activities[0].id }] }]);
    await expect(h.commands.undo(plan.id)).rejects.toThrow('使用');
    expect(h.state.todos).toHaveLength(1);
  });

  it('blocks undo when a changed object was subsequently edited', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    h.state.todos[0].title = 'manual edit'; h.persist();
    await expect(h.commands.undo(plan.id)).rejects.toThrow('已被修改');
    expect(h.state.todos[0].title).toBe('manual edit');
  });

  it('reports and resumes a partial undo', async () => {
    const h = setup(); const plan = await h.commands.prepare(activitySetupExample()); await h.commands.confirm(plan.id);
    h.writeRules.mockImplementationOnce(() => { throw new Error('quota'); });
    expect(await h.commands.undo(plan.id)).toMatchObject({ status: 'partial', plan: { status: 'undo_core_saved' } });
    expect(h.state.todos).toEqual([]); expect(h.state.autoLinkRules).toHaveLength(1);
    expect(await h.commands.undo(plan.id)).toMatchObject({ status: 'undone' });
    expect(h.state.autoLinkRules).toEqual([]);
  });
});

/**
 * @file activitySetupMigration.test.ts
 * @input Referenced running activities, name filters, moves/merges and storage interruptions
 * @output Real command checks for explicit approval, migration integrity, recovery and undo
 * @pos Test (Settings Assistant Migration)
 * @updated 2026-11-16: Reproduces the user's referenced 学习与运动 category scenario.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { createActivitySetupCommands, type ActivitySetupPersistence } from './activitySetupCommands';
import type { ActivitySetupMigrationEntry, ActivitySetupState } from '../types/activitySetup';
import { matchesFilter, parseFilterExpression } from '../utils/filterUtils';
import type { Log } from '../types';
import { formatActivitySetupDiscussion } from './activitySetupDiscussion';

const initial = (): ActivitySetupState => ({
  categories: [
    { id: 'mixed', name: '学习与运动', icon: '📚', uiIcon: 'ui:study', themeColor: '#78716c', activities: [
      { id: 'run', name: '跑步', icon: '🏃', uiIcon: 'ui:workout', color: 'bg-stone-100', attributes: [{ id: 'terrain', name: '路面', type: 'single', order: 0, createdAt: 1, updatedAt: 1, options: [{ id: 'park', label: '公园' }] }] }
    ] },
    { id: 'sport', name: '运动', icon: '🏃', uiIcon: 'ui:workout', themeColor: '#78716c', activities: [{ id: 'walk', name: '散步', icon: '🚶', uiIcon: 'ui:walk', color: 'bg-stone-100' }] }
  ], scopes: [], todoCategories: [{ id: 'mixed', name: '我的项目', icon: '📋' }],
  todos: [{ id: 'task', title: '周末跑步', categoryId: 'mixed', linkedActivityId: 'run', linkedCategoryId: 'mixed', isCompleted: false, note: 'PRIVATE_TASK_NOTE', scheduledDate: '2026-11-20', executionTags: [{ id: 'outdoors', name: '户外', group: 'scene', categoryId: 'mixed', source: 'user' }] }],
  autoLinkRules: [{ id: 'link', activityId: 'run', scopeId: 'health' }]
});
const move = () => ({ title: '把跑步移到运动', categories: [{ ref: 'sport', id: 'sport', name: '运动', icon: '🏃', uiIcon: 'ui:workout', activities: [{ ref: 'run', id: 'run', name: '跑步', icon: '🏃', uiIcon: 'ui:workout' }] }], deletions: [{ kind: 'category', id: 'mixed' }] });
const logs = (): Log[] => [{ id: 'past', activityId: 'run', categoryId: 'mixed', startTime: 100, endTime: 3600100, duration: 3600, note: 'PRIVATE_HISTORY_NOTE', images: ['photo.webp'], attributeValues: [{ attributeId: 'terrain', optionId: 'park' }] }];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function fixture() {
  localStorage.clear();
  let state = initial(); const records = new Map<string, unknown>();
  let auxiliary: ActivitySetupMigrationEntry[] = [
    { kind: 'data', key: 'logs', label: '历史记录', value: logs() },
    { kind: 'data', key: 'goals', label: '目标', value: [{ id: 'goal', filterActivityIds: ['run'], filterExpression: '#学习与运动' }] },
    { kind: 'data', key: 'achievementRules', label: '成就规则', value: [{ id: 'reward', targetType: 'activity', targetIds: ['run'] }] },
    { kind: 'runtime', key: 'appRules', label: '应用计时规则', value: { 'example.app': 'run' } },
    { kind: 'local', key: 'lumostime_activeSessions', label: '正在计时', value: [{ id: 'timer', activityId: 'run', categoryId: 'mixed', activityName: '跑步', startedAt: 123 }] },
    { kind: 'local', key: 'lumostime_filters', label: '筛选规则', value: [{ id: 'filter', filterExpression: '#学习与运动' }] },
    { kind: 'local', key: 'sceneGroupState', label: '场景', value: { groups: [{ timeSlots: [{ cards: [{ action: { activityId: 'run', categoryId: 'mixed' }, filterActivityIds: ['run'] }] }] }] } },
    { kind: 'local', key: 'widget-test', label: '小组件', value: [{ id: 'widget', slots: [{ activityId: 'run', categoryId: 'mixed' }] }] },
    { kind: 'local', key: 'lumostime_timepal_filter_activities', label: '时间伙伴筛选', value: ['run'] }
  ];
  for (const key of ['categories', 'scopes', 'todos', 'todoCategories'] as const) records.set(`data:${key}`, structuredClone(state[key]));
  for (const entry of auxiliary) {
    if (entry.kind === 'data') records.set(`data:${entry.key}`, structuredClone(entry.value));
    if (entry.kind === 'local') localStorage.setItem(entry.key, JSON.stringify(entry.value));
  }
  localStorage.setItem('lumostime_autoLinkRules', JSON.stringify(state.autoLinkRules));
  const snapshot = () => [...structuredClone(auxiliary).map((entry) => ({ ...entry, ...(entry.kind === 'local' ? { stored: localStorage.getItem(entry.key) } : {}) })),
    { kind: 'local' as const, key: 'lumostime_autoLinkRules', label: '自动关联', value: state.autoLinkRules, stored: localStorage.getItem('lumostime_autoLinkRules') }];
  const repository: ActivitySetupPersistence = {
    initialize: async () => undefined,
    getData: async <T,>(key: string) => structuredClone(records.get(`data:${key}`) ?? null) as T | null,
    getMeta: async <T,>(key: string) => structuredClone(records.get(`meta:${key}`) ?? null) as T | null,
    setMeta: async (key, value) => { records.set(`meta:${key}`, structuredClone(value)); },
    compareAndSetBatch: vi.fn(async (expected, writes) => {
      if (!expected.every((entry) => same(records.get(`${entry.namespace}:${entry.key}`) ?? null, entry.value))) return false;
      writes.forEach((entry) => records.set(`${entry.namespace}:${entry.key}`, structuredClone(entry.value))); return true;
    })
  };
  const apply = vi.fn((entries: ActivitySetupMigrationEntry[]) => {
    auxiliary = auxiliary.map((entry) => structuredClone(entries.find((item) => item.key === entry.key && item.kind === entry.kind) ?? entry));
  });
  const syncNative = vi.fn(async () => undefined);
  const commands = createActivitySetupCommands({ getState: () => state, applyState: (next) => { state = structuredClone(next); },
    getDependencies: () => auxiliary.map((entry) => entry.value), persistence: repository, migration: { snapshot, apply, syncNative } });
  return { commands, records, repository, syncNative, apply, snapshot, get state() { return state; },
    value: <T,>(key: string) => auxiliary.find((entry) => entry.key === key)!.value as T,
    editLive: (key: string, value: unknown) => { auxiliary = auxiliary.map((entry) => entry.key === key ? { ...entry, value } : entry); },
    edit: (key: string, value: unknown) => { auxiliary = auxiliary.map((entry) => entry.key === key ? { ...entry, value } : entry); records.set(`data:${key}`, structuredClone(value)); } };
}

describe('confirmed historical activity migration', () => {
  it('prepares the referenced category move without changing any data and requires manual approval', async () => {
    const h = fixture(); const before = structuredClone(h.state); const stored = JSON.stringify([...h.records]);
    const plan = await h.commands.prepare(move());
    expect(h.state).toEqual(before); expect(JSON.stringify([...h.records].filter(([key]) => key.startsWith('data:')))).toBe(stored);
    expect(plan.migrationReview?.impacts).toContainEqual({ label: '历史记录', count: 1 });
    expect(formatActivitySetupDiscussion(plan)).toContain('历史迁移提醒');
    expect(formatActivitySetupDiscussion(plan)).not.toMatch(/PRIVATE_HISTORY_NOTE|PRIVATE_TASK_NOTE|3600100/);
    expect(plan.preview?.removed?.some((item) => item.id === 'run')).toBe(false);
    expect(plan.preview?.categories.find((item) => item.id === 'sport')?.activities.find((item) => item.id === 'run')?.change).toBe('update');
    await expect(h.commands.confirm(plan.id)).rejects.toThrow('勾选确认');
    expect(h.state).toEqual(before); expect(h.apply).not.toHaveBeenCalled();
  });
  it('moves historical references and category-name filters while preserving content, task categories and timing', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move());
    const beforeFilter = h.value<{ filterExpression: string }[]>('lumostime_filters')[0].filterExpression;
    const beforeLog = structuredClone(h.value<Log[]>('logs')[0]);
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('applied');
    const log = h.value<Log[]>('logs')[0];
    expect(log).toEqual({ ...beforeLog, categoryId: 'sport' });
    expect(h.state.todos[0]).toMatchObject({ categoryId: 'mixed', linkedCategoryId: 'sport', linkedActivityId: 'run', scheduledDate: '2026-11-20', note: 'PRIVATE_TASK_NOTE' });
    expect(h.state.todos[0].executionTags).toEqual(initial().todos[0].executionTags);
    expect(h.value<{ categoryId: string; activityId: string }[]>('lumostime_activeSessions')[0]).toMatchObject({ categoryId: 'sport', activityId: 'run' });
    const filter = h.value<{ filterExpression: string }[]>('lumostime_filters')[0].filterExpression;
    expect(parseFilterExpression(filter).tags).toEqual([['跑步']]);
    const context = { scopes: [], todos: h.state.todos, todoCategories: h.state.todoCategories };
    expect(matchesFilter(beforeLog, parseFilterExpression(beforeFilter), { ...context, categories: initial().categories })).toBe(true);
    expect(matchesFilter(log, parseFilterExpression(filter), { ...context, categories: h.state.categories })).toBe(true);
    expect(JSON.stringify(h.snapshot())).not.toContain('"categoryId":"mixed"');
    await h.commands.undo(plan.id, { migrationConfirmed: true });
    expect(h.state).toEqual(initial()); expect(h.value<Log[]>('logs')).toEqual(logs());
    expect(h.value<{ filterExpression: string }[]>('lumostime_filters')[0].filterExpression).toBe(beforeFilter);
  });
  it('merges records, goal filters and rules into the target and preserves attribute IDs', async () => {
    const h = fixture();
    const plan = await h.commands.prepare({ title: '合并跑步到散步', merges: [{ sourceActivityId: 'run', targetActivityRef: 'walk' }] });
    await h.commands.confirm(plan.id, { migrationConfirmed: true });
    expect(h.value<Log[]>('logs')[0]).toMatchObject({ activityId: 'walk', categoryId: 'sport', attributeValues: [{ attributeId: 'terrain', optionId: 'park' }], note: 'PRIVATE_HISTORY_NOTE' });
    expect(h.state.categories.flatMap((item) => item.activities).find((item) => item.id === 'walk')?.attributes?.[0]).toMatchObject({ id: 'terrain', options: [{ id: 'park', label: '公园' }] });
    expect(h.value<{ filterActivityIds: string[] }[]>('goals')[0].filterActivityIds).toEqual(['walk']);
    expect(h.value<{ targetIds: string[] }[]>('achievementRules')[0].targetIds).toEqual(['walk']);
    expect(h.value<Record<string, string>>('appRules')).toEqual({ 'example.app': 'walk' });
    await h.commands.undo(plan.id, { migrationConfirmed: true }); expect(h.state).toEqual(initial()); expect(h.value<Log[]>('logs')).toEqual(logs());
  });
  it('retains excluded filters, inherited OR terms and non-tag conditions', async () => {
    const h = fixture(); h.edit('lumostime_filters', [{ id: 'filter', filterExpression: '-#学习与运动 #跑步 OR 散步 %健康 备注 ^🌸' }]);
    localStorage.setItem('lumostime_filters', JSON.stringify(h.value('lumostime_filters')));
    const plan = await h.commands.prepare(move()); await h.commands.confirm(plan.id, { migrationConfirmed: true });
    expect(parseFilterExpression(h.value<{ filterExpression: string }[]>('lumostime_filters')[0].filterExpression)).toMatchObject({ tags: [['跑步', '散步']], excludedTags: ['跑步'], scopes: [['健康']], notes: [['备注']], reactions: [['🌸']] });
  });
  it('rejects undo after later historical edits rather than erasing new records', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move()); await h.commands.confirm(plan.id, { migrationConfirmed: true });
    h.edit('logs', [...h.value<Log[]>('logs'), { ...logs()[0], id: 'new', categoryId: 'sport' }]);
    await expect(h.commands.undo(plan.id, { migrationConfirmed: true })).rejects.toThrow('后续编辑');
    expect(h.value<Log[]>('logs')).toHaveLength(2);
  });
  it('blocks a stale stored snapshot and a racing transaction without modifying tags or local storage', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move());
    h.records.set('data:logs', [{ ...logs()[0], note: 'later edit' }]);
    await expect(h.commands.confirm(plan.id, { migrationConfirmed: true })).rejects.toThrow('未迁移');
    expect(h.state).toEqual(initial());
    const other = fixture(); const prepared = await other.commands.prepare(move());
    const original = vi.mocked(other.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(other.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => { other.records.set('data:logs', []); return original(...args); });
    await expect(other.commands.confirm(prepared.id, { migrationConfirmed: true })).rejects.toThrow('没有覆盖');
    expect(other.state).toEqual(initial()); expect(other.value<Log[]>('logs')).toEqual(logs());
  });
  it('resumes a native-mirror failure from the durable journal and does not duplicate migration', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move()); h.syncNative.mockRejectedValueOnce(new Error('offline'));
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('partial');
    expect((await h.commands.load(plan.id)).status).toBe('core_saved');
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('applied');
    expect(h.value<Log[]>('logs')).toHaveLength(1);
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('applied');
    await h.commands.undo(plan.id, { migrationConfirmed: true }); expect(h.value<Log[]>('logs')).toEqual(logs());
  });
  it('rolls back only its own exact core writes if a later UI edit arrives during commit', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move());
    const later = [...logs(), { ...logs()[0], id: 'later' }];
    const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => {
      const committed = await original(...args); h.editLive('logs', later); return committed;
    });
    await expect(h.commands.confirm(plan.id, { migrationConfirmed: true })).rejects.toThrow('后续编辑');
    expect(h.value<Log[]>('logs')).toEqual(later); expect(h.state).toEqual(initial());
    expect(h.records.get('data:logs')).toEqual(logs()); expect((await h.commands.load(plan.id)).status).toBe('pending');
    expect(h.apply).not.toHaveBeenCalled();
  });
  it('preserves a competing committed record instead of rolling it back or overwriting the UI', async () => {
    const h = fixture(); const plan = await h.commands.prepare(move());
    const later = [...logs(), { ...logs()[0], id: 'later' }];
    const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => {
      const committed = await original(...args); h.edit('logs', later); return committed;
    });
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('partial');
    expect(h.records.get('data:logs')).toEqual(later); expect(h.value<Log[]>('logs')).toEqual(later); expect(h.apply).not.toHaveBeenCalled();
  });
  it('resumes partially mirrored native app rules but rejects unrelated native edits', async () => {
    const h = fixture(); h.editLive('appRules', { one: 'run', two: 'run' });
    const plan = await h.commands.prepare({ title: '合并', merges: [{ sourceActivityId: 'run', targetActivityRef: 'walk' }] });
    h.syncNative.mockRejectedValueOnce(new Error('partial native write'));
    await h.commands.confirm(plan.id, { migrationConfirmed: true });
    h.editLive('appRules', { one: 'walk', two: 'unrelated' });
    await expect(h.commands.confirm(plan.id, { migrationConfirmed: true })).rejects.toThrow('后续编辑');
    h.editLive('appRules', { one: 'walk', two: 'run' });
    expect((await h.commands.confirm(plan.id, { migrationConfirmed: true })).status).toBe('applied');
    expect(h.value('appRules')).toEqual({ one: 'walk', two: 'walk' });
  });
  it('does not allow deleting a referenced activity without a replacement target', async () => {
    const h = fixture();
    await expect(h.commands.prepare({ title: '直接删除跑步', deletions: [{ kind: 'activity', id: 'run' }] })).rejects.toThrow();
    expect(h.state).toEqual(initial()); expect(h.value<Log[]>('logs')).toEqual(logs());
  });
  it('rejects a substring-filter rewrite that would silently include another activity', async () => {
    const h = fixture();
    await expect(h.commands.prepare({ ...move(), categories: [{ ...move().categories[0], activities: [
      ...move().categories[0].activities,
      { ref: 'trail', name: '越野跑步', icon: '🏃', uiIcon: 'ui:workout' }
    ] }] })).rejects.toThrow('扩大筛选范围');
    expect(h.state).toEqual(initial()); expect(h.value<Log[]>('logs')).toEqual(logs());
  });
  it('can delete an empty category with a name filter after manual migration review', async () => {
    const h = fixture();
    const populated = move();
    populated.deletions = [];
    const moved = await h.commands.prepare(populated); await h.commands.confirm(moved.id, { migrationConfirmed: true });
    h.edit('lumostime_filters', [{ id: 'filter', filterExpression: '#学习与运动' }]);
    localStorage.setItem('lumostime_filters', JSON.stringify(h.value('lumostime_filters')));
    const cleanup = await h.commands.prepare({ title: '清理空分类', deletions: [{ kind: 'category', id: 'mixed' }] });
    expect(cleanup.migrationReview).toBeDefined();
    await h.commands.confirm(cleanup.id, { migrationConfirmed: true });
    expect(h.state.categories.some((item) => item.id === 'mixed')).toBe(false);
    expect(h.value<Log[]>('logs')[0]).toMatchObject({ categoryId: 'sport', activityId: 'run' });
  });
});

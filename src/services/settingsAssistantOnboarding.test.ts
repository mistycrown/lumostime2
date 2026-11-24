/**
 * @file settingsAssistantOnboarding.test.ts
 * @input Verified shipped examples, personalized dependencies and competing storage edits
 * @output First-use keep/clear, reference protection and conditional persistence checks
 * @pos Test (Settings Assistant Onboarding)
 * @updated 2026-11-16: Verifies cleanup never equates matching IDs with disposable personal data.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { DEFAULT_CHECK_TEMPLATES, INITIAL_GOALS, INITIAL_LOGS } from '../constants';
import { createGoalExamples } from '../constants/goalExamples';
import { REVIEW_KEYS } from '../constants/storageKeys';
import { normalizeCheckTemplates } from '../utils/checkItemNormalizer';
import { defaultActivitySetupState } from './__tests__/activitySetupFixtures';
import { buildSettingsAssistantSeedCleanup, createSettingsAssistantOnboarding, SETTINGS_ASSISTANT_ONBOARDING_KEY, type SettingsAssistantInitialState } from './settingsAssistantOnboarding';
import type { ActivitySetupPersistence } from './activitySetupCommands';
import type { ActivitySetupMigrationEntry } from '../types/activitySetup';

const initial = (): SettingsAssistantInitialState => ({ ...defaultActivitySetupState(), logs: structuredClone(INITIAL_LOGS), goals: structuredClone(INITIAL_GOALS), checkTemplates: normalizeCheckTemplates(structuredClone(DEFAULT_CHECK_TEMPLATES)), activeTimerCount: 0 });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fixture = () => {
  localStorage.clear();
  let state = initial(); const records = new Map<string, unknown>();
  const dependencies: ActivitySetupMigrationEntry[] = [];
  for (const key of ['categories', 'scopes', 'todoCategories', 'todos', 'logs', 'goals'] as const) records.set(`data:${key}`, structuredClone(state[key]));
  const repository: ActivitySetupPersistence = {
    initialize: async () => undefined,
    getData: async <T,>(key: string) => structuredClone(records.get(`data:${key}`) ?? null) as T | null,
    getMeta: async <T,>(key: string) => structuredClone(records.get(`meta:${key}`) ?? null) as T | null,
    setMeta: async (key, value) => { records.set(`meta:${key}`, structuredClone(value)); },
    compareAndSetBatch: vi.fn(async (expected, writes) => {
      if (!expected.every((item) => same(records.get(`${item.namespace}:${item.key}`) ?? null, item.value))) return false;
      for (const item of writes) records.set(`${item.namespace}:${item.key}`, structuredClone(item.value)); return true;
    })
  };
  const apply = vi.fn((next: SettingsAssistantInitialState) => { state = next; });
  const commands = createSettingsAssistantOnboarding({ getState: () => state, snapshot: () => structuredClone(dependencies), apply, persistence: repository });
  return { commands, repository, records, dependencies, apply, get state() { return state; } };
};

describe('settings assistant first-use choice', () => {
  it('clears untouched v2 examples but preserves personalized goals and their scope dependencies', async () => {
    const h = fixture();
    const examples = createGoalExamples(new Date(2026, 10, 24));
    const personalized = { ...examples[0], id: 'personal-goal', title: '我的论文计划' };
    h.state.goalsV2 = [...examples, personalized];
    h.records.set('data:goals_v2', structuredClone(h.state.goalsV2));
    h.dependencies.push({ kind: 'data', key: 'goals_v2', label: '目标', value: structuredClone(h.state.goalsV2) });
    await h.commands.choose('clear');
    expect(h.state.goalsV2).toEqual([personalized]);
    expect(h.records.get('data:goals_v2')).toEqual([personalized]);
    expect(h.state.scopes.some((scope) => scope.id === personalized.scopeId)).toBe(true);
  });
  it('only inspects by default, then records keep without modifying example data', async () => {
    const h = fixture(); const original = structuredClone(h.state);
    expect(await h.commands.loadChoice()).toBeNull();
    expect(buildSettingsAssistantSeedCleanup(h.state, []).counts.length).toBe(6);
    expect(h.state).toEqual(original); expect(h.apply).not.toHaveBeenCalled();
    await h.commands.choose('keep');
    expect(await h.commands.loadChoice()).toBe('keep'); expect(h.state).toEqual(original); expect(h.apply).not.toHaveBeenCalled();
    expect(h.records.get('data:logs')).toEqual(INITIAL_LOGS);
  });
  it('atomically clears verified example records and the default structure before reporting clear', async () => {
    const h = fixture(); await h.commands.choose('clear');
    for (const key of ['categories', 'scopes', 'todoCategories', 'todos', 'logs', 'goals'] as const) {
      expect(h.state[key]).toEqual([]); expect(h.records.get(`data:${key}`)).toEqual([]);
    }
    expect(await h.commands.loadChoice()).toBe('clear'); expect(h.apply).toHaveBeenCalledOnce();
    expect(h.state.checkTemplates).toEqual([]); expect(localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES)).toBe('[]');
    expect(h.repository.compareAndSetBatch).toHaveBeenCalledOnce();
  });
  it('preserves personalized tasks/goals and the default objects they still reference', () => {
    const state = initial(); state.todos[0].note = '我的真实项目'; state.goals[0].targetValue++;
    const next = buildSettingsAssistantSeedCleanup(state, []).next;
    expect(next.todos).toEqual([state.todos[0]]); expect(next.goals).toEqual([state.goals[0]]);
    expect(next.categories.some((item) => item.id === state.todos[0].linkedCategoryId)).toBe(true);
    expect(next.todoCategories.some((item) => item.id === state.todos[0].categoryId)).toBe(true);
    expect(next.scopes.some((item) => item.id === state.goals[0].scopeId)).toBe(true);
    expect(next.logs).toEqual([]);
  });
  it('keeps defaults referenced by personal collections, filters, timers, app rules and sticker sets', () => {
    const state = initial(); const log = state.logs[0]; const activity = state.categories[0].activities[0];
    const next = buildSettingsAssistantSeedCleanup(state, [
      { kind: 'data', key: 'dataCollectionEntries', label: '集合', value: [{ itemType: 'log', itemId: log.id }] },
      { kind: 'local', key: 'filters', label: '筛选', value: [{ filterExpression: '#学习 %博雅' }] },
      { kind: 'runtime', key: 'appRules', label: '应用规则', value: { app: activity.id } },
      { kind: 'local', key: 'stickers', label: '贴纸', value: [{ activityId: 'dev' }] }
    ]).next;
    expect(next.logs).toContainEqual(log);
    expect(next.categories.some((item) => item.activities.some((tag) => tag.id === activity.id))).toBe(true);
    expect(next.categories.some((item) => item.activities.some((tag) => tag.id === 'dev'))).toBe(true);
    expect(next.todoCategories.some((item) => item.id === 'dev')).toBe(false);
    expect(next.scopes.some((item) => item.name.includes('博雅'))).toBe(true);
  });
  it.each(['personal-log', 'changed-time', 'custom-tags', 'timer'])('refuses cleanup when first-use evidence has changed: %s', (change) => {
    const state = initial();
    if (change === 'personal-log') state.logs[0].note = '真实记录';
    if (change === 'changed-time') state.logs[0].startTime++;
    if (change === 'custom-tags') state.categories[0].name = '我的生活';
    if (change === 'timer') state.activeTimerCount = 1;
    expect(() => buildSettingsAssistantSeedCleanup(state, [])).toThrow('不是完整初始示例');
  });
  it('also supports default tags with empty logs and preserves personalized scope definitions', () => {
    const state = initial(); state.logs = []; state.scopes[0].description = '我改过的领域';
    expect(buildSettingsAssistantSeedCleanup(state, []).next.scopes).toContainEqual(state.scopes[0]);
  });
  it('does not erase edited metadata on otherwise default activities', () => {
    const state = initial(); state.categories[0].activities[0].noteTemplates = [{ id: 'mine', name: '我的模板', content: '真实内容' }];
    expect(buildSettingsAssistantSeedCleanup(state, []).next.categories[0].activities).toContainEqual(state.categories[0].activities[0]);
  });
  it('rejects stale stored data before writing anything or marking the choice complete', async () => {
    const h = fixture(); h.records.set('data:logs', []);
    await expect(h.commands.choose('clear')).rejects.toThrow('数据正在保存');
    expect(h.apply).not.toHaveBeenCalled(); expect(await h.commands.loadChoice()).toBeNull();
  });
  it('leaves the choice pending after a racing conditional commit fails', async () => {
    const h = fixture(); vi.mocked(h.repository.compareAndSetBatch).mockResolvedValueOnce(false);
    await expect(h.commands.choose('clear')).rejects.toThrow('未清空示例');
    expect(h.apply).not.toHaveBeenCalled(); expect(h.records.get(`meta:${SETTINGS_ASSISTANT_ONBOARDING_KEY}`)).toBeUndefined();
    expect(h.state).toEqual(initial());
    expect(localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES)).toBeNull();
  });
  it('protects stored dependencies that have not yet refreshed into the current window', async () => {
    const h = fixture(); h.dependencies.push({ kind: 'data', key: 'majorGoals', label: '目标系列', value: [] });
    h.records.set('data:majorGoals', [{ id: 'new', scopeId: 's1' }]);
    await expect(h.commands.choose('clear')).rejects.toThrow('关联数据已变化');
    expect(h.state).toEqual(initial()); expect(h.apply).not.toHaveBeenCalled();
  });
  it('keeps customized check templates and their referenced tags', () => {
    const state = initial(); state.checkTemplates[0].items[0].content = '我的早起要求';
    const next = buildSettingsAssistantSeedCleanup(state, []).next;
    expect(next.checkTemplates).toEqual(state.checkTemplates);
    expect(next.categories.some((item) => item.name.includes('学习'))).toBe(true);
  });
  it('keeps the default check template if a personal achievement rule references it', () => {
    const state = initial();
    const next = buildSettingsAssistantSeedCleanup(state, [{ kind: 'data', key: 'achievementRules', label: '成就', value: [{ targetType: 'checkCategory', targetIds: [state.checkTemplates[0].title] }] }]).next;
    expect(next.checkTemplates).toEqual(state.checkTemplates);
  });
  it('rolls back only its own clear when a UI edit arrives during the commit', async () => {
    const h = fixture(); const original = vi.mocked(h.repository.compareAndSetBatch).getMockImplementation()!;
    vi.mocked(h.repository.compareAndSetBatch).mockImplementationOnce(async (...args) => {
      const applied = await original(...args); h.state.logs[0].note = '新的个人编辑'; return applied;
    });
    await expect(h.commands.choose('clear')).rejects.toThrow('新编辑');
    expect(h.state.logs[0].note).toBe('新的个人编辑'); expect(h.records.get('data:logs')).toEqual(INITIAL_LOGS);
    expect(await h.commands.loadChoice()).toBeNull(); expect(h.apply).not.toHaveBeenCalled();
  });
});

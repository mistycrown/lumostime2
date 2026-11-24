/**
 * @file settingsAssistantOnboarding.ts
 * @updated 2026-11-24: Clears untouched v2 goal examples atomically while preserving edited examples.
 * @input Hydrated first-use state, dependency snapshots and conditional storage
 * @output Explicit keep/clear decisions and verified seed-only cleanup before AI requests
 * @pos Service (Settings Assistant Onboarding)
 * @updated 2026-11-16: Protects personalized objects/references and commits the decision with seed removal.
 */
import { CATEGORIES, DEFAULT_CHECK_TEMPLATES, INITIAL_GOALS, MOCK_TODO_CATEGORIES, SCOPES } from '../constants';
import type { CheckTemplate, Goal, GoalV2, Log } from '../types';
import { isUnmodifiedGoalExample } from '../constants/goalExamples';
import { REVIEW_KEYS } from '../constants/storageKeys';
import { normalizeCheckTemplates } from '../utils/checkItemNormalizer';
import type { ActivitySetupMigrationEntry, ActivitySetupState } from '../types/activitySetup';
import type { ActivitySetupPersistence } from './activitySetupCommands';
import { storageRepository, type StorageWrite } from '../repositories/storageRepository';
import { dataRepository } from '../repositories/dataRepository';
import { getActivitySetupProfile } from './activitySetupProfile';
import { classifySettingsAssistantLogs, isInitialSettingsTodo, matchesInitialSettingsItem } from './settingsAssistantInitialData';
import { parseFilterExpression } from '../utils/filterUtils';

export const SETTINGS_ASSISTANT_ONBOARDING_KEY = 'settings-assistant:onboarding-v1';
export type SettingsAssistantInitialState = ActivitySetupState & { logs: Log[]; goals: Goal[]; goalsV2?: GoalV2[]; checkTemplates: CheckTemplate[]; activeTimerCount: number };
const keys = ['categories', 'scopes', 'todoCategories', 'todos', 'logs', 'goals', 'goalsV2'] as const;
const repositoryKey = (key: typeof keys[number]) => key === 'goalsV2' ? 'goals_v2' : key;
const canonical = (value: unknown) => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export const initialSetupProfile = (state: SettingsAssistantInitialState) => getActivitySetupProfile(state.categories, {
  timeRecordState: classifySettingsAssistantLogs(state.logs), timeRecordCount: state.logs.length, activeTimerCount: state.activeTimerCount
});

/** Reference kinds stay separate: default activity dev and task category dev are unrelated IDs. */
export function buildSettingsAssistantSeedCleanup(state: SettingsAssistantInitialState, dependencies: ActivitySetupMigrationEntry[]) {
  if (!initialSetupProfile(state).isNewUser) throw new Error('当前数据已不是完整初始示例，请保留数据后继续。');
  const next = structuredClone(state);
  next.logs = [];
  next.todos = state.todos.filter((item) => !isInitialSettingsTodo(item));
  next.goals = state.goals.filter((item) => !INITIAL_GOALS.some((seed) => matchesInitialSettingsItem(item, seed)));
  if (state.goalsV2 !== undefined) next.goalsV2 = state.goalsV2.filter((goal) => !isUnmodifiedGoalExample(goal));
  const refs = { activity: new Set<string>(), category: new Set<string>(), scope: new Set<string>(), todo: new Set<string>(), todoCategory: new Set<string>(), log: new Set<string>(), checkCategory: new Set<string>() };
  const seedChecks = normalizeCheckTemplates(DEFAULT_CHECK_TEMPLATES);
  const tagWords = new Set<string>(); const scopeWords = new Set<string>(); const todoWords = new Set<string>();
  const add = (kind: keyof typeof refs, value: unknown) => { if (typeof value === 'string') refs[kind].add(value); else if (Array.isArray(value)) value.forEach((item) => add(kind, item)); };
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) { value.forEach(collect); return; }
    if (!record(value)) return;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'executionTags' && 'isCompleted' in value) continue;
      if (['activityId', 'linkedActivityId', 'activityIds', 'filterActivityIds', 'relatedTagIds'].includes(key)) add('activity', item);
      if (key === 'categoryId') add('isCompleted' in value ? 'todoCategory' : 'category', item);
      if (key === 'linkedCategoryId') add('category', item);
      if (['scopeId', 'scopeIds', 'defaultScopeIds', 'relatedScopeIds'].includes(key)) add('scope', item);
      if (['linkedTodoId', 'todoId', 'parentTodoId'].includes(key)) add('todo', item);
      if (['logId', 'logIds', 'sourceLogId'].includes(key)) add('log', item);
      if (['filterTodoCategories', 'filterTodoCategorySource'].includes(key)) add('todoCategory', item);
      if (key === 'itemId') add(value.itemType === 'log' ? 'log' : 'todo', item);
      if (key === 'targetIds') { if (value.targetType === 'activity') add('activity', item); if (value.targetType === 'scope') add('scope', item); if (value.targetType === 'todoCategory') add('todoCategory', item); if (value.targetType === 'checkCategory') add('checkCategory', item); }
      if ((key === 'filterExpression' || key.endsWith('FilterExpression')) && typeof item === 'string') {
        const condition = parseFilterExpression(item);
        for (const word of [...condition.tags.flat(), ...condition.excludedTags]) tagWords.add(word.toLowerCase());
        for (const word of [...condition.scopes.flat(), ...condition.excludedScopes]) scopeWords.add(word.toLowerCase());
        for (const word of [...condition.todos.flat(), ...condition.excludedTodos]) todoWords.add(word.toLowerCase());
      }
      collect(item);
    }
  };
  for (const entry of dependencies) if (!(entry.kind === 'data' && keys.some((key) => repositoryKey(key) === entry.key && state[key] !== undefined))) {
    if (entry.key === REVIEW_KEYS.CHECK_TEMPLATES) continue;
    if (entry.key === 'appRules' && record(entry.value)) Object.values(entry.value).forEach((id) => add('activity', id));
    else if (entry.key === 'lumostime_timepal_filter_activities') add('activity', entry.value);
    else if (entry.key.endsWith('FilterExpression')) collect({ filterExpression: entry.value });
    else collect(entry.value);
  }
  collect(state.autoLinkRules);
  const named = (name: string, words: Set<string>) => [...words].some((word) => name.toLowerCase().includes(word));
  const referenceSize = () => Object.values(refs).reduce((sum, set) => sum + set.size, 0) + tagWords.size + scopeWords.size + todoWords.size;
  // Retained tasks/logs can require other seeds, so resolve the finite dependency closure.
  let size = -1;
  while (size !== referenceSize()) {
    size = referenceSize();
    next.todos = state.todos.filter((item) => !isInitialSettingsTodo(item) || refs.todo.has(item.id) || named(item.title, todoWords));
    next.logs = state.logs.filter((item) => refs.log.has(item.id));
    collect(next.todos); collect(next.logs); collect(next.goals); collect(next.goalsV2);
    next.checkTemplates = state.checkTemplates.filter((item) => refs.checkCategory.has(item.title) || !seedChecks.some((seed) => matchesInitialSettingsItem(normalizeCheckTemplates([item])[0], seed)));
    collect(next.checkTemplates);
    next.categories = state.categories.flatMap((category) => {
      const seed = CATEGORIES.find((item) => item.id === category.id);
      const retained = !seed || !matchesInitialSettingsItem(category, seed, ['icon', 'uiIcon', 'activities']) || refs.category.has(category.id) || named(category.name, tagWords);
      const activities = category.activities.filter((item) => retained || refs.activity.has(item.id) || named(item.name, tagWords) || !seed?.activities.some((original) => matchesInitialSettingsItem(item, original)));
      if (retained || activities.length) { collect(activities); return [{ ...category, activities }]; } return [];
    });
    next.scopes = state.scopes.filter((item) => refs.scope.has(item.id) || named(item.name, scopeWords) || !SCOPES.some((seed) => matchesInitialSettingsItem(item, seed)));
    collect(next.scopes);
  }
  next.todoCategories = state.todoCategories.filter((item) => refs.todoCategory.has(item.id) || named(item.name, todoWords) || !MOCK_TODO_CATEGORIES.some((seed) => matchesInitialSettingsItem(item, seed)));
  const counts = keys.map((key) => ({ key, count: (state[key]?.length ?? 0) - (next[key]?.length ?? 0) })).filter((item) => item.count > 0);
  return { next, counts };
}

export function createSettingsAssistantOnboarding(options: {
  getState: () => SettingsAssistantInitialState;
  snapshot: () => ActivitySetupMigrationEntry[];
  refresh?: () => Promise<void>;
  apply: (state: SettingsAssistantInitialState) => void;
  persistence?: ActivitySetupPersistence;
}) {
  const repository = options.persistence ?? { initialize: () => dataRepository.initialize(), getData: storageRepository.getData.bind(storageRepository), getMeta: storageRepository.getMeta.bind(storageRepository), setMeta: storageRepository.setMeta.bind(storageRepository), compareAndSetBatch: storageRepository.compareAndSetBatch.bind(storageRepository) };
  return {
    loadChoice: async () => { await repository.initialize(); const value = await repository.getMeta(SETTINGS_ASSISTANT_ONBOARDING_KEY); return value === 'keep' || value === 'clear' ? value : null; },
    choose: async (choice: 'keep' | 'clear') => {
      await repository.initialize();
      if (choice === 'keep') { await repository.setMeta(SETTINGS_ASSISTANT_ONBOARDING_KEY, 'keep'); return; }
      await options.refresh?.();
      const snapshot = () => options.snapshot().filter((entry) => entry.key !== REVIEW_KEYS.CHECK_TEMPLATES);
      const before = structuredClone(options.getState()); const dependencies = snapshot();
      const { next } = buildSettingsAssistantSeedCleanup(before, dependencies);
      const storedChecks = localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES);
      if (storedChecks !== null && !same(JSON.parse(storedChecks), before.checkTemplates)) throw new Error('日课示例已变化，请稍后重新选择。');
      const changedChecks = !same(before.checkTemplates, next.checkTemplates);
      const serializedChecks = JSON.stringify(next.checkTemplates);
      const nextStoredChecks = changedChecks ? serializedChecks : storedChecks;
      const restoreChecks = () => {
        if (!changedChecks || localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES) !== nextStoredChecks) return;
        if (storedChecks === null) localStorage.removeItem(REVIEW_KEYS.CHECK_TEMPLATES); else localStorage.setItem(REVIEW_KEYS.CHECK_TEMPLATES, storedChecks);
      };
      const previousChoice = await repository.getMeta(SETTINGS_ASSISTANT_ONBOARDING_KEY);
      const expected: StorageWrite[] = [{ namespace: 'meta', key: SETTINGS_ASSISTANT_ONBOARDING_KEY, value: previousChoice }];
      const writes: StorageWrite[] = [{ namespace: 'meta', key: SETTINGS_ASSISTANT_ONBOARDING_KEY, value: 'clear' }];
      const rollback: StorageWrite[] = [{ namespace: 'meta', key: SETTINGS_ASSISTANT_ONBOARDING_KEY, value: previousChoice }];
      for (const key of keys) {
        if (before[key] === undefined) continue;
        const storageKey = repositoryKey(key);
        const stored = await repository.getData(storageKey);
        if (stored !== null && !same(stored, before[key])) throw new Error('数据正在保存或已变化，请稍后重新选择。');
        expected.push({ namespace: 'data', key: storageKey, value: stored });
        if (!same(before[key], next[key])) { writes.push({ namespace: 'data', key: storageKey, value: next[key] }); rollback.push({ namespace: 'data', key: storageKey, value: stored }); }
      }
      for (const entry of dependencies.filter((item) => item.kind === 'data' && !keys.some((key) => repositoryKey(key) === item.key && before[key] !== undefined))) {
        const stored = await repository.getData(entry.key);
        if (stored !== null && !same(stored, entry.value)) throw new Error('关联数据已变化，未清空示例，请稍后重新选择。');
        expected.push({ namespace: 'data', key: entry.key, value: stored });
      }
      if (!same(before, options.getState()) || !same(dependencies, snapshot()) || localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES) !== storedChecks) throw new Error('数据已变化，未清空示例，请重新选择。');
      // Remove the verified local example first: a completed core decision must never precede its cleanup.
      // Interrupted pre-commit cleanup is safe to retry; failed commits restore only our exact local write.
      if (changedChecks) localStorage.setItem(REVIEW_KEYS.CHECK_TEMPLATES, serializedChecks);
      try {
        if (!await repository.compareAndSetBatch(expected, writes)) throw new Error('数据已变化，未清空示例，请重新选择。');
        if (!same(before, options.getState()) || !same(dependencies, snapshot()) || localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES) !== nextStoredChecks) {
          await repository.compareAndSetBatch(writes, rollback);
          throw new Error('清理期间出现新编辑，已停止调用 AI，请重新打开应用核对数据。');
        }
      } catch (error) { restoreChecks(); throw error; }
      options.apply(next);
      return next;
    }
  };
}

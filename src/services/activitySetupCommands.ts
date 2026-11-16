/**
 * @file activitySetupCommands.ts
 * @updated 2026-11-16: Prepares migration journals and requires explicit manual migration acknowledgement.
 * @updated 2026-11-15: Resolves hidden default names locally for new-user drafts without modifying seed records.
 * @updated 2026-11-15: Rechecks declared deletions and restores removed automatic links on undo.
 * @updated 2026-11-09: Reconstructs missing legacy previews on read without changing stored transaction metadata.
 * @updated 2026-11-09: Tracks undo removals by typed identity while preserving conservative reference checks.
 * @updated 2026-11-09: Rechecks history/filter dependencies at preview, commit and undo boundaries.
 * @input Confirmed plan ids, live state and persistence/UI adapters
 * @output Durable conditional changes, resumable partial results and conflict-aware undo
 * @pos Service (Settings Assistant Business Commands)
 * @updated 2026-11-08: Separates model proposals from explicit user execution and records stable operation state.
 */
import { dataRepository, REPOSITORY_KEYS } from '../repositories/dataRepository';
import { storageRepository, type StorageWrite } from '../repositories/storageRepository';
import type { AutoLinkRule, Category } from '../types';
import type { ActivitySetupExecution, ActivitySetupMigrationAdapter, ActivitySetupPlan, ActivitySetupState } from '../types/activitySetup';
import { buildActivityMigrationTransaction } from './activitySetupMigration';
import { activityMigrationSnapshot, executeActivitySetupMigration } from './activitySetupMigrationCommands';
import { activitySetupRevision, buildActivitySetupPlan, materializeActivitySetupChanges, parseActivitySetupProposal } from './activitySetupProposal';
import { getActivitySetupProfile, type ActivitySetupUsage } from './activitySetupProfile';
import { normalizeNewUserActivityProposal, personalActivitySetupPreview } from './settingsAssistantInitialData';
import { buildActivitySetupPreview } from './activitySetupPreview';
import { activitySetupIdentityGroups, activitySetupIdentityKey, assertActivitySetupHistorySafe, inspectActivitySetupDeletions } from './activitySetupSafety';

const key = (id: string) => `assistant-activity-setup:${id}`;
export const ACTIVITY_SETUP_UPDATED_EVENT = 'lumostime:activity-setup-updated';
const notify = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACTIVITY_SETUP_UPDATED_EVENT)); };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const dataKeys = { categories: REPOSITORY_KEYS.CATEGORIES, scopes: REPOSITORY_KEYS.SCOPES, todoCategories: REPOSITORY_KEYS.TODO_CATEGORIES, todos: REPOSITORY_KEYS.TODOS };
let operationQueue: Promise<unknown> = Promise.resolve();
const serialize = <T,>(operation: () => Promise<T>): Promise<T> => {
  const result = operationQueue.then(operation);
  operationQueue = result.catch(() => undefined);
  return result;
};

export interface ActivitySetupPersistence {
  initialize: () => Promise<void>;
  getData: <T>(key: string) => Promise<T | null>;
  getMeta: <T>(key: string) => Promise<T | null>;
  setMeta: (key: string, value: unknown) => Promise<void>;
  compareAndSetBatch: (expected: StorageWrite[], writes: StorageWrite[]) => Promise<boolean>;
}
export interface ActivitySetupCommandOptions {
  getState: () => ActivitySetupState;
  applyState: (state: ActivitySetupState) => void;
  getDependencies: () => unknown[];
  getUsage?: () => ActivitySetupUsage;
  migration?: ActivitySetupMigrationAdapter;
  persistence?: ActivitySetupPersistence;
  writeRules?: (expected: AutoLinkRule[], next: AutoLinkRule[]) => void;
}

const defaultPersistence: ActivitySetupPersistence = {
  initialize: () => dataRepository.initialize(),
  getData: (name) => storageRepository.getData(name),
  getMeta: (name) => storageRepository.getMeta(name),
  setMeta: (name, value) => storageRepository.setMeta(name, value),
  compareAndSetBatch: (expected, writes) => storageRepository.compareAndSetBatch(expected, writes)
};

export async function loadActivitySetupPlan(id: string, repository: Pick<ActivitySetupPersistence, 'getMeta'> = defaultPersistence): Promise<ActivitySetupPlan> {
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('无效的方案编号。');
  const plan = await repository.getMeta<ActivitySetupPlan>(key(id));
  if (!plan || plan.version !== 1 || plan.id !== id || plan.skillId !== 'activity_system' || !Array.isArray(plan.changes) || !Array.isArray(plan.summary)) {
    throw new Error('找不到本机保存的方案，请重新生成。');
  }
  return plan;
}

const allIds = (state: ActivitySetupState) => new Map(activitySetupIdentityGroups(state).flatMap((group) => (
  group.items.map((item): [string, string] => [activitySetupIdentityKey(group.kind, item.id), item.id])
)));
const containsAny = (value: unknown, ids: Set<string>): boolean => {
  if (typeof value === 'string') return ids.has(value);
  if (Array.isArray(value)) return value.some((entry) => containsAny(entry, ids));
  return !!value && typeof value === 'object' && Object.values(value).some((entry) => containsAny(entry, ids));
};

export function createActivitySetupCommands(options: ActivitySetupCommandOptions) {
  const repository = options.persistence || defaultPersistence;
  const writeRules = options.writeRules || ((expected, next) => {
    const stored = JSON.parse(localStorage.getItem('lumostime_autoLinkRules') || '[]');
    if (!same(stored, expected)) throw new Error('自动关联规则已变化，请重新核对。');
    localStorage.setItem('lumostime_autoLinkRules', JSON.stringify(next));
  });
  const load = (id: string) => loadActivitySetupPlan(id, repository);
  const persistCore = async (plan: ActivitySetupPlan, before: ActivitySetupState, after: ActivitySetupState, undo: boolean, checkSafety: (persistedDependencies?: unknown[]) => void) => {
    await repository.initialize();
    const expected: StorageWrite[] = [{ namespace: 'meta', key: key(plan.id), value: plan }];
    const persistedDependencies: unknown[] = [];
    if (plan.deletions?.length) for (const dependencyKey of [REPOSITORY_KEYS.LOGS, REPOSITORY_KEYS.GOALS, REPOSITORY_KEYS.MAJOR_GOALS,
      REPOSITORY_KEYS.DATA_COLLECTION_ENTRIES, REPOSITORY_KEYS.DAILY_REVIEWS, REPOSITORY_KEYS.WEEKLY_REVIEWS,
      REPOSITORY_KEYS.MONTHLY_REVIEWS, REPOSITORY_KEYS.ACHIEVEMENT_RULES]) {
      const current = await repository.getData(dependencyKey);
      expected.push({ namespace: 'data', key: dependencyKey, value: current });
      persistedDependencies.push(current);
    }
    for (const [collection, storageKey] of Object.entries(dataKeys)) {
      const current = await repository.getData(storageKey);
      if (current !== null && !same(current, before[collection as keyof typeof dataKeys])) {
        throw new Error('应用数据有未保存或外部变更，请稍后重新核对方案。');
      }
      expected.push({ namespace: 'data', key: storageKey, value: current });
    }
    const saved: ActivitySetupPlan = { ...plan, status: undo ? 'undo_core_saved' : 'core_saved' };
    const changedCollections = new Set(plan.changes.map((change) => change.collection));
    const writes: StorageWrite[] = [...changedCollections].map((collection) => ({ namespace: 'data', key: dataKeys[collection], value: after[collection] }));
    writes.push({ namespace: 'meta', key: key(plan.id), value: saved });
    checkSafety(persistedDependencies);
    if (!await repository.compareAndSetBatch(expected, writes)) throw new Error('方案或数据已变化，本次没有覆盖写入，请重新核对。');
    return saved;
  };

  const execute = (id: string, undo = false, migrationConfirmed = false): Promise<ActivitySetupExecution> => serialize(async () => {
    let plan = await load(id);
    const state = structuredClone(options.getState());
    if ((!undo && plan.status === 'applied') || (undo && plan.status === 'undone')) {
      return { plan, state, status: undo ? 'undone' : 'applied', message: undo ? '这份方案已撤销。' : '这份方案已设置，无需重复执行。' };
    }
    if (plan.status === 'cancelled' || (!undo && ['undone', 'undo_core_saved'].includes(plan.status)) || (undo && plan.status === 'pending')) throw new Error('此方案当前不能执行这项操作。');
    if (!undo && plan.status === 'pending' && (Date.now() - plan.createdAt > 30 * 60 * 1000 || await activitySetupRevision(state) !== plan.baseRevision)) {
      throw new Error('方案已过期或应用数据已变化，请重新生成预览后确认。');
    }
    if (plan.migrationTransaction) {
      if (!migrationConfirmed) throw new Error('此方案涉及历史迁移，请在预览中勾选确认迁移后手动应用。');
      await options.migration?.refresh?.();
      const result = await executeActivitySetupMigration({ plan, state, options, repository, undo });
      notify(); return result;
    }
    const addedRules = plan.rulesAfter.filter((rule) => !plan.rulesBefore.some((before) => before.id === rule.id));
    const removedRules = plan.rulesBefore.filter((rule) => !plan.rulesAfter.some((after) => after.id === rule.id));
    const expectedRules = state.autoLinkRules;
    for (const rule of [...addedRules, ...removedRules]) {
      const current = expectedRules.find((entry) => entry.id === rule.id);
      if (current && !same(current, rule)) throw new Error('本方案的自动关联已被修改，不能覆盖或撤销。');
      if (!undo && expectedRules.some((entry) => entry.id !== rule.id && entry.activityId === rule.activityId && entry.scopeId === rule.scopeId)) {
        throw new Error('相同的自动关联已由其他操作创建，请重新核对方案。');
      }
    }
    const removeRules = undo ? addedRules : removedRules;
    const restoreRules = undo ? removedRules : addedRules;
    for (const rule of restoreRules) if (expectedRules.some((entry) => entry.id !== rule.id && entry.activityId === rule.activityId && entry.scopeId === rule.scopeId)) throw new Error('相同自动关联已被其他操作创建，不能覆盖。');
    const targetRules = [...expectedRules.filter((rule) => !removeRules.some((entry) => entry.id === rule.id)),
      ...restoreRules.filter((rule) => !expectedRules.some((entry) => entry.id === rule.id))];
    const ruleOrder = new Map((undo ? plan.rulesBefore : plan.rulesAfter).map((rule, index) => [rule.id, index]));
    targetRules.sort((a, b) => (ruleOrder.get(a.id) ?? Infinity) - (ruleOrder.get(b.id) ?? Infinity));
    const needsCore = undo ? plan.status !== 'undo_core_saved' : plan.status === 'pending';
    if (!needsCore) {
      for (const change of plan.changes) {
        const actual = state[change.collection].find((item) => item.id === change.id) ?? null;
        if (!same(actual, undo ? change.before : change.after)) throw new Error('已保存的方案对象发生变化，请重新核对后再操作。');
      }
      for (const [collection, storageKey] of Object.entries(dataKeys)) {
        const persisted = await repository.getData(storageKey);
        if (persisted !== null && !same(persisted, state[collection as keyof typeof dataKeys])) {
          throw new Error('本机界面与已保存数据不同，请重新打开应用后重试，避免覆盖新编辑。');
        }
      }
    }
    let next = needsCore ? materializeActivitySetupChanges(state, plan, undo) : structuredClone(state);
    next.autoLinkRules = targetRules;
    const checkSafety = (persistedDependencies: unknown[] = []) => {
      if (!same(state, options.getState())) throw new Error('应用数据正在变化，请稍后重新核对方案。');
      const dependencies = [...options.getDependencies(), ...persistedDependencies];
      assertActivitySetupHistorySafe(state, next, dependencies, undo, needsCore ? plan.deletions : undefined, plan.migrations);
      if (!undo && !needsCore && plan.deletions?.length) {
        const original = structuredClone(state);
        for (const change of plan.changes) if (change.collection === 'categories' && change.before) {
          original.categories = original.categories.filter((item) => item.id !== change.id);
          original.categories.push(structuredClone(change.before) as ActivitySetupState['categories'][number]);
        }
        assertActivitySetupHistorySafe(original, next, dependencies, false, plan.deletions);
      }
      if (undo && needsCore) {
        const remaining = allIds(next);
        const removed = new Set([...allIds(state)].filter(([identity]) => !remaining.has(identity)).map(([, id]) => id));
        if (dependencies.some((dependency) => containsAny(dependency, removed)) || containsAny([next.todos, next.categories, targetRules], removed)) {
          throw new Error('本方案创建的对象已被其他记录、目标、计时或配置使用，不能直接撤销。');
        }
      }
    };
    if (needsCore) {
      checkSafety();
      plan = await persistCore(plan, state, next, undo, checkSafety);
    } else checkSafety();
    try {
      if (!same(state, options.getState())) throw new Error('界面数据已变化，请重新打开应用核对已保存的方案。');
      // Updating React only after durable core commit also keeps normal timer/todo side effects in the shared path.
      options.applyState({ ...next, autoLinkRules: expectedRules });
      if (!same(expectedRules, targetRules)) writeRules(expectedRules, targetRules);
      next = { ...next, autoLinkRules: targetRules };
      options.applyState(next);
      const completed: ActivitySetupPlan = { ...plan, status: undo ? 'undone' : 'applied' };
      if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: completed }])) {
        throw new Error('操作结果记录尚未确认');
      }
      plan = completed;
      notify();
      return { plan, state: next, status: undo ? 'undone' : 'applied', message: undo ? '已撤销这份方案。' : '已设置活动、领域、待办及关联体系。' };
    } catch {
      notify();
      return { plan, state: next, status: 'partial', message: undo ? '核心对象已撤回，关联或结果记录尚未完成，请重试撤销。' : '核心对象已保存，关联或结果记录尚未完成，请重试完成设置。' };
    }
  });

  return {
    inspectDeletions: () => inspectActivitySetupDeletions(options.getState(), options.getDependencies()),
    load: async (id: string) => {
      const plan = await load(id);
      return plan.preview ? plan : { ...plan, preview: buildActivitySetupPreview(options.getState(), plan) };
    },
    prepare: async (raw: unknown) => {
      const state = structuredClone(options.getState());
      const isNewUser = !!options.getUsage && getActivitySetupProfile(state.categories, options.getUsage()).isNewUser;
      const plan = await buildActivitySetupPlan(state, isNewUser ? normalizeNewUserActivityProposal(state, parseActivitySetupProposal(raw)) : raw);
      if (isNewUser) plan.preview = personalActivitySetupPreview(plan, state);
      const next = materializeActivitySetupChanges(state, plan);
      const existingTagChange = plan.changes.some((change) => {
        if (change.collection !== 'categories' || !change.before) return false;
        const old = change.before as Category; const target = change.after as Category | null;
        return !target || old.name !== target.name || old.activities.some((activity) => !target.activities.some((item) => item.id === activity.id && item.name === activity.name));
      });
      if (options.migration && existingTagChange) {
        await options.migration.refresh?.();
        const prepared = buildActivityMigrationTransaction(plan, state, next, activityMigrationSnapshot(state, options));
        if (prepared.requiresConfirmation) {
          plan.migrationTransaction = prepared.transaction; plan.migrationReview = prepared.review;
        }
      }
      if (!plan.migrationTransaction) {
        if (plan.migrations?.some((item) => item.sourceCategoryId !== item.targetCategoryId || item.sourceActivityId !== item.targetActivityId)) throw new Error('请在已加载迁移数据的主应用中准备标签移动或合并。');
        assertActivitySetupHistorySafe(state, next, options.getDependencies(), false, plan.deletions, plan.migrations);
      }
      await repository.setMeta(key(plan.id), plan);
      return plan;
    },
    confirm: (id: string, approval?: { migrationConfirmed: boolean }) => execute(id, false, approval?.migrationConfirmed),
    undo: (id: string, approval?: { migrationConfirmed: boolean }) => execute(id, true, approval?.migrationConfirmed),
    cancel: (id: string) => serialize(async () => {
      const plan = await load(id);
      if (plan.status !== 'pending') throw new Error('此方案已经开始执行，不能再取消。');
      const cancelled: ActivitySetupPlan = { ...plan, status: 'cancelled' };
      if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: cancelled }])) throw new Error('方案状态已变化，请重新查看。');
      notify();
      return cancelled;
    })
  };
}

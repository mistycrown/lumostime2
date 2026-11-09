/**
 * @file activitySetupCommands.ts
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
import type { AutoLinkRule } from '../types';
import type { ActivitySetupExecution, ActivitySetupPlan, ActivitySetupState } from '../types/activitySetup';
import { activitySetupRevision, buildActivitySetupPlan, materializeActivitySetupChanges } from './activitySetupProposal';
import { buildActivitySetupPreview } from './activitySetupPreview';
import { activitySetupIdentityGroups, activitySetupIdentityKey, assertActivitySetupHistorySafe } from './activitySetupSafety';

const key = (id: string) => `assistant-activity-setup:${id}`;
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
  const persistCore = async (plan: ActivitySetupPlan, before: ActivitySetupState, after: ActivitySetupState, undo: boolean, checkSafety: () => void) => {
    await repository.initialize();
    const expected: StorageWrite[] = [{ namespace: 'meta', key: key(plan.id), value: plan }];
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
    checkSafety();
    if (!await repository.compareAndSetBatch(expected, writes)) throw new Error('方案或数据已变化，本次没有覆盖写入，请重新核对。');
    return saved;
  };

  const execute = (id: string, undo = false): Promise<ActivitySetupExecution> => serialize(async () => {
    let plan = await load(id);
    const state = structuredClone(options.getState());
    if ((!undo && plan.status === 'applied') || (undo && plan.status === 'undone')) {
      return { plan, state, status: undo ? 'undone' : 'applied', message: undo ? '这份方案已撤销。' : '这份方案已设置，无需重复执行。' };
    }
    if (plan.status === 'cancelled' || (!undo && ['undone', 'undo_core_saved'].includes(plan.status)) || (undo && plan.status === 'pending')) throw new Error('此方案当前不能执行这项操作。');
    if (!undo && plan.status === 'pending' && (Date.now() - plan.createdAt > 30 * 60 * 1000 || await activitySetupRevision(state) !== plan.baseRevision)) {
      throw new Error('方案已过期或应用数据已变化，请重新生成预览后确认。');
    }
    const addedRules = plan.rulesAfter.filter((rule) => !plan.rulesBefore.some((before) => before.id === rule.id));
    const expectedRules = state.autoLinkRules;
    for (const rule of addedRules) {
      const current = expectedRules.find((entry) => entry.id === rule.id);
      if (current && !same(current, rule)) throw new Error('本方案的自动关联已被修改，不能覆盖或撤销。');
      if (!undo && expectedRules.some((entry) => entry.id !== rule.id && entry.activityId === rule.activityId && entry.scopeId === rule.scopeId)) {
        throw new Error('相同的自动关联已由其他操作创建，请重新核对方案。');
      }
    }
    const targetRules = undo ? expectedRules.filter((rule) => !addedRules.some((entry) => entry.id === rule.id))
      : [...expectedRules, ...addedRules.filter((rule) => !expectedRules.some((entry) => entry.id === rule.id))];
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
    let next = needsCore ? materializeActivitySetupChanges(state, plan, undo) : state;
    next.autoLinkRules = expectedRules;
    const checkSafety = () => {
      if (!same(state, options.getState())) throw new Error('应用数据正在变化，请稍后重新核对方案。');
      const dependencies = options.getDependencies();
      assertActivitySetupHistorySafe(state, next, dependencies, undo);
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
    }
    try {
      if (!same(state, options.getState())) throw new Error('界面数据已变化，请重新打开应用核对已保存的方案。');
      // Updating React only after durable core commit also keeps normal timer/todo side effects in the shared path.
      options.applyState(next);
      if (!same(expectedRules, targetRules)) writeRules(expectedRules, targetRules);
      next = { ...next, autoLinkRules: targetRules };
      options.applyState(next);
      const completed: ActivitySetupPlan = { ...plan, status: undo ? 'undone' : 'applied' };
      if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: completed }])) {
        throw new Error('操作结果记录尚未确认');
      }
      plan = completed;
      return { plan, state: next, status: undo ? 'undone' : 'applied', message: undo ? '已撤销这份方案。' : '已设置活动、领域、待办及关联体系。' };
    } catch {
      return { plan, state: next, status: 'partial', message: undo ? '核心对象已撤回，关联或结果记录尚未完成，请重试撤销。' : '核心对象已保存，关联或结果记录尚未完成，请重试完成设置。' };
    }
  });

  return {
    load: async (id: string) => {
      const plan = await load(id);
      return plan.preview ? plan : { ...plan, preview: buildActivitySetupPreview(options.getState(), plan) };
    },
    prepare: async (raw: unknown) => {
      const state = structuredClone(options.getState());
      const plan = await buildActivitySetupPlan(state, raw);
      assertActivitySetupHistorySafe(state, materializeActivitySetupChanges(state, plan), options.getDependencies());
      await repository.setMeta(key(plan.id), plan);
      return plan;
    },
    confirm: (id: string) => execute(id),
    undo: (id: string) => execute(id, true),
    cancel: (id: string) => serialize(async () => {
      const plan = await load(id);
      if (plan.status !== 'pending') throw new Error('此方案已经开始执行，不能再取消。');
      const cancelled: ActivitySetupPlan = { ...plan, status: 'cancelled' };
      if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: cancelled }])) throw new Error('方案状态已变化，请重新查看。');
      return cancelled;
    })
  };
}

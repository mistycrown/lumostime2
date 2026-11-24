/**
 * @file goalSetupCommands.ts
 * @updated 2026-11-10: Saves goal definitions and operation state atomically with conditional undo.
 * @input Goal-plan identifiers and the user's explicit confirmation/cancel/undo action
 * @output Persisted goal arrays, read-only plan cards and conflict-safe operation results
 * @pos Service (Settings Assistant Business Commands)
 */
import type { GoalSetupCatalogs } from './goalSetupPreview';
import type { GoalSetupExecution, GoalSetupPlan, GoalSetupState } from '../types/goalSetup';
import { dataRepository, REPOSITORY_KEYS } from '../repositories/dataRepository';
import { storageRepository, type StorageWrite } from '../repositories/storageRepository';
import { buildGoalSetupPlan, goalCatalogRevision } from './goalSetupPreview';

const key = (id: string) => `assistant-goal-setup:${id}`;
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
let queue: Promise<unknown> = Promise.resolve();
const serialize = <T,>(run: () => Promise<T>): Promise<T> => { const result = queue.then(run); queue = result.catch(() => undefined); return result; };

export interface GoalSetupPersistence {
  initialize: () => Promise<void>;
  getData: <T>(key: string) => Promise<T | null>;
  getMeta: <T>(key: string) => Promise<T | null>;
  setMeta: (key: string, value: unknown) => Promise<void>;
  compareAndSetBatch: (expected: StorageWrite[], writes: StorageWrite[]) => Promise<boolean>;
}
export interface GoalSetupCommandOptions {
  getState: () => GoalSetupState;
  getCatalogs: () => GoalSetupCatalogs;
  ready: () => boolean;
  applyState: (state: GoalSetupState) => void;
  notify?: () => void;
  persistence?: GoalSetupPersistence;
  now?: () => number;
}
const persistence: GoalSetupPersistence = {
  initialize: () => dataRepository.initialize(),
  getData: (id) => storageRepository.getData(id),
  getMeta: (id) => storageRepository.getMeta(id),
  setMeta: (id, value) => storageRepository.setMeta(id, value),
  compareAndSetBatch: (expected, writes) => storageRepository.compareAndSetBatch(expected, writes)
};

export function createGoalSetupCommands(options: GoalSetupCommandOptions) {
  const repo = options.persistence || persistence;
  const load = async (id: string): Promise<GoalSetupPlan> => {
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('无效的目标方案编号。');
    const plan = await repo.getMeta<GoalSetupPlan>(key(id));
    if (!plan || plan.id !== id || plan.version !== 1 || plan.skillId !== 'goal_breakdown' || !['pending', 'applied', 'cancelled', 'undone'].includes(plan.status)
      || !Array.isArray(plan.baseState?.goals) || !Array.isArray(plan.nextState?.goals) || !Array.isArray(plan.preview?.majorGoals)) throw new Error('找不到有效的本机目标方案，请重新生成。');
    return plan;
  };
  const notify = options.notify || (() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('goalSetupUpdated'));
      window.dispatchEvent(new Event('majorGoalsUpdated'));
    }
  });
  return {
    load,
    prepare: async (raw: unknown) => {
      if (!options.ready()) throw new Error('应用数据尚未加载完成，请稍后再试。');
      await repo.initialize();
      const plan = await buildGoalSetupPlan(structuredClone(options.getState()), raw, options.getCatalogs());
      plan.createdAt = (options.now || Date.now)();
      await repo.setMeta(key(plan.id), plan);
      return plan;
    },
    cancel: (id: string) => serialize(async () => {
      const plan = await load(id);
      if (plan.status !== 'pending') throw new Error('目标方案已开始执行或结束，不能取消。');
      const next = { ...plan, status: 'cancelled' as const };
      if (!await repo.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: next }])) throw new Error('目标方案状态已变化，请重新核对。');
      return next;
    }),
    confirm: (id: string): Promise<GoalSetupExecution> => serialize(async () => {
      const plan = await load(id);
      if (plan.status === 'applied') return { plan, status: 'applied', message: '此目标方案已保存。' };
      if (plan.status !== 'pending') throw new Error('当前目标方案不能确认。');
      if (plan.baseState.goalsV2 !== undefined && (!same(plan.baseState.goals, plan.nextState.goals) || !same(plan.baseState.majorGoals, plan.nextState.majorGoals))) {
        throw new Error('目标已迁移，旧结构方案不能保存，请重新生成目标容器方案。');
      }
      if (!options.ready()) throw new Error('目标数据尚未加载完成，未保存。');
      if (goalCatalogRevision(options.getCatalogs()) !== plan.catalogRevision) throw new Error('领域或筛选目录已变化，请重新生成方案。');
      const live = structuredClone(options.getState());
      if (!same(live, plan.baseState)) throw new Error('目标或目标系列已变化，请重新读取后生成方案。');
      const storedGoals = await repo.getData<GoalSetupState['goals']>(REPOSITORY_KEYS.GOALS);
      const storedMajorGoals = await repo.getData<GoalSetupState['majorGoals']>(REPOSITORY_KEYS.MAJOR_GOALS);
      const storedGoalsV2 = await repo.getData<GoalSetupState['goalsV2']>(REPOSITORY_KEYS.GOALS_V2);
      if (storedGoals !== null && !same(storedGoals, plan.baseState.goals)) throw new Error('已保存的目标数据与方案不一致，未覆盖。');
      if (storedMajorGoals !== null && !same(storedMajorGoals, plan.baseState.majorGoals)) throw new Error('已保存的目标系列与方案不一致，未覆盖。');
      if (storedGoalsV2 !== null && !same(storedGoalsV2, plan.baseState.goalsV2 ?? [])) throw new Error('已保存的新版目标与方案不一致，未覆盖。');
      const after = { ...plan, status: 'applied' as const };
      const expected: StorageWrite[] = [
        { namespace: 'meta', key: key(id), value: plan },
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS, value: storedGoals },
        { namespace: 'data', key: REPOSITORY_KEYS.MAJOR_GOALS, value: storedMajorGoals },
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: storedGoalsV2 }
      ];
      const writes: StorageWrite[] = [
        ...(plan.baseState.goalsV2 === undefined ? [
          { namespace: 'data' as const, key: REPOSITORY_KEYS.GOALS, value: plan.nextState.goals },
          { namespace: 'data' as const, key: REPOSITORY_KEYS.MAJOR_GOALS, value: plan.nextState.majorGoals }
        ] : []),
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: plan.nextState.goalsV2 ?? storedGoalsV2 },
        { namespace: 'meta', key: key(id), value: after }
      ];
      if (!options.ready() || !same(options.getState(), plan.baseState) || goalCatalogRevision(options.getCatalogs()) !== plan.catalogRevision) throw new Error('目标或筛选目录在确认期间发生变化，未保存。');
      if (!await repo.compareAndSetBatch(expected, writes)) throw new Error('目标方案或数据已变化，本次没有保存，请重新核对。');
      if (!same(options.getState(), plan.baseState)) return { plan: after, status: 'applied', message: '目标方案已保存；检测到同时发生的编辑，请重新打开目标页核对最新状态。' };
      try { options.applyState(structuredClone(plan.nextState)); notify(); }
      catch (error) { console.error('[goalSetup] Save succeeded but state refresh failed', error); return { plan: after, status: 'applied', message: '目标已保存，但当前界面刷新失败，请重新打开应用核对。' }; }
      return { plan: after, status: 'applied', message: '目标系列与阶段目标已保存。' };
    }),
    undo: (id: string): Promise<GoalSetupExecution> => serialize(async () => {
      const plan = await load(id);
      if (plan.status === 'undone') return { plan, status: 'undone', message: '此目标方案已撤销。' };
      if (plan.status !== 'applied') throw new Error('只有已保存的目标方案可以撤销。');
      const live = structuredClone(options.getState());
      if (!same(live, plan.nextState)) throw new Error('目标已有后续编辑，未撤销以保留最新数据。');
      const storedGoals = await repo.getData<GoalSetupState['goals']>(REPOSITORY_KEYS.GOALS);
      const storedMajorGoals = await repo.getData<GoalSetupState['majorGoals']>(REPOSITORY_KEYS.MAJOR_GOALS);
      const storedGoalsV2 = await repo.getData<GoalSetupState['goalsV2']>(REPOSITORY_KEYS.GOALS_V2);
      const after = { ...plan, status: 'undone' as const };
      const expected: StorageWrite[] = [
        { namespace: 'meta', key: key(id), value: plan },
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS, value: plan.nextState.goals },
        { namespace: 'data', key: REPOSITORY_KEYS.MAJOR_GOALS, value: plan.nextState.majorGoals },
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: plan.nextState.goalsV2 ?? storedGoalsV2 }
      ];
      if (!same(storedGoals, plan.nextState.goals) || !same(storedMajorGoals, plan.nextState.majorGoals)) throw new Error('已保存的目标数据与方案不一致，未撤销。');
      if (!same(storedGoalsV2 ?? [], plan.nextState.goalsV2 ?? [])) throw new Error('已保存的新版目标与方案不一致，未撤销。');
      const writes: StorageWrite[] = [
        ...(plan.baseState.goalsV2 === undefined ? [
          { namespace: 'data' as const, key: REPOSITORY_KEYS.GOALS, value: plan.baseState.goals },
          { namespace: 'data' as const, key: REPOSITORY_KEYS.MAJOR_GOALS, value: plan.baseState.majorGoals }
        ] : []),
        { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: plan.baseState.goalsV2 ?? null },
        { namespace: 'meta', key: key(id), value: after }
      ];
      if (!options.ready() || !same(options.getState(), plan.nextState)) throw new Error('目标在撤销期间发生变化，未覆盖后续编辑。');
      if (!await repo.compareAndSetBatch(expected, writes)) throw new Error('目标方案或数据已变化，本次没有撤销，请重新核对。');
      if (!same(options.getState(), plan.nextState)) return { plan: after, status: 'undone', message: '目标方案已撤销；检测到同时发生的编辑，请重新打开目标页核对最新状态。' };
      try { options.applyState(structuredClone(plan.baseState)); notify(); }
      catch (error) { console.error('[goalSetup] Undo succeeded but state refresh failed', error); return { plan: after, status: 'undone', message: '目标方案已撤销，但当前界面刷新失败，请重新打开应用核对。' }; }
      return { plan: after, status: 'undone', message: '已撤销此目标方案。' };
    })
  };
}

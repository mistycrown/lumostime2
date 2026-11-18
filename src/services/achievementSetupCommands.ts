/**
 * @file achievementSetupCommands.ts
 * @updated 2026-11-18: Rechecks the attribute targets of pending rule proposals before confirming.
 * @input Confirmed achievement rule plans, live rules and current catalogs
 * @output Conditional rule saves and undo with existing snapshot recalculation
 * @pos Service (Settings Assistant)
 */
import type { AchievementRule } from '../types';
import type { AchievementSetupCatalogs, AchievementSetupPlan } from '../types/achievementSetup';
import type { GoalSetupPersistence } from './goalSetupCommands';
import { achievementAttributeCatalogRevision, achievementCatalogRevision, buildAchievementSetupPlan } from './achievementSetupProposal';
import { dataRepository, REPOSITORY_KEYS } from '../repositories/dataRepository';
import { storageRepository, type StorageWrite } from '../repositories/storageRepository';

const key = (id: string) => `assistant-achievement-setup:${id}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
let queue: Promise<unknown> = Promise.resolve();
const serialize = <T,>(fn: () => Promise<T>): Promise<T> => { const result = queue.then(fn); queue = result.catch(() => undefined); return result; };
const persistence: GoalSetupPersistence = {
  initialize: () => dataRepository.initialize(), getData: (name) => storageRepository.getData(name), getMeta: (name) => storageRepository.getMeta(name),
  setMeta: (name, value) => storageRepository.setMeta(name, value), compareAndSetBatch: (expected, writes) => storageRepository.compareAndSetBatch(expected, writes)
};
export interface AchievementSetupCommandOptions {
  getRules: () => AchievementRule[];
  getCatalogs: () => AchievementSetupCatalogs;
  ready: () => boolean;
  applyRules: (rules: AchievementRule[]) => void;
  persistence?: GoalSetupPersistence;
}
export function createAchievementSetupCommands(options: AchievementSetupCommandOptions) {
  const repo = options.persistence || persistence;
  const matchesCatalog = (plan: AchievementSetupPlan) => {
    const catalogs = options.getCatalogs();
    return achievementCatalogRevision(catalogs) === plan.catalogRevision
      && (plan.attributeCatalogRevision === undefined || achievementAttributeCatalogRevision(catalogs) === plan.attributeCatalogRevision);
  };
  const load = async (id: string): Promise<AchievementSetupPlan> => {
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('无效的成就方案编号。');
    const plan = await repo.getMeta<AchievementSetupPlan>(key(id));
    if (!plan || plan.id !== id || plan.version !== 1 || plan.skillId !== 'achievement_rules' || !Array.isArray(plan.before) || !Array.isArray(plan.after) || !Array.isArray(plan.preview) || !['pending', 'applied', 'undone', 'cancelled'].includes(plan.status)) throw new Error('找不到本机保存的成就规则方案。');
    return plan;
  };
  const execute = (id: string, undo: boolean) => serialize(async () => {
    const plan = await load(id); const status = undo ? 'undone' : 'applied';
    if (plan.status === status) return { plan, status, message: undo ? '此方案已撤销。' : '此方案已保存。' };
    if (plan.status !== (undo ? 'applied' : 'pending') || !options.ready()) throw new Error('当前不能执行该操作或成就数据尚未加载。');
    const before = undo ? plan.after : plan.before; const after = undo ? plan.before : plan.after;
    if (!same(options.getRules(), before)) throw new Error('成就规则已有变动，请重新核对。');
    if (!undo && !matchesCatalog(plan)) throw new Error('规则目标目录已变化，请重新生成方案。');
    const stored = await repo.getData<AchievementRule[]>(REPOSITORY_KEYS.ACHIEVEMENT_RULES);
    if (stored !== null && !same(stored, before)) throw new Error('已保存的成就规则已有变动，未覆盖。');
    const updated = { ...plan, status } as AchievementSetupPlan;
    const expected: StorageWrite[] = [{ namespace: 'meta', key: key(id), value: plan }, { namespace: 'data', key: REPOSITORY_KEYS.ACHIEVEMENT_RULES, value: stored }];
    const writes: StorageWrite[] = [{ namespace: 'meta', key: key(id), value: updated }, { namespace: 'data', key: REPOSITORY_KEYS.ACHIEVEMENT_RULES, value: after }];
    if (!options.ready() || !same(options.getRules(), before) || (!undo && !matchesCatalog(plan))) throw new Error('规则在操作期间发生变化，未覆盖。');
    if (!await repo.compareAndSetBatch(expected, writes)) throw new Error('成就规则或方案已变化，未覆盖。');
    if (!same(options.getRules(), before)) return { plan: updated, status, message: '规则方案已处理；检测到同时发生的编辑，请重新打开成就页核对最新规则。' };
    try { options.applyRules(structuredClone(after)); }
    catch (error) {
      console.error('[achievementSetup] Rule persistence succeeded but state refresh failed', error);
      return { plan: updated, status, message: '规则已保存，但当前界面刷新失败。请重新打开应用以刷新并重新计算快照。' };
    }
    return { plan: updated, status, message: undo ? '已撤销规则方案，当前瓶内快照将重新计算。' : '成就规则已保存，当前瓶内快照将重新计算。' };
  });
  return {
    load,
    prepare: async (raw: unknown) => {
      if (!options.ready()) throw new Error('成就数据尚未加载完成。');
      await repo.initialize();
      const plan = buildAchievementSetupPlan(structuredClone(options.getRules()), raw, options.getCatalogs());
      await repo.setMeta(key(plan.id), plan); return plan;
    },
    confirm: (id: string) => execute(id, false), undo: (id: string) => execute(id, true),
    cancel: (id: string) => serialize(async () => {
      const plan = await load(id); if (plan.status !== 'pending') throw new Error('该方案已处理，不能取消。');
      const next = { ...plan, status: 'cancelled' as const };
      if (!await repo.compareAndSetBatch([{ namespace: 'meta', key: key(id), value: plan }], [{ namespace: 'meta', key: key(id), value: next }])) throw new Error('方案状态已变化。');
      return next;
    })
  };
}

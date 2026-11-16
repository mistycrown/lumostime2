/**
 * @file activitySetupMigrationCommands.ts
 * @input Manually acknowledged migration plans, live snapshots and conditional persistence
 * @output Atomic core migration with resumable local/native mirrors and guarded undo
 * @pos Service (Settings Assistant Migration Commands)
 * @updated 2026-11-15: Keeps transaction snapshots local and never overwrites later edits.
 */
import type { ActivitySetupCommandOptions, ActivitySetupPersistence } from './activitySetupCommands';
import type { ActivitySetupExecution, ActivitySetupMigrationEntry, ActivitySetupPlan, ActivitySetupState } from '../types/activitySetup';
import { materializeActivitySetupChanges } from './activitySetupProposal';
import type { StorageWrite } from '../repositories/storageRepository';

const same = (a: unknown, b: unknown) => JSON.stringify(a, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([x], [y]) => x.localeCompare(y))) : item)
  === JSON.stringify(b, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([x], [y]) => x.localeCompare(y))) : item);
const storedSame = (a: string | null | undefined, b: string | null | undefined) => {
  if (a === b) return true;
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  try { return same(JSON.parse(a), JSON.parse(b)); } catch { return false; }
};
const identity = (entry: ActivitySetupMigrationEntry) => `${entry.kind}:${entry.key}`;
const storedMatches = (raw: string | null, entry: ActivitySetupMigrationEntry) => {
  if (storedSame(raw, entry.stored)) return true;
  if (raw === null) return false;
  if (entry.key.endsWith('FilterExpression')) return raw === entry.value;
  try { return same(JSON.parse(raw), entry.value); } catch { return false; }
};
export function activityMigrationSnapshot(state: ActivitySetupState, options: ActivitySetupCommandOptions): ActivitySetupMigrationEntry[] {
  const core: ActivitySetupMigrationEntry[] = (['categories', 'scopes', 'todoCategories', 'todos'] as const).map((key) => ({ kind: 'data', key, label: key === 'todos' ? '待办' : '标签体系', value: state[key] }));
  return [...core, ...(options.migration?.snapshot() ?? [])];
}

export async function executeActivitySetupMigration({ plan: originalPlan, state, options, repository, undo }: {
  plan: ActivitySetupPlan; state: ActivitySetupState; options: ActivitySetupCommandOptions; repository: ActivitySetupPersistence; undo: boolean;
}): Promise<ActivitySetupExecution> {
  if (!options.migration || !originalPlan.migrationTransaction) throw new Error('迁移数据尚未加载，请在主应用重新生成方案。');
  let plan = originalPlan;
  const transaction = plan.migrationTransaction!;
  const source = undo ? transaction.after : transaction.before;
  const target = undo ? transaction.before : transaction.after;
  const partial = undo ? plan.status === 'undo_core_saved' : plan.status === 'core_saved';
  const check = (allowTarget = false) => {
    const recovering = partial || allowTarget;
    const live = activityMigrationSnapshot(options.getState(), options);
    if (live.length !== source.length) throw new Error('迁移配置范围已变化，请重新核对。');
    for (const entry of source) {
      const current = live.find((item) => identity(item) === identity(entry));
      const next = target.find((item) => identity(item) === identity(entry))!;
      const mixedNativeRules = recovering && entry.kind === 'runtime' && entry.key === 'appRules' && current?.value && typeof current.value === 'object'
        && !Array.isArray(current.value) && entry.value && typeof entry.value === 'object' && next.value && typeof next.value === 'object'
        && Object.keys(current.value).length === Object.keys(entry.value).length
        && Object.entries(current.value).every(([key, value]) => value === (entry.value as Record<string, unknown>)[key] || value === (next.value as Record<string, unknown>)[key]);
      if (!current || (!same(current.value, entry.value) && !(recovering && same(current.value, next.value)) && !mixedNativeRules)
        || (entry.kind === 'local' && !storedMatches(current.stored ?? null, entry) && !(recovering && storedMatches(current.stored ?? null, next)))) {
        throw new Error(`「${entry.label}」在方案后已有变动，请重新生成迁移方案，避免覆盖后续编辑。`);
      }
    }
  };
  check(); await repository.initialize();
  const metaKey = `assistant-activity-setup:${plan.id}`;
  if (!partial) {
    const expected: StorageWrite[] = [{ namespace: 'meta', key: metaKey, value: plan }];
    const writes: StorageWrite[] = [];
    for (const entry of source.filter((item) => item.kind === 'data')) {
      const stored = await repository.getData(entry.key);
      if (stored !== null && !same(stored, entry.value)) throw new Error(`已保存的「${entry.label}」与方案不同，未迁移。`);
      expected.push({ namespace: 'data', key: entry.key, value: stored });
      const next = target.find((item) => identity(item) === identity(entry))!;
      if (!same(entry.value, next.value)) writes.push({ namespace: 'data', key: entry.key, value: next.value });
    }
    const saved = { ...plan, status: undo ? 'undo_core_saved' as const : 'core_saved' as const };
    writes.push({ namespace: 'meta', key: metaKey, value: saved });
    check();
    if (!await repository.compareAndSetBatch(expected, writes)) throw new Error('迁移期间数据发生变化，没有覆盖写入，请重新核对。');
    plan = saved;
    try { check(true); }
    catch (error) {
      // If React received a later edit while IndexedDB committed, restore only our exact writes.
      // A competing committed write prevents rollback rather than being overwritten.
      const rollbackExpected: StorageWrite[] = [{ namespace: 'meta', key: metaKey, value: plan }];
      const rollback: StorageWrite[] = [{ namespace: 'meta', key: metaKey, value: originalPlan }];
      for (const entry of target.filter((item) => item.kind === 'data')) {
        const old = source.find((item) => identity(item) === identity(entry))!;
        if (!same(entry.value, old.value)) {
          rollbackExpected.push({ namespace: 'data', key: entry.key, value: entry.value });
          rollback.push({ namespace: 'data', key: entry.key, value: old.value });
        }
      }
      if (await repository.compareAndSetBatch(rollbackExpected, rollback)) throw error;
      return { plan, state: options.getState(), status: 'partial', message: '迁移期间检测到新编辑，未覆盖界面或新记录，请重新打开应用核对迁移结果。' };
    }
  } else {
    for (const entry of target.filter((item) => item.kind === 'data')) {
      const stored = await repository.getData(entry.key);
      if (stored !== null && !same(stored, entry.value)) throw new Error('迁移后的记录已有后续编辑，不能覆盖或重试，请先核对数据。');
    }
  }
  try {
    // The journal already records the target before any independent storage/native mirror changes.
    for (const entry of target.filter((item) => item.kind === 'local')) {
      const old = source.find((item) => identity(item) === identity(entry))!;
      if (same(old.value, entry.value) && storedSame(old.stored, entry.stored)) continue;
      const current = localStorage.getItem(entry.key);
      if (!storedMatches(current, old) && !storedMatches(current, entry)) throw new Error('本机配置在迁移时发生变化');
      if (entry.stored === null || entry.stored === undefined) localStorage.removeItem(entry.key);
      else localStorage.setItem(entry.key, entry.stored);
    }
    const next = partial ? structuredClone(state) : materializeActivitySetupChanges(state, plan, undo);
    for (const key of ['categories', 'scopes', 'todoCategories', 'todos'] as const) {
      const entry = target.find((item) => item.kind === 'data' && item.key === key);
      if (entry) Object.assign(next, { [key]: structuredClone(entry.value) });
    }
    const rules = target.find((item) => item.key === 'lumostime_autoLinkRules');
    if (rules) next.autoLinkRules = structuredClone(rules.value) as ActivitySetupState['autoLinkRules'];
    const changed = target.filter((entry) => !same(entry.value, source.find((item) => identity(item) === identity(entry))?.value));
    options.applyState(next); options.migration.apply(changed);
    const nativeMigrations = undo ? plan.migrations?.map((item) => ({ ...item, sourceActivityId: item.targetActivityId, targetActivityId: item.sourceActivityId,
      sourceCategoryId: item.targetCategoryId, targetCategoryId: item.sourceCategoryId, sourceName: item.targetName, targetName: item.sourceName })) : plan.migrations;
    await options.migration.syncNative(target, changed, nativeMigrations);
    const completed: ActivitySetupPlan = { ...plan, status: undo ? 'undone' : 'applied' };
    if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: metaKey, value: plan }], [{ namespace: 'meta', key: metaKey, value: completed }])) throw new Error('迁移结果尚未记录');
    return { plan: completed, state: next, status: undo ? 'undone' : 'applied', message: undo ? '已撤销迁移，历史引用和标签体系已恢复。' : '已迁移历史引用并应用标签体系。' };
  } catch {
    return { plan, state: options.getState(), status: 'partial', message: undo ? '历史数据已恢复，界面或原生配置尚未同步，请重试完成撤销。' : '历史数据已迁移，本机或原生配置尚未同步，请重试完成设置。' };
  }
}

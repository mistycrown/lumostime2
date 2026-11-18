/**
 * @file sceneSetupCommands.ts
 * @updated 2026-11-18: Rechecks linked daily checks, review questions and principles before saving.
 * @input Explicit scene-plan confirmation, current storage and activity structure
 * @output Version-checked saves, durable recovery intents and selective conflict-aware undo
 * @pos Service (Settings Assistant Business Commands)
 * @updated 2026-11-09: Keeps scene settings in their existing authoritative store and records recoverable operations.
 */
import type { SceneGroupState } from '../types';
import type { ActivitySetupState } from '../types/activitySetup';
import type { SceneCardTarget, SceneSetupExecution, SceneSetupPlan } from '../types/sceneSetup';
import { storageRepository } from '../repositories/storageRepository';
import { loadSceneGroupStateFromStorage, saveSceneGroupStateToStorage, SCENE_GROUP_STATE_KEY, SCENE_TIME_SLOTS_LEGACY_KEY } from '../utils/sceneGroupStorage';
import { updateLocalDataTimestamp } from '../utils/localDataTimestamp';
import { activitySetupRevision } from './activitySetupProposal';
import { buildSceneSetupPlan, sceneSetupSame, validateSceneSetupChanges } from './sceneSetupProposal';

const key = (id: string) => `assistant-scene-setup:${id}`;
let queue: Promise<unknown> = Promise.resolve();
const serialize = <T,>(run: () => Promise<T>) => { const result = queue.then(run); queue = result.catch(() => undefined); return result; };

export function readSceneSetupState(storage: Pick<Storage, 'getItem'> = localStorage): SceneGroupState {
  const raw = storage.getItem(SCENE_GROUP_STATE_KEY);
  if (raw !== null) {
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.version !== undefined && parsed.version !== 1) || !Array.isArray(parsed.groups) || !parsed.groups.length || parsed.groups.some((g: any) => !g || typeof g.id !== 'string' || typeof g.name !== 'string' || !Array.isArray(g.timeSlots)
      || g.timeSlots.some((s: any) => !s || typeof s.id !== 'string' || typeof s.startTime !== 'string' || typeof s.endTime !== 'string' || !Array.isArray(s.cards)))) throw new Error('场景配置损坏，请先在场景设置中核对，未覆盖原始数据。');
    if (new Set(parsed.groups.map((g: any) => g.id)).size !== parsed.groups.length) throw new Error('场景分组 ID 重复，请先在设置中核对。');
  } else {
    const legacy = storage.getItem(SCENE_TIME_SLOTS_LEGACY_KEY);
    if (legacy !== null && !Array.isArray(JSON.parse(legacy))) throw new Error('旧版场景配置无法读取，未覆盖原始数据。');
  }
  return loadSceneGroupStateFromStorage(storage);
}
export function publishSceneSetupChange(): void {
  updateLocalDataTimestamp();
  window.dispatchEvent(new Event('sceneGroupsUpdated'));
  window.dispatchEvent(new Event('sceneTimeSlotsUpdated'));
}
export interface SceneSetupCommandOptions {
  getStructure: () => ActivitySetupState;
  getCardTargets?: () => SceneCardTarget[];
  readScenes?: () => SceneGroupState;
  saveScenes?: (expected: SceneGroupState, next: SceneGroupState) => void;
  notify?: () => void;
  repository?: Pick<typeof storageRepository, 'getMeta' | 'setMeta' | 'compareAndSetBatch'>;
}

function materialize(state: SceneGroupState, plan: SceneSetupPlan, undo: boolean): SceneGroupState {
  const next = structuredClone(state);
  for (const change of plan.changes) {
    const actual = next.groups.find((g) => g.id === change.id) || null;
    if (!sceneSetupSame(actual, undo ? change.after : change.before)) throw new Error('方案涉及的场景已被修改，请重新核对，未覆盖后续编辑。');
    const target = undo ? change.before : change.after;
    const index = next.groups.findIndex((g) => g.id === change.id);
    if (!target) next.groups.splice(index, 1); else if (index < 0) next.groups.push(structuredClone(target)); else next.groups[index] = structuredClone(target);
  }
  for (const field of ['switchMode', 'activeGroupId'] as const) {
    if (plan.switching.before[field] === plan.switching.after[field]) continue;
    if (state[field] !== (undo ? plan.switching.after[field] : plan.switching.before[field])) throw new Error('场景切换设置已被修改，未覆盖。');
    Object.assign(next, { [field]: undo ? plan.switching.before[field] : plan.switching.after[field] });
  }
  if (!next.groups.length || !next.groups.some((g) => g.id === next.activeGroupId)) throw new Error('待撤销分组正在使用，请先切换到其他分组。');
  return next;
}

export function createSceneSetupCommands(options: SceneSetupCommandOptions) {
  const repository = options.repository || storageRepository;
  const read = options.readScenes || readSceneSetupState;
  const save = options.saveScenes || ((expected, next) => {
    if (!sceneSetupSame(readSceneSetupState(), expected)) throw new Error('场景配置已变化，未覆盖。');
    saveSceneGroupStateToStorage(next);
  });
  const notify = options.notify || publishSceneSetupChange;
  const checkCardTargets = (plan: SceneSetupPlan) => {
    if (!plan.cardTargets?.length) return;
    const current = options.getCardTargets?.() ?? [];
    if (plan.cardTargets.some((target) => !current.some((item) => sceneSetupSame(item, target)))) {
      throw new Error('卡片关联的日课、回顾问题或原则已变化，请重新生成预览。');
    }
  };
  const load = async (id: string): Promise<SceneSetupPlan> => {
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('无效的场景方案编号。');
    const plan = await repository.getMeta<SceneSetupPlan>(key(id));
    if (!plan || plan.id !== id || plan.skillId !== 'time_blocks' || plan.version !== 1 || !Array.isArray(plan.changes) || !Array.isArray(plan.summary) || !Array.isArray(plan.warnings)
      || !['pending', 'saving', 'applied', 'cancelled', 'reverting', 'undone'].includes(plan.status) || !plan.switching?.before || !plan.switching.after) throw new Error('找不到有效的本机场景方案，请重新生成。');
    return plan;
  };
  const set = async (before: SceneSetupPlan, after: SceneSetupPlan) => {
    if (!await repository.compareAndSetBatch([{ namespace: 'meta', key: key(before.id), value: before }], [{ namespace: 'meta', key: key(after.id), value: after }])) throw new Error('方案操作状态已变化，请重新打开对话核对。');
    return after;
  };
  const execute = (id: string, undo = false): Promise<SceneSetupExecution> => serialize(async () => {
    let plan = await load(id);
    if ((!undo && plan.status === 'applied') || (undo && plan.status === 'undone')) return { plan, status: undo ? 'undone' : 'applied', message: undo ? '此场景方案已撤销。' : '此场景方案已设置，无需重复执行。' };
    if (plan.status === 'cancelled' || (!undo && ['reverting', 'undone'].includes(plan.status)) || (undo && plan.status === 'pending')) throw new Error('当前不能执行此项操作。');
    let state = read();
    if (plan.status === 'pending') {
      if (Date.now() - plan.createdAt > 30 * 60 * 1000 || !sceneSetupSame(state, plan.baseScene) || await activitySetupRevision(options.getStructure()) !== plan.baseStructureRevision) throw new Error('场景方案已过期或资料已变化，请重新生成预览后确认。');
      checkCardTargets(plan);
    }
    // An unfinished apply is either wholly before or wholly after its single authoritative scene write.
    if (undo && plan.status === 'saving') {
      if (!plan.execution) throw new Error('缺少保存意图，请重新核对。');
      if (sceneSetupSame(state, plan.execution.before)) {
        plan = await set(plan, { ...plan, status: 'undone', execution: undefined });
        return { plan, status: 'undone', message: '已撤销尚未完成的设置，场景未改变。' };
      }
      if (!sceneSetupSame(state, plan.execution.after)) throw new Error('场景在保存后已变化，请重新核对。');
    }
    const continuing = undo ? plan.status === 'reverting' : plan.status === 'saving';
    if (!continuing) {
      const next = materialize(state, plan, undo);
      validateSceneSetupChanges(state, next, []);
      plan = await set(plan, { ...plan, status: undo ? 'reverting' : 'saving', execution: { before: state, after: next } });
    }
    const intent = plan.execution;
    if (!intent) throw new Error('场景操作记录不完整，请重新核对。');
    try {
      state = read();
      if (!sceneSetupSame(state, intent.after)) {
        if (!sceneSetupSame(state, intent.before)) throw new Error('场景已有后续编辑。');
        if (!undo && await activitySetupRevision(options.getStructure()) !== plan.baseStructureRevision) throw new Error('活动或待办资料已变化。');
        if (!undo) checkCardTargets(plan);
        // No await between the final scene comparison and the existing synchronous save path.
        if (!sceneSetupSame(read(), intent.before)) throw new Error('场景正在变化。');
        save(intent.before, intent.after);
        if (!sceneSetupSame(read(), intent.after)) throw new Error('保存后状态不匹配。');
      }
      notify();
      plan = await set(plan, { ...plan, status: undo ? 'undone' : 'applied' });
      return { plan, status: undo ? 'undone' : 'applied', message: undo ? '已撤销此场景方案。' : '场景时间块与卡片已保存。' };
    } catch {
      let saved = false;
      try { saved = sceneSetupSame(read(), intent.after); } catch { /* Never replace unreadable scene data during recovery. */ }
      const message = saved ? (undo ? '场景已撤回，刷新或结果记录尚未完成，请重试。' : '场景配置已保存，刷新或结果记录尚未完成，请重试。') : '尚未确认保存结果，请重试核对；不会覆盖后续编辑或重复创建场景。';
      return { plan, status: 'partial', message };
    }
  });
  return {
    load,
    prepare: async (raw: unknown) => {
      const plan = await buildSceneSetupPlan({ scenes: read(), structure: structuredClone(options.getStructure()),
        cardTargets: options.getCardTargets?.() }, raw);
      await repository.setMeta(key(plan.id), plan); return plan;
    },
    confirm: (id: string) => execute(id), undo: (id: string) => execute(id, true),
    cancel: (id: string) => serialize(async () => {
      const plan = await load(id); if (plan.status !== 'pending') throw new Error('方案已开始执行，请使用撤销。');
      return set(plan, { ...plan, status: 'cancelled' });
    })
  };
}

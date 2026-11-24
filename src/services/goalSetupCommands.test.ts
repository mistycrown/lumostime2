/**
 * @file goalSetupCommands.test.ts
 * @updated 2026-11-18: Exercises sparse edits and goal lifecycle through the confirmation boundary.
 * @input Synthetic goal configuration and conditional storage adapter
 * @output Checks explicit, atomic and conflict-aware goal operations
 * @pos Test (Settings Assistant)
 */
import { describe, expect, it } from 'vitest';
import type { StorageWrite } from '../repositories/storageRepository';
import type { GoalSetupState } from '../types/goalSetup';
import type { GoalV2 } from '../types';
import { createGoalSetupCommands, type GoalSetupPersistence } from './goalSetupCommands';

const initial = (): GoalSetupState => ({
  goals: [{ id: 'old', title: '阅读', scopeId: 'life', metric: 'duration_raw', targetValue: 18000, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' }],
  majorGoals: []
});
const proposal = { title: '新计划', majorGoals: [{ ref: 'series', title: '年度学习', scopeId: 'life', metric: 'duration_raw', targetValue: 72000, startDate: '2026-01-01', endDate: '2026-12-31' }], goals: [{ ref: 'child', title: '读完一本书', scopeId: 'life', metric: 'duration_raw', targetValue: 72000, startDate: '2026-01-01', endDate: '2026-12-31', majorGoalRef: 'series' }] };
const catalogs = { scopes: [{ id: 'life', name: '生活' }], categories: [], todoCategories: [] };

function setup(initialState: GoalSetupState = initial()) {
  let state = structuredClone(initialState);
  const data = new Map<string, unknown>([['goals', initialState.goals], ['majorGoals', initialState.majorGoals]]);
  const meta = new Map<string, unknown>();
  const persistence: GoalSetupPersistence = {
    initialize: async () => undefined,
    getData: async <T,>(key: string) => (data.get(key) as T | undefined) ?? null,
    getMeta: async <T,>(key: string) => (meta.get(key) as T | undefined) ?? null,
    setMeta: async (key, value) => { meta.set(key, structuredClone(value)); },
    compareAndSetBatch: async (expected: StorageWrite[], writes: StorageWrite[]) => {
      const current = (item: StorageWrite) => item.namespace === 'data' ? data.get(item.key) ?? null : meta.get(item.key) ?? null;
      if (expected.some((item) => JSON.stringify(current(item)) !== JSON.stringify(item.value))) return false;
      for (const write of writes) (write.namespace === 'data' ? data : meta).set(write.key, structuredClone(write.value));
      return true;
    }
  };
  const commands = createGoalSetupCommands({ getState: () => state, getCatalogs: () => catalogs, ready: () => true, applyState: (next) => { state = structuredClone(next); }, persistence });
  return { commands, state: () => state, data };
}

describe('goal setup commands', () => {
  it('refuses old-format edits after migration', async () => {
    const h = setup({ ...initial(), goalsV2: [] });
    await expect(h.commands.prepare(proposal)).rejects.toThrow('目标已迁移');
    await expect(h.commands.prepare({ title: '旧目标修改', goals: [{ id: 'old', targetValue: 123 }] })).rejects.toThrow('目标已迁移');
    expect(h.data.get('goals')).toEqual(initial().goals);
  });
  it('previews, atomically confirms and undoes a v2 multi-source goal proposal', async () => {
    const h = setup();
    const v2Goal: GoalV2 = {
      id: 'goal-v2', title: '完成论文', scopeId: 'life', startDate: '2026-01-01', endDate: '2026-12-31', status: 'active',
      items: [{ id: 'writing', title: '写作投入', kind: 'log_metric', metric: 'duration_raw', targetValue: 36000, weight: 1, order: 0 }, { id: 'defense', title: '答辩', kind: 'manual_milestone', inputType: 'boolean', isCompleted: false, weight: 1, order: 1 }],
      adjustments: [], order: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2
    };
    const plan = await h.commands.prepare({ title: '新建新版目标', v2Goals: [v2Goal] });
    expect(plan.preview.v2Goals).toEqual([{ id: 'goal-v2', title: '完成论文', scopeId: 'life', itemCount: 2, change: 'create' }]);
    expect(h.state().goalsV2).toBeUndefined();
    await h.commands.confirm(plan.id);
    expect(h.state().goalsV2).toEqual([v2Goal]);
    expect(h.data.get('goals_v2')).toEqual([v2Goal]);
    await h.commands.undo(plan.id);
    expect(h.state().goalsV2).toBeUndefined();
    expect(h.data.get('goals_v2')).toBeNull();
  });

  it('updates one field by ID and refuses to interpret an old value in a new metric', async () => {
    const h = setup();
    const plan = await h.commands.prepare({ title: '改阅读目标', goals: [{ id: 'old', targetValue: 25200 }] });
    expect(h.state()).toEqual(initial());
    await h.commands.confirm(plan.id);
    expect(h.state().goals).toEqual([{ ...initial().goals[0], targetValue: 25200 }]);
    await expect(h.commands.prepare({ title: '改指标', goals: [{ id: 'old', metric: 'record_count' }] })).rejects.toThrow('目标值');
    await expect(h.commands.prepare({ title: '改开始日期', goals: [{ id: 'old', startDate: '2027-01-01' }] })).rejects.toThrow('开始日期');
    await h.commands.undo(plan.id);
    expect(h.state()).toEqual(initial());
  });

  it.each([false, true])('deletes a series with an explicit child policy and restores both arrays: %s', async (deleteChildren) => {
    const h = setup();
    const add = await h.commands.prepare(proposal);
    await h.commands.confirm(add.id);
    const original = structuredClone(h.state());
    const [series] = original.majorGoals;
    const child = original.goals.find((goal) => goal.majorGoalId === series.id)!;
    const plan = await h.commands.prepare({ title: '删除目标系列', deleteMajorGoals: [{ id: series.id, deleteChildren }] });
    expect(plan.preview.removed).toContainEqual(expect.objectContaining({ id: series.id, keptChildren: !deleteChildren }));
    expect(h.state()).toEqual(original);
    await h.commands.confirm(plan.id);
    expect(h.state().majorGoals).toEqual([]);
    const retained = h.state().goals.find((goal) => goal.id === child.id);
    if (deleteChildren) expect(retained).toBeUndefined();
    else expect(retained).toEqual({ ...child, majorGoalId: undefined });
    await h.commands.undo(plan.id);
    expect(h.state()).toEqual(original);
  });

  it('archives and restores the series with its phases and supports detaching an existing goal', async () => {
    const h = setup();
    await h.commands.confirm((await h.commands.prepare(proposal)).id);
    const seriesId = h.state().majorGoals[0].id;
    const child = h.state().goals.find((goal) => goal.majorGoalId === seriesId)!;
    const setStatus = async (status: 'archived' | 'active') => h.commands.confirm(
      (await h.commands.prepare({ title: '调整归档', majorGoals: [{ id: seriesId, status }] })).id
    );
    await setStatus('archived');
    expect(h.state().goals.find((goal) => goal.id === child.id)?.status).toBe('archived');
    expect(h.state().goals.find((goal) => goal.id === 'old')?.status).toBe('active');
    await setStatus('active');
    expect(h.state().goals.find((goal) => goal.id === child.id)?.status).toBe('active');
    await h.commands.confirm((await h.commands.prepare({ title: '解除归属', goals: [{ id: child.id, majorGoalId: null }] })).id);
    expect(h.state().goals.find((goal) => goal.id === child.id)?.majorGoalId).toBeUndefined();
  });
  it('prepares without writing goal arrays, confirms both collections and conditionally undoes', async () => {
    const h = setup();
    const plan = await h.commands.prepare(proposal);
    expect(h.state()).toEqual(initial());
    expect(h.data.get('goals')).toEqual(initial().goals);
    const applied = await h.commands.confirm(plan.id);
    expect(applied.status).toBe('applied');
    expect(h.state().majorGoals).toHaveLength(1);
    expect(h.state().goals).toHaveLength(2);
    expect(h.data.get('majorGoals')).toEqual(h.state().majorGoals);
    expect((await h.commands.confirm(plan.id)).status).toBe('applied');
    expect((await h.commands.undo(plan.id)).status).toBe('undone');
    expect(h.state()).toEqual(initial());
  });

  it('leaves data unchanged on cancel and rejects undo after a later edit', async () => {
    const h = setup();
    const cancelled = await h.commands.prepare(proposal);
    await h.commands.cancel(cancelled.id);
    expect(h.state()).toEqual(initial());
    const plan = await h.commands.prepare(proposal);
    await h.commands.confirm(plan.id);
    h.state().goals[0].title = 'later edit';
    await expect(h.commands.undo(plan.id)).rejects.toThrow(/后续编辑/);
  });

  it('does not overwrite a separately persisted edit after preview', async () => {
    const h = setup(); const plan = await h.commands.prepare(proposal);
    const changed = [{ ...initial().goals[0], title: '其他设备更新' }];
    h.data.set('goals', changed);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow(/不一致/);
    expect(h.data.get('goals')).toEqual(changed);
    expect(h.data.get('majorGoals')).toEqual([]);
  });
});

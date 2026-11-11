/**
 * @file goalSetupCommands.test.ts
 * @input Synthetic goal configuration and conditional storage adapter
 * @output Checks explicit, atomic and conflict-aware goal operations
 * @pos Test (Settings Assistant)
 */
import { describe, expect, it } from 'vitest';
import type { StorageWrite } from '../repositories/storageRepository';
import type { GoalSetupState } from '../types/goalSetup';
import { createGoalSetupCommands, type GoalSetupPersistence } from './goalSetupCommands';

const initial = (): GoalSetupState => ({
  goals: [{ id: 'old', title: '阅读', scopeId: 'life', metric: 'duration_raw', targetValue: 18000, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' }],
  majorGoals: []
});
const proposal = { title: '新计划', majorGoals: [{ ref: 'series', title: '年度学习', scopeId: 'life', metric: 'duration_raw', targetValue: 72000, startDate: '2026-01-01', endDate: '2026-12-31' }], goals: [{ ref: 'child', title: '读完一本书', scopeId: 'life', metric: 'duration_raw', targetValue: 72000, startDate: '2026-01-01', endDate: '2026-12-31', majorGoalRef: 'series' }] };
const catalogs = { scopes: [{ id: 'life', name: '生活' }], categories: [], todoCategories: [] };

function setup() {
  const initialState = initial(); let state = structuredClone(initialState);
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

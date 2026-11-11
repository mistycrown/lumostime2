/**
 * @file goalSetupPreview.test.ts
 * @input Current goal definitions and an incremental setup proposal
 * @output Checks complete hierarchy previews and guarded references
 * @pos Test (Settings Assistant)
 */
import { describe, expect, it } from 'vitest';
import type { GoalSetupState } from '../types/goalSetup';
import { buildGoalSetupPlan } from './goalSetupPreview';

const state = (): GoalSetupState => ({
  majorGoals: [{ id: 'series', title: '长期写作', scopeId: 'work', metric: 'duration_raw', targetValue: 100, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active', createdAt: '2026-01-01', updatedAt: '2026-01-01', description: 'private series description' }],
  goals: [
    { id: 'child', title: '初稿', scopeId: 'work', metric: 'duration_raw', targetValue: 40, startDate: '2026-01-01', endDate: '2026-06-30', status: 'active', majorGoalId: 'series', motivation: 'private child motivation' },
    { id: 'standalone', title: '读书', scopeId: 'life', metric: 'record_count', targetValue: 4, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' }
  ]
});
const catalogs = {
  scopes: [{ id: 'work', name: '工作', isArchived: false }, { id: 'life', name: '生活', isArchived: false }],
  categories: [{ id: 'study', name: '学习', isArchived: false, activities: [{ id: 'reading', name: '阅读', isArchived: false }] }],
  todoCategories: [{ id: 'projects', name: '项目', isArchived: false }]
};

describe('buildGoalSetupPlan', () => {
  it('preserves filters on a new independent goal and rejects conflicting child filters', async () => {
    const input = { ref: 'x', title: '写作', scopeId: 'work', metric: 'duration_raw', targetValue: 3600, startDate: '2026-01-01', endDate: '2026-02-01', filterActivityIds: ['reading'] };
    const plan = await buildGoalSetupPlan(state(), { title: '计划', majorGoals: [], goals: [input] }, catalogs);
    expect(plan.nextState.goals.find((item) => item.title === '写作')?.filterActivityIds).toEqual(['reading']);
    await expect(buildGoalSetupPlan(state(), { title: '计划', majorGoals: [], goals: [{ ...input, majorGoalId: 'series' }] }, catalogs)).rejects.toThrow(/筛选条件/);
  });

  it('keeps an existing child filter when updating its title without changing the series filter', async () => {
    const before = state(); before.goals[0].filterActivityIds = ['reading'];
    const plan = await buildGoalSetupPlan(before, { title: '调整', majorGoals: [], goals: [{ ref: 'c', id: 'child', title: '修订初稿', scopeId: 'work', metric: 'duration_raw', targetValue: 40, startDate: '2026-01-01', endDate: '2026-06-30' }] }, catalogs);
    expect(plan.nextState.goals[0].filterActivityIds).toEqual(['reading']);
  });
  it('keeps unchanged hierarchy visible and projects series filter inheritance without private fields', async () => {
    const plan = await buildGoalSetupPlan(state(), {
      title: '补充阶段', majorGoals: [{ ref: 'series', id: 'series', title: '长期写作', scopeId: 'work', metric: 'duration_raw', targetValue: 200, startDate: '2026-01-01', endDate: '2026-12-31', filterActivityIds: ['reading'] }],
      goals: [{ ref: 'new', title: '修订稿', scopeId: 'work', metric: 'duration_raw', targetValue: 60, startDate: '2026-07-01', endDate: '2026-12-31', majorGoalRef: 'series' }]
    }, catalogs);
    expect(plan.preview.majorGoals).toHaveLength(1);
    expect(plan.preview.majorGoals[0]).toMatchObject({ change: 'update', goals: expect.arrayContaining([
      expect.objectContaining({ id: 'child', filters: expect.arrayContaining(['活动：阅读']), change: 'update' }),
      expect.objectContaining({ title: '修订稿', change: 'create' })
    ]) });
    expect(plan.preview.standaloneGoals).toEqual([expect.objectContaining({ id: 'standalone' })]);
    expect(JSON.stringify(plan.preview)).not.toContain('private');
  });

  it('rejects an existing stage goal being reassigned to another series or domain', async () => {
    await expect(buildGoalSetupPlan(state(), {
      title: '重挂目标', majorGoals: [],
      goals: [{ ref: 'child', id: 'child', title: '初稿', scopeId: 'life', metric: 'duration_raw', targetValue: 40, startDate: '2026-01-01', endDate: '2026-06-30', majorGoalId: 'missing-series' }]
    }, catalogs)).rejects.toThrow(/归属|领域|系列/);
  });

  it('rejects stage dates outside the parent series window', async () => {
    await expect(buildGoalSetupPlan(state(), { title: '越界', majorGoals: [], goals: [{ ref: 'c', title: '新阶段', scopeId: 'work', metric: 'duration_raw', targetValue: 20, startDate: '2026-12-01', endDate: '2027-02-01', majorGoalId: 'series' }] }, catalogs)).rejects.toThrow(/超出/);
  });
});

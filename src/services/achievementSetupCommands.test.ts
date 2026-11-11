/**
 * @file achievementSetupCommands.test.ts
 * @input Synthetic achievement rules, reference catalogs and atomic repository
 * @output Tests for validation, confirmation, recalculation adapter and safe undo
 * @pos Test (Settings Assistant)
 */
import { describe, expect, it, vi } from 'vitest';
import type { AchievementRule } from '../types';
import type { StorageWrite } from '../repositories/storageRepository';
import type { GoalSetupPersistence } from './goalSetupCommands';
import { createAchievementSetupCommands } from './achievementSetupCommands';
import { buildAchievementSetupPlan, parseAchievementSetupProposal } from './achievementSetupProposal';
import { computeAchievementDailySnapshot } from '../utils/achievementUtils';

const catalogs = { activities: [{ id: 'read', name: '阅读' }], scopes: [], todoCategories: [], checkCategories: [{ id: '晨间', name: '晨间' }] };
const input = { title: '奖励阅读', rules: [{ ref: 'r', name: '阅读', effectType: 'earn', targetType: 'activity', targetIds: ['read'], unitAmount: 30, deltaPerUnit: 1 }] };
const existing: AchievementRule = { id: 'old', name: '原规则', enabled: true, effectType: 'earn', targetType: 'activity', targetIds: ['read'], unitAmount: 60, deltaPerUnit: 1, roundingMode: 'floor', createdAt: 1, updatedAt: 1, note: 'private', attributeEffects: [{ attributeId: 'a', expPerUnit: 1 }] };
function fixture() {
  let current: AchievementRule[] = [structuredClone(existing)]; const data = new Map<string, unknown>([['achievementRules', structuredClone(current)]]); const meta = new Map<string, unknown>();
  const persistence: GoalSetupPersistence = { initialize: async () => undefined, getData: async <T,>(key: string) => (data.get(key) as T) ?? null, getMeta: async <T,>(key: string) => (meta.get(key) as T) ?? null,
    setMeta: async (key, value) => { meta.set(key, structuredClone(value)); }, compareAndSetBatch: async (expected: StorageWrite[], writes: StorageWrite[]) => {
      if (expected.some((item) => JSON.stringify((item.namespace === 'data' ? data : meta).get(item.key) ?? null) !== JSON.stringify(item.value))) return false;
      writes.forEach((item) => (item.namespace === 'data' ? data : meta).set(item.key, structuredClone(item.value))); return true;
    } };
  const applyRules = vi.fn((value: AchievementRule[]) => { current = value; });
  const commands = createAchievementSetupCommands({ getRules: () => current, getCatalogs: () => catalogs, ready: () => true, applyRules, persistence });
  return { commands, data, applyRules, getRules: () => current };
}
describe('achievement rule plans', () => {
  it('previews all rules without private notes and never writes before confirmation', async () => {
    const h = fixture(); const plan = await h.commands.prepare(input);
    expect(h.getRules()).toEqual([existing]); expect(h.data.get('achievementRules')).toEqual([existing]);
    expect(plan.preview).toEqual([expect.objectContaining({ id: 'old' }), expect.objectContaining({ change: 'create', targets: ['阅读'] })]);
    expect(JSON.stringify(plan.preview)).not.toContain('private'); expect(h.applyRules).not.toHaveBeenCalled();
    await h.commands.confirm(plan.id); expect(h.getRules()).toHaveLength(2); expect(h.applyRules).toHaveBeenCalledOnce();
    await h.commands.undo(plan.id); expect(h.getRules()).toEqual([existing]); expect(h.applyRules).toHaveBeenCalledTimes(2);
  });
  it('rejects an undo after a later edit and leaves the edited rules intact', async () => {
    const h = fixture(); const plan = await h.commands.prepare(input); await h.commands.confirm(plan.id);
    h.getRules()[0].name = '后续编辑'; await expect(h.commands.undo(plan.id)).rejects.toThrow(/变动/); expect(h.getRules()[0].name).toBe('后续编辑');
  });
  it('rejects unknown targets, invalid units and unsupported side effects', () => {
    expect(() => buildAchievementSetupPlan([], { ...input, rules: [{ ...input.rules[0], targetIds: ['missing'] }] }, catalogs)).toThrow(/对象/);
    expect(() => parseAchievementSetupProposal({ ...input, rules: [{ ...input.rules[0], unitAmount: 0 }] })).toThrow(/单位/);
    expect(() => parseAchievementSetupProposal({ ...input, rules: [{ ...input.rules[0], delete: true }] })).toThrow(/字段/);
  });
  it('preserves an existing rule’s note and attribute configuration on update', () => {
    const plan = buildAchievementSetupPlan([existing], { ...input, rules: [{ ...input.rules[0], id: 'old' }] }, catalogs);
    expect(plan.after[0].note).toBe('private'); expect(plan.after[0].attributeEffects).toEqual(existing.attributeEffects);
  });
  it('does not generate a historical recomputation for an unchanged rule', () => {
    expect(() => buildAchievementSetupPlan([existing], { title: '无变化', rules: [{ ref: 'r', id: 'old', name: '原规则', effectType: 'earn', targetType: 'activity', targetIds: ['read'], unitAmount: 60, deltaPerUnit: 1 }] }, catalogs)).toThrow(/没有变更/);
  });
  it('uses the application’s decimal normalization and real historical calculation', () => {
    const plan = buildAchievementSetupPlan([], { ...input, rules: [{ ...input.rules[0], deltaPerUnit: 0.26 }] }, catalogs);
    expect(plan.preview[0].deltaPerUnit).toBe(0.3);
    const start = new Date('2026-03-28T09:00:00').getTime();
    const result = computeAchievementDailySnapshot('2026-03-28', [{ id: 'l', activityId: 'read', categoryId: 'c', startTime: start, endTime: start + 1800000, duration: 1800 }], [], [], plan.after);
    expect(result.netDelta).toBe(0.3);
  });
  it('rejects a stale persistent rule set without partially writing the plan', async () => {
    const h = fixture(); const plan = await h.commands.prepare(input);
    const edited = [{ ...existing, name: '其他设备更新' }]; h.data.set('achievementRules', edited);
    await expect(h.commands.confirm(plan.id)).rejects.toThrow(/变动/);
    expect(h.data.get('achievementRules')).toEqual(edited); expect(h.applyRules).not.toHaveBeenCalled();
    expect((await h.commands.load(plan.id)).status).toBe('pending');
  });
});

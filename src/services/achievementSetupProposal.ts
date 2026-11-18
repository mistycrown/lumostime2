/**
 * @file achievementSetupProposal.ts
 * @input Untrusted AI rule proposals and the current rule/catalog snapshot
 * @output Strictly validated local preview of achievement rule changes
 * @pos Service (Settings Assistant)
 * @updated 2026-11-18: Supports partial edits, state changes, attribute effects and deletions.
 */
import type { AchievementRule } from '../types';
import type { AchievementSetupCatalogs, AchievementSetupInput, AchievementSetupPlan, AchievementSetupProposal } from '../types/achievementSetup';
import { normalizeAchievementRule, normalizeAchievementStarValue } from '../utils/achievementUtils';

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 160): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
const exact = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((key) => keys.includes(key));
const fail = (message: string): never => { throw new Error(`成就规则方案无效：${message}`); };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const targetTypes = ['activity', 'scope', 'todoCategory', 'checkCategory', 'filterDuration'] as const;
const isTargetType = (value: unknown): value is AchievementRule['targetType'] => targetTypes.some((type) => type === value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 1_000_000;
const stars = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0.1 && value <= 100000;
const duration = (type: AchievementRule['targetType']) => type === 'activity' || type === 'scope' || type === 'filterDuration';
export const achievementCatalogRevision = (catalogs: AchievementSetupCatalogs) => JSON.stringify({
  activities: catalogs.activities.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  scopes: catalogs.scopes.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  todoCategories: catalogs.todoCategories.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  checkCategories: catalogs.checkCategories.map(({ id, name }) => ({ id, name }))
});
export const achievementAttributeCatalogRevision = (catalogs: AchievementSetupCatalogs) =>
  JSON.stringify((catalogs.attributes ?? []).map(({ id, name, enabled }) => ({ id, name, enabled })));

function parseAttributeEffects(value: unknown): NonNullable<AchievementRule['attributeEffects']> {
  if (!Array.isArray(value) || value.length > 40) return fail('属性经验列表无效。');
  const ids = new Set<string>();
  return value.map((effect) => {
    if (!record(effect) || !exact(effect, ['attributeId', 'expPerUnit', 'direction']) || !text(effect.attributeId)
      || !count(effect.expPerUnit) || (effect.direction !== undefined && effect.direction !== 'gain' && effect.direction !== 'loss')
      || ids.has(effect.attributeId)) return fail('属性经验需要不重复的真实属性 ID、正整数经验和有效增减方向。');
    ids.add(effect.attributeId);
    return { attributeId: effect.attributeId, expPerUnit: effect.expPerUnit, direction: effect.direction === 'loss' ? 'loss' : 'gain' };
  });
}

export function parseAchievementSetupProposal(raw: unknown): AchievementSetupProposal {
  if (!record(raw) || !exact(raw, ['title', 'rules', 'deleteRuleIds']) || !text(raw.title)) return fail('需要方案标题。');
  const inputs = raw.rules ?? [];
  const deletions = raw.deleteRuleIds ?? [];
  if (!Array.isArray(inputs) || !Array.isArray(deletions) || inputs.length + deletions.length < 1 || inputs.length + deletions.length > 40) return fail('需要1至40项规则操作。');
  const refs = new Set<string>();
  const ids = new Set<string>();
  const rules = inputs.map((item): AchievementSetupInput => {
    if (!record(item) || !exact(item, ['ref', 'id', 'name', 'enabled', 'effectType', 'targetType', 'targetIds', 'filterExpression', 'unitAmount', 'deltaPerUnit', 'includeSubtasks', 'useCheckStreakMultiplier', 'note', 'attributeEffects'])) return fail('规则包含不支持的字段。');
    const { id, name, effectType, targetType, targetIds, filterExpression, unitAmount, deltaPerUnit, enabled, note, includeSubtasks, useCheckStreakMultiplier } = item;
    const ref = item.ref === undefined ? id : item.ref;
    if (!text(ref, 80) || !/^[a-zA-Z0-9_-]+$/.test(ref) || refs.has(ref)) return fail('临时引用必须有效且唯一。');
    if (id !== undefined && (!text(id) || ids.has(id))) return fail('规则 ID 无效或重复。');
    refs.add(ref);
    if (typeof id === 'string') ids.add(id);
    if ((!id || name !== undefined) && !text(name) || (!id || effectType !== undefined) && effectType !== 'earn' && effectType !== 'spend'
      || (!id || targetType !== undefined) && !isTargetType(targetType)) return fail('名称或规则类型无效。');
    if (targetIds !== undefined && (!Array.isArray(targetIds) || targetIds.length > 100 || targetIds.some((target) => !text(target))
      || new Set(targetIds).size !== targetIds.length)) return fail('规则目标必须是不重复的 ID 列表。');
    if (filterExpression !== undefined && !text(filterExpression, 2000)) return fail('筛选表达式无效。');
    if ((!id || unitAmount !== undefined) && !count(unitAmount) || (!id || deltaPerUnit !== undefined) && !stars(deltaPerUnit)) return fail('单位数量和光点数量无效。');
    if ([enabled, includeSubtasks, useCheckStreakMultiplier].some((flag) => flag !== undefined && typeof flag !== 'boolean')) return fail('启用、子任务和连续日课选项必须为布尔值。');
    if (note !== undefined && (typeof note !== 'string' || note.length > 2000)) return fail('备注过长或无效。');
    return {
      ref, ...(typeof id === 'string' ? { id } : {}),
      ...(typeof name === 'string' ? { name: name.trim() } : {}),
      ...(effectType === 'earn' || effectType === 'spend' ? { effectType } : {}),
      ...(isTargetType(targetType) ? { targetType } : {}),
      ...(Array.isArray(targetIds) ? { targetIds } : {}),
      ...(typeof unitAmount === 'number' ? { unitAmount } : {}),
      ...(typeof deltaPerUnit === 'number' ? { deltaPerUnit: normalizeAchievementStarValue(deltaPerUnit) } : {}),
      ...(typeof filterExpression === 'string' ? { filterExpression: filterExpression.trim() } : {}),
      ...(typeof includeSubtasks === 'boolean' ? { includeSubtasks } : {}),
      ...(typeof useCheckStreakMultiplier === 'boolean' ? { useCheckStreakMultiplier } : {}),
      ...(typeof enabled === 'boolean' ? { enabled } : {}),
      ...(typeof note === 'string' ? { note: note.trim() } : {}),
      ...(item.attributeEffects !== undefined ? { attributeEffects: parseAttributeEffects(item.attributeEffects) } : {})
    };
  });
  const deleteRuleIds = deletions.map((id) => {
    if (!text(id) || ids.has(id)) return fail('删除需要唯一真实 ID，不能同时修改与删除同一规则。');
    ids.add(id);
    return id;
  });
  return { title: raw.title.trim(), rules, ...(deleteRuleIds.length ? { deleteRuleIds } : {}) };
}

export function buildAchievementSetupPlan(before: AchievementRule[], raw: unknown, catalogs: AchievementSetupCatalogs, now = Date.now()): AchievementSetupPlan {
  const proposal = parseAchievementSetupProposal(raw);
  const deleting = new Set(proposal.deleteRuleIds ?? []);
  for (const id of deleting) if (!before.some((rule) => rule.id === id)) fail(`找不到要删除的规则 ${id}。`);
  const after = structuredClone(before).filter((rule) => !deleting.has(rule.id));
  const options = { activity: catalogs.activities, scope: catalogs.scopes, todoCategory: catalogs.todoCategories, checkCategory: catalogs.checkCategories, filterDuration: [] };
  for (const input of proposal.rules) {
    const previous = input.id ? after.find((rule) => rule.id === input.id) : undefined;
    if (input.id && !previous) fail(`找不到规则 ${input.id}。`);
    const name = input.name ?? previous?.name ?? fail('请指定规则名称。');
    if (!previous && after.some((rule) => rule.name === name)) fail(`已有名为“${name}”的规则，请提供真实 ID。`);
    const targetType = input.targetType ?? previous?.targetType ?? fail('请指定规则目标类型。');
    const targetChanged = previous?.targetType !== targetType;
    const targetIds = input.targetIds ?? (targetChanged ? [] : previous?.targetIds ?? []);
    const filterExpression = input.filterExpression ?? (targetChanged ? undefined : previous?.filterExpression);
    if (targetChanged || input.targetIds !== undefined || input.filterExpression !== undefined || input.enabled === true) {
      if (targetType === 'filterDuration' ? targetIds.length > 0 || !filterExpression : !targetIds.length || input.filterExpression !== undefined) {
        fail('请选择目标，筛选表达式只用于筛选时长规则。');
      }
      if (targetIds.some((id) => !options[targetType].some((target) => target.id === id && !('isArchived' in target && target.isArchived)))) {
        fail(`规则“${name}”引用了不存在或已归档的对象。`);
      }
    }
    if (input.includeSubtasks !== undefined && targetType !== 'todoCategory'
      || input.useCheckStreakMultiplier !== undefined && targetType !== 'checkCategory') fail('子任务或连续日课选项与规则类型不匹配。');
    if (input.attributeEffects?.some((effect) => !catalogs.attributes?.some((item) => item.id === effect.attributeId && item.enabled))) {
      fail('属性经验引用了不存在或已隐藏的属性。');
    }
    if (previous && duration(previous.targetType) !== duration(targetType) && input.unitAmount === undefined) {
      fail('按分钟和按项切换时，请明确新的单位数量。');
    }
    const next: AchievementRule = {
      ...(previous ?? { id: crypto.randomUUID(), enabled: true, roundingMode: 'floor', createdAt: now }),
      name, effectType: input.effectType ?? previous?.effectType ?? fail('请指定光点的增减方向。'), targetType, targetIds: [...targetIds],
      unitAmount: input.unitAmount ?? previous?.unitAmount ?? fail('请指定单位数量。'),
      deltaPerUnit: input.deltaPerUnit ?? previous?.deltaPerUnit ?? fail('请指定每单位光点数量。'),
      ...(input.filterExpression !== undefined ? { filterExpression: input.filterExpression } : {}),
      ...(input.includeSubtasks !== undefined ? { includeSubtasks: input.includeSubtasks } : {}),
      ...(input.useCheckStreakMultiplier !== undefined ? { useCheckStreakMultiplier: input.useCheckStreakMultiplier } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.note !== undefined ? { note: input.note || undefined } : {}),
      ...(input.attributeEffects !== undefined ? { attributeEffects: input.attributeEffects } : {}),
      updatedAt: previous?.updatedAt ?? now
    };
    if (targetChanged) {
      if (targetType !== 'todoCategory') delete next.includeSubtasks;
      if (targetType !== 'checkCategory') delete next.useCheckStreakMultiplier;
      if (targetType !== 'filterDuration') delete next.filterExpression;
    }
    if (input.attributeEffects !== undefined) delete next.attributeEffect;
    if (previous && !same(previous, next)) next.updatedAt = now;
    const index = after.findIndex((rule) => rule.id === next.id);
    if (index === -1) after.push(next); else after[index] = next;
  }
  if (same(before, after)) fail('方案没有变更。');
  const preview: AchievementSetupPlan['preview'] = [...after, ...before.filter((rule) => deleting.has(rule.id))].map((rule) => {
    const original = before.find((item) => item.id === rule.id);
    const effects = normalizeAchievementRule(rule).attributeEffects;
    return { id: rule.id, name: rule.name, enabled: rule.enabled, effectType: rule.effectType, targetType: rule.targetType,
      targets: rule.targetIds.map((id) => options[rule.targetType].find((item) => item.id === id)?.name || id),
      unitAmount: rule.unitAmount, deltaPerUnit: rule.deltaPerUnit,
      ...(rule.filterExpression ? { filterExpression: rule.filterExpression } : {}),
      ...(rule.includeSubtasks ? { includeSubtasks: true } : {}),
      ...(rule.useCheckStreakMultiplier ? { useCheckStreakMultiplier: true } : {}),
      ...(effects?.length ? { attributeEffects: effects.map((effect) => ({
        name: catalogs.attributes?.find((attr) => attr.id === effect.attributeId)?.name ?? effect.attributeId,
        expPerUnit: effect.expPerUnit, direction: effect.direction === 'loss' ? 'loss' as const : 'gain' as const
      })) } : {}),
      ...(original?.note !== rule.note ? { noteChanged: true } : {}),
      ...(deleting.has(rule.id) ? { change: 'delete' as const } : !original ? { change: 'create' as const } : !same(original, rule) ? { change: 'update' as const } : {}) };
  });
  return { id: crypto.randomUUID(), version: 1, skillId: 'achievement_rules', title: proposal.title, createdAt: now,
    status: 'pending', before: structuredClone(before), after, catalogRevision: achievementCatalogRevision(catalogs), preview,
    ...(proposal.rules.some((rule) => rule.attributeEffects?.length) ? { attributeCatalogRevision: achievementAttributeCatalogRevision(catalogs) } : {}) };
}

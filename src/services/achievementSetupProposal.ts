/**
 * @file achievementSetupProposal.ts
 * @input Untrusted AI rule proposals and the current rule/catalog snapshot
 * @output Strictly validated local preview of achievement rule changes
 * @pos Service (Settings Assistant)
 */
import type { AchievementRule } from '../types';
import type { AchievementSetupCatalogs, AchievementSetupInput, AchievementSetupPlan, AchievementSetupProposal } from '../types/achievementSetup';
import { normalizeAchievementStarValue } from '../utils/achievementUtils';

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 160): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
const exact = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((key) => keys.includes(key));
const fail = (message: string): never => { throw new Error(`成就规则方案无效：${message}`); };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const achievementCatalogRevision = (catalogs: AchievementSetupCatalogs) => JSON.stringify({
  activities: catalogs.activities.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  scopes: catalogs.scopes.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  todoCategories: catalogs.todoCategories.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  checkCategories: catalogs.checkCategories.map(({ id, name }) => ({ id, name }))
});

export function parseAchievementSetupProposal(raw: unknown): AchievementSetupProposal {
  if (!record(raw) || !exact(raw, ['title', 'rules']) || !text(raw.title) || !Array.isArray(raw.rules) || !raw.rules.length || raw.rules.length > 40) return fail('需要标题和1至40条规则。');
  const refs = new Set<string>(); const ids = new Set<string>();
  const rules = raw.rules.map((item): AchievementSetupInput => {
    if (!record(item) || !exact(item, ['ref', 'id', 'name', 'effectType', 'targetType', 'targetIds', 'filterExpression', 'unitAmount', 'deltaPerUnit', 'includeSubtasks', 'useCheckStreakMultiplier'])) return fail('规则包含不支持的字段。');
    if (!text(item.ref, 80) || !/^[a-zA-Z0-9_-]+$/.test(item.ref) || refs.has(item.ref)) return fail('临时引用必须有效且唯一。');
    refs.add(item.ref);
    if (item.id !== undefined && (!text(item.id) || ids.has(item.id))) return fail('规则 ID 无效或重复。');
    if (typeof item.id === 'string') ids.add(item.id);
    if (!text(item.name) || !['earn', 'spend'].includes(String(item.effectType)) || !['activity', 'scope', 'todoCategory', 'checkCategory', 'filterDuration'].includes(String(item.targetType))) return fail('名称或规则类型无效。');
    if (!Array.isArray(item.targetIds) || item.targetIds.length > 100 || item.targetIds.some((id) => !text(id)) || new Set(item.targetIds).size !== item.targetIds.length) return fail('规则目标必须是不重复的 ID 列表。');
    if (item.targetType === 'filterDuration' ? item.targetIds.length !== 0 || !text(item.filterExpression, 2000) : item.targetIds.length === 0 || item.filterExpression !== undefined) return fail('请选择规则目标；筛选表达式只用于筛选时长规则。');
    if (!Number.isSafeInteger(item.unitAmount) || Number(item.unitAmount) < 1 || Number(item.unitAmount) > 1_000_000 || typeof item.deltaPerUnit !== 'number' || !Number.isFinite(item.deltaPerUnit) || item.deltaPerUnit < 0.1 || item.deltaPerUnit > 100000) return fail('单位数量和光点数量无效。');
    if ((item.includeSubtasks !== undefined && (item.targetType !== 'todoCategory' || typeof item.includeSubtasks !== 'boolean')) || (item.useCheckStreakMultiplier !== undefined && (item.targetType !== 'checkCategory' || typeof item.useCheckStreakMultiplier !== 'boolean'))) return fail('子任务或连续日课选项与规则类型不匹配。');
    return { ref: item.ref, ...(item.id ? { id: item.id as string } : {}), name: item.name.trim(), effectType: item.effectType as AchievementRule['effectType'], targetType: item.targetType as AchievementRule['targetType'], targetIds: item.targetIds as string[], unitAmount: item.unitAmount as number, deltaPerUnit: normalizeAchievementStarValue(item.deltaPerUnit as number),
      ...(typeof item.filterExpression === 'string' ? { filterExpression: item.filterExpression.trim() } : {}), ...(typeof item.includeSubtasks === 'boolean' ? { includeSubtasks: item.includeSubtasks } : {}), ...(typeof item.useCheckStreakMultiplier === 'boolean' ? { useCheckStreakMultiplier: item.useCheckStreakMultiplier } : {}) };
  });
  return { title: raw.title.trim(), rules };
}

export function buildAchievementSetupPlan(before: AchievementRule[], raw: unknown, catalogs: AchievementSetupCatalogs, now = Date.now()): AchievementSetupPlan {
  const proposal = parseAchievementSetupProposal(raw); const after = structuredClone(before);
  const options = { activity: catalogs.activities, scope: catalogs.scopes, todoCategory: catalogs.todoCategories, checkCategory: catalogs.checkCategories, filterDuration: [] };
  for (const input of proposal.rules) {
    const available = options[input.targetType];
    if (input.targetIds.some((id) => !available.some((target) => target.id === id && !('isArchived' in target && target.isArchived)))) fail(`规则“${input.name}”引用了不存在或已归档的对象。`);
    const previous = input.id ? after.find((rule) => rule.id === input.id) : undefined;
    if (input.id && !previous) fail(`找不到规则 ${input.id}。`);
    if (previous && previous.targetType !== input.targetType) fail('修改已有规则类型请在成就设置中操作。');
    if (!previous && after.some((rule) => rule.name === input.name)) fail(`已有名为“${input.name}”的规则，请提供真实 ID。`);
    const next: AchievementRule = {
      ...(previous || { id: crypto.randomUUID(), enabled: true, roundingMode: 'floor' as const, createdAt: now }),
      name: input.name, effectType: input.effectType, targetType: input.targetType, targetIds: [...input.targetIds], unitAmount: input.unitAmount, deltaPerUnit: input.deltaPerUnit,
      ...(input.filterExpression !== undefined ? { filterExpression: input.filterExpression } : {}),
      ...(input.includeSubtasks !== undefined ? { includeSubtasks: input.includeSubtasks } : {}),
      ...(input.useCheckStreakMultiplier !== undefined ? { useCheckStreakMultiplier: input.useCheckStreakMultiplier } : {}), updatedAt: previous?.updatedAt ?? now
    };
    if (previous && !same(previous, next)) next.updatedAt = now;
    const index = after.findIndex((rule) => rule.id === next.id); if (index === -1) after.push(next); else after[index] = next;
  }
  if (same(before, after)) fail('方案没有变更。');
  const preview = after.map((rule) => {
    const original = before.find((item) => item.id === rule.id); const choices = options[rule.targetType];
    return { id: rule.id, name: rule.name, enabled: rule.enabled, effectType: rule.effectType, targetType: rule.targetType,
      targets: rule.targetIds.map((id) => choices.find((item) => item.id === id)?.name || id), unitAmount: rule.unitAmount, deltaPerUnit: rule.deltaPerUnit,
      ...(rule.filterExpression ? { filterExpression: rule.filterExpression } : {}), ...(rule.includeSubtasks ? { includeSubtasks: true } : {}), ...(rule.useCheckStreakMultiplier ? { useCheckStreakMultiplier: true } : {}),
      ...(!original ? { change: 'create' as const } : !same(original, rule) ? { change: 'update' as const } : {}) };
  });
  return { id: crypto.randomUUID(), version: 1, skillId: 'achievement_rules', title: proposal.title, createdAt: now, status: 'pending', before: structuredClone(before), after, catalogRevision: achievementCatalogRevision(catalogs), preview };
}

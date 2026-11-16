/**
 * @file activitySetupMigration.ts
 * @input Explicit tag moves/merges, before/after catalogs and local reference snapshots
 * @output Immutable reference migrations, attribute transfer and human-reviewable impact
 * @pos Service (Settings Assistant Migration)
 * @updated 2026-11-15: Migrates identifiers and name filters without changing record contents or timing.
 * @updated 2026-11-16: Rejects ambiguous substring-filter rewrites and preserves independent task execution tags.
 */
import type { Activity, Category } from '../types';
import type { ActivitySetupMigrationEntry, ActivitySetupPlan, ActivitySetupState } from '../types/activitySetup';
import { parseFilterExpression } from '../utils/filterUtils';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export function mergeActivityAttributes(target: Activity['attributes'], source: Activity['attributes']): Activity['attributes'] {
  if (!source?.length) return target;
  const result = structuredClone(target ?? []);
  for (const attribute of source) {
    const existing = result.find((item) => item.id === attribute.id);
    if (!existing) { result.push({ ...structuredClone(attribute), order: result.length }); continue; }
    if (existing.type !== attribute.type || existing.name !== attribute.name) throw new Error('合并活动的属性 ID 含义冲突，请先在标签管理中处理属性映射。');
    for (const option of attribute.options ?? []) {
      const old = existing.options?.find((item) => item.id === option.id);
      if (old && !same(old, option)) throw new Error('合并活动的属性选项 ID 冲突，请先处理选项映射。');
      if (!old) existing.options = [...(existing.options ?? []), structuredClone(option)];
    }
  }
  return result;
}

export function buildActivityMigrationTransaction(plan: ActivitySetupPlan, beforeCore: ActivitySetupState, afterCore: ActivitySetupState, entries: ActivitySetupMigrationEntry[]) {
  const migrations = new Map((plan.migrations ?? []).map((item) => [item.sourceActivityId, item]));
  const afterActivities = afterCore.categories.flatMap((category) => category.activities.map((activity) => ({ category, activity })));
  const categoryTargets = new Map<string, string>();
  for (const category of beforeCore.categories) if (!afterCore.categories.some((item) => item.id === category.id)) {
    const targets = new Set(category.activities.map((activity) => migrations.get(activity.id)?.targetCategoryId).filter((id): id is string => !!id));
    if (targets.size === 1) categoryTargets.set(category.id, [...targets][0]);
  }
  const filters: { before: string; after: string }[] = [];
  const changedNames = new Set<string>();
  for (const category of beforeCore.categories) {
    const current = afterCore.categories.find((item) => item.id === category.id);
    if (!current || current.name !== category.name) changedNames.add(category.name);
    for (const activity of category.activities) {
      const target = afterActivities.find((item) => item.activity.id === activity.id);
      if (!target || target.category.id !== category.id || target.activity.name !== activity.name) { changedNames.add(category.name); changedNames.add(activity.name); }
    }
  }
  let namedReferences = false;
  const matches = (categories: Category[], word: string) => categories.flatMap((category) => category.activities
    .filter((activity) => [category.name, activity.name].some((name) => name.toLowerCase().includes(word.toLowerCase())))
    .map((activity) => activity.id));
  const rewriteExpression = (expression: string) => {
    const condition = parseFilterExpression(expression);
    if ([...condition.tags.flat(), ...condition.excludedTags].some((word) => [...changedNames].some((name) => name.toLowerCase().includes(word.toLowerCase())))) namedReferences = true;
    let changed = false;
    const expand = (word: string) => {
      const original = matches(beforeCore.categories, word);
      const targets = [...new Set(original.map((id) => migrations.get(id)?.targetActivityId ?? id))].filter((id) => afterActivities.some((item) => item.activity.id === id));
      const actual = matches(afterCore.categories, word);
      if (same([...targets].sort(), [...actual].sort())) return [word];
      if (!targets.length) throw new Error('删除后的名称筛选会匹配其他活动，请先明确筛选规则的替代范围。');
      const names = targets.map((id) => afterActivities.find((item) => item.activity.id === id)!.activity.name);
      if (names.some((name) => /\s/u.test(name))) throw new Error('迁移名称筛选的目标标签含空格，请先明确可用的筛选名称。');
      const rewritten = [...new Set(names.flatMap((name) => matches(afterCore.categories, name)))];
      if (!same(rewritten.sort(), [...targets].sort())) throw new Error('目标标签名称存在同名或包含关系，迁移会扩大筛选范围，请先明确可区分的标签名称。');
      changed = true; return [...new Set(names)];
    };
    condition.tags = condition.tags.map((group) => [...new Set(group.flatMap(expand))]);
    condition.excludedTags = [...new Set(condition.excludedTags.flatMap(expand))];
    if (!changed) return expression;
    const parts: string[] = [];
    const groups = [['tags', '#'], ['scopes', '%'], ['todos', '@'], ['notes', ''], ['reactions', '^']] as const;
    for (const [key, prefix] of groups) for (const group of condition[key]) parts.push(group.map((word) => `${prefix}${word}`).join(' OR '));
    const negatives = [['excludedTags', '#'], ['excludedScopes', '%'], ['excludedTodos', '@'], ['excludedNotes', ''], ['excludedReactions', '^']] as const;
    for (const [key, prefix] of negatives) for (const word of condition[key]) parts.push(`-${prefix}${word}`);
    const result = parts.join(' AND ');
    if (!filters.some((item) => item.before === expression && item.after === result)) filters.push({ before: expression, after: result });
    return result;
  };
  const oldIds = new Set(beforeCore.categories.flatMap((category) => category.activities.map((activity) => activity.id)));
  const newIds = new Set(afterActivities.map((item) => item.activity.id));
  const reference = (id: string) => {
    const target = migrations.get(id)?.targetActivityId ?? id;
    if (oldIds.has(id) && !newIds.has(target)) throw new Error('已引用的活动需要明确移动或合并目标，不能只删除标签定义。');
    return target;
  };
  const transform = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(transform);
    if (!record(value)) return value;
    const activityId = typeof value.activityId === 'string' ? value.activityId : typeof value.linkedActivityId === 'string' ? value.linkedActivityId : undefined;
    const migration = activityId ? migrations.get(activityId) : undefined;
    const target = migration && afterActivities.find((item) => item.activity.id === migration.targetActivityId)?.activity;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      // Execution-tag folders belong to their own library, even when IDs equal activity categories.
      if (key === 'executionTags' && 'isCompleted' in value) return [key, item];
      if ((key === 'filterExpression' || key.endsWith('FilterExpression')) && typeof item === 'string') return [key, rewriteExpression(item)];
      if (['activityId', 'linkedActivityId'].includes(key) && typeof item === 'string') return [key, reference(item)];
      if (['categoryId', 'linkedCategoryId'].includes(key) && typeof item === 'string') {
        if (key === 'categoryId' && ('isCompleted' in value || 'linkedActivityId' in value)) return [key, item];
        if (migration) return [key, migration.targetCategoryId];
        if (beforeCore.categories.some((category) => category.id === item) && !afterCore.categories.some((category) => category.id === item)) {
          const replacement = categoryTargets.get(item);
          if (!replacement) throw new Error('存在仅关联分类的配置，请先明确该分类的迁移目标。');
          return [key, replacement];
        }
      }
      if (['filterActivityIds', 'activityIds', 'relatedTagIds'].includes(key) || (key === 'targetIds' && value.targetType === 'activity')) {
        if (Array.isArray(item)) return [key, [...new Set(item.map((id) => typeof id === 'string' ? reference(id) : id))]];
      }
      if (target && key === 'activityName') return [key, target.name];
      if (migration && key === 'categoryName') return [key, afterCore.categories.find((item) => item.id === migration.targetCategoryId)?.name ?? item];
      if (target && key === 'activityIcon') return [key, target.icon];
      if (target && key === 'activityUiIcon') return [key, target.uiIcon];
      if (target && key === 'label' && item === migration?.sourceName) return [key, target.name];
      return [key, transform(item)];
    }));
  };
  const overrides: Record<string, unknown> = { categories: afterCore.categories, scopes: afterCore.scopes, todos: afterCore.todos,
    todoCategories: afterCore.todoCategories, lumostime_autoLinkRules: afterCore.autoLinkRules };
  const after = entries.map((entry) => {
    const original = Object.prototype.hasOwnProperty.call(overrides, entry.key) ? overrides[entry.key] : entry.value;
    let value = transform(original);
    if (entry.key === 'appRules' && record(original)) value = Object.fromEntries(Object.entries(original).map(([key, id]) => [key, typeof id === 'string' ? reference(id) : id]));
    if (entry.key === 'lumostime_timepal_filter_activities' && Array.isArray(original)) value = [...new Set(original.map((id) => typeof id === 'string' ? reference(id) : id))];
    if (entry.key.endsWith('FilterExpression') && typeof original === 'string') value = rewriteExpression(original);
    return { ...entry, value, ...(entry.kind === 'local' && !same(entry.value, value) ? { stored: entry.key.endsWith('FilterExpression') ? String(value) : JSON.stringify(value) } : {}) };
  });
  const count = (before: unknown, next: unknown) => Array.isArray(before) && Array.isArray(next)
    ? before.filter((item, index) => { const id = record(item) ? item.id : undefined; const other = id ? next.find((entry) => record(entry) && entry.id === id) : next[index]; return !same(item, other); }).length
    : same(before, next) ? 0 : 1;
  const impacts = entries.flatMap((entry, index) => ['categories', 'scopes', 'todoCategories'].includes(entry.key) ? []
    : !same(entry.value, after[index].value) ? [{ label: entry.label, count: Math.max(1, count(entry.value, after[index].value)) }] : []);
  const operations = (plan.migrations ?? []).map((item) => item.sourceActivityId === item.targetActivityId
    ? item.sourceCategoryId === item.targetCategoryId ? `重命名「${item.sourceName}」→「${item.targetName}」`
      : `移动「${item.sourceName}」：${beforeCore.categories.find((category) => category.id === item.sourceCategoryId)?.name} → ${afterCore.categories.find((category) => category.id === item.targetCategoryId)?.name}`
    : `合并「${item.sourceName}」→「${item.targetName}」，来源属性与选项保留到目标活动`);
  if (!operations.length) operations.push('更新标签体系并迁移受影响的历史引用和名称筛选');
  return { transaction: { before: structuredClone(entries), after }, review: { operations, impacts, filters }, requiresConfirmation: !!plan.migrations?.length || impacts.length > 0 || namedReferences };
}

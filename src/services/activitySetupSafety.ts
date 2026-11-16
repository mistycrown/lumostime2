/**
 * @file activitySetupSafety.ts
 * @updated 2026-11-16: Validates declared migration destinations instead of blocking every historical reference.
 * @updated 2026-11-15: Allows explicitly declared unused-tag deletion with live reference checks.
 * @updated 2026-11-09: Validates IDs within each entity type, matching the shipped study/dev defaults.
 * @input Before/after setup state and local rule dependencies
 * @output Fail-closed checks for stable references, metadata and name-based statistics
 * @pos Service (Settings Assistant Safety)
 * @updated 2026-11-09: Rejects implicit migrations and renames that change saved filter matching.
 */
import type { ActivitySetupDeletion, ActivitySetupMigration, ActivitySetupState } from '../types/activitySetup';
import { mergeActivityAttributes } from './activitySetupMigration';
import { parseFilterExpression } from '../utils/filterUtils';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const metadata = (item: object, editable: string[]) => Object.fromEntries(
  Object.entries(item).filter(([key]) => !editable.includes(key)).sort(([a], [b]) => a.localeCompare(b))
);

export const activitySetupIdentityKey = (kind: string, id: string) => JSON.stringify([kind, id]);
export const activitySetupIdentityGroups = (state: ActivitySetupState) => [
  { kind: 'category', label: '标签分类', items: state.categories },
  { kind: 'activity', label: '活动标签', items: state.categories.flatMap((category) => category.activities) },
  { kind: 'scope', label: '领域', items: state.scopes },
  { kind: 'todoCategory', label: '待办分类', items: state.todoCategories },
  { kind: 'todo', label: '待办', items: state.todos }
] as const;

/** Forward changes allow whitelisted edits and explicitly declared category/activity removals. */
function assertStableStructure(before: ActivitySetupState, after: ActivitySetupState, deletions: ActivitySetupDeletion[], migrations: ActivitySetupMigration[]) {
  const deletedCategories = new Set(deletions.filter((item) => item.kind === 'category').map((item) => item.id));
  const deletedActivities = new Set(deletions.filter((item) => item.kind === 'activity').map((item) => item.id));
  for (const category of before.categories) if (deletedCategories.has(category.id)) category.activities.forEach((activity) => {
    if (!migrations.some((item) => item.sourceActivityId === activity.id && item.targetActivityId === activity.id)) deletedActivities.add(activity.id);
  });
  for (const migration of migrations) {
    if (!before.categories.some((category) => category.id === migration.sourceCategoryId && category.activities.some((activity) => activity.id === migration.sourceActivityId))
      || !after.categories.some((category) => category.id === migration.targetCategoryId && category.activities.some((activity) => activity.id === migration.targetActivityId))) throw new Error('迁移来源或目标与实际标签结构不一致。');
  }
  if (after.categories.some((category) => deletedCategories.has(category.id) || category.activities.some((activity) => deletedActivities.has(activity.id)))) {
    throw new Error('删除清单中的对象仍存在于方案中，不能删除并迁移同一标签。');
  }
  for (const group of activitySetupIdentityGroups(after)) {
    const ids = group.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) throw new Error(`${group.label}中存在重复对象 ID，不能保存。`);
  }
  const preserve = (old: { id: string }, next: { id: string } | undefined, editable: string[]) => {
    if (!next) throw new Error('此设置助手不能删除或迁移已有对象，请到标签管理中处理。');
    if (!same(metadata(old, editable), metadata(next, editable))) {
      throw new Error('方案试图修改历史数据依赖的属性、归档或进度信息，不能保存。');
    }
  };
  for (const category of before.categories) {
    const next = after.categories.find((item) => item.id === category.id);
    if (next || !deletedCategories.has(category.id)) preserve(category, next, ['name', 'icon', 'uiIcon', 'activities']);
    for (const activity of category.activities) {
      if (deletedActivities.has(activity.id) && !after.categories.some((item) => item.activities.some((entry) => entry.id === activity.id))) continue;
      const migration = migrations.find((item) => item.sourceActivityId === activity.id);
      const destination = migration ? after.categories.find((item) => item.id === migration.targetCategoryId) : next;
      if (migration && migration.sourceActivityId !== migration.targetActivityId) continue;
      const target = destination?.activities.find((item) => item.id === activity.id);
      const merged = migrations.filter((item) => item.targetActivityId === activity.id && item.sourceActivityId !== item.targetActivityId);
      preserve(activity, target, ['name', 'icon', 'uiIcon', ...(merged.length ? ['attributes'] : [])]);
      if (merged.length) {
        let attributes = activity.attributes;
        for (const item of merged) attributes = mergeActivityAttributes(attributes, before.categories.flatMap((entry) => entry.activities).find((entry) => entry.id === item.sourceActivityId)?.attributes);
        if (!same(attributes, target?.attributes)) throw new Error('合并后的属性定义与来源不一致。');
      }
    }
  }
  for (const collection of ['scopes', 'todoCategories', 'todos'] as const) {
    const editable = collection === 'todos'
      ? ['title', 'icon', 'uiIcon', 'categoryId', 'linkedCategoryId', 'linkedActivityId', 'defaultScopeIds']
      : ['name', 'icon', 'uiIcon'];
    for (const item of before[collection]) {
      preserve(item, after[collection].find((next) => next.id === item.id), editable);
    }
  }
}

function collectExpressions(value: unknown, result: Set<string>) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectExpressions(item, result));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key.endsWith('FilterExpression') || key === 'filterExpression') {
        if (typeof item === 'string' && item.trim()) result.add(item);
      } else if (item && typeof item === 'object') collectExpressions(item, result);
    }
  }
}

/** Projects availability only; original records and private fields never enter model context. */
export function inspectActivitySetupDeletions(state: ActivitySetupState, dependencies: unknown[]) {
  const references = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === 'string') references.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  dependencies.forEach(collect);
  const expressions = new Set<string>(); dependencies.forEach((item) => collectExpressions(item, expressions));
  const keywords = [...expressions].map(parseFilterExpression).flatMap((item) => [...item.tags.flat(), ...item.excludedTags]).map((word) => word.toLowerCase());
  const status = (id: string, name: string, used: boolean) => {
    if (used || references.has(id)) return { canDelete: false, requiresMigration: true, reason: '已有引用，可在明确移动或合并目标后手动确认迁移' };
    if (keywords.some((word) => name.toLowerCase().includes(word))) return { canDelete: false, requiresMigration: true, reason: '名称筛选引用了该标签，需展示筛选迁移后确认' };
    return { canDelete: true };
  };
  const activities = Object.fromEntries(state.categories.flatMap((category) => category.activities.map((activity) => [activity.id,
    status(activity.id, activity.name, state.todos.some((todo) => todo.linkedActivityId === activity.id))])));
  const categories = Object.fromEntries(state.categories.map((category) => [category.id,
    status(category.id, category.name, state.todos.some((todo) => todo.linkedCategoryId === category.id) || category.activities.some((activity) => !activities[activity.id].canDelete))]));
  return { categories, activities };
}

export function assertActivitySetupHistorySafe(
  before: ActivitySetupState, after: ActivitySetupState, dependencies: unknown[], undo = false, deletions: ActivitySetupDeletion[] = [], migrations: ActivitySetupMigration[] = [], migrateFilters = false
) {
  // Validate the original forward direction even when restoring an earlier state.
  assertStableStructure(undo ? after : before, undo ? before : after, deletions, migrations);
  const remainingCategories = new Set(after.categories.map((item) => item.id));
  const remainingActivities = new Set(after.categories.flatMap((item) => item.activities.map((activity) => activity.id)));
  const removedCategories = new Set(before.categories.filter((item) => !remainingCategories.has(item.id)).map((item) => item.id));
  const removedActivities = new Set(before.categories.flatMap((item) => item.activities).filter((item) => !remainingActivities.has(item.id)).map((item) => item.id));
  const migratedSources = new Set(migrations.map((item) => item.sourceActivityId));
  const removed = new Set([...removedCategories, ...removedActivities].filter((id) => !migratedSources.has(id)));
  const referencesRemoved = (value: unknown): boolean => typeof value === 'string' ? removed.has(value)
    : Array.isArray(value) ? value.some(referencesRemoved)
      : !!value && typeof value === 'object' && Object.values(value).some(referencesRemoved);
  if (!migrateFilters && removed.size && (dependencies.some(referencesRemoved)
    || after.todos.some((todo) => removedActivities.has(todo.linkedActivityId || '') || removedCategories.has(todo.linkedCategoryId || ''))
    || after.autoLinkRules.some((rule) => removedActivities.has(rule.activityId)))) {
    throw new Error('标签仍被历史记录、计时、待办或其他配置使用，请先处理关联，不能直接删除。');
  }
  const expressions = new Set<string>();
  collectExpressions(dependencies, expressions);
  const conditions = [...expressions].map(parseFilterExpression);
  const keywords = {
    tags: conditions.flatMap((item) => [...item.tags.flat(), ...item.excludedTags]),
    scopes: conditions.flatMap((item) => [...item.scopes.flat(), ...item.excludedScopes]),
    todos: conditions.flatMap((item) => [...item.todos.flat(), ...item.excludedTodos])
  };
  const checkName = (oldName: string, newName: string, kind: keyof typeof keywords) => {
    if (oldName === newName || (kind === 'tags' && migrateFilters)) return;
    if (keywords[kind].some((word) => {
      const keyword = word.toLowerCase();
      return oldName.toLowerCase().includes(keyword) !== newName.toLowerCase().includes(keyword);
    })) {
      throw new Error(`“${oldName}”的修改会影响现有名称筛选规则，可能改变历史统计；请先在对应规则中处理引用。`);
    }
  };
  for (const category of before.categories) {
    const next = after.categories.find((item) => item.id === category.id);
    checkName(category.name, next?.name ?? '', 'tags');
    for (const activity of category.activities) {
      checkName(activity.name, next?.activities.find((item) => item.id === activity.id)?.name ?? '', 'tags');
    }
  }
  for (const scope of before.scopes) checkName(scope.name, after.scopes.find((item) => item.id === scope.id)?.name ?? '', 'scopes');
  for (const category of before.todoCategories) checkName(category.name, after.todoCategories.find((item) => item.id === category.id)?.name ?? '', 'todos');
  for (const todo of before.todos) checkName(todo.title, after.todos.find((item) => item.id === todo.id)?.title ?? '', 'todos');
}

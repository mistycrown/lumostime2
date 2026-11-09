/**
 * @file activitySetupSafety.ts
 * @updated 2026-11-09: Validates IDs within each entity type, matching the shipped study/dev defaults.
 * @input Before/after setup state and local rule dependencies
 * @output Fail-closed checks for stable references, metadata and name-based statistics
 * @pos Service (Settings Assistant Safety)
 * @updated 2026-11-09: Rejects implicit migrations and renames that change saved filter matching.
 */
import type { ActivitySetupState } from '../types/activitySetup';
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

/** Only additions and the proposal's whitelisted fields may change in a forward plan. */
function assertStableStructure(before: ActivitySetupState, after: ActivitySetupState) {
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
    preserve(category, next, ['name', 'icon', 'uiIcon', 'activities']);
    for (const activity of category.activities) {
      preserve(activity, next!.activities.find((item) => item.id === activity.id), ['name', 'icon', 'uiIcon']);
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

export function assertActivitySetupHistorySafe(
  before: ActivitySetupState, after: ActivitySetupState, dependencies: unknown[], undo = false
) {
  // Validate the original forward direction even when restoring an earlier state.
  assertStableStructure(undo ? after : before, undo ? before : after);
  const expressions = new Set<string>();
  collectExpressions(dependencies, expressions);
  const conditions = [...expressions].map(parseFilterExpression);
  const keywords = {
    tags: conditions.flatMap((item) => [...item.tags.flat(), ...item.excludedTags]),
    scopes: conditions.flatMap((item) => [...item.scopes.flat(), ...item.excludedScopes]),
    todos: conditions.flatMap((item) => [...item.todos.flat(), ...item.excludedTodos])
  };
  const checkName = (oldName: string, newName: string, kind: keyof typeof keywords) => {
    if (oldName === newName) return;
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

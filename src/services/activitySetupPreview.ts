/**
 * @file activitySetupPreview.ts
 * @updated 2026-11-18: Selects changed rows while retaining only necessary hierarchy context.
 * @updated 2026-11-16: Omits invented fallback icons from todo rows while retaining legacy task icons.
 * @updated 2026-11-16: Marks moved activities as updates rather than deletions or new objects.
 * @updated 2026-11-15: Lists removed categories and all removed activities beside the final system.
 * @input Live structure or saved proposal state plus stable plan changes
 * @output Complete display-only hierarchies with typed change markers, without task notes or private fields
 * @pos Service (Settings Assistant Presentation)
 * @updated 2026-11-09: Builds full-system previews and reconstructs legacy plans without applying any writes.
 */
import type { Category, TodoItem } from '../types';
import type { ActivitySetupPlan, ActivitySetupPreview, ActivitySetupPreviewEntity, ActivitySetupState } from '../types/activitySetup';
import { activitySetupIdentityKey } from './activitySetupSafety';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const categoryMetadata = (item: Category | null) => item && { name: item.name, icon: item.icon, uiIcon: item.uiIcon };
const fallbackIcons: Record<string, string | undefined> = { category: '📁', activity: '⏱️', scope: '🌱', todoCategory: '📁', todo: undefined };
type Named = { id: string; name?: string; title?: string; icon?: string; uiIcon?: string; isArchived?: boolean };

/** Keeps unchanged ancestors as context, without pulling in unrelated siblings or descendants. */
export function selectActivitySetupPreviewChanges(preview: ActivitySetupPreview): ActivitySetupPreview {
  return {
    ...preview,
    categories: preview.categories.map((category) => ({ ...category, activities: category.activities.filter((item) => item.change) }))
      .filter((category) => category.change || category.activities.length),
    scopes: preview.scopes.filter((scope) => scope.change),
    todoCategories: preview.todoCategories.map((category) => {
      const included = new Set<number>();
      const ancestors: { index: number; depth: number }[] = [];
      category.todos.forEach((todo, index) => {
        while (ancestors.length && ancestors[ancestors.length - 1].depth >= todo.depth) ancestors.pop();
        if (todo.change) { included.add(index); ancestors.forEach((parent) => included.add(parent.index)); }
        ancestors.push({ index, depth: todo.depth });
      });
      return { ...category, todos: category.todos.filter((_todo, index) => included.has(index)) };
    }).filter((category) => category.change || category.todos.length),
    links: preview.links.map((link) => ({ ...link,
      scopes: link.scopes.filter((scope) => scope.change || link.activity.change)
    })).filter((link) => link.scopes.length)
  };
}

export function buildActivitySetupPreview(state: ActivitySetupState, plan: ActivitySetupPlan): ActivitySetupPreview {
  const after = structuredClone(state);
  const finalCategories = new Map(state.categories.map((category) => [category.id, category]));
  const changedCategoryIds = new Set(plan.changes.filter((change) => change.collection === 'categories').map((change) => change.id));
  const oldActivities = new Map(state.categories.filter((category) => !changedCategoryIds.has(category.id)).flatMap((category) => category.activities.map((activity) => [activity.id, activity] as const)));
  for (const change of plan.changes.filter((item) => item.collection === 'categories')) {
    const old = change.before as Category | null; const next = change.after as Category | null;
    for (const activity of old?.activities ?? []) oldActivities.set(activity.id, activity);
    if (next) finalCategories.set(next.id, next); else finalCategories.delete(change.id);
  }
  const remainingActivities = new Set([...finalCategories.values()].flatMap((category) => category.activities.map((activity) => activity.id)));
  const before = new Map<string, Named | null>();
  const removed: NonNullable<ActivitySetupPreview['removed']> = [];
  for (const change of plan.changes) {
    const kind = { categories: 'category', scopes: 'scope', todoCategories: 'todoCategory', todos: 'todo' }[change.collection];
    const old = change.before as Named | null;
    const target = change.after as Named | null;
    const values = after[change.collection] as Named[];
    const index = values.findIndex((item) => item.id === change.id);
    if (target && index < 0) values.push(structuredClone(target));
    else if (target) values[index] = structuredClone(target);
    else if (index >= 0) values.splice(index, 1);
    if (change.collection === 'categories') {
      const category = target as Category | null; const previous = old as Category | null;
      if (previous && !category) removed.push({ id: previous.id, name: previous.name, icon: previous.icon, uiIcon: previous.uiIcon, kind: 'category' });
      for (const activity of previous?.activities ?? []) if (!remainingActivities.has(activity.id)) {
        removed.push({ id: activity.id, name: activity.name, icon: activity.icon, uiIcon: activity.uiIcon, kind: 'activity' });
      }
      if (!same(categoryMetadata(previous), categoryMetadata(category))) before.set(activitySetupIdentityKey(kind, change.id), previous);
      for (const activity of category?.activities ?? []) {
        const original = previous?.activities.find((item) => item.id === activity.id) ?? oldActivities.get(activity.id) ?? null;
        if (!same(original, activity) || plan.migrations?.some((item) => item.targetActivityId === activity.id)) before.set(activitySetupIdentityKey('activity', activity.id), original);
      }
    } else before.set(activitySetupIdentityKey(kind, change.id), old);
  }
  after.autoLinkRules = structuredClone(plan.rulesAfter);
  const entity = (item: Named, kind: string): ActivitySetupPreviewEntity => {
    const identity = activitySetupIdentityKey(kind, item.id); const previous = before.get(identity);
    const name = item.name ?? item.title ?? '';
    const icon = item.icon || fallbackIcons[kind];
    return { id: item.id, name, ...(icon ? { icon } : {}), ...(item.uiIcon ? { uiIcon: item.uiIcon } : {}),
      ...(item.isArchived ? { isArchived: true } : {}),
      ...(before.has(identity) ? { change: previous ? 'update' as const : 'create' as const } : {}),
      ...(previous && (previous.name ?? previous.title) !== name ? { previousName: previous.name ?? previous.title } : {}) };
  };
  const activities = new Map(after.categories.flatMap((category) => category.activities.map((item) => [item.id, entity(item, 'activity')] as const)));
  const scopes = new Map(after.scopes.map((item) => [item.id, entity(item, 'scope')]));
  const taskById = new Map(after.todos.map((todo) => [todo.id, todo]));
  const associations = (todo: TodoItem) => {
    let activityId = todo.linkedActivityId; let scopeIds = todo.defaultScopeIds; let current = todo;
    const visited = new Set<string>();
    while (current.parentTodoId && !visited.has(current.id) && (!activityId || scopeIds === undefined)) {
      visited.add(current.id); const parent = taskById.get(current.parentTodoId); if (!parent) break;
      activityId ||= parent.linkedActivityId; scopeIds ??= parent.defaultScopeIds; current = parent;
    }
    return { activityId, scopeIds: scopeIds ?? [] };
  };
  const missing = (id: string, name: string): ActivitySetupPreviewEntity => ({ id, name });
  const taskGroups = [...after.todoCategories];
  for (const todo of after.todos) {
    if (!taskGroups.some((category) => category.id === todo.categoryId)) taskGroups.push({ id: todo.categoryId, name: '未分类待办', icon: '' });
  }
  const todoCategories = taskGroups.map((category) => {
    const tasks = after.todos.filter((todo) => todo.categoryId === category.id);
    const ids = new Set(tasks.map((todo) => todo.id)); const visited = new Set<string>();
    const children = new Map<string, TodoItem[]>();
    for (const todo of tasks) if (todo.parentTodoId && todo.parentTodoId !== todo.id && ids.has(todo.parentTodoId)) {
      children.set(todo.parentTodoId, [...(children.get(todo.parentTodoId) ?? []), todo]);
    }
    const rows: ActivitySetupPreview['todoCategories'][number]['todos'] = [];
    const append = (root: TodoItem) => {
      const queue = [{ todo: root, depth: 0 }];
      while (queue.length) {
        const { todo, depth } = queue.pop()!; if (visited.has(todo.id)) continue; visited.add(todo.id);
        const association = associations(todo);
        rows.push({ ...entity(todo, 'todo'), depth,
          ...(todo.isCompleted ? { isCompleted: true } : {}),
          ...(association.activityId ? { activity: activities.get(association.activityId) ?? missing(association.activityId, '未找到的活动') } : {}),
          scopes: association.scopeIds.map((id) => scopes.get(id) ?? missing(id, '未找到的领域')) });
        queue.push(...(children.get(todo.id) ?? []).map((child) => ({ todo: child, depth: depth + 1 })).reverse());
      }
    };
    tasks.filter((todo) => !todo.parentTodoId || todo.parentTodoId === todo.id || !ids.has(todo.parentTodoId)).forEach(append);
    tasks.filter((todo) => !visited.has(todo.id)).forEach(append);
    return { ...entity(category, 'todoCategory'), todos: rows };
  });
  const links: ActivitySetupPreview['links'] = [];
  for (const rule of after.autoLinkRules) {
    let group = links.find((item) => item.activity.id === rule.activityId);
    if (!group) { group = { activity: activities.get(rule.activityId) ?? missing(rule.activityId, '未找到的活动'), scopes: [] }; links.push(group); }
    const original = plan.rulesBefore.find((item) => item.id === rule.id);
    group.scopes.push({ ...(scopes.get(rule.scopeId) ?? missing(rule.scopeId, '未找到的领域')), ruleId: rule.id,
      ...(!same(original, rule) ? { change: original ? 'update' as const : 'create' as const } : { change: undefined }) });
  }
  return {
    categories: after.categories.map((category) => ({ ...entity(category, 'category'), activities: category.activities.map((item) => entity(item, 'activity')) })),
    scopes: after.scopes.map((scope) => entity(scope, 'scope')), todoCategories, links, ...(removed.length ? { removed } : {})
  };
}

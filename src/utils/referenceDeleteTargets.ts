/**
 * @file referenceDeleteTargets.ts
 * @input Todo collection, todo categories, excluded IDs and migration target search text
 * @output Category-grouped, selectable migration targets and parent-child search groups
 * @pos Utility (Reference deletion)
 * @updated 2026-11-25: Groups todo migration targets by their todo category.
 * @updated 2026-10-16: Keeps parent context and child order in deletion migration pickers.
 */
import type { TodoCategory, TodoItem } from '../types';
import { buildTodoTreeItems } from './todoHierarchyUtils';

export interface ReferenceDeleteTargetSection {
  id: string;
  name: string;
  icon?: string;
}

export interface ReferenceDeleteTarget {
  id: string;
  name: string;
  icon?: string;
  parentId?: string;
  selectable?: boolean;
  sectionId?: string;
  sectionName?: string;
  sectionIcon?: string;
}

export interface ReferenceDeleteTargetGroup {
  target: ReferenceDeleteTarget;
  children: ReferenceDeleteTarget[];
  section?: ReferenceDeleteTargetSection;
}

const UNCATEGORIZED_SECTION: ReferenceDeleteTargetSection = { id: '__uncategorized__', name: '未分类' };

export const getTodoReferenceDeleteTargets = (
  todos: TodoItem[],
  excludedIds: string[] = [],
  categories: TodoCategory[] = []
): ReferenceDeleteTarget[] => {
  const excluded = new Set(excludedIds);
  const available = (todo: TodoItem) => !todo.isCompleted && !excluded.has(todo.id);
  const treeItems = buildTodoTreeItems(todos);
  const collectTargets = (
    todo: TodoItem,
    children: TodoItem[],
    sectionFields: Pick<ReferenceDeleteTarget, 'sectionId' | 'sectionName' | 'sectionIcon'>
  ): ReferenceDeleteTarget[] => [
    { id: todo.id, name: todo.title, selectable: available(todo), ...sectionFields },
    ...children.map((child) => ({
      id: child.id,
      name: child.title,
      parentId: todo.id,
      ...sectionFields
    }))
  ];

  if (categories.length === 0) {
    return treeItems.flatMap(({ todo, children }) => {
      const candidates = children.filter(available);
      if (!available(todo) && candidates.length === 0) return [];
      return collectTargets(todo, candidates, {});
    });
  }

  const sectionById = new Map<string, ReferenceDeleteTargetSection>(
    categories.map((category) => [category.id, { id: category.id, name: category.name, icon: category.icon }])
  );
  const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));
  const sections = new Map<string, { section: ReferenceDeleteTargetSection; order: number; targets: ReferenceDeleteTarget[] }>();

  treeItems.forEach(({ todo, children }) => {
    const candidates = children.filter(available);
    if (!available(todo) && candidates.length === 0) return;

    const section = sectionById.get(todo.categoryId) || UNCATEGORIZED_SECTION;
    let bucket = sections.get(section.id);
    if (!bucket) {
      bucket = {
        section,
        order: categoryOrder.get(todo.categoryId) ?? Number.MAX_SAFE_INTEGER,
        targets: []
      };
      sections.set(section.id, bucket);
    }
    bucket.targets.push(...collectTargets(todo, candidates, {
      sectionId: section.id,
      sectionName: section.name,
      sectionIcon: section.icon
    }));
  });

  return Array.from(sections.values())
    .sort((left, right) => left.order - right.order)
    .flatMap((bucket) => bucket.targets);
};

export const getReferenceDeleteTargetGroups = (
  targets: ReferenceDeleteTarget[],
  search: string
): ReferenceDeleteTargetGroup[] => {
  const ids = new Set(targets.map((target) => target.id));
  const children = new Map<string, ReferenceDeleteTarget[]>();
  const roots: ReferenceDeleteTarget[] = [];
  targets.forEach((target) => {
    if (target.parentId && target.parentId !== target.id && ids.has(target.parentId)) {
      children.set(target.parentId, [...(children.get(target.parentId) || []), target]);
    } else {
      roots.push(target);
    }
  });
  const query = search.trim().toLocaleLowerCase();
  return roots.flatMap((target) => {
    const allChildren = children.get(target.id) || [];
    const matchedChildren = !query || target.name.toLocaleLowerCase().includes(query)
      ? allChildren
      : allChildren.filter((child) => child.name.toLocaleLowerCase().includes(query));
    if (query && !target.name.toLocaleLowerCase().includes(query) && matchedChildren.length === 0) return [];
    const section = target.sectionId
      ? { id: target.sectionId, name: target.sectionName || '', icon: target.sectionIcon }
      : undefined;
    return [{ target, children: matchedChildren, section }];
  });
};

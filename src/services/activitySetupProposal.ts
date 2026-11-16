/**
 * @file activitySetupProposal.ts
 * @updated 2026-11-16: Keeps todo proposals iconless while preserving legacy task icons on updates.
 * @updated 2026-11-16: Enables confirmed cross-category moves and merges with historical attribute preservation.
 * @updated 2026-11-15: Builds explicit moves and merges with stable identifiers and transferred attributes.
 * @updated 2026-11-15: Builds explicit unused-tag removals and reversible before/after changes.
 * @updated 2026-11-15: Accepts id-only existing entities and reports exact proposal field errors.
 * @updated 2026-11-09: Persists a full display-only system snapshot alongside each new proposal.
 * @updated 2026-11-09: Separates edited identities and reference lookup by entity type without rewriting old IDs.
 * @updated 2026-11-09: Checks forward and restored plans for stable IDs, parents and historical attribute metadata.
 * @input Model proposals and the user's current activity-system structure
 * @output Validated references and deterministic, non-destructive previews
 * @pos Service (Settings Assistant Skills)
 * @updated 2026-11-08: Builds stable dual-icon changes while preserving existing domain metadata.
 */
import type { Activity, Category, Scope, TodoCategory, TodoItem } from '../types';
import type { ActivitySetupDeletion, ActivitySetupEntity, ActivitySetupMigration, ActivitySetupPlan, ActivitySetupProposal, ActivitySetupState, ActivitySetupTodoEntity } from '../types/activitySetup';
import { mergeActivityAttributes } from './activitySetupMigration';
import { validateActivitySetupIcons } from './activitySetupIcons';
import { activitySetupIdentityKey, assertActivitySetupHistorySafe } from './activitySetupSafety';
import { buildActivitySetupPreview } from './activitySetupPreview';

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key));
const string = (value: unknown, max = 120): value is string => typeof value === 'string' && !!value.trim() && value.length <= max;
const invalid = (path: string, expected: string): never => { throw new Error(`活动体系方案格式无效（${path}：${expected}），请重新生成。`); };
const list = (value: unknown, max: number, path: string): unknown[] => Array.isArray(value) && value.length <= max ? value : invalid(path, `必须是最多 ${max} 项的数组`);

export function parseActivitySetupProposal(value: unknown): ActivitySetupProposal {
  if (!object(value) || !only(value, ['title', 'categories', 'scopes', 'todoCategories', 'todos', 'links', 'deletions', 'merges'])) return invalid('proposal', '仅支持 title、categories、scopes、todoCategories、todos、links、deletions、merges');
  if (!string(value.title)) return invalid('title', '必须是非空字符串，最多 120 字符');
  const entity = (raw: unknown, path: string, extras: string[] = []): ActivitySetupEntity => {
    if (!object(raw) || !only(raw, ['ref', 'id', 'name', 'icon', 'uiIcon', ...extras])) return invalid(path, '必须是对象且不能包含未支持的字段');
    if (raw.id !== undefined && !string(raw.id, 150)) return invalid(`${path}.id`, '必须是已有对象的非空真实 ID，最多 150 字符');
    // Only an explicit existing ID can replace an omitted ref; never infer identity from a name.
    const ref = raw.ref === undefined ? raw.id : raw.ref;
    if (!string(ref, 100) || !/^[a-zA-Z0-9_-]+$/.test(ref)) return invalid(`${path}.ref`, '新增对象必须提供唯一 ref（1–100 位字母、数字、下划线或连字符）；已有对象可省略并使用符合此格式的 id');
    if (!string(raw.name)) return invalid(`${path}.name`, '必须是非空字符串，最多 120 字符');
    try { validateActivitySetupIcons(raw.icon, raw.uiIcon); }
    catch (error) { return invalid(`${path}.icon/uiIcon`, error instanceof Error ? error.message : '请提供 emoji 和目录中的合法 uiicon'); }
    return { ref, ...(raw.id ? { id: raw.id as string } : {}), name: raw.name.trim(), icon: raw.icon as string, uiIcon: raw.uiIcon as string };
  };
  const categories = list(value.categories ?? [], 12, 'categories').map((raw, index) => {
    const path = `categories[${index}]`;
    const item = entity(raw, path, ['activities']);
    return { ...item, activities: list((raw as Record<string, unknown>).activities ?? [], 24, `${path}.activities`).map((entry, child) => entity(entry, `${path}.activities[${child}]`)) };
  });
  const scopes = list(value.scopes ?? [], 16, 'scopes').map((raw, index) => entity(raw, `scopes[${index}]`));
  const todoCategories = list(value.todoCategories ?? [], 16, 'todoCategories').map((raw, index) => entity(raw, `todoCategories[${index}]`));
  const todos = list(value.todos ?? [], 30, 'todos').map((raw, index): ActivitySetupTodoEntity => {
    const path = `todos[${index}]`;
    if (!object(raw) || !only(raw, ['ref', 'id', 'name', 'categoryRef', 'activityRef', 'scopeRefs'])) return invalid(path, '待办仅支持 ref、id、name、categoryRef、activityRef 和 scopeRefs，不设置图标');
    if (raw.id !== undefined && !string(raw.id, 150)) return invalid(`${path}.id`, '必须是已有对象的非空真实 ID，最多 150 字符');
    const ref = raw.ref === undefined ? raw.id : raw.ref;
    if (!string(ref, 100) || !/^[a-zA-Z0-9_-]+$/.test(ref)) return invalid(`${path}.ref`, '新增待办必须提供唯一 ref（1–100 位字母、数字、下划线或连字符）；已有待办可省略并使用符合此格式的 id');
    if (!string(raw.name)) return invalid(`${path}.name`, '必须是非空字符串，最多 120 字符');
    if (!string(raw.categoryRef, 150)) return invalid(`${path}.categoryRef`, '必须引用待办分类的 ref 或真实 ID');
    if (raw.activityRef !== undefined && !string(raw.activityRef, 150)) return invalid(`${path}.activityRef`, '必须引用活动的 ref 或真实 ID');
    const scopeRefs = list(raw.scopeRefs ?? [], 16, `${path}.scopeRefs`);
    if (scopeRefs.some((ref) => !string(ref, 150))) return invalid(`${path}.scopeRefs`, '每项必须引用领域的 ref 或真实 ID');
    return { ref, ...(raw.id ? { id: raw.id as string } : {}), name: raw.name.trim(), categoryRef: raw.categoryRef, ...(raw.activityRef ? { activityRef: raw.activityRef as string } : {}), scopeRefs: scopeRefs as string[] };
  });
  const links = list(value.links ?? [], 60, 'links').map((raw, index) => {
    if (!object(raw) || !only(raw, ['activityRef', 'scopeRef']) || !string(raw.activityRef, 150) || !string(raw.scopeRef, 150)) return invalid(`links[${index}]`, '仅支持非空 activityRef 和 scopeRef，引用对应类型的 ref 或真实 ID');
    return { activityRef: raw.activityRef, scopeRef: raw.scopeRef };
  });
  const entries = [...categories, ...categories.flatMap((category) => category.activities), ...scopes, ...todoCategories, ...todos];
  const merges = list(value.merges ?? [], 40, 'merges').map((raw, index) => {
    if (!object(raw) || !only(raw, ['sourceActivityId', 'targetActivityRef']) || !string(raw.sourceActivityId, 150) || !string(raw.targetActivityRef, 150)) return invalid(`merges[${index}]`, '提供 sourceActivityId 和 targetActivityRef，引用真实来源活动及方案目标活动');
    return { sourceActivityId: raw.sourceActivityId, targetActivityRef: raw.targetActivityRef };
  });
  const deletions = list(value.deletions ?? [], 80, 'deletions').map((raw, index): ActivitySetupDeletion => {
    if (!object(raw) || !only(raw, ['kind', 'id']) || (raw.kind !== 'category' && raw.kind !== 'activity') || !string(raw.id, 150)) return invalid(`deletions[${index}]`, '仅允许 kind=category/activity 和已有对象的真实 id');
    return { kind: raw.kind, id: raw.id };
  });
  if (new Set(deletions.map((item) => activitySetupIdentityKey(item.kind, item.id))).size !== deletions.length) return invalid('deletions', '同一对象不能重复删除');
  if (entries.length + deletions.length + merges.length > 80 || (!entries.length && !links.length && !deletions.length && !merges.length)) return invalid('proposal', '方案须非空且对象总数不能超过 80');
  if (new Set(entries.map((item) => item.ref)).size !== entries.length) return invalid('ref', '本方案内 ref 必须唯一；不同类型的已有对象 ID 相同时，请提供不同的显式 ref');
  return { title: value.title.trim(), categories, scopes, todoCategories, todos, links, ...(deletions.length ? { deletions } : {}), ...(merges.length ? { merges } : {}) };
}

export async function activitySetupRevision(state: ActivitySetupState): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(state)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function buildActivitySetupPlan(state: ActivitySetupState, raw: unknown): Promise<ActivitySetupPlan> {
  const proposal = parseActivitySetupProposal(raw);
  const next: ActivitySetupState = structuredClone(state);
  const refs = new Map<string, { id: string; kind: string; categoryId?: string }>();
  const editedIds = new Set<string>();
  const existingIds = new Set([...state.categories, ...state.scopes, ...state.todoCategories, ...state.todos, ...state.categories.flatMap((category) => category.activities)].map((item) => item.id));
  const register = (item: { ref: string; id?: string; name: string }, kind: string, existing: { id: string; name?: string; title?: string }[], categoryId?: string) => {
    if (item.id && !(kind === 'activity' ? next.categories.flatMap((entry) => entry.activities) : existing).some((entry) => entry.id === item.id)) throw new Error(`找不到要修改的对象：${item.name}`);
    if (existing.some((entry) => entry.id !== item.id && (entry.name || entry.title)?.trim() === item.name)) throw new Error(`已有同名对象“${item.name}”，请指定其 ID 或改名。`);
    if (existingIds.has(item.ref) && item.id !== item.ref) throw new Error('临时引用与现有对象 ID 冲突，请重新生成。');
    const id = item.id || `setup-${crypto.randomUUID()}`;
    const identity = activitySetupIdentityKey(kind, id);
    if (editedIds.has(identity)) throw new Error('同一对象不能在方案中重复修改，请合并后重新生成。');
    editedIds.add(identity);
    refs.set(item.ref, { id, kind, ...(categoryId ? { categoryId } : {}) });
    return id;
  };
  const upsert = <T extends { id: string }>(items: T[], item: T) => {
    const index = items.findIndex((entry) => entry.id === item.id);
    if (index === -1) items.push(item); else items[index] = item;
  };
  const summary: ActivitySetupPlan['summary'] = [];
  const describe = (item: ActivitySetupEntity, label: string, detail?: string, oldName?: string) => {
    const description = [oldName && oldName !== item.name ? `原名：${oldName}` : '', detail].filter(Boolean).join('；');
    summary.push({ label: `${label}：${item.name}`, icon: item.icon, uiIcon: item.uiIcon, action: item.id ? 'update' : 'create', ...(description ? { detail: description } : {}) });
  };
  for (const item of proposal.categories) {
    const id = register(item, 'category', next.categories);
    const before = next.categories.find((entry) => entry.id === id);
    const category: Category = { ...(before || { activities: [], themeColor: '#78716c' }), id, name: item.name, icon: item.icon, uiIcon: item.uiIcon };
    describe(item, '标签分类', undefined, before?.name);
    for (const activity of item.activities) {
      const activityId = register(activity, 'activity', category.activities, id);
      const old = state.categories.flatMap((entry) => entry.activities).find((entry) => entry.id === activityId);
      const value: Activity = { ...(old || { color: 'bg-stone-100' }), id: activityId, name: activity.name, icon: activity.icon, uiIcon: activity.uiIcon };
      upsert(category.activities, value);
      for (const other of next.categories) if (other.id !== id) other.activities = other.activities.filter((entry) => entry.id !== activityId);
      describe(activity, '活动标签', `所属分类：${item.name}`, old?.name);
    }
    upsert(next.categories, category);
  }
  for (const item of proposal.scopes) {
    const id = register(item, 'scope', next.scopes);
    const before = next.scopes.find((entry) => entry.id === id);
    const value: Scope = { ...(before || { order: next.scopes.length, isArchived: false, themeColor: '#78716c' }), id, name: item.name, icon: item.icon, uiIcon: item.uiIcon };
    upsert(next.scopes, value); describe(item, '领域', undefined, before?.name);
  }
  for (const item of proposal.todoCategories) {
    const id = register(item, 'todoCategory', next.todoCategories);
    const before = next.todoCategories.find((entry) => entry.id === id);
    const value: TodoCategory = { ...before, id, name: item.name, icon: item.icon, uiIcon: item.uiIcon };
    upsert(next.todoCategories, value); describe(item, '待办分类', undefined, before?.name);
  }
  const resolve = (ref: string, kind: string) => {
    const pending = refs.get(ref);
    if (pending?.kind === kind) return pending;
    // A category ref such as "study" can also be an existing task-category ID.
    // Resolve within the expected type before treating another type's ref as an error.
    if (kind === 'activity') {
      for (const category of next.categories) if (category.activities.some((item) => item.id === ref)) return { id: ref, kind, categoryId: category.id };
    }
    const entries = kind === 'scope' ? next.scopes : kind === 'todoCategory' ? next.todoCategories : [];
    if (entries.some((item) => item.id === ref)) return { id: ref, kind };
    if (pending) throw new Error(`关联对象类型不正确：${ref}`);
    throw new Error(`关联对象不存在：${ref}`);
  };
  for (const item of proposal.todos) {
    const id = register(item, 'todo', next.todos);
    const before = next.todos.find((entry) => entry.id === id);
    const categoryId = resolve(item.categoryRef, 'todoCategory').id;
    const activity = item.activityRef ? resolve(item.activityRef, 'activity') : undefined;
    const scopeIds = [...new Set(item.scopeRefs.map((ref) => resolve(ref, 'scope').id))];
    const value: TodoItem = {
      ...(before || { isCompleted: false, kind: 'project', createdAt: Date.now() }), id, title: item.name,
      categoryId, defaultScopeIds: scopeIds,
      ...(activity ? { linkedActivityId: activity.id, linkedCategoryId: activity.categoryId } : {})
    };
    upsert(next.todos, value);
    const activityName = next.categories.flatMap((entry) => entry.activities).find((entry) => entry.id === value.linkedActivityId)?.name;
    const scopeNames = scopeIds.map((scopeId) => next.scopes.find((entry) => entry.id === scopeId)?.name).join('、');
    const category = next.todoCategories.find((entry) => entry.id === categoryId);
    const description = [`待办分类：${category?.name || '无'}`, `活动：${activityName || '无'}`, `默认领域：${scopeNames || '无'}`, before?.title && before.title !== item.name ? `原名：${before.title}` : ''].filter(Boolean).join('；');
    summary.push({ label: `待办：${item.name}`, icon: category?.icon || '📋', uiIcon: category?.uiIcon || 'ui:tags', action: item.id ? 'update' : 'create', ...(description ? { detail: description } : {}) });
  }
  for (const link of proposal.links) {
    const activityId = resolve(link.activityRef, 'activity').id;
    const scopeId = resolve(link.scopeRef, 'scope').id;
    if (!next.autoLinkRules.some((rule) => rule.activityId === activityId && rule.scopeId === scopeId)) next.autoLinkRules.push({ id: `setup-link-${crypto.randomUUID()}`, activityId, scopeId });
    const activity = next.categories.flatMap((item) => item.activities).find((item) => item.id === activityId)!;
    const scope = next.scopes.find((item) => item.id === scopeId)!;
    summary.push({ label: `自动关联：${activity.name} → ${scope.name}`, icon: activity.icon, uiIcon: activity.uiIcon || 'ui:tags', action: 'create' });
  }
  const migrations: ActivitySetupMigration[] = [];
  for (const sourceCategory of state.categories) for (const source of sourceCategory.activities) {
    const targetCategory = next.categories.find((category) => category.activities.some((item) => item.id === source.id));
    if (targetCategory && (sourceCategory.id !== targetCategory.id || targetCategory.activities.find((item) => item.id === source.id)!.name !== source.name)) migrations.push({ sourceActivityId: source.id, targetActivityId: source.id,
      sourceCategoryId: sourceCategory.id, targetCategoryId: targetCategory.id, sourceName: source.name, targetName: targetCategory.activities.find((item) => item.id === source.id)!.name });
  }
  const mergeSources = new Set((proposal.merges ?? []).map((item) => item.sourceActivityId));
  if (mergeSources.size !== (proposal.merges ?? []).length) throw new Error('同一活动只能合并一次。');
  for (const merge of proposal.merges ?? []) {
    const sourceCategory = state.categories.find((category) => category.activities.some((item) => item.id === merge.sourceActivityId));
    const source = sourceCategory?.activities.find((item) => item.id === merge.sourceActivityId);
    const targetId = resolve(merge.targetActivityRef, 'activity').id;
    const targetCategory = next.categories.find((category) => category.activities.some((item) => item.id === targetId));
    const target = targetCategory?.activities.find((item) => item.id === targetId);
    if (!source || !target || !sourceCategory || !targetCategory || target.id === source.id || mergeSources.has(target.id) || targetCategory.isArchived || target.isArchived) throw new Error('合并来源或目标无效；目标必须是最终保留且未归档的活动，不能循环合并。');
    if (editedIds.has(activitySetupIdentityKey('activity', source.id))) throw new Error('合并来源不能同时修改或移动。');
    target.attributes = mergeActivityAttributes(target.attributes, source.attributes);
    for (const category of next.categories) category.activities = category.activities.filter((item) => item.id !== source.id);
    migrations.push({ sourceActivityId: source.id, targetActivityId: target.id, sourceCategoryId: sourceCategory.id, targetCategoryId: targetCategory.id, sourceName: source.name, targetName: target.name });
    summary.push({ label: `合并活动：${source.name} → ${target.name}`, icon: target.icon, uiIcon: target.uiIcon || 'ui:tags', action: 'update' });
  }
  for (const todo of next.todos) {
    const migration = migrations.find((item) => item.sourceActivityId === todo.linkedActivityId);
    if (migration) { todo.linkedActivityId = migration.targetActivityId; todo.linkedCategoryId = migration.targetCategoryId; }
  }
  const linked = new Set<string>();
  next.autoLinkRules = next.autoLinkRules.flatMap((rule) => {
    const migration = migrations.find((item) => item.sourceActivityId === rule.activityId);
    const nextRule = migration ? { ...rule, activityId: migration.targetActivityId } : rule;
    const identity = JSON.stringify([nextRule.activityId, nextRule.scopeId]); if (linked.has(identity)) return [];
    linked.add(identity); return [nextRule];
  });
  const deletedActivities = new Set<string>();
  for (const deletion of proposal.deletions ?? []) {
    const category = state.categories.find((item) => deletion.kind === 'category' ? item.id === deletion.id : item.activities.some((activity) => activity.id === deletion.id));
    const original = deletion.kind === 'category' ? category : category?.activities.find((item) => item.id === deletion.id);
    if (!original) throw new Error(`找不到要删除的标签：${deletion.id}`);
    if (editedIds.has(activitySetupIdentityKey(deletion.kind, deletion.id)) || (deletion.kind === 'category' && category!.activities.some((activity) =>
      editedIds.has(activitySetupIdentityKey('activity', activity.id)) && next.categories.find((item) => item.id === deletion.id)?.activities.some((item) => item.id === activity.id)))) throw new Error('同一标签不能同时修改和删除。');
    if (deletion.kind === 'category') {
      category!.activities.forEach((activity) => {
        if (!next.categories.some((entry) => entry.id !== deletion.id && entry.activities.some((item) => item.id === activity.id))) deletedActivities.add(activity.id);
      });
      next.categories = next.categories.filter((item) => item.id !== deletion.id);
    } else {
      deletedActivities.add(deletion.id);
      next.categories.forEach((item) => { item.activities = item.activities.filter((activity) => activity.id !== deletion.id); });
    }
    summary.push({ label: `${deletion.kind === 'category' ? '删除分类' : '删除活动'}：${original.name}`, icon: original.icon, uiIcon: original.uiIcon || 'ui:tags', action: 'delete',
      ...(deletion.kind === 'category' ? { detail: '已移动的活动保留；仅移除分类及未迁移的剩余活动' } : { detail: '同时处理该活动的自动关联' }) });
  }
  if (proposal.links.some((link) => deletedActivities.has(resolve(link.activityRef, 'activity').id))) throw new Error('不能为将删除的活动创建关联。');
  next.autoLinkRules = next.autoLinkRules.filter((rule) => !deletedActivities.has(rule.activityId));
  const changes: ActivitySetupPlan['changes'] = [];
  for (const collection of ['categories', 'scopes', 'todoCategories', 'todos'] as const) {
    const ids = new Set([...state[collection], ...next[collection]].map((item) => item.id));
    for (const id of ids) {
      const before = state[collection].find((entry) => entry.id === id) ?? null;
      const after = next[collection].find((entry) => entry.id === id) ?? null;
      const item = after ?? before!;
      if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ collection, id, name: 'name' in item ? item.name : item.title, before, after,
        ...(before ? { beforeIndex: state[collection].findIndex((entry) => entry.id === id) } : {}) });
    }
  }
  if (!changes.length && JSON.stringify(state.autoLinkRules) === JSON.stringify(next.autoLinkRules)) throw new Error('方案与当前配置相同，无需重复设置。');
  const deletions = [...(proposal.deletions ?? []), ...(proposal.merges ?? []).map((item): ActivitySetupDeletion => ({ kind: 'activity', id: item.sourceActivityId }))];
  assertActivitySetupHistorySafe(state, next, [], false, deletions, migrations);
  const plan: ActivitySetupPlan = {
    id: crypto.randomUUID(), version: 1, skillId: 'activity_system', title: proposal.title, createdAt: Date.now(),
    baseRevision: await activitySetupRevision(state), status: 'pending', changes,
    rulesBefore: state.autoLinkRules, rulesAfter: next.autoLinkRules, summary, ...(deletions.length ? { deletions } : {}), ...(migrations.length ? { migrations } : {})
  };
  return { ...plan, preview: buildActivitySetupPreview(next, plan) };
}

export function materializeActivitySetupChanges(state: ActivitySetupState, plan: ActivitySetupPlan, undo = false): ActivitySetupState {
  const next = structuredClone(state);
  for (const change of plan.changes) {
    const expected = undo ? change.after : change.before;
    const target = undo ? change.before : change.after;
    const entries = next[change.collection] as { id: string }[];
    const index = entries.findIndex((item) => item.id === change.id);
    if (JSON.stringify(index === -1 ? null : entries[index]) !== JSON.stringify(expected)) throw new Error(`“${change.name}”已被修改，请重新检查方案。`);
    if (target === null) entries.splice(index, 1);
    else if (index === -1) entries.splice(undo && change.beforeIndex !== undefined ? Math.min(change.beforeIndex, entries.length) : entries.length, 0, structuredClone(target) as { id: string });
    else entries[index] = structuredClone(target) as { id: string };
  }
  next.autoLinkRules = structuredClone(undo ? plan.rulesBefore : plan.rulesAfter);
  assertActivitySetupHistorySafe(state, next, [], undo, plan.deletions, plan.migrations);
  return next;
}

/**
 * @file goalSetupPreview.ts
 * @updated 2026-11-18: Resolves sparse edits and previews delete, archive and series membership effects.
 * @updated 2026-11-10: Projects a complete goal tree from typed incremental series/stage proposals.
 * @input Current goal state, parsed proposal and safe scope/filter catalogs
 * @output Transaction-ready plan and privacy-bounded display snapshot
 * @pos Service (Settings Assistant Skills)
 */
import type { Goal, MajorGoal } from '../types';
import type { GoalSetupEntityInput, GoalSetupPlan, GoalSetupPreview, GoalSetupPreviewEntity, GoalSetupState } from '../types/goalSetup';
import { parseGoalSetupProposal } from './goalSetupProposal';

export interface GoalSetupCatalogs {
  scopes: { id: string; name: string; isArchived?: boolean }[];
  categories: { id: string; name: string; isArchived?: boolean; activities: { id: string; name: string; isArchived?: boolean }[] }[];
  todoCategories: { id: string; name: string; isArchived?: boolean }[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const goalCatalogRevision = (catalogs: GoalSetupCatalogs) => JSON.stringify({
  scopes: catalogs.scopes.map(({ id, name, isArchived }) => ({ id, name, isArchived })),
  categories: catalogs.categories.map(({ id, name, isArchived, activities }) => ({ id, name, isArchived, activities: activities.map(({ id: activityId, name: activityName, isArchived: archived }) => ({ id: activityId, name: activityName, isArchived: archived })) })),
  todoCategories: catalogs.todoCategories.map(({ id, name, isArchived }) => ({ id, name, isArchived }))
});
const metricLabels = { duration_raw: '投入时长', duration_weighted: '有效时长', duration_limit: '时长上限', task_count: '任务数量', frequency_days: '活跃天数', record_count: '记录次数' } as const;
const unit = (metric: Goal['metric']): GoalSetupPreviewEntity['targetUnit'] => ['duration_raw', 'duration_weighted', 'duration_limit'].includes(metric) ? 'seconds' : metric === 'frequency_days' ? 'days' : 'count';
const inheritedFields = ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression'] as const;
const inheritedFilters = (goal: Goal | MajorGoal) => ({
  filterActivityIds: goal.filterActivityIds, filterTodoCategories: goal.filterTodoCategories,
  filterTodoCategorySource: goal.filterTodoCategorySource, filterExpression: goal.filterExpression
});
const reject = (message: string): never => { throw new Error(message); };
const fields = (input: GoalSetupEntityInput, existing?: Goal | MajorGoal, parent?: MajorGoal) => {
  const metric = input.metric ?? existing?.metric ?? parent?.metric ?? reject('请选择统计指标。');
  if (existing && input.metric !== undefined && existing.metric !== metric && input.targetValue === undefined) reject('更改统计指标时，请同时指定新指标的目标值。');
  const startDate = input.startDate ?? existing?.startDate ?? reject('请指定开始日期。');
  const endDate = input.endDate ?? existing?.endDate ?? reject('请指定结束日期。');
  if (startDate > endDate) reject('开始日期不能晚于结束日期。');
  return {
    title: input.title ?? existing?.title ?? reject('请指定目标名称。'),
    scopeId: input.scopeId ?? existing?.scopeId ?? parent?.scopeId ?? reject('请选择领域。'),
    metric, targetValue: input.targetValue ?? existing?.targetValue ?? reject('请指定目标值。'), startDate, endDate,
    ...(input.filterActivityIds !== undefined ? { filterActivityIds: input.filterActivityIds } : {}),
    ...(input.filterTodoCategories !== undefined ? { filterTodoCategories: input.filterTodoCategories } : {}),
    ...(input.filterTodoCategorySource !== undefined ? { filterTodoCategorySource: input.filterTodoCategorySource } : {}),
    ...(input.filterExpression !== undefined ? { filterExpression: input.filterExpression || undefined } : {}),
    ...(input.motivation !== undefined ? { motivation: input.motivation || undefined } : {})
  };
};

function resolveFilters(entity: Goal | MajorGoal, catalogs: GoalSetupCatalogs): string[] {
  const labels: string[] = [];
  for (const id of entity.filterActivityIds || []) {
    const activity = catalogs.categories.flatMap((category) => category.activities).find((item) => item.id === id);
    labels.push(activity ? `活动：${activity.name}` : `活动 ID：${id}`);
  }
  for (const id of entity.filterTodoCategories || []) {
    const category = catalogs.todoCategories.find((item) => item.id === id);
    labels.push(category ? `待办分类：${category.name}` : `待办分类 ID：${id}`);
  }
  for (const id of entity.filterTodoCategorySource || []) {
    const category = catalogs.todoCategories.find((item) => item.id === id);
    labels.push(category ? `来源分类：${category.name}` : `来源分类 ID：${id}`);
  }
  if (entity.filterExpression) labels.push(`筛选表达式：${entity.filterExpression}`);
  return labels;
}

function previewEntity(entity: Goal | MajorGoal, scopeName: string, catalogs: GoalSetupCatalogs, change?: 'create' | 'update', inherited = false): GoalSetupPreviewEntity {
  return {
    id: entity.id, title: entity.title, scopeId: entity.scopeId, scopeName,
    metric: entity.metric, metricLabel: metricLabels[entity.metric], targetValue: entity.targetValue, targetUnit: unit(entity.metric),
    startDate: entity.startDate, endDate: entity.endDate, status: entity.status, filters: resolveFilters(entity, catalogs),
    ...(change ? { change } : {}), ...(inherited ? { inherited: true } : {})
  };
}

export function buildGoalSetupPreview(next: GoalSetupState, original: GoalSetupState, catalogs: GoalSetupCatalogs): GoalSetupPreview {
  const scopes = new Map(catalogs.scopes.map((scope) => [scope.id, scope.name]));
  const changed = <T extends { id: string }>(value: T, before: T[] | undefined): 'create' | 'update' | undefined => {
    const old = before?.find((item) => item.id === value.id);
    return !old ? 'create' : same(old, value) ? undefined : 'update';
  };
  const membershipChange = (goal: Goal) => {
    const old = original.goals.find((item) => item.id === goal.id);
    return old && old.majorGoalId !== goal.majorGoalId
      ? { previousSeries: original.majorGoals.find((item) => item.id === old.majorGoalId)?.title ?? '独立目标' } : {};
  };
  const majorGoals = next.majorGoals.map((series) => ({
    ...previewEntity(series, scopes.get(series.scopeId) || '未找到领域', catalogs, changed(series, original.majorGoals)),
    goals: next.goals.filter((goal) => goal.majorGoalId === series.id).map((goal) => {
      const before = original.goals.find((item) => item.id === goal.id);
      const inherited = Boolean(before && (
        !same(before.filterActivityIds, goal.filterActivityIds) || !same(before.filterTodoCategories, goal.filterTodoCategories)
        || !same(before.filterTodoCategorySource, goal.filterTodoCategorySource) || before.filterExpression !== goal.filterExpression
      ));
      return { ...previewEntity(goal, scopes.get(goal.scopeId) || '未找到领域', catalogs, changed(goal, original.goals), inherited), ...membershipChange(goal) };
    })
  }));
  const standaloneGoals = next.goals.filter((goal) => !goal.majorGoalId || !next.majorGoals.some((series) => series.id === goal.majorGoalId)).map((goal) => ({
    ...previewEntity(goal, scopes.get(goal.scopeId) || '未找到领域', catalogs, changed(goal, original.goals)), ...membershipChange(goal), ...(goal.majorGoalId ? { missingSeriesId: goal.majorGoalId } : {})
  }));
  const removed: NonNullable<GoalSetupPreview['removed']> = [
    ...original.majorGoals.filter((item) => !next.majorGoals.some((series) => item.id === series.id)).map((item) => ({
      id: item.id, title: item.title, kind: 'series' as const,
      keptChildren: original.goals.some((goal) => goal.majorGoalId === item.id && next.goals.some((entry) => entry.id === goal.id))
    })),
    ...original.goals.filter((item) => !next.goals.some((goal) => item.id === goal.id))
      .map((item) => ({ id: item.id, title: item.title, kind: 'goal' as const }))
  ];
  const beforeV2 = new Map((original.goalsV2 || []).map((goal) => [goal.id, goal]));
  const v2Goals = (next.goalsV2 || []).filter((goal) => !same(beforeV2.get(goal.id), goal)).map((goal) => ({ id: goal.id, title: goal.title, scopeId: goal.scopeId, itemCount: goal.items.length, change: beforeV2.has(goal.id) ? 'update' as const : 'create' as const }));
  return { majorGoals, standaloneGoals, ...(removed.length ? { removed } : {}), ...(v2Goals.length ? { v2Goals } : {}) };
}

export async function buildGoalSetupPlan(state: GoalSetupState, raw: unknown, catalogs: GoalSetupCatalogs): Promise<GoalSetupPlan> {
  const proposal = parseGoalSetupProposal(raw);
  if (state.goalsV2 !== undefined && (proposal.goals.length || proposal.majorGoals.length || proposal.deleteGoalIds?.length || proposal.deleteMajorGoals?.length)) {
    throw new Error('目标已迁移，请生成 v2Goals 目标容器方案；旧目标与系列仅作回滚保留。');
  }
  const before = structuredClone(state);
  const next = structuredClone(state);
  const scopes = new Map(catalogs.scopes.filter((scope) => !scope.isArchived).map((scope) => [scope.id, scope]));
  if (proposal.v2Goals?.length) {
    const current = next.goalsV2 || [];
    const proposedIds = new Set<string>();
    for (const goal of proposal.v2Goals) {
      if (proposedIds.has(goal.id)) reject(`新版目标 ID 重复：${goal.id}`);
      proposedIds.add(goal.id);
      if (!scopes.has(goal.scopeId)) reject(`新版目标“${goal.title}”的领域不存在或已归档。`);
      const existing = current.find((entry) => entry.id === goal.id);
      if (existing && existing.status === 'archived' && goal.status !== 'archived') reject(`新版目标“${goal.title}”已归档，请通过目标页恢复。`);
    }
    next.goalsV2 = [...current.filter((goal) => !proposedIds.has(goal.id)), ...structuredClone(proposal.v2Goals)];
  }
  const activityIds = new Set(catalogs.categories.filter((category) => !category.isArchived).flatMap((category) => category.activities.filter((activity) => !activity.isArchived).map((activity) => activity.id)));
  const todoCategoryIds = new Set(catalogs.todoCategories.filter((category) => !category.isArchived).map((category) => category.id));
  const assertReferences = (input: GoalSetupEntityInput) => {
    if (input.scopeId !== undefined && !scopes.has(input.scopeId)) throw new Error(`领域“${input.scopeId}”不存在或已归档。`);
    if (input.filterActivityIds?.some((id) => !activityIds.has(id))) throw new Error(`目标“${input.title}”引用了不存在或已归档的活动。`);
    if ([...(input.filterTodoCategories || []), ...(input.filterTodoCategorySource || [])].some((id) => !todoCategoryIds.has(id))) throw new Error(`目标“${input.title}”引用了不存在或已归档的待办分类。`);
  };
  const refs = new Map<string, string>();
  const upsert = <T extends { id: string }>(items: T[], item: T) => { const index = items.findIndex((entry) => entry.id === item.id); if (index < 0) items.push(item); else items[index] = item; };
  const validateSeries = new Set<string>();
  const validateGoals = new Set<string>();
  const editedGoals = new Set<string>();
  for (const input of proposal.majorGoals) {
    assertReferences(input);
    const existing = input.id ? next.majorGoals.find((item) => item.id === input.id) : undefined;
    if (input.id && !existing) throw new Error(`找不到目标系列 ID：${input.id}`);
    const id = input.id || `goal-series-${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString();
    const series: MajorGoal = {
      ...(existing ?? { createdAt: timestamp, updatedAt: timestamp }),
      id, ...fields(input, existing), status: input.status ?? existing?.status ?? 'active',
      ...(input.description !== undefined ? { description: input.description || undefined } : {})
    };
    if (!existing || (['scopeId', 'metric', 'startDate', 'endDate'] as const).some((field) => series[field] !== existing[field])) validateSeries.add(id);
    if (existing && !same(existing, series)) series.updatedAt = timestamp;
    refs.set(input.ref, id);
    upsert(next.majorGoals, series);
    if (existing) {
      const filtersChanged = inheritedFields.some((field) => !same(existing[field], series[field]));
      const statusChanged = input.status !== undefined && series.status !== existing.status;
      if (filtersChanged || statusChanged) next.goals = next.goals.map((goal) => goal.majorGoalId === id ? {
        ...goal, ...(filtersChanged ? inheritedFilters(series) : {}),
        ...(statusChanged && input.status ? { status: input.status } : {})
      } : goal);
    }
  }
  for (const input of proposal.goals) {
    assertReferences(input);
    const existing = input.id ? next.goals.find((item) => item.id === input.id) : undefined;
    if (input.id && !existing) throw new Error(`找不到阶段目标 ID：${input.id}`);
    const parentId = input.majorGoalRef ? refs.get(input.majorGoalRef) : input.majorGoalId === undefined ? existing?.majorGoalId : input.majorGoalId ?? undefined;
    if (input.majorGoalRef && !parentId) throw new Error(`找不到目标系列引用：${input.majorGoalRef}`);
    const parent = parentId ? next.majorGoals.find((series) => series.id === parentId) : undefined;
    const joinsSeries = !existing || existing.majorGoalId !== parentId;
    if (parentId && (joinsSeries || input.status === 'active') && parent?.status !== 'active') throw new Error(`找不到可用目标系列 ID：${parentId}`);
    const id = input.id || `goal-${crypto.randomUUID()}`;
    editedGoals.add(id);
    if (parent && inheritedFields.some((key) => input[key] !== undefined && !same(input[key], parent[key]))) {
      throw new Error(`阶段目标“${input.title ?? existing?.title}”的筛选条件须与系列一致，请先调整系列筛选。`);
    }
    const goal: Goal = {
      ...(existing ?? { order: next.goals.length }), id,
      ...fields(input, existing, parent),
      ...(parent && joinsSeries ? inheritedFilters(parent) : {}),
      status: input.status ?? existing?.status ?? 'active',
      ...(parentId ? { majorGoalId: parentId } : {})
    };
    if (!parentId) delete goal.majorGoalId;
    if (joinsSeries || input.scopeId !== undefined || input.metric !== undefined || input.startDate !== undefined || input.endDate !== undefined) validateGoals.add(id);
    upsert(next.goals, goal);
  }
  for (const id of proposal.deleteGoalIds ?? []) {
    if (!next.goals.some((goal) => goal.id === id)) reject(`找不到要删除的目标 ID：${id}`);
    next.goals = next.goals.filter((goal) => goal.id !== id);
  }
  for (const { id, deleteChildren } of proposal.deleteMajorGoals ?? []) {
    if (!next.majorGoals.some((item) => item.id === id)) reject(`找不到要删除的目标系列 ID：${id}`);
    if (deleteChildren && next.goals.some((item) => item.majorGoalId === id && editedGoals.has(item.id))) reject('不能同时编辑本次随系列删除的子目标。');
    next.majorGoals = next.majorGoals.filter((item) => item.id !== id);
    if (deleteChildren) next.goals = next.goals.filter((goal) => goal.majorGoalId !== id);
    else next.goals = next.goals.map((goal) => {
      if (goal.majorGoalId !== id) return goal;
      const { majorGoalId: _, ...standalone } = goal;
      return standalone;
    });
  }
  for (const goal of next.goals.filter((item) => validateGoals.has(item.id) || Boolean(item.majorGoalId && validateSeries.has(item.majorGoalId)))) {
    if (goal.majorGoalId && !next.majorGoals.some((series) => series.id === goal.majorGoalId)) throw new Error(`阶段目标“${goal.title}”引用了不存在的系列。`);
    const parent = next.majorGoals.find((series) => series.id === goal.majorGoalId);
    if (parent && (parent.scopeId !== goal.scopeId || parent.metric !== goal.metric)) throw new Error(`系列“${parent.title}”与阶段目标“${goal.title}”的领域或统计指标不一致，请先一并调整。`);
    if (parent && (goal.startDate < parent.startDate || goal.endDate > parent.endDate)) throw new Error(`阶段目标“${goal.title}”的时间超出所属系列，请先调整系列或阶段时间。`);
  }
  const preview = buildGoalSetupPreview(next, before, catalogs);
  if (same(before, next)) throw new Error('方案与现有目标相同，无需重复设置。');
  return { id: crypto.randomUUID(), version: 1, skillId: 'goal_breakdown', title: proposal.title, createdAt: Date.now(), baseState: before, nextState: next, catalogRevision: goalCatalogRevision(catalogs), preview, status: 'pending' };
}

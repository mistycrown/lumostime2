/**
 * @file goalSetupPreview.ts
 * @updated 2026-11-10: Projects a complete goal tree from typed incremental series/stage proposals.
 * @input Current goal state, parsed proposal and safe scope/filter catalogs
 * @output Transaction-ready plan and privacy-bounded display snapshot
 * @pos Service (Settings Assistant Skills)
 */
import type { Goal, MajorGoal } from '../types';
import type { GoalSetupEntityInput, GoalSetupGoalInput, GoalSetupPlan, GoalSetupPreview, GoalSetupPreviewEntity, GoalSetupState } from '../types/goalSetup';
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
const copyDefined = <T extends object>(target: T, input: GoalSetupEntityInput): T => {
  const next = { ...target, title: input.title, scopeId: input.scopeId, metric: input.metric, targetValue: input.targetValue, startDate: input.startDate, endDate: input.endDate } as T & Record<string, unknown>;
  for (const key of ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression'] as const) {
    if (input[key] !== undefined) (next as Record<string, unknown>)[key] = input[key];
  }
  return next;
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
  const majorGoals = next.majorGoals.map((series) => ({
    ...previewEntity(series, scopes.get(series.scopeId) || '未找到领域', catalogs, changed(series, original.majorGoals)),
    goals: next.goals.filter((goal) => goal.majorGoalId === series.id).map((goal) => {
      const before = original.goals.find((item) => item.id === goal.id);
      const inherited = Boolean(before && (
        !same(before.filterActivityIds, goal.filterActivityIds) || !same(before.filterTodoCategories, goal.filterTodoCategories)
        || !same(before.filterTodoCategorySource, goal.filterTodoCategorySource) || before.filterExpression !== goal.filterExpression
      ));
      return previewEntity(goal, scopes.get(goal.scopeId) || '未找到领域', catalogs, changed(goal, original.goals), inherited);
    })
  }));
  const standaloneGoals = next.goals.filter((goal) => !goal.majorGoalId || !next.majorGoals.some((series) => series.id === goal.majorGoalId)).map((goal) => ({
    ...previewEntity(goal, scopes.get(goal.scopeId) || '未找到领域', catalogs, changed(goal, original.goals)), ...(goal.majorGoalId ? { missingSeriesId: goal.majorGoalId } : {})
  }));
  return { majorGoals, standaloneGoals };
}

export async function buildGoalSetupPlan(state: GoalSetupState, raw: unknown, catalogs: GoalSetupCatalogs): Promise<GoalSetupPlan> {
  const proposal = parseGoalSetupProposal(raw);
  const before = structuredClone(state);
  const next = structuredClone(state);
  const scopes = new Map(catalogs.scopes.filter((scope) => !scope.isArchived).map((scope) => [scope.id, scope]));
  const activityIds = new Set(catalogs.categories.filter((category) => !category.isArchived).flatMap((category) => category.activities.filter((activity) => !activity.isArchived).map((activity) => activity.id)));
  const todoCategoryIds = new Set(catalogs.todoCategories.filter((category) => !category.isArchived).map((category) => category.id));
  const assertReferences = (input: GoalSetupEntityInput) => {
    if (!scopes.has(input.scopeId)) throw new Error(`领域“${input.scopeId}”不存在或已归档。`);
    if (input.filterActivityIds?.some((id) => !activityIds.has(id))) throw new Error(`目标“${input.title}”引用了不存在或已归档的活动。`);
    if ([...(input.filterTodoCategories || []), ...(input.filterTodoCategorySource || [])].some((id) => !todoCategoryIds.has(id))) throw new Error(`目标“${input.title}”引用了不存在或已归档的待办分类。`);
  };
  const refs = new Map<string, string>();
  const upsert = <T extends { id: string }>(items: T[], item: T) => { const index = items.findIndex((entry) => entry.id === item.id); if (index < 0) items.push(item); else items[index] = item; };
  const seenSeries = new Set<string>(); const seenGoals = new Set<string>();
  for (const input of proposal.majorGoals) {
    assertReferences(input);
    const existing = input.id ? next.majorGoals.find((item) => item.id === input.id) : undefined;
    if (input.id && !existing) throw new Error(`找不到目标系列 ID：${input.id}`);
    if (existing && existing.status !== 'active') throw new Error('已结束或归档的目标系列请在目标管理中修改。');
    const id = input.id || `goal-series-${crypto.randomUUID()}`;
    if (seenSeries.has(id)) throw new Error('同一目标系列在方案中重复出现。');
    seenSeries.add(id);
    if (existing && existing.scopeId !== input.scopeId) throw new Error('不能通过此技能移动目标系列的领域。');
    const series: MajorGoal = existing ? copyDefined(existing, input) : {
      id, title: input.title, scopeId: input.scopeId, metric: input.metric, targetValue: input.targetValue,
      startDate: input.startDate, endDate: input.endDate,
      ...(input.filterActivityIds !== undefined ? { filterActivityIds: input.filterActivityIds } : {}),
      ...(input.filterTodoCategories !== undefined ? { filterTodoCategories: input.filterTodoCategories } : {}),
      ...(input.filterTodoCategorySource !== undefined ? { filterTodoCategorySource: input.filterTodoCategorySource } : {}),
      ...(input.filterExpression !== undefined ? { filterExpression: input.filterExpression } : {}),
      status: 'active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    refs.set(input.ref, id); upsert(next.majorGoals, series);
    if (existing) {
      const inheritedFields = ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression'] as const;
      const explicitlyChanged = inheritedFields.some((field) => input[field] !== undefined && !same(existing[field], input[field]));
      if (explicitlyChanged) next.goals = next.goals.map((goal) => goal.majorGoalId === id ? {
        ...goal,
        filterActivityIds: series.filterActivityIds,
        filterTodoCategories: series.filterTodoCategories,
        filterTodoCategorySource: series.filterTodoCategorySource,
        filterExpression: series.filterExpression
      } : goal);
    }
  }
  for (const input of proposal.goals) {
    assertReferences(input);
    const existing = input.id ? next.goals.find((item) => item.id === input.id) : undefined;
    if (input.id && !existing) throw new Error(`找不到阶段目标 ID：${input.id}`);
    if (existing && existing.status !== 'active') throw new Error('已结束或归档的目标请在目标管理中修改。');
    const parentId = input.majorGoalRef ? refs.get(input.majorGoalRef) : input.majorGoalId || existing?.majorGoalId;
    if (input.majorGoalRef && !parentId) throw new Error(`找不到目标系列引用：${input.majorGoalRef}`);
    if (existing && (existing.scopeId !== input.scopeId || existing.majorGoalId !== parentId)) throw new Error('不能通过此技能移动目标领域或系列归属。');
    const parent = parentId ? next.majorGoals.find((series) => series.id === parentId) : undefined;
    if (parentId && (!parent || parent.status !== 'active')) throw new Error(`找不到可用目标系列 ID：${parentId}`);
    if (parent && (input.scopeId !== parent.scopeId || input.metric !== parent.metric)) throw new Error(`阶段目标“${input.title}”的领域和统计指标必须与所属系列一致。`);
    const id = input.id || `goal-${crypto.randomUUID()}`;
    if (seenGoals.has(id)) throw new Error('同一目标在方案中重复出现。');
    seenGoals.add(id);
    const inherited = parent && !existing ? {
      filterActivityIds: parent.filterActivityIds,
      filterTodoCategories: parent.filterTodoCategories,
      filterTodoCategorySource: parent.filterTodoCategorySource,
      filterExpression: parent.filterExpression
      } : {};
    if (parent && ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression'].some((field) => {
      const k = field as 'filterActivityIds' | 'filterTodoCategories' | 'filterTodoCategorySource' | 'filterExpression';
      return input[k] !== undefined && !same(input[k], parent[k]);
    })) throw new Error(`阶段目标“${input.title}”的筛选条件须与系列一致，请先调整系列筛选。`);
    const goal: Goal = existing
      ? { ...copyDefined(existing, input), ...inherited }
      : {
        id, title: input.title, scopeId: input.scopeId, metric: input.metric, targetValue: input.targetValue,
        startDate: input.startDate, endDate: input.endDate,
        ...(input.filterActivityIds !== undefined ? { filterActivityIds: input.filterActivityIds } : {}),
        ...(input.filterTodoCategories !== undefined ? { filterTodoCategories: input.filterTodoCategories } : {}),
        ...(input.filterTodoCategorySource !== undefined ? { filterTodoCategorySource: input.filterTodoCategorySource } : {}),
        ...(input.filterExpression !== undefined ? { filterExpression: input.filterExpression } : {}), ...inherited,
        status: 'active', ...(parentId ? { majorGoalId: parentId } : {}), order: next.goals.length
      };
    upsert(next.goals, goal);
  }
  for (const goal of next.goals.filter((item) => seenGoals.has(item.id) || Boolean(item.majorGoalId && seenSeries.has(item.majorGoalId)))) {
    if (goal.majorGoalId && !next.majorGoals.some((series) => series.id === goal.majorGoalId)) throw new Error(`阶段目标“${goal.title}”引用了不存在的系列。`);
    const parent = next.majorGoals.find((series) => series.id === goal.majorGoalId);
    if (parent && (parent.scopeId !== goal.scopeId || parent.metric !== goal.metric)) throw new Error(`系列“${parent.title}”与阶段目标“${goal.title}”的领域或统计指标不一致，请先一并调整。`);
    if (parent && (goal.startDate < parent.startDate || goal.endDate > parent.endDate)) throw new Error(`阶段目标“${goal.title}”的时间超出所属系列，请先调整系列或阶段时间。`);
  }
  const preview = buildGoalSetupPreview(next, before, catalogs);
  if (![...next.goals, ...next.majorGoals].some((item) => {
    const previous = 'createdAt' in item ? before.majorGoals.find((old) => old.id === item.id) : before.goals.find((old) => old.id === item.id);
    return !previous || !same(previous, item);
  })) throw new Error('方案与现有目标相同，无需重复设置。');
  return { id: crypto.randomUUID(), version: 1, skillId: 'goal_breakdown', title: proposal.title, createdAt: Date.now(), baseState: before, nextState: next, catalogRevision: goalCatalogRevision(catalogs), preview, status: 'pending' };
}

/**
 * @file goalSetupProposal.ts
 * @updated 2026-11-18: Validates sparse edits and explicit goal lifecycle operations.
 * @updated 2026-11-10: Validates the isolated goal-series and stage-goal proposal contract.
 * @input Untrusted structured model output
 * @output A bounded, typed incremental goal setup proposal
 * @pos Service (Settings Assistant Skills)
 */
import type { GoalSetupEntityInput, GoalSetupGoalInput, GoalSetupMetric, GoalSetupProposal } from '../types/goalSetup';
import { assertGoalV2 } from '../utils/goalValidation';

const metrics = new Set<GoalSetupMetric>(['duration_raw', 'task_count', 'duration_weighted', 'frequency_days', 'duration_limit', 'record_count']);
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const allowed = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key));
const string = (value: unknown, max = 160): value is string => typeof value === 'string' && Boolean(value.trim()) && value.length <= max;
const validDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const fail = (message: string): never => { throw new Error(`目标方案无效：${message}`); };

function parseEntity(value: unknown, kind: 'series' | 'goal'): GoalSetupGoalInput {
  if (!isObject(value)) return fail(`${kind}必须是对象。`);
  const keys = ['ref', 'id', 'title', 'scopeId', 'metric', 'targetValue', 'startDate', 'endDate', 'filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression', 'status', 'motivation'];
  if (kind === 'goal') keys.push('majorGoalId', 'majorGoalRef');
  else keys.push('description');
  if (!allowed(value, keys)) return fail(`${kind}包含不支持的字段。`);
  if (value.id !== undefined && !string(value.id, 160)) return fail(`${kind}的id无效。`);
  const id = typeof value.id === 'string' ? value.id.trim() : undefined;
  const ref = value.ref === undefined ? id : value.ref;
  if (!string(ref, 80) || !/^[\w.-]+$/u.test(ref)) return fail(`${kind}缺少有效ref。`);
  const inherits = kind === 'goal' && (typeof value.majorGoalId === 'string' || value.majorGoalRef !== undefined);
  if ((!id || value.title !== undefined) && !string(value.title)) return fail(`${kind}名称无效。`);
  if ((!id && !inherits || value.scopeId !== undefined) && !string(value.scopeId)) return fail(`${kind}领域无效。`);
  if ((!id && !inherits || value.metric !== undefined) && !metrics.has(value.metric as GoalSetupMetric)) return fail(`${kind}统计指标无效。`);
  if ((!id || value.targetValue !== undefined) && (typeof value.targetValue !== 'number' || !Number.isFinite(value.targetValue)
    || value.targetValue <= 0 || value.targetValue > 1_000_000_000)) return fail(`${kind}目标值必须大于0且不超过1000000000。`);
  if ((!id || value.startDate !== undefined) && !validDate(value.startDate) || (!id || value.endDate !== undefined) && !validDate(value.endDate)
    || validDate(value.startDate) && validDate(value.endDate) && value.startDate > value.endDate) return fail(`${kind}的日期必须有效，且开始日期不能晚于结束日期。`);
  if (value.status !== undefined && (!id || (value.status !== 'active' && value.status !== 'archived'))) return fail('只可对已有目标设置归档或恢复，不能指定完成结果。');
  for (const field of ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource'] as const) {
    const list = value[field];
    if (list !== undefined && (!Array.isArray(list) || list.length > 100 || list.some((item) => !string(item, 160)))) return fail(`${kind}.${field}必须是最多100项的ID数组。`);
  }
  for (const field of ['filterExpression', 'motivation', 'description'] as const) {
    if (value[field] !== undefined && (typeof value[field] !== 'string' || value[field].length > 2000)) return fail(`${kind}.${field}过长或无效。`);
  }
  const result = {
    ref, ...(id ? { id } : {}),
    ...(typeof value.title === 'string' ? { title: value.title.trim() } : {}),
    ...(typeof value.scopeId === 'string' ? { scopeId: value.scopeId.trim() } : {}),
    ...(value.metric !== undefined ? { metric: value.metric as GoalSetupMetric } : {}),
    ...(typeof value.targetValue === 'number' ? { targetValue: value.targetValue } : {}),
    ...(typeof value.startDate === 'string' ? { startDate: value.startDate } : {}),
    ...(typeof value.endDate === 'string' ? { endDate: value.endDate } : {}),
    ...(value.filterActivityIds !== undefined ? { filterActivityIds: [...new Set(value.filterActivityIds as string[])] } : {}),
    ...(value.filterTodoCategories !== undefined ? { filterTodoCategories: [...new Set(value.filterTodoCategories as string[])] } : {}),
    ...(value.filterTodoCategorySource !== undefined ? { filterTodoCategorySource: [...new Set(value.filterTodoCategorySource as string[])] } : {}),
    ...(typeof value.filterExpression === 'string' ? { filterExpression: value.filterExpression.trim() } : {}),
    ...(typeof value.motivation === 'string' ? { motivation: value.motivation.trim() } : {}),
    ...(typeof value.description === 'string' ? { description: value.description.trim() } : {}),
    ...(value.status === 'active' || value.status === 'archived' ? { status: value.status } : {})
  } satisfies GoalSetupEntityInput;
  if (kind === 'goal') {
    if (value.majorGoalId !== undefined && value.majorGoalId !== null && !string(value.majorGoalId, 160)) return fail('goal.majorGoalId无效。');
    if (value.majorGoalRef !== undefined && !string(value.majorGoalRef, 80)) return fail('goal.majorGoalRef无效。');
    if (value.majorGoalId !== undefined && value.majorGoalRef !== undefined) return fail('goal不能同时提供majorGoalId和majorGoalRef。');
    return { ...result, ...(value.majorGoalId === null ? { majorGoalId: null } : typeof value.majorGoalId === 'string' ? { majorGoalId: value.majorGoalId.trim() } : {}), ...(typeof value.majorGoalRef === 'string' ? { majorGoalRef: value.majorGoalRef.trim() } : {}) };
  }
  return result;
}

export function parseGoalSetupProposal(value: unknown): GoalSetupProposal {
  if (!isObject(value) || !allowed(value, ['title', 'majorGoals', 'goals', 'deleteGoalIds', 'deleteMajorGoals', 'v2Goals'])) return fail('目标方案包含不支持的字段。');
  const seriesInputs = value.majorGoals ?? [];
  const goalInputs = value.goals ?? [];
  const seriesDeletions = value.deleteMajorGoals ?? [];
  const goalDeletions = value.deleteGoalIds ?? [];
  const v2Inputs = value.v2Goals ?? [];
  if (!string(value.title) || !Array.isArray(seriesInputs) || !Array.isArray(goalInputs)
    || !Array.isArray(seriesDeletions) || !Array.isArray(goalDeletions) || !Array.isArray(v2Inputs)) return fail('方案标题或目标列表无效。');
  if (seriesInputs.length + seriesDeletions.length > 12 || goalInputs.length + goalDeletions.length > 48
    || v2Inputs.length > 12 || ![seriesInputs, goalInputs, seriesDeletions, goalDeletions, v2Inputs].some((items) => items.length)) return fail('方案目标数量无效。');
  const v2Goals = v2Inputs.map((candidate) => {
    try { assertGoalV2(candidate); }
    catch (error) { return fail(`新版目标无效：${error instanceof Error ? error.message : '数据无效'}`); }
    return candidate;
  });
  const majorGoals = seriesInputs.map((item) => parseEntity(item, 'series'));
  const goals = goalInputs.map((item) => parseEntity(item, 'goal'));
  const deleteMajorGoals = seriesDeletions.map((item) => {
    if (!isObject(item) || !allowed(item, ['id', 'deleteChildren']) || !string(item.id) || typeof item.deleteChildren !== 'boolean') return fail('删除系列需要真实 ID，并明确是否同时删除子目标。');
    return { id: item.id.trim(), deleteChildren: item.deleteChildren };
  });
  const deleteGoalIds = goalDeletions.map((id) => string(id) ? id.trim() : fail('删除目标需要真实 ID。'));
  const refs = [...majorGoals, ...goals].map((item) => item.ref);
  if (new Set(refs).size !== refs.length) return fail('ref必须全局唯一。');
  const ids = [...majorGoals.flatMap((item) => item.id ? [`series:${item.id}`] : []), ...goals.flatMap((item) => item.id ? [`goal:${item.id}`] : [])];
  ids.push(...deleteMajorGoals.map((item) => `series:${item.id}`), ...deleteGoalIds.map((id) => `goal:${id}`));
  if (new Set(ids).size !== ids.length) return fail('同一对象不能重复修改或同时删除。');
  const majorRefs = new Set(majorGoals.map((item) => item.ref));
  for (const goal of goals) if (goal.majorGoalRef && !majorRefs.has(goal.majorGoalRef)) return fail(`阶段目标${goal.title}引用了未提供的系列ref。`);
  return { title: value.title.trim(), majorGoals, goals, ...(deleteGoalIds.length ? { deleteGoalIds } : {}), ...(deleteMajorGoals.length ? { deleteMajorGoals } : {}), ...(v2Goals.length ? { v2Goals } : {}) };
}

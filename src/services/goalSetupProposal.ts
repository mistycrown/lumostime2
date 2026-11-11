/**
 * @file goalSetupProposal.ts
 * @updated 2026-11-10: Validates the isolated goal-series and stage-goal proposal contract.
 * @input Untrusted structured model output
 * @output A bounded, typed incremental goal setup proposal
 * @pos Service (Settings Assistant Skills)
 */
import type { GoalSetupEntityInput, GoalSetupGoalInput, GoalSetupMetric, GoalSetupProposal } from '../types/goalSetup';

const metrics = new Set<GoalSetupMetric>(['duration_raw', 'task_count', 'duration_weighted', 'frequency_days', 'duration_limit', 'record_count']);
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const allowed = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key));
const string = (value: unknown, max = 160): value is string => typeof value === 'string' && Boolean(value.trim()) && value.length <= max;
const validDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const fail = (message: string): never => { throw new Error(`目标方案无效：${message}`); };

function parseEntity(value: unknown, kind: 'series' | 'goal'): GoalSetupEntityInput | GoalSetupGoalInput {
  if (!isObject(value)) return fail(`${kind}必须是对象。`);
  const keys = ['ref', 'id', 'title', 'scopeId', 'metric', 'targetValue', 'startDate', 'endDate', 'filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource', 'filterExpression'];
  if (kind === 'goal') keys.push('majorGoalId', 'majorGoalRef');
  if (!allowed(value, keys)) return fail(`${kind}包含不支持的字段。`);
  if (!string(value.ref, 80) || !/^[\w.-]+$/u.test(value.ref)) return fail(`${kind}缺少有效ref。`);
  if (value.id !== undefined && !string(value.id, 160)) return fail(`${kind}的id无效。`);
  if (!string(value.title) || !string(value.scopeId) || !metrics.has(value.metric as GoalSetupMetric)) return fail(`${kind}的名称、领域或统计指标无效。`);
  if (typeof value.targetValue !== 'number' || !Number.isFinite(value.targetValue) || value.targetValue < 0 || value.targetValue > 1_000_000_000) return fail(`${kind}目标值必须是0到1000000000之间的有限数值。`);
  if (!validDate(value.startDate) || !validDate(value.endDate) || value.startDate > value.endDate) return fail(`${kind}的日期必须有效，且开始日期不能晚于结束日期。`);
  for (const field of ['filterActivityIds', 'filterTodoCategories', 'filterTodoCategorySource'] as const) {
    const list = value[field];
    if (list !== undefined && (!Array.isArray(list) || list.length > 100 || list.some((item) => !string(item, 160)))) return fail(`${kind}.${field}必须是最多100项的ID数组。`);
  }
  if (value.filterExpression !== undefined && (typeof value.filterExpression !== 'string' || value.filterExpression.length > 2000)) return fail(`${kind}筛选表达式过长或无效。`);
  const result = {
    ref: value.ref.trim(), ...(typeof value.id === 'string' ? { id: value.id.trim() } : {}), title: value.title.trim(), scopeId: value.scopeId.trim(),
    metric: value.metric as GoalSetupMetric, targetValue: value.targetValue,
    startDate: value.startDate, endDate: value.endDate,
    ...(value.filterActivityIds !== undefined ? { filterActivityIds: [...new Set(value.filterActivityIds as string[])] } : {}),
    ...(value.filterTodoCategories !== undefined ? { filterTodoCategories: [...new Set(value.filterTodoCategories as string[])] } : {}),
    ...(value.filterTodoCategorySource !== undefined ? { filterTodoCategorySource: [...new Set(value.filterTodoCategorySource as string[])] } : {}),
    ...(typeof value.filterExpression === 'string' ? { filterExpression: value.filterExpression } : {})
  };
  if (kind === 'goal') {
    if (value.majorGoalId !== undefined && !string(value.majorGoalId, 160)) return fail('goal.majorGoalId无效。');
    if (value.majorGoalRef !== undefined && !string(value.majorGoalRef, 80)) return fail('goal.majorGoalRef无效。');
    if (value.majorGoalId !== undefined && value.majorGoalRef !== undefined) return fail('goal不能同时提供majorGoalId和majorGoalRef。');
    return { ...result, ...(typeof value.majorGoalId === 'string' ? { majorGoalId: value.majorGoalId.trim() } : {}), ...(typeof value.majorGoalRef === 'string' ? { majorGoalRef: value.majorGoalRef.trim() } : {}) };
  }
  return result;
}

export function parseGoalSetupProposal(value: unknown): GoalSetupProposal {
  if (!isObject(value) || !allowed(value, ['title', 'majorGoals', 'goals'])) return fail('仅允许title、majorGoals和goals。');
  if (!string(value.title) || !Array.isArray(value.majorGoals) || !Array.isArray(value.goals) || value.majorGoals.length > 12 || value.goals.length > 48 || value.majorGoals.length + value.goals.length === 0) return fail('方案标题或目标数量无效。');
  const majorGoals = value.majorGoals.map((item) => parseEntity(item, 'series') as GoalSetupEntityInput);
  const goals = value.goals.map((item) => parseEntity(item, 'goal') as GoalSetupGoalInput);
  const refs = [...majorGoals, ...goals].map((item) => item.ref);
  if (new Set(refs).size !== refs.length) return fail('ref必须全局唯一。');
  const ids = [...majorGoals.flatMap((item) => item.id ? [`series:${item.id}`] : []), ...goals.flatMap((item) => item.id ? [`goal:${item.id}`] : [])];
  if (new Set(ids).size !== ids.length) return fail('同一类型的对象不能重复修改。');
  const majorRefs = new Set(majorGoals.map((item) => item.ref));
  for (const goal of goals) if (goal.majorGoalRef && !majorRefs.has(goal.majorGoalRef)) return fail(`阶段目标${goal.title}引用了未提供的系列ref。`);
  return { title: value.title.trim(), majorGoals, goals };
}

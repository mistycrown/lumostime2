/**
 * @file goalValidation.ts
 * @updated 2026-12-02: Validates the optional goal scope requirement for todo projects.
 * @updated 2026-12-01: Validates weighted todo quotas, including zero-task stages.
 * @updated 2026-11-30: Validates calendar schedules and default quotas for filtered todo stages.
 * @updated 2026-11-30: Validates schedule settings for dated progress items.
 * @updated 2026-11-30: Validates the optional goal scope requirement for log metrics.
 * @input Untrusted goal containers from editors, AI proposals or synchronization
 * @output Shared calendar and goal validation at data boundaries
 * @pos Utility (Goal Validation)
 * @updated 2026-11-24: Rejects removed numeric milestone forms at persistence and AI boundaries.
 * @updated 2026-11-27: Validates custom habit phase ranges at persistence boundaries.
 * @updated 2026-11-27: Validates metric checkpoint calendar periods.
 * @updated 2026-11-27: Validates saved relative quota weights.
 */
import type { GoalV2 } from '../types';

export const GOAL_QUOTA_WEIGHT = { min: 20, baseline: 100, max: 180, step: 5 } as const;

export const isGoalCalendarDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime()) && date.getFullYear() === Number(value.slice(0, 4)) && date.getMonth() + 1 === Number(value.slice(5, 7)) && date.getDate() === Number(value.slice(8, 10));
};
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export const isGoalQuotaWeight = (value: unknown): value is number => finite(value) && value >= GOAL_QUOTA_WEIGHT.min && value <= GOAL_QUOTA_WEIGHT.max;
const positive = (value: unknown): value is number => finite(value) && value > 0;
const range = (start: unknown, end: unknown) => isGoalCalendarDate(start) && isGoalCalendarDate(end) && start <= end;

export function validateGoalV2(value: unknown, allowLegacyOverlap = false): string | null {
  if (!object(value) || value.schemaVersion !== 2 || !text(value.id) || !text(value.title) || !text(value.scopeId)) return '请填写目标名称和所属领域';
  if (!range(value.startDate, value.endDate)) return '起止日期必须是合法日历日，结束不能早于开始';
  if (!['active', 'completed', 'failed', 'paused', 'archived'].includes(String(value.status)) || !text(value.createdAt) || !text(value.updatedAt) || !finite(value.order)) return '目标状态或元数据无效';
  if (!Array.isArray(value.items) || !value.items.length || value.items.length > 100) return '目标须包含 1 至 100 条推进项';
  const ids = new Set<string>();
  for (const item of value.items) {
    if (!object(item) || !text(item.id) || ids.has(item.id) || !text(item.title) || !positive(item.weight) || !finite(item.order)) return '推进项名称和唯一 ID 必填，权重必须为有限正数';
    ids.add(item.id);
    const weightedTodo = item.kind === 'todo_project' && item.checkpointAllocation === 'weighted';
    if (item.startDate !== undefined || item.endDate !== undefined) {
      if (!range(item.startDate ?? value.startDate, item.endDate ?? value.endDate)) return '推进项独立统计区间无效';
    }
    if (item.filterExpression !== undefined && typeof item.filterExpression !== 'string') return '筛选表达式无效';
    if (item.kind === 'log_metric') {
      if (item.requireGoalScope !== undefined && typeof item.requireGoalScope !== 'boolean') return '记录所属领域设置无效';
      if (item.filterActivityIds !== undefined && (!Array.isArray(item.filterActivityIds) || item.filterActivityIds.some((id) => !text(id)))) return '活动筛选无效';
      if (!['duration_raw', 'duration_weighted', 'frequency_days', 'record_count', 'attribute_sum', 'duration_limit'].includes(String(item.metric)) || !positive(item.targetValue)) return '记录指标无效或目标值不是有限正数';
      if (item.checkpointPeriod !== undefined && item.checkpointPeriod !== 'week' && item.checkpointPeriod !== 'month') return '记录统计分段周期无效';
      if (item.checkpointDatesFixed !== undefined && typeof item.checkpointDatesFixed !== 'boolean') return '分段日期设置无效';
      if (item.metric === 'attribute_sum' && (!object(item.attributeConfig) || !text(item.attributeConfig.activityId) || !text(item.attributeConfig.attributeId) || typeof item.attributeConfig.unit !== 'string')) return '请选择活动和数值属性';
    } else if (item.kind === 'todo_project') {
      if (item.requireGoalScope !== undefined && typeof item.requireGoalScope !== 'boolean') return '待办所属领域设置无效';
      if (item.filterTodoCategories !== undefined && (!Array.isArray(item.filterTodoCategories) || item.filterTodoCategories.some((id) => !text(id)))) return '待办分类筛选无效';
      if (item.mode === 'bound_parent_todo' ? !text(item.parentTodoId) : item.mode !== 'filter_count' || !positive(item.targetValue)) return '请选择父待办或设置正数统计目标';
      if (item.checkpointPeriod !== undefined && item.checkpointPeriod !== 'week' && item.checkpointPeriod !== 'month') return '待办分段周期无效';
      if (item.checkpointDatesFixed !== undefined && typeof item.checkpointDatesFixed !== 'boolean') return '分段日期设置无效';
      if (item.checkpointAllocation !== undefined && item.checkpointAllocation !== 'weighted') return '待办配额分配方式无效';
      if (weightedTodo && item.mode === 'filter_count' && !Number.isSafeInteger(item.targetValue)) return '目标完成数须为正整数';
      if (item.checkpointTargetValue !== undefined && (!positive(item.checkpointTargetValue) || !Number.isInteger(item.checkpointTargetValue))) return '阶段默认完成数须为正整数';
    } else if (item.kind === 'habit_rate') {
      if (item.phasePeriod !== undefined && item.phasePeriod !== 'week' && item.phasePeriod !== 'month') return '日课分段周期无效';
      if (!text(item.habitId) || !finite(item.targetRate) || item.targetRate < 0.01 || item.targetRate > 1) return '请选择日课，目标达成率须为 1% 至 100%';
      if (item.phases !== undefined) {
        if (!Array.isArray(item.phases) || item.phases.some((phase) => !object(phase) || !text(phase.id) || !text(phase.title) || !range(phase.startDate, phase.endDate))) return '请填写有效的日课阶段名称、开始日期和结束日期';
        if (item.phases.some((phase) => phase.quotaWeight !== undefined && !isGoalQuotaWeight(phase.quotaWeight))) return '阶段配额比例无效';
        if (new Set(item.phases.map((phase) => phase.id)).size !== item.phases.length) return '日课阶段 ID 不能重复';
        const ordered = [...item.phases].sort((left, right) => String(left.startDate).localeCompare(String(right.startDate)));
        if (ordered.some((phase, index) => index > 0 && phase.startDate <= ordered[index - 1].endDate)) return '日课阶段日期不能重叠';
      }
    } else if (item.kind === 'manual_milestone') {
      if (item.inputType === 'boolean') {
        if (item.isCompleted !== undefined && typeof item.isCompleted !== 'boolean') return '勾选状态无效';
        if (item.completedAt !== undefined && (typeof item.completedAt !== 'string' || !Number.isFinite(Date.parse(item.completedAt)))) return '完成日期无效';
      }
      else if (item.inputType === 'stages') {
        if (!Array.isArray(item.stages) || !item.stages.length || item.stages.some((stage) => !object(stage) || !text(stage.id) || !text(stage.title) || !positive(stage.weight) || typeof stage.isCompleted !== 'boolean' || stage.completedAt !== undefined && (typeof stage.completedAt !== 'string' || !Number.isFinite(Date.parse(stage.completedAt))))) return '里程碑阶段须有名称和正数权重；完成日期由勾选自动记录';
        if (new Set(item.stages.map((stage) => stage.id)).size !== item.stages.length) return '里程碑阶段 ID 不能重复';
      } else return '里程碑形态无效';
    } else return '推进项类型无效';
    if (item.checkpoints !== undefined) {
      const checkpoints = item.checkpoints;
      if (!Array.isArray(checkpoints) || checkpoints.some((point) => !object(point) || !text(point.id) || !text(point.title) || !range(point.startDate, point.endDate) || (weightedTodo ? !finite(point.targetValue) || !Number.isSafeInteger(point.targetValue) || point.targetValue < 0 : !positive(point.targetValue)) || point.weight !== undefined && !positive(point.weight))) return '检查点日期、配额或权重无效';
      if ((item.kind === 'log_metric' || weightedTodo) && checkpoints.some((point) => point.quotaWeight !== undefined && !isGoalQuotaWeight(point.quotaWeight))) return '阶段配额比例无效';
      if (new Set(checkpoints.map((point) => point.id)).size !== checkpoints.length) return '检查点 ID 不能重复';
      if (!allowLegacyOverlap && item.metric === 'duration_limit' && checkpoints.some((left, index) => checkpoints.slice(index + 1).some((right) => left.startDate <= right.endDate && right.startDate <= left.endDate))) return '时长上限项的分段日期不能重叠';
    }
  }
  return null;
}

export function assertGoalV2(value: unknown, allowLegacyOverlap = false): asserts value is GoalV2 {
  const error = validateGoalV2(value, allowLegacyOverlap);
  if (error) throw new Error(error);
}

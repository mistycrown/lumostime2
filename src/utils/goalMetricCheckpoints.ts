/**
 * @file goalMetricCheckpoints.ts
 * @updated 2026-12-01: Allocates weighted todo quotas in whole tasks.
 * @updated 2026-11-30: Extends generated todo schedules with their configured default quota.
 * @updated 2026-11-30: Aligns calendar-generated stages with the effective statistics range.
 * @input A metric target, inclusive date ranges, and an optional calendar period
 * @output Natural-week or natural-month checkpoint ranges and prorated targets
 * @updated 2026-11-27: Redistributes the covered allocation using optional stage weights.
 */
import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, format, getDaysInMonth, parseISO, startOfDay, startOfWeek } from 'date-fns';
import type { GoalItem, GoalMetricCheckpoint, LogMetricGoalItem, TodoProjectGoalItem } from '../types';
import { GOAL_QUOTA_WEIGHT, isGoalCalendarDate } from './goalValidation';

type DateRange = Pick<GoalMetricCheckpoint, 'startDate' | 'endDate'>;
type CalendarPeriod = NonNullable<LogMetricGoalItem['checkpointPeriod']>;

const calendarSlices = ({ startDate, endDate }: DateRange, period: CalendarPeriod) => {
  const end = parseISO(endDate);
  const slices = [];
  for (let start = parseISO(startDate); start <= end;) {
    const boundary = startOfDay(period === 'week' ? endOfWeek(start, { weekStartsOn: 1 }) : endOfMonth(start));
    const last = boundary < end ? boundary : end;
    const days = differenceInCalendarDays(last, start) + 1;
    slices.push({ start, last, fraction: days / (period === 'week' ? 7 : getDaysInMonth(start)) });
    start = addDays(last, 1);
  }
  return slices;
};

const isValidRange = ({ startDate, endDate }: DateRange) => (
  isGoalCalendarDate(startDate) && isGoalCalendarDate(endDate) && startDate <= endDate
);

export const resolveGoalItemDates = (goal: DateRange, item: Partial<DateRange>): DateRange => ({
  startDate: item.startDate ?? goal.startDate,
  endDate: item.endDate ?? goal.endDate
});

export const splitGoalMetricCheckpoints = (range: DateRange, period: CalendarPeriod) => {
  if (!isValidRange(range)) return [];
  return calendarSlices(range, period).map(({ start, last }, index) => ({
    title: period === 'week' ? '第 ' + (index + 1) + ' 周' : format(start, 'M') + ' 月',
    startDate: format(start, 'yyyy-MM-dd'),
    endDate: format(last, 'yyyy-MM-dd')
  }));
};

const quotaWeight = (range: DateRange, period?: CalendarPeriod): number => (
  period === 'month'
    ? calendarSlices(range, period).reduce((sum, slice) => sum + slice.fraction, 0)
    : differenceInCalendarDays(parseISO(range.endDate), parseISO(range.startDate)) + 1
);

export function allocateGoalMetricCheckpoints({ checkpoints, targetValue, checkpointPeriod, startDate, endDate }: DateRange & Pick<LogMetricGoalItem, 'checkpoints' | 'targetValue' | 'checkpointPeriod'>) {
  const range = { startDate, endDate };
  if (!checkpoints?.length || !isValidRange(range)) return checkpoints;
  const totalWeight = quotaWeight(range, checkpointPeriod);
  const baseWeights = checkpoints.map((checkpoint) => isValidRange(checkpoint) ? quotaWeight(checkpoint, checkpointPeriod) : 0);
  const { baseline, min, max } = GOAL_QUOTA_WEIGHT;
  const relativeWeights = checkpoints.map(({ quotaWeight: weight }) => weight !== undefined && weight >= min && weight <= max ? weight : baseline);
  if (relativeWeights.every((weight) => weight === baseline)) {
    return checkpoints.map((checkpoint, index) => baseWeights[index] > 0
      ? { ...checkpoint, targetValue: targetValue * baseWeights[index] / totalWeight }
      : checkpoint);
  }

  // Keep the date-based share of the goal assigned to the saved stages when there are gaps.
  const covered = baseWeights.reduce((sum, weight) => sum + weight, 0);
  const budget = targetValue * Math.min(1, covered / totalWeight);
  const adjusted = baseWeights.map((weight, index) => weight * relativeWeights[index] / baseline);
  const adjustedTotal = adjusted.reduce((sum, weight) => sum + weight, 0);
  return checkpoints.map((checkpoint, index) => adjusted[index] > 0
    ? { ...checkpoint, targetValue: budget * (adjusted[index] / adjustedTotal) }
    : checkpoint);
}

export function allocateTodoProjectCheckpoints(item: DateRange & Pick<TodoProjectGoalItem, 'checkpoints' | 'targetValue' | 'checkpointPeriod'>) {
  const { checkpoints, targetValue } = item;
  if (!checkpoints?.length || targetValue === undefined || !Number.isSafeInteger(targetValue) || targetValue <= 0 || !isValidRange(item)) return checkpoints;

  const covered = checkpoints.map((stage) => ({
    ...stage,
    startDate: stage.startDate < item.startDate ? item.startDate : stage.startDate,
    endDate: stage.endDate > item.endDate ? item.endDate : stage.endDate,
    targetValue: 0
  }));
  const shares = allocateGoalMetricCheckpoints({ ...item, targetValue, checkpoints: covered }) ?? [];
  const total = shares.reduce((sum, stage) => sum + stage.targetValue, 0);
  const scale = total > targetValue ? targetValue / total : 1;
  const quotas = new Map<string, number>();
  let cumulative = 0;
  // Round cumulative quotas so enough small shares still add up to a whole task.
  for (const stage of [...shares].sort((left, right) => left.startDate.localeCompare(right.startDate))) {
    const previous = Math.round(cumulative);
    cumulative += stage.targetValue * scale;
    quotas.set(stage.id, Math.round(cumulative) - previous);
  }
  return checkpoints.map((stage) => ({ ...stage, targetValue: quotas.get(stage.id) ?? 0 }));
}

const sameRange = (left: DateRange, right: DateRange) => left.startDate === right.startDate && left.endDate === right.endDate;

const resizeCalendarStages = <Stage extends DateRange & { id: string; title: string }>(
  stages: Stage[], previous: DateRange, next: DateRange, period: CalendarPeriod,
  createStage: (segment: DateRange & { id: string; title: string }) => Stage
): Stage[] => {
  const previousSegments = splitGoalMetricCheckpoints(previous, period);
  if (previousSegments.length !== stages.length || !stages.every((stage, index) => sameRange(stage, previousSegments[index]))) return stages;

  const periodKey = ({ startDate }: DateRange) => period === 'month'
    ? startDate.slice(0, 7)
    : format(startOfWeek(parseISO(startDate), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const existing = new Map(stages.map((stage, index) => [periodKey(stage), { stage, defaultTitle: previousSegments[index].title }]));
  return splitGoalMetricCheckpoints(next, period).map((segment) => {
    const key = periodKey(segment);
    const saved = existing.get(key);
    if (!saved) return createStage({ ...segment, id: 'calendar-' + period + '-' + key });
    return { ...saved.stage, ...segment, title: saved.stage.title === saved.defaultTitle ? segment.title : saved.stage.title };
  });
};

export function syncGoalItemSchedule(item: GoalItem, previous: DateRange, next: DateRange): GoalItem {
  if (sameRange(previous, next) || !isValidRange(previous) || !isValidRange(next)) return item;

  if (item.kind === 'log_metric' && item.checkpoints?.length) {
    const checkpoints = item.checkpointPeriod && !item.checkpointDatesFixed
      ? resizeCalendarStages(item.checkpoints, previous, next, item.checkpointPeriod, (stage) => ({ ...stage, targetValue: item.targetValue }))
      : item.checkpoints;
    return { ...item, checkpoints: allocateGoalMetricCheckpoints({ ...item, ...next, checkpoints }) };
  }
  if (item.kind === 'habit_rate' && item.phasePeriod && item.phases?.length) {
    return { ...item, phases: resizeCalendarStages(item.phases, previous, next, item.phasePeriod, (stage) => stage) };
  }
  if (item.kind === 'todo_project' && item.mode === 'filter_count' && item.checkpoints?.length) {
    const checkpoints = item.checkpointPeriod && !item.checkpointDatesFixed
      ? resizeCalendarStages(item.checkpoints, previous, next, item.checkpointPeriod, (stage) => ({ ...stage, targetValue: item.checkpointTargetValue ?? 1 }))
      : item.checkpoints;
    return { ...item, checkpoints: item.checkpointAllocation === 'weighted'
      ? allocateTodoProjectCheckpoints({ ...item, ...next, checkpoints })
      : checkpoints };
  }
  return item;
}

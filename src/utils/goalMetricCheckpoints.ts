/**
 * @file goalMetricCheckpoints.ts
 * @input A metric target, inclusive date ranges, and an optional calendar period
 * @output Natural-week or natural-month checkpoint ranges and prorated targets
 */
import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, format, getDaysInMonth, parseISO, startOfDay } from 'date-fns';
import type { GoalMetricCheckpoint, LogMetricGoalItem } from '../types';
import { isGoalCalendarDate } from './goalValidation';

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
  return checkpoints.map((checkpoint) => isValidRange(checkpoint)
    ? { ...checkpoint, targetValue: targetValue * quotaWeight(checkpoint, checkpointPeriod) / totalWeight }
    : checkpoint);
}

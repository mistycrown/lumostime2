/**
 * @file goalHabitPhases.ts
 * @input Habit goal date range and phase settings
 * @output Calendar-aligned phase ranges for adherence statistics
 */
import { differenceInCalendarDays, endOfMonth, endOfQuarter, endOfWeek, endOfYear, format, parseISO, addDays, startOfDay } from 'date-fns';
import type { HabitRateGoalItem } from '../types';

const units = {
  week: { end: (date: Date) => endOfWeek(date, { weekStartsOn: 1 }), title: (date: Date) => format(date, 'M/d') + ' 周' },
  month: { end: endOfMonth, title: (date: Date) => format(date, 'M') + ' 月' },
  quarter: { end: endOfQuarter, title: (date: Date) => format(date, 'yyyy') + '年第 ' + format(date, 'Q') + ' 季度' },
  year: { end: endOfYear, title: (date: Date) => format(date, 'yyyy') + ' 年' },
};

export function buildHabitPhases({ startDate, endDate, phaseMode, phases }: Pick<HabitRateGoalItem, 'phaseMode' | 'phases'> & { startDate: string; endDate: string }) {
  if (phaseMode === 'custom' && phases?.length) {
    return phases.filter((phase) => phase.startDate <= endDate && phase.endDate >= startDate)
      .map((phase) => ({ ...phase, startDate: phase.startDate < startDate ? startDate : phase.startDate, endDate: phase.endDate > endDate ? endDate : phase.endDate }))
      .sort((left, right) => left.startDate.localeCompare(right.startDate));
  }
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  const days = differenceInCalendarDays(end, start) + 1;
  const unit = units[phaseMode && phaseMode !== 'auto' && phaseMode !== 'custom'
    ? phaseMode
    : days <= 42 ? 'week' : days <= 366 ? 'month' : days <= 1461 ? 'quarter' : 'year'];
  const ranges: NonNullable<HabitRateGoalItem['phases']> = [];
  for (let date = start; date <= end;) {
    const boundary = startOfDay(unit.end(date));
    const last = boundary < end ? boundary : end;
    const first = format(date, 'yyyy-MM-dd');
    ranges.push({ id: first, title: unit.title(date), startDate: first, endDate: format(last, 'yyyy-MM-dd') });
    date = addDays(last, 1);
  }
  return ranges;
}

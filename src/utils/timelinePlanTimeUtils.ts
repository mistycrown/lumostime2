/**
 * @file timelinePlanTimeUtils.ts
 * @input Planned logs, numeric local date/time drafts, delay minutes and current todos
 * @output Validated same-day plan ranges and metadata-preserving rescheduled logs
 * @pos Utility (Timeline plans)
 * @updated 2026-11-03: Adds strict digit parsing, duration-preserving delays and recurring-plan save guards.
 */
import type { Log, TodoItem } from '../types';
import { formatDateKey, parseDateKey } from './todoScheduleUtils';
import { isAutoRecurringPlanDeleteLocked } from './todoRecurringPlanUtils';

export interface TimelinePlanTimeRange {
  startTime: number;
  endTime: number;
}

export interface TimelinePlanTimeDraft {
  date: string;
  start: string;
  end: string;
}

const pad = (value: number): string => String(value).padStart(2, '0');
const clockDigits = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}${pad(date.getMinutes())}`;
};

export const getTimelinePlanTimeDraft = (range: TimelinePlanTimeRange): TimelinePlanTimeDraft => ({
  date: formatDateKey(new Date(range.startTime)).replaceAll('-', ''),
  start: clockDigits(range.startTime),
  end: clockDigits(range.endTime)
});

export const parseTimelinePlanClock = (value: string): number | null => {
  if (!/^\d{4}$/.test(value)) return null;
  const hour = Number(value.slice(0, 2));
  const minute = Number(value.slice(2));
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
};

const isValidRange = (range: TimelinePlanTimeRange): boolean => (
  Number.isFinite(range.startTime) && Number.isFinite(range.endTime)
  && !Number.isNaN(new Date(range.startTime).getTime()) && !Number.isNaN(new Date(range.endTime).getTime())
  && range.endTime > range.startTime
  && formatDateKey(new Date(range.startTime)) === formatDateKey(new Date(range.endTime))
);

export const parseTimelinePlanTimeDraft = (draft: TimelinePlanTimeDraft): TimelinePlanTimeRange | null => {
  if (!/^\d{8}$/.test(draft.date)) return null;
  const date = parseDateKey(`${draft.date.slice(0, 4)}-${draft.date.slice(4, 6)}-${draft.date.slice(6)}`);
  const start = parseTimelinePlanClock(draft.start);
  const end = parseTimelinePlanClock(draft.end);
  if (!date || start === null || end === null || end <= start) return null;
  const atMinute = (minutes: number): number => {
    const value = new Date(date);
    value.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return value.getHours() * 60 + value.getMinutes() === minutes ? value.getTime() : NaN;
  };
  const range = { startTime: atMinute(start), endTime: atMinute(end) };
  return isValidRange(range) ? range : null;
};

export const shiftTimelinePlanTime = (range: TimelinePlanTimeRange, minutes: number): TimelinePlanTimeRange | null => {
  if (!isValidRange(range) || !Number.isFinite(minutes) || minutes <= 0) return null;
  const offset = minutes * 60000;
  const shifted = { startTime: range.startTime + offset, endTime: range.endTime + offset };
  return isValidRange(shifted) ? shifted : null;
};

export const buildRescheduledTimelinePlan = (
  log: Log | null,
  todos: TodoItem[],
  range: TimelinePlanTimeRange
): Log | null => {
  if (!log?.isPlanned || !isValidRange(range)
    || isAutoRecurringPlanDeleteLocked(log, todos.find((todo) => todo.id === log.linkedTodoId))) return null;
  return { ...log, ...range, duration: Math.round((range.endTime - range.startTime) / 1000) };
};

export const formatTimelinePlanTime = (range: TimelinePlanTimeRange): string => {
  const start = new Date(range.startTime);
  const end = new Date(range.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const minutes = Math.round((range.endTime - range.startTime) / 60000);
  const duration = minutes % 60 === 0 ? `${minutes / 60}小时` : `${minutes}分钟`;
  const clock = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${formatDateKey(start).replaceAll('-', '.')}　${clock(start)}–${clock(end)} · ${duration}`;
};

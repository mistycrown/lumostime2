/**
 * @file timelineMultiDayDragUtils.ts
 * @input Live todos, schedule drop kinds and local date keys
 * @output Validated non-destructive schedule mutations and rolling mobile date buffers
 * @pos Utility (Timeline)
 * @updated 2026-11-12: Separates dated scheduling from time-block creation and supports seamless buffered day scrolling.
 */
import { TodoItem } from '../types';
import { formatDateKey, parseDateKey } from './todoScheduleUtils';

export type TimelineScheduleKind = 'scheduled' | 'deadline' | 'maybe';
export const TIMELINE_MOBILE_BUFFER_DAYS = 7;

export const buildTimelineScheduledTodo = (todo: TodoItem | undefined, dateKey: string, kind: TimelineScheduleKind): TodoItem | null => {
  if (!todo || !parseDateKey(dateKey) || todo.isCompleted || todo.abandonedAt || todo.recurrenceRule) return null;
  if (kind === 'maybe') {
    if (dateKey < formatDateKey(new Date())) return null;
    return { ...todo, maybeDates: Array.from(new Set([...(todo.maybeDates || []), dateKey])).sort() };
  }
  return kind === 'deadline' ? { ...todo, deadlineDate: dateKey } : { ...todo, scheduledDate: dateKey };
};

export const getBufferedTimelineDates = (dates: Date[], buffer: number): Date[] => {
  if (!dates.length) return [];
  const first = dates[0];
  return Array.from({ length: dates.length + buffer * 2 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index - buffer));
};

export const getTimelineScrollShift = (scrollLeft: number, dayWidth: number, buffer: number): number => (
  dayWidth > 0 ? Math.round((scrollLeft - buffer * dayWidth) / dayWidth) : 0
);

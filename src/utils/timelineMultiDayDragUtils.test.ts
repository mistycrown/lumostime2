/**
 * @file timelineMultiDayDragUtils.test.ts
 * @input Open/closed todos and scroll offsets across calendar boundaries
 * @output Regressions for non-destructive schedule drops and seamless mobile rebasing
 * @pos Test
 * @updated 2026-11-12: Covers independent date kinds, local date buffers and signed scroll rounding.
 */
import { describe, expect, test } from 'vitest';
import { TodoItem } from '../types';
import { buildTimelineScheduledTodo, getBufferedTimelineDates, getTimelineScrollShift } from './timelineMultiDayDragUtils';
import { getTimelineOverviewDates } from './timelineMultiDayUtils';
import { formatDateKey } from './todoScheduleUtils';

const todo = { id: 'task', title: 'Task', isCompleted: false, scheduledDate: '2026-11-01', deadlineDate: '2026-12-31', maybeDates: ['2099-12-30'], linkedCategoryId: 'work', note: 'Keep this' } as TodoItem;

describe('multi-day schedule drops', () => {
  test('only changes the selected date kind and preserves the live todo', () => {
    expect(buildTimelineScheduledTodo(todo, '2026-11-12', 'scheduled')).toEqual({ ...todo, scheduledDate: '2026-11-12' });
    expect(buildTimelineScheduledTodo(todo, '2026-11-12', 'deadline')).toEqual({ ...todo, deadlineDate: '2026-11-12' });
    expect(todo.scheduledDate).toBe('2026-11-01');
  });
  test('maybe dates are additive, sorted and deduplicated', () => {
    const next = buildTimelineScheduledTodo(todo, '2099-12-29', 'maybe')!;
    expect(next.maybeDates).toEqual(['2099-12-29', '2099-12-30']);
    expect(buildTimelineScheduledTodo(next, '2099-12-29', 'maybe')).toEqual(next);
    expect(buildTimelineScheduledTodo(todo, '2000-01-01', 'maybe')).toBeNull();
  });
  test('rejects missing, invalid, completed, abandoned and recurring schedules', () => {
    for (const item of [undefined, { ...todo, isCompleted: true }, { ...todo, abandonedAt: '2026-11-12T08:00:00.000Z' }, { ...todo, recurrenceRule: { frequency: 'daily', interval: 1, startDate: '2026-11-01' } } as TodoItem]) {
      expect(buildTimelineScheduledTodo(item, '2026-11-12', 'scheduled')).toBeNull();
    }
    expect(buildTimelineScheduledTodo(todo, 'invalid', 'scheduled')).toBeNull();
  });
});

describe('mobile continuous dates', () => {
  test('mobile seven-day ranges move one day without snapping to Monday', () => {
    const dates = getTimelineOverviewDates(new Date(2026, 11, 31), 7, false).map(formatDateKey);
    expect(dates[0]).toBe('2026-12-31');
    expect(dates[6]).toBe('2027-01-06');
  });
  test('buffers local days across leap/month/year boundaries', () => {
    const dates = getTimelineOverviewDates(new Date(2028, 1, 28), 3, false);
    const buffer = getBufferedTimelineDates(dates, 7).map(formatDateKey);
    expect(buffer).toHaveLength(17);
    expect(buffer.slice(7, 10)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(buffer[0]).toBe('2028-02-21');
    expect(buffer[16]).toBe('2028-03-08');
    expect(getBufferedTimelineDates([], 7)).toEqual([]);
  });
  test('rebases to the nearest date in both directions', () => {
    expect(getTimelineScrollShift(700, 100, 7)).toBe(0);
    expect(getTimelineScrollShift(951, 100, 7)).toBe(3);
    expect(getTimelineScrollShift(449, 100, 7)).toBe(-3);
    expect(getTimelineScrollShift(0, 0, 7)).toBe(0);
  });
});

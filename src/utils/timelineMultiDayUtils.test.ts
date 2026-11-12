/**
 * @file timelineMultiDayUtils.test.ts
 * @updated 2026-11-12: Covers desktop preference migration into the supported 5–10 day range.
 * @updated 2026-11-12: Covers calendar-grid alignment, leap days and month boundaries.
 * @input Local calendar dates and saved day counts
 * @output Range, paging and corrupt-preference regression coverage
 * @pos Test
 * @updated 2026-11-10: Covers Sunday, month/year boundaries, custom counts and mobile paging.
 */
import { describe, expect, test } from 'vitest';
import { formatDateKey } from './todoScheduleUtils';
import { getTimelineMonthGrid, getTimelineOverviewDates, normalizeTimelineDayCount, normalizeTimelineDesktopDayCount, shiftTimelineOverviewDate } from './timelineMultiDayUtils';

describe('multi-day timeline ranges', () => {
  test.each([[1, 5], ['4', 5], [5, 5], [7, 7], [10, 10], ['14', 10], [null, 7], ['invalid', 7]])('normalizes desktop preference %s to %s', (saved, expected) => {
    expect(normalizeTimelineDesktopDayCount(saved)).toBe(expected);
  });
  test('builds a complete Monday-first month grid across year boundaries', () => {
    const dates = getTimelineMonthGrid(new Date(2027, 0, 1));
    expect(dates).toHaveLength(42);
    expect(dates[0].getDay()).toBe(1);
    expect(formatDateKey(dates[0])).toBe('2026-12-28');
    expect(dates.map(formatDateKey)).toContain('2027-01-31');
  });
  test('includes leap day exactly once in the month grid', () => {
    expect(getTimelineMonthGrid(new Date(2028, 1, 1)).map(formatDateKey).filter((date) => date === '2028-02-29')).toHaveLength(1);
  });
  test('shows Monday through Sunday for the default desktop week', () => {
    const dates = getTimelineOverviewDates(new Date(2026, 10, 15, 22), 7).map(formatDateKey);
    expect(dates).toHaveLength(7);
    expect(dates[0]).toBe('2026-11-09');
    expect(dates[6]).toBe('2026-11-15');
  });

  test('shows three consecutive mobile dates across a year boundary', () => {
    expect(getTimelineOverviewDates(new Date(2026, 11, 31, 23), 3).map(formatDateKey)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  test('supports one-day and fourteen-day custom ranges', () => {
    const date = new Date(2028, 1, 28);
    expect(getTimelineOverviewDates(date, 1).map(formatDateKey)).toEqual(['2028-02-28']);
    const days = getTimelineOverviewDates(date, 14).map(formatDateKey);
    expect(days).toHaveLength(14);
    expect(days[1]).toBe('2028-02-29');
    expect(days[13]).toBe('2028-03-12');
  });

  test('pages by the selected count in both directions without mutating the date', () => {
    const date = new Date(2026, 10, 1, 18);
    expect(formatDateKey(shiftTimelineOverviewDate(date, 3, -1))).toBe('2026-10-29');
    expect(formatDateKey(shiftTimelineOverviewDate(date, 5, 1))).toBe('2026-11-06');
    expect(date.getHours()).toBe(18);
  });

  test.each([null, '', 'invalid', 0, -1, 15, 2.5, Infinity])('uses device defaults for an invalid persisted count: %s', (value) => {
    expect(normalizeTimelineDayCount(value, 7)).toBe(7);
    expect(normalizeTimelineDayCount(value, 3)).toBe(3);
  });

  test('accepts saved counts', () => {
    expect(normalizeTimelineDayCount('5', 7)).toBe(5);
    expect(normalizeTimelineDayCount('14', 3)).toBe(14);
  });
});

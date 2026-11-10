/**
 * @file timelineMultiDayUtils.ts
 * @input Selected local date and responsive day count
 * @output Calendar-safe overview dates and page navigation
 * @pos Utility (Timeline)
 * @updated 2026-11-10: Supports adjustable 1–14 day ranges and separate desktop/mobile defaults.
 */
import { getStartOfWeek } from './todoScheduleUtils';

export const normalizeTimelineDayCount = (value: unknown, fallback: number): number => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 14 ? count : fallback;
};

export const getTimelineOverviewDates = (date: Date, dayCount: number): Date[] => {
  dayCount = normalizeTimelineDayCount(dayCount, 7);
  const start = dayCount === 7 ? getStartOfWeek(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Array.from({ length: dayCount }, (_, index) => (
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
  ));
};

export const shiftTimelineOverviewDate = (date: Date, dayCount: number, direction: -1 | 1): Date => (
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + normalizeTimelineDayCount(dayCount, 7) * direction)
);

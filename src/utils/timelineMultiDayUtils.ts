/**
 * @file timelineMultiDayUtils.ts
 * @updated 2026-11-12: Limits desktop multi-day preferences to 5–10 days while preserving the shared date helpers.
 * @updated 2026-11-12: Allows mobile seven-day ranges to roll by single days while desktop weeks remain Monday-aligned.
 * @updated 2026-11-12: Builds Monday-first month grids for the requested calendar navigation panel.
 * @input Selected local date and responsive day count
 * @output Calendar-safe overview dates and page navigation
 * @pos Utility (Timeline)
 * @updated 2026-11-10: Supports adjustable 1–14 day ranges and separate desktop/mobile defaults.
 */
import { getStartOfWeek } from './todoScheduleUtils';

export const TIMELINE_DESKTOP_DAY_COUNTS = [5, 6, 7, 8, 9, 10] as const;

export const normalizeTimelineDayCount = (value: unknown, fallback: number): number => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 14 ? count : fallback;
};

export const normalizeTimelineDesktopDayCount = (value: unknown): number => Math.max(
  TIMELINE_DESKTOP_DAY_COUNTS[0],
  Math.min(TIMELINE_DESKTOP_DAY_COUNTS[TIMELINE_DESKTOP_DAY_COUNTS.length - 1], normalizeTimelineDayCount(value, 7))
);

export const getTimelineOverviewDates = (date: Date, dayCount: number, alignWeek = true): Date[] => {
  dayCount = normalizeTimelineDayCount(dayCount, 7);
  const start = dayCount === 7 && alignWeek ? getStartOfWeek(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Array.from({ length: dayCount }, (_, index) => (
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
  ));
};

export const shiftTimelineOverviewDate = (date: Date, dayCount: number, direction: -1 | 1): Date => (
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + normalizeTimelineDayCount(dayCount, 7) * direction)
);

export const getTimelineMonthGrid = (month: Date): Date[] => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = getStartOfWeek(first);
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
};

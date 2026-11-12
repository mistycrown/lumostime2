/**
 * @file timelineMultiDayLayout.test.ts
 * @input Workspace bounds, agenda resize deltas and period-ending dates
 * @output Two-band geometry and local review date regression coverage
 * @pos Test
 * @updated 2026-11-12: Covers daily-check removal, bounded agenda resizing and applicable daily/weekly/monthly rows.
 */
import { describe, expect, test } from 'vitest';
import { formatDateKey } from './todoScheduleUtils';
import { DEFAULT_TIMELINE_AGENDA_RATIO, getTimelineReviewKinds, getTimelineReviewPeriod, normalizeTimelineAgendaRatio, resizeTimelineAgendaRatio, resolveTimelineAgendaHeight } from './timelineMultiDayLayout';

describe('agenda/time layout', () => {
  test.each([0, 100, 240, 540, 900])('fits a %ipx workspace', (height) => {
    const available = Math.max(0, height - 10);
    const agenda = resolveTimelineAgendaHeight(height, DEFAULT_TIMELINE_AGENDA_RATIO);
    expect(agenda).toBeGreaterThanOrEqual(0);
    expect(agenda).toBeLessThanOrEqual(available);
  });
  test('gives time blocks eighty percent of the default workspace', () => {
    expect(resolveTimelineAgendaHeight(700, 0.2)).toBeCloseTo(138);
  });
  test('resizes agenda directly against time blocks', () => {
    const start = resolveTimelineAgendaHeight(700, 0.2);
    const ratio = resizeTimelineAgendaRatio(700, start, 40);
    expect(resolveTimelineAgendaHeight(700, ratio)).toBeCloseTo(start + 40);
  });
  test('bounds extreme drags in both directions', () => {
    const start = resolveTimelineAgendaHeight(700, 0.2);
    expect(resolveTimelineAgendaHeight(700, resizeTimelineAgendaRatio(700, start, -10000))).toBeCloseTo(64);
    expect(resolveTimelineAgendaHeight(700, resizeTimelineAgendaRatio(700, start, 10000))).toBeCloseTo(530);
  });
  test.each([null, undefined, 0, -1, Infinity, '0.2'])('recovers invalid saved ratios: %s', (value) => {
    expect(normalizeTimelineAgendaRatio(value)).toBe(DEFAULT_TIMELINE_AGENDA_RATIO);
  });
  test('retains a custom agenda ratio from the old layout', () => {
    expect(normalizeTimelineAgendaRatio(0.36)).toBe(0.36);
  });
});

describe('review rows and navigation', () => {
  test('only lists the daily review on an ordinary weekday', () => {
    expect(getTimelineReviewKinds(new Date(2026, 10, 12))).toEqual(['daily']);
  });
  test('includes weekly review on Sunday', () => {
    expect(getTimelineReviewKinds(new Date(2026, 10, 15))).toEqual(['daily', 'weekly']);
  });
  test('includes monthly review at month end, and both periods when they coincide', () => {
    expect(getTimelineReviewKinds(new Date(2026, 10, 30))).toEqual(['daily', 'monthly']);
    expect(getTimelineReviewKinds(new Date(2026, 4, 31))).toEqual(['daily', 'weekly', 'monthly']);
  });
  test('opens the selected Sunday in its Monday-based week across a year boundary', () => {
    const period = getTimelineReviewPeriod(new Date(2027, 0, 3), 'weekly');
    expect(formatDateKey(period.start)).toBe('2026-12-28');
    expect(formatDateKey(period.end)).toBe('2027-01-03');
  });
  test('uses the full local leap-year month', () => {
    const period = getTimelineReviewPeriod(new Date(2028, 1, 7), 'monthly');
    expect(formatDateKey(period.start)).toBe('2028-02-01');
    expect(formatDateKey(period.end)).toBe('2028-02-29');
  });
  test('keeps daily review navigation on the clicked date', () => {
    const period = getTimelineReviewPeriod(new Date(2026, 10, 12, 23), 'daily');
    expect(formatDateKey(period.start)).toBe('2026-11-12');
    expect(formatDateKey(period.end)).toBe('2026-11-12');
  });
});

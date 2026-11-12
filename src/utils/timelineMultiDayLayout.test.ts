/**
 * @file timelineMultiDayLayout.test.ts
 * @updated 2026-11-12: Verifies compact defaults, migration of spacious defaults and preservation of custom panel splits.
 * @input Short/tall workspaces, collapsed bands, separator drags and review dates
 * @output Regression coverage for bounded adjacent resizing and correct calendar review periods
 * @pos Test
 * @updated 2026-11-12: Verifies usable remaining time space, zero-width collapsed checks and date-safe reviews.
 */
import { describe, expect, test } from 'vitest';
import { formatDateKey } from './todoScheduleUtils';
import { DEFAULT_TIMELINE_BAND_RATIOS, getTimelineReviewPeriod, normalizeTimelineBandRatios, resizeTimelineBand, resolveTimelineBandSizes } from './timelineMultiDayLayout';

describe('multi-day three-band layout', () => {
  test.each([0, 160, 320, 540, 900])('fits a %ipx workspace without overflowing', (height) => {
    const sizes = resolveTimelineBandSizes(height, DEFAULT_TIMELINE_BAND_RATIOS, false);
    expect(sizes.agenda).toBeGreaterThanOrEqual(0);
    expect(sizes.checks).toBeGreaterThanOrEqual(0);
    expect(sizes.timeline).toBeGreaterThanOrEqual(-0.00001);
    expect(sizes.agenda + sizes.checks + sizes.timeline).toBeCloseTo(Math.max(0, height - 20));
  });
  test('hides the daily-check band and returns its space to time blocks', () => {
    const expanded = resolveTimelineBandSizes(600, DEFAULT_TIMELINE_BAND_RATIOS, false);
    const collapsed = resolveTimelineBandSizes(600, DEFAULT_TIMELINE_BAND_RATIOS, true);
    expect(collapsed.checks).toBe(0);
    expect(collapsed.timeline).toBeGreaterThan(expanded.timeline + expanded.checks);
  });
  test('resizes the first two bands without moving the timeline boundary', () => {
    const sizes = resolveTimelineBandSizes(700, DEFAULT_TIMELINE_BAND_RATIOS, false);
    const next = resolveTimelineBandSizes(700, resizeTimelineBand(sizes, 'agenda', 12, false), false);
    expect(next.agenda).toBeCloseTo(sizes.agenda + 12);
    expect(next.checks).toBeCloseTo(sizes.checks - 12);
    expect(next.timeline).toBeCloseTo(sizes.timeline);
  });
  test('gives time blocks at least two thirds of the default workspace', () => {
    const sizes = resolveTimelineBandSizes(700, DEFAULT_TIMELINE_BAND_RATIOS, false);
    expect(sizes.timeline / sizes.available).toBeGreaterThanOrEqual(0.66);
  });
  test('migrates the old defaults without resetting custom proportions', () => {
    expect(normalizeTimelineBandRatios({ agenda: 0.3, checks: 0.18 })).toEqual(DEFAULT_TIMELINE_BAND_RATIOS);
    expect(normalizeTimelineBandRatios({ agenda: 0.4, checks: 0.2 })).toEqual({ agenda: 0.4, checks: 0.2 });
  });
  test('bounds both separator directions while keeping the time area usable', () => {
    const sizes = resolveTimelineBandSizes(700, DEFAULT_TIMELINE_BAND_RATIOS, false);
    for (const divider of ['agenda', 'checks'] as const) {
      for (const delta of [-10000, 10000]) {
        const next = resolveTimelineBandSizes(700, resizeTimelineBand(sizes, divider, delta, false), false);
        expect(next.agenda).toBeGreaterThanOrEqual(114);
        expect(next.checks).toBeGreaterThanOrEqual(64 - 0.00001);
        expect(next.timeline).toBeGreaterThanOrEqual(160 - 0.00001);
      }
    }
  });
  test('resizes agenda directly against time blocks when checks are collapsed', () => {
    const sizes = resolveTimelineBandSizes(700, DEFAULT_TIMELINE_BAND_RATIOS, true);
    const next = resolveTimelineBandSizes(700, resizeTimelineBand(sizes, 'agenda', 80, true), true);
    expect(next.agenda).toBeCloseTo(sizes.agenda + 80);
    expect(next.timeline).toBeCloseTo(sizes.timeline - 80);
    expect(normalizeTimelineBandRatios(resizeTimelineBand(sizes, 'agenda', 10000, true)).agenda).toBeGreaterThan(0.3);
  });
  test.each([null, {}, { agenda: -1, checks: 0.2 }, { agenda: Infinity, checks: 0.2 }])('recovers invalid saved proportions', (value) => {
    expect(normalizeTimelineBandRatios(value)).toEqual(DEFAULT_TIMELINE_BAND_RATIOS);
  });
});

describe('date-specific review navigation', () => {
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

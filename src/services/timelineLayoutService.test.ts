/**
 * @file timelineLayoutService.test.ts
 * @updated 2026-11-12: Covers two-mode Chronicle cycling and idempotent Todo migration.
 * @updated 2026-11-10: Covers the multi-day preference and the three-mode mobile cycle.
 * @input Timeline layout validation cases
 * @output Regression coverage for persisted Chronicle layout values
 * @pos Test
 * @description Ensures unknown local storage values cannot switch the Chronicle page to an unsupported layout.
 * @updated 2026-07-29: Removed default start-hour coverage after adopting current-time canvas positioning.
 */
import { describe, expect, test } from 'vitest';
import {
  DEFAULT_TIMELINE_LAYOUT_MODE,
  TIMELINE_LAYOUT_OPTIONS,
  isTimelineLayoutMode,
  getNextTimelineLayout,
  migrateTimelineMultiDayPreference
} from './timelineLayoutService';

describe('timeline layout preferences', () => {
  test('keeps the existing timeline as the default layout', () => {
    expect(DEFAULT_TIMELINE_LAYOUT_MODE).toBe('timeline');
  });

  test('accepts only the supported persisted layout values', () => {
    expect(TIMELINE_LAYOUT_OPTIONS.map((option) => option.value)).toEqual(['timeline', 'timeline-todo']);
    expect(isTimelineLayoutMode('timeline')).toBe(true);
    expect(isTimelineLayoutMode('timeline-todo')).toBe(true);
    expect(isTimelineLayoutMode('multi-day')).toBe(false);
    expect(isTimelineLayoutMode('unknown')).toBe(false);
    expect(isTimelineLayoutMode(null)).toBe(false);
  });

  test('cycles through every layout and returns to the timeline', () => {
    expect(getNextTimelineLayout('timeline')).toBe('timeline-todo');
    expect(getNextTimelineLayout('timeline-todo')).toBe('timeline');
  });

  test('moves an existing multi-day selection to Todo once and keeps responsive counts', () => {
    const values = new Map([['lumostime_timeline_layout', 'multi-day'], ['lumostime_timeline_mobile_days', '5']]);
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    migrateTimelineMultiDayPreference(storage);
    expect(values.get('lumostime_timeline_layout')).toBe('timeline');
    expect(values.get('todoScreenMode')).toBe('week');
    expect(values.get('todoScheduleViewMode')).toBe('multi-day');
    expect(values.get('lumostime_timeline_mobile_days')).toBe('5');
    values.set('todoScheduleViewMode', 'month');
    migrateTimelineMultiDayPreference(storage);
    expect(values.get('todoScheduleViewMode')).toBe('month');
  });

});

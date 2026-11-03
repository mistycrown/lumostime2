/**
 * @file timelinePlanTimeUtils.test.ts
 * @input Plan metadata, numeric date/time drafts and calendar boundary fixtures
 * @output Rescheduling validation, range preservation and current recurring-lock regressions
 * @pos Test (Timeline plans)
 * @updated 2026-11-03: Covers cross-date moves, midnight boundaries, strict inputs and metadata-preserving saves.
 */
import { describe, expect, test } from 'vitest';
import type { Log, TodoItem } from '../types';
import { buildRescheduledTimelinePlan, formatTimelinePlanTime, getTimelinePlanTimeDraft, parseTimelinePlanTimeDraft, shiftTimelinePlanTime } from './timelinePlanTimeUtils';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).getTime();
const plan: Log = { id: 'plan', categoryId: 'work', activityId: 'reading', title: '项目', note: '保留备注',
  linkedTodoId: 'todo', isPlanned: true, startTime: at(3, 14), endTime: at(3, 15), duration: 3600 };

describe('timeline plan rescheduling', () => {
  test('parses local dates and four-digit times without calendar rollover', () => {
    expect(parseTimelinePlanTimeDraft({ date: '20261104', start: '0930', end: '1015' })).toEqual({ startTime: at(4, 9, 30), endTime: at(4, 10, 15) });
    expect(parseTimelinePlanTimeDraft({ date: '20240229', start: '0000', end: '2359' })).not.toBeNull();
    for (const date of ['20260229', '20261131', '20261301', '202611', '2026-11-03', '２０２６１１０３']) {
      expect(parseTimelinePlanTimeDraft({ date, start: '1400', end: '1500' })).toBeNull();
    }
    for (const [start, end] of [['2400', '2500'], ['1460', '1500'], ['1400', '1400'], ['1500', '1400'], ['14:00', '1500'], ['140', '1500'], ['1400', '0000']]) {
      expect(parseTimelinePlanTimeDraft({ date: '20261103', start, end })).toBeNull();
    }
  });

  test('shifts from the original range and preserves its exact duration', () => {
    expect(shiftTimelinePlanTime(plan, 30)).toEqual({ startTime: at(3, 14, 30), endTime: at(3, 15, 30) });
    expect(shiftTimelinePlanTime(plan, 15)).toEqual({ startTime: at(3, 14, 15), endTime: at(3, 15, 15) });
    const late = { startTime: at(3, 23), endTime: at(3, 23, 30) };
    expect(shiftTimelinePlanTime(late, 60)).toEqual({ startTime: at(4, 0), endTime: at(4, 0, 30) });
    expect(shiftTimelinePlanTime(late, 45)).toBeNull();
    const precise = { startTime: at(3, 23, 30), endTime: at(4, 0) - 1 };
    const next = shiftTimelinePlanTime(precise, 60)!;
    expect(next.endTime - next.startTime).toBe(precise.endTime - precise.startTime);
    expect(shiftTimelinePlanTime(plan, NaN)).toBeNull();
  });

  test('preserves latest plan metadata while changing dates, times and derived duration', () => {
    const range = { startTime: at(4, 9), endTime: at(4, 9, 45) };
    const updated = buildRescheduledTimelinePlan({ ...plan, note: '最新备注' }, [], range)!;
    expect(updated).toEqual({ ...plan, ...range, duration: 2700, note: '最新备注' });
    expect(getTimelinePlanTimeDraft(updated)).toEqual({ date: '20261104', start: '0900', end: '0945' });
    expect(formatTimelinePlanTime(updated)).toContain('09:00–09:45 · 45分钟');
    expect(plan.startTime).toBe(at(3, 14));
    expect(buildRescheduledTimelinePlan(null, [], range)).toBeNull();
    expect(buildRescheduledTimelinePlan({ ...plan, isPlanned: false }, [], range)).toBeNull();
    expect(buildRescheduledTimelinePlan(plan, [], { startTime: NaN, endTime: at(4, 10) })).toBeNull();
    expect(buildRescheduledTimelinePlan(plan, [], { startTime: at(3, 23), endTime: at(4, 1) })).toBeNull();
  });

  test('uses current recurring settings to reject locked automatic plans', () => {
    const todo: TodoItem = { id: 'todo', title: '循环', categoryId: 'work', isCompleted: false,
      recurrenceRule: { frequency: 'daily', startDate: '2026-11-03' },
      recurringPlan: { enabled: true, startMinutes: 840, endMinutes: 900, horizonCount: 3 } };
    const auto: Log = { ...plan, planSource: 'recurrence-auto', plannedOccurrenceDate: '2026-11-03' };
    const range = { startTime: at(3, 15), endTime: at(3, 16) };
    expect(buildRescheduledTimelinePlan(auto, [todo], range)).toBeNull();
    expect(buildRescheduledTimelinePlan(auto, [{ ...todo, recurringPlan: { ...todo.recurringPlan!, enabled: false } }], range)).not.toBeNull();
    expect(buildRescheduledTimelinePlan(plan, [todo], range)).not.toBeNull();
  });
});

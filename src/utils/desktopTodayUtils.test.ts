/**
 * @file desktopTodayUtils.test.ts
 * @input Actual/planned records crossing local day boundaries
 * @output Regression coverage for desktop daily totals and record ordering
 * @pos Test (Desktop)
 * @updated 2026-11-08: Covers midnight clipping, plan exclusion and immutable ordering.
 */
import { describe, expect, it } from 'vitest';
import { Log } from '../types';
import { getDesktopTodaySummary } from './desktopTodayUtils';

const day = new Date(2026, 10, 8);
const at = (date: number, hour: number) => new Date(2026, 10, date, hour).getTime();
const log = (id: string, startTime: number, endTime: number, extra: Partial<Log> = {}): Log => ({
  id, categoryId: 'category', activityId: 'activity', startTime, endTime,
  duration: (endTime - startTime) / 1000, ...extra
});

describe('desktop daily ledger', () => {
  it('clips records crossing either midnight and excludes plans and boundary-only matches', () => {
    const records = [
      log('previous', at(7, 23), at(8, 1)),
      log('next', at(8, 23), at(9, 1)),
      log('plan', at(8, 9), at(8, 12), { isPlanned: true }),
      log('ended', at(7, 22), at(8, 0)),
      log('future', at(9, 0), at(9, 1)),
      log('zero', at(8, 10), at(8, 10))
    ];
    const result = getDesktopTodaySummary(records, day);
    expect(result.totalSeconds).toBe(7200);
    expect(result.entries.map(entry => entry.log.id)).toEqual(['next', 'previous']);
    expect(records[0].id).toBe('previous');
  });

  it('preserves recorded duration proportionally and returns an empty-day summary', () => {
    expect(getDesktopTodaySummary([log('custom', at(7, 23), at(8, 1), { duration: 3600 })], day).totalSeconds).toBe(1800);
    expect(getDesktopTodaySummary([], day)).toEqual({ entries: [], totalSeconds: 0 });
  });
});

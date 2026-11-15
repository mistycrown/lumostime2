/**
 * @file widgetService.quickPunch.test.ts
 * @input Actual and planned timeline logs
 * @output Regression coverage for native quick-punch log-tail synchronization
 * @updated 2026-11-15: Verifies Plan blocks cannot advance the native quick-punch start time.
 */
import { describe, expect, it } from 'vitest';
import type { Log } from '../types';
import { buildWidgetLogTailState } from './widgetService';

const actualLog: Log = {
  id: 'actual',
  categoryId: 'work',
  activityId: 'reading',
  startTime: new Date(2026, 10, 15, 9).getTime(),
  endTime: new Date(2026, 10, 15, 10).getTime(),
  duration: 3600,
  note: ''
};

const plannedLog: Log = {
  ...actualLog,
  id: 'plan',
  isPlanned: true,
  startTime: new Date(2026, 10, 16, 9).getTime(),
  endTime: new Date(2026, 10, 16, 10).getTime()
};

describe('native quick-punch log tail', () => {
  it('ignores a future Plan so it cannot block quick punch', () => {
    expect(buildWidgetLogTailState([actualLog, plannedLog])).toEqual({
      latestLogEndTime: actualLog.endTime
    });
  });

  it('has no actual log tail when only Plan blocks exist', () => {
    expect(buildWidgetLogTailState([plannedLog])).toEqual({ latestLogEndTime: null });
  });

  it('selects the latest actual log regardless of array order', () => {
    const laterLog = { ...actualLog, id: 'later', endTime: actualLog.endTime + 3600000 };
    expect(buildWidgetLogTailState([laterLog, plannedLog, actualLog])).toEqual({
      latestLogEndTime: laterLog.endTime
    });
  });

  it('retains future actual logs so native overlap protection still applies', () => {
    const futureActualLog = { ...plannedLog, isPlanned: false };
    expect(buildWidgetLogTailState([actualLog, futureActualLog])).toEqual({
      latestLogEndTime: futureActualLog.endTime
    });
  });

  it('has no log tail when there are no records', () => {
    expect(buildWidgetLogTailState([])).toEqual({ latestLogEndTime: null });
  });
});

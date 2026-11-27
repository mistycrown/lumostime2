/**
 * @file goalMetricCheckpoints.test.ts
 * @input Inclusive date ranges spanning partial weeks and calendar months
 * @output Regression coverage for calendar boundaries and quota allocation
 * @updated 2026-11-27: Covers weighted allocations for complete and partially staged ranges.
 */
import { expect, it } from 'vitest';
import { allocateGoalMetricCheckpoints, splitGoalMetricCheckpoints } from './goalMetricCheckpoints';

it('uses Monday through Sunday for weekly stages, including the weekend when clocks change', () => {
  const range = { startDate: '2026-10-22', endDate: '2026-11-04' };
  const stages = splitGoalMetricCheckpoints(range, 'week');
  expect(stages.map(({ startDate, endDate }) => [startDate, endDate])).toEqual([
    ['2026-10-22', '2026-10-25'], ['2026-10-26', '2026-11-01'], ['2026-11-02', '2026-11-04']
  ]);
  const checkpoints = stages.map((stage) => ({ ...stage, id: stage.startDate, targetValue: 14 }));
  expect(allocateGoalMetricCheckpoints({ ...range, checkpoints, targetValue: 14, checkpointPeriod: 'week' })?.map((stage) => stage.targetValue))
    .toEqual([4, 7, 3]);
});

it('keeps complete months equally weighted and prorates the two edge months by their actual lengths', () => {
  const range = { startDate: '2024-01-16', endDate: '2024-04-15' };
  const stages = splitGoalMetricCheckpoints(range, 'month');
  expect(stages.map(({ startDate, endDate }) => [startDate, endDate])).toEqual([
    ['2024-01-16', '2024-01-31'], ['2024-02-01', '2024-02-29'], ['2024-03-01', '2024-03-31'], ['2024-04-01', '2024-04-15']
  ]);
  const checkpoints = stages.map((stage) => ({ ...stage, id: stage.startDate, targetValue: 1 }));
  const quotas = allocateGoalMetricCheckpoints({ ...range, checkpoints, targetValue: 187, checkpointPeriod: 'month' })?.map((stage) => stage.targetValue);
  expect(quotas).toEqual([32, 62, 62, 31]);
  expect(quotas?.reduce((total, quota) => total + quota, 0)).toBe(187);
});

it('uses the full target when the selected range fits in a single partial period', () => {
  const range = { startDate: '2024-02-29', endDate: '2024-02-29' };
  const [checkpoint] = splitGoalMetricCheckpoints(range, 'month');
  expect(allocateGoalMetricCheckpoints({ ...range, checkpoints: [{ ...checkpoint, id: 'one', targetValue: 1 }], targetValue: 10, checkpointPeriod: 'month' })?.[0].targetValue)
    .toBe(10);
});

it('adjusts partial-month weights and preserves the total quota', () => {
  const range = { startDate: '2024-01-16', endDate: '2024-04-15' };
  const checkpoints = splitGoalMetricCheckpoints(range, 'month').map((stage, index) => ({
    ...stage, id: stage.startDate, targetValue: 1, weight: 2, quotaWeight: [100, 150, 50, 100][index]
  }));
  const allocated = allocateGoalMetricCheckpoints({ ...range, checkpoints, targetValue: 187, checkpointPeriod: 'month' });
  expect(allocated?.map(({ targetValue }) => Math.round(targetValue))).toEqual([32, 93, 31, 31]);
  expect(allocated?.reduce((sum, { targetValue }) => sum + targetValue, 0)).toBeCloseTo(187);
  expect(allocated?.map(({ weight }) => weight)).toEqual([2, 2, 2, 2]);
});

it('keeps the share of the goal outside the saved stages unallocated', () => {
  const range = { startDate: '2026-11-02', endDate: '2026-11-22' };
  const checkpoints = splitGoalMetricCheckpoints(range, 'week').slice(0, 2).map((stage, index) => ({
    ...stage, id: stage.startDate, targetValue: 1, quotaWeight: index === 0 ? 150 : 50
  }));
  expect(allocateGoalMetricCheckpoints({ ...range, checkpoints, targetValue: 21, checkpointPeriod: 'week' })?.map(({ targetValue }) => targetValue))
    .toEqual([10.5, 3.5]);
});

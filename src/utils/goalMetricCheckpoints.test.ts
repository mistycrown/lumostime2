/**
 * @file goalMetricCheckpoints.test.ts
 * @updated 2026-12-02: Covers whole-task distribution and resizing weighted todo stages.
 * @updated 2026-11-30: Covers goal-date changes with generated and explicit item schedules.
 * @input Inclusive date ranges spanning partial weeks and calendar months
 * @output Regression coverage for calendar boundaries and quota allocation
 * @updated 2026-11-27: Covers weighted allocations for complete and partially staged ranges.
 */
import { expect, it } from 'vitest';
import type { LogMetricGoalItem, TodoProjectGoalItem } from '../types';
import { allocateGoalMetricCheckpoints, allocateTodoProjectCheckpoints, resolveGoalItemDates, splitGoalMetricCheckpoints, syncGoalItemSchedule } from './goalMetricCheckpoints';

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

it('expands generated weekly phases, keeps retained phase settings and reallocates the quota', () => {
  const before = { startDate: '2026-11-04', endDate: '2026-11-15' };
  const after = { startDate: '2026-11-02', endDate: '2026-11-22' };
  const item: LogMetricGoalItem = {
    id: 'item', title: 'Weekly quota', kind: 'log_metric', metric: 'duration_raw', order: 0, weight: 1,
    targetValue: 21, checkpointPeriod: 'week',
    checkpoints: splitGoalMetricCheckpoints(before, 'week').map((stage, index) => ({
      ...stage, id: stage.startDate, title: index === 0 ? 'First phase' : stage.title, targetValue: 1, quotaWeight: index === 0 ? 150 : undefined
    }))
  };
  const resized = syncGoalItemSchedule(item, resolveGoalItemDates(before, item), resolveGoalItemDates(after, item));
  expect(resized.kind === 'log_metric' && resized.checkpoints).toMatchObject([
    { id: '2026-11-04', title: 'First phase', startDate: '2026-11-02', endDate: '2026-11-08', quotaWeight: 150, targetValue: 9 },
    { id: '2026-11-09', startDate: '2026-11-09', endDate: '2026-11-15', targetValue: 6 },
    { startDate: '2026-11-16', endDate: '2026-11-22', targetValue: 6 }
  ]);
  const fixedItem = { ...item, ...before };
  expect(syncGoalItemSchedule(fixedItem, resolveGoalItemDates(before, fixedItem), resolveGoalItemDates(after, fixedItem))).toBe(fixedItem);
  const fixedStages = syncGoalItemSchedule({ ...item, checkpointDatesFixed: true }, before, after);
  expect(fixedStages.kind === 'log_metric' && fixedStages.checkpoints?.map(({ startDate, endDate }) => [startDate, endDate])).toEqual([
    ['2026-11-04', '2026-11-08'], ['2026-11-09', '2026-11-15']
  ]);
  const empty = { ...item, checkpoints: undefined, checkpointPeriod: undefined };
  expect(syncGoalItemSchedule(empty, before, after)).toBe(empty);
});

it('splits a 12-task year into equal calendar months and redistributes the same total when weighted', () => {
  const range = { startDate: '2026-01-01', endDate: '2026-12-31' };
  const checkpoints = splitGoalMetricCheckpoints(range, 'month').map((stage) => ({ ...stage, id: stage.startDate, targetValue: 4 }));
  const item = { ...range, targetValue: 12, checkpoints, checkpointPeriod: 'month' } satisfies Parameters<typeof allocateTodoProjectCheckpoints>[0];
  expect(allocateTodoProjectCheckpoints(item)?.map((stage) => stage.targetValue)).toEqual(Array(12).fill(1));
  const weighted = checkpoints.map((stage, index) => ({ ...stage, quotaWeight: [180, 20][index] }));
  expect(allocateTodoProjectCheckpoints({ ...item, checkpoints: weighted })?.map((stage) => stage.targetValue))
    .toEqual([2, 0, ...Array(10).fill(1)]);
});

it('prorates partial todo months and redistributes the total when the schedule grows', () => {
  const before = { startDate: '2026-01-25', endDate: '2026-02-28' };
  const after = { ...before, endDate: '2026-03-31' };
  const item: TodoProjectGoalItem = {
    kind: 'todo_project', mode: 'filter_count', id: 'todo', title: 'Todo', order: 0, weight: 1,
    targetValue: 4, checkpointAllocation: 'weighted', checkpointPeriod: 'month',
    checkpoints: splitGoalMetricCheckpoints(before, 'month').map((stage) => ({ ...stage, id: stage.startDate, targetValue: 4 }))
  };
  expect(allocateTodoProjectCheckpoints({ ...item, ...before })?.map((stage) => stage.targetValue)).toEqual([1, 3]);
  const resized = syncGoalItemSchedule(item, before, after);
  expect(resized.kind === 'todo_project' && resized.checkpoints?.map((stage) => stage.targetValue)).toEqual([0, 2, 2]);
});

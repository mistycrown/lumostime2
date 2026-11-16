/**
 * @file todoOccurrenceUtils.test.ts
 * @updated 2026-11-16: Covers nearest pending targets and Skip plus Maybe rescheduling while retaining old moved records.
 * @updated 2026-11-15: Verifies independent recurring occurrence actions and the shared quick-action contract.
 * @input Recurring tasks and dated completion commands
 * @output Regression coverage for occurrence completion, undo and normalization
 * @pos Test
 * @updated 2026-10-16: Covers dated completion without ending the series.
 */
import { describe, expect, test } from 'vitest';
import type { TodoItem } from '../types';
import { applyTodoCompletionActions, getTodoForOccurrence, normalizeOccurrenceCompletions, rescheduleTodoOccurrence, setTodoOccurrenceSkipped, setTodoCompletion, toggleTodoCompletion } from './todoOccurrenceUtils';
import { buildTodoDateEntries, getNextPendingTodoOccurrence, getTodoAssociationTodayTodos, getTodoScheduleMatches, isTodoInAssociationTodayCategory, normalizeOccurrenceReschedules } from './todoScheduleUtils';
import { buildDuplicatedTodo, normalizeTodoScheduleFields } from './todoDuplicateUtils';
import { getRecurringPlanOccurrenceDateKeys } from './todoRecurringPlanUtils';

const todo: TodoItem = {
  id: 'repeat', categoryId: 'cat', title: 'Read', isCompleted: false,
  recurrenceRule: { frequency: 'daily', startDate: '2026-10-01', skipDates: ['2026-10-18'] }
};
const now = new Date('2026-10-17T13:30:00+08:00');

describe('recurring occurrence completion', () => {
  test('targets the nearest pending occurrence from today, excluding past, skipped and completed dates', () => {
    const target: TodoItem = { ...todo, recurrenceRule: { frequency: 'daily', startDate: '2026-10-01', skipDates: ['2026-10-18'] },
      occurrenceCompletions: { '2026-10-17': { completedAt: now.toISOString() } } };
    expect(getNextPendingTodoOccurrence(target, now)).toEqual({ occurrenceDateKey: '2026-10-19', scheduledDateKey: '2026-10-19' });
    expect(getNextPendingTodoOccurrence({ ...target, maybeDates: ['2026-10-18'], recurrenceRule: { ...target.recurrenceRule!, interval: 3 } }, now))
      .toEqual({ occurrenceDateKey: '2026-10-19', scheduledDateKey: '2026-10-19' });
    expect(getNextPendingTodoOccurrence({ ...target, recurrenceRule: { ...target.recurrenceRule!, endDate: '2026-10-17' } }, now)).toBeNull();
  });

  test('reschedules by skipping the source and adding a Maybe date', () => {
    const result = rescheduleTodoOccurrence(todo, '2026-10-17', '2026-10-19', now);
    expect(result.recurrenceRule?.skipDates).toContain('2026-10-17');
    expect(result.maybeDates).toContain('2026-10-19');
    expect(result.occurrenceReschedules).toBeUndefined();
    expect(buildTodoDateEntries([result], [], '2026-10-17')).toHaveLength(0);
    expect(getNextPendingTodoOccurrence(result, now)?.scheduledDateKey).toBe('2026-10-19');
  });

  test('uses a pending Maybe date before the next regular recurrence and advances after completion', () => {
    const weekly: TodoItem = { ...todo, recurrenceRule: { frequency: 'weekly', startDate: '2026-10-19', weekdays: [1] }, maybeDates: ['2026-10-17'] };
    expect(getNextPendingTodoOccurrence(weekly, now)).toEqual({ occurrenceDateKey: '2026-10-17', scheduledDateKey: '2026-10-17' });
    const completed = setTodoCompletion(weekly, true, '2026-10-17', now);
    expect(getNextPendingTodoOccurrence(completed, now)?.scheduledDateKey).toBe('2026-10-19');
    expect(getNextPendingTodoOccurrence({ ...weekly, isCompleted: true }, now)).toBeNull();
    expect(getNextPendingTodoOccurrence({ ...weekly, abandonedAt: now.toISOString() }, now)).toBeNull();
  });
  test('preserves moved exceptions after rule edits and suppresses pinned skipped destinations', () => {
    const weekly: TodoItem = { ...todo, pin: true, recurrenceRule: { frequency: 'weekly', startDate: '2026-10-12', weekdays: [1] } };
    const moved = { ...weekly, occurrenceReschedules: { '2026-10-12': '2026-10-17' } };
    const edited = { ...moved, recurrenceRule: { ...weekly.recurrenceRule, startDate: '2026-10-19' } };
    expect(buildTodoDateEntries([edited], [], '2026-10-17')).toHaveLength(1);
    expect(isTodoInAssociationTodayCategory(setTodoOccurrenceSkipped(moved, '2026-10-12', true), now)).toBe(false);
    expect(rescheduleTodoOccurrence(moved, '2026-10-12', '2026-10-17')).toBe(moved);
  });
  test('keeps a moved pending occurrence visible after the target regular occurrence is completed', () => {
    const moved = { ...todo, occurrenceReschedules: { '2026-10-16': '2026-10-17' } };
    const completed = setTodoCompletion(moved, true, '2026-10-17', now);
    expect(getTodoAssociationTodayTodos([completed], now)).toHaveLength(1);
    expect(buildDuplicatedTodo(moved, { title: 'Copy', clearDates: false }).occurrenceReschedules).toBeUndefined();
    expect(normalizeOccurrenceReschedules({ '2026-10-16': '2026-10-17', invalid: '2026-10-17', '2026-10-17': 123 })).toEqual({ '2026-10-16': '2026-10-17' });
  });

  test('skips and restores legacy Maybe occurrences without leaving an active Maybe match', () => {
    const maybe = { ...todo, maybeDates: ['2026-10-18'] };
    const restored = setTodoOccurrenceSkipped(maybe, '2026-10-18', false);
    const skipped = setTodoOccurrenceSkipped(restored, '2026-10-18', true);
    expect(skipped.maybeDates || []).not.toContain('2026-10-18');
    expect(buildTodoDateEntries([skipped], [], '2026-10-18')).toHaveLength(0);
  });

  test('reschedules Maybe occurrences by replacing the source with a new tentative date', () => {
    const maybe: TodoItem = { ...todo, recurrenceRule: { frequency: 'weekly', startDate: '2026-10-12', weekdays: [1] }, maybeDates: ['2026-10-17'] };
    const moved = rescheduleTodoOccurrence(maybe, '2026-10-17', '2026-10-19', now);
    expect(isTodoInAssociationTodayCategory(moved, now)).toBe(false);
    expect(buildTodoDateEntries([moved], [], '2026-10-19')).toHaveLength(1);
    expect(moved.maybeDates).toEqual(['2026-10-19']);
    expect(moved.recurrenceRule?.skipDates).toContain('2026-10-17');
  });
  test('keeps legacy rescheduled and regular occurrences independent on the same day', () => {
    const moved = { ...todo, occurrenceReschedules: { '2026-10-16': '2026-10-17' } };
    expect(moved.occurrenceReschedules).toEqual({ '2026-10-16': '2026-10-17' });
    expect(buildTodoDateEntries([moved], [], '2026-10-16')).toHaveLength(0);
    const entries = buildTodoDateEntries([moved], [], '2026-10-17');
    expect(entries.map((entry) => entry.occurrenceDateKey).sort()).toEqual(['2026-10-16', '2026-10-17']);
    const completed = setTodoCompletion(moved, true, '2026-10-16', now);
    expect(buildTodoDateEntries([completed], [], '2026-10-17').map((entry) => entry.badges.completed).sort()).toEqual([false, true]);
    expect(setTodoOccurrenceSkipped(completed, '2026-10-16', true)).toBe(completed);
    expect(rescheduleTodoOccurrence(completed, '2026-10-16', '2026-10-19')).toBe(completed);
  });

  test('skips a moved occurrence without suppressing the target day regular occurrence', () => {
    const moved = { ...todo, occurrenceReschedules: { '2026-10-16': '2026-10-17' } };
    const skipped = setTodoOccurrenceSkipped(moved, '2026-10-16', true);
    expect(buildTodoDateEntries([skipped], [], '2026-10-17').map((entry) => entry.occurrenceDateKey)).toEqual(['2026-10-17']);
    expect(setTodoOccurrenceSkipped(skipped, '2026-10-16', false).occurrenceReschedules).toEqual(moved.occurrenceReschedules);
  });

  test('undo repairs legacy completed-and-skipped conflicts', () => {
    const completed = setTodoCompletion(todo, true, '2026-10-16', now);
    const conflict = { ...completed, recurrenceRule: { ...completed.recurrenceRule!, skipDates: ['2026-10-16'] } };
    expect(normalizeTodoScheduleFields(conflict).recurrenceRule?.skipDates || []).not.toContain('2026-10-16');
    const undone = setTodoCompletion(conflict, false, '2026-10-16', now);
    expect(undone.recurrenceRule?.skipDates || []).not.toContain('2026-10-16');
    expect(setTodoCompletion(undone, true, '2026-10-16', now).occurrenceCompletions?.['2026-10-16']).toBeDefined();
  });
  test('native replay preserves dates across midnight and applies the latest action per date', () => {
    const result = applyTodoCompletionActions(todo, [
      { todoId: todo.id, isCompleted: false, createdAt: now.getTime() + 3, occurrenceDateKey: '2026-10-16' },
      { todoId: todo.id, isCompleted: true, createdAt: now.getTime(), occurrenceDateKey: '2026-10-16' },
      { todoId: todo.id, isCompleted: true, createdAt: now.getTime() + 1, occurrenceDateKey: '2026-10-17' }
    ]);
    expect(result.isCompleted).toBe(false);
    expect(Object.keys(result.occurrenceCompletions || {})).toEqual(['2026-10-17']);
    expect(applyTodoCompletionActions(todo, [{ todoId: todo.id, isCompleted: true, createdAt: now.getTime() }])).toBe(todo);
  });

  test('calendar history stays on the scheduled date after rule edits and duplication clears it', () => {
    const completed = setTodoCompletion(todo, true, '2026-10-16', now);
    const edited = { ...completed, recurrenceRule: { ...todo.recurrenceRule!, startDate: '2026-10-20' } };
    expect(buildTodoDateEntries([edited], [], '2026-10-16')[0].primaryKind).toBe('completed');
    expect(buildTodoDateEntries([edited], [], '2026-10-17')).toHaveLength(0);
    expect(getTodoScheduleMatches(edited, 'today', new Date('2026-10-16T09:00:00'))).toContainEqual({ dateKey: '2026-10-16', kind: 'completed' });
    expect(buildDuplicatedTodo(edited, { title: 'copy', clearDates: false }).occurrenceCompletions).toBeUndefined();
    expect(buildTodoDateEntries([{ ...completed, abandonedAt: now.toISOString() }], [], '2026-10-16')[0].primaryKind).toBe('completed');
  });

  test('auto Plan skips completed dates and continues replenishing later occurrences', () => {
    const completed = setTodoCompletion(todo, true, '2026-10-17', now);
    expect(getRecurringPlanOccurrenceDateKeys({
      ...completed,
      recurringPlan: { enabled: true, startMinutes: 540, endMinutes: 600, horizonCount: 2 }
    }, now)).toEqual(['2026-10-19', '2026-10-20']);
  });

  test('ending the series stops future schedule entries and preserves past completion', () => {
    const completed = setTodoCompletion(todo, true, '2026-10-16', now);
    const ended = { ...completed, isCompleted: true, completedAt: now.toISOString() };
    expect(buildTodoDateEntries([ended], [], '2026-10-19')).toHaveLength(0);
    expect(buildTodoDateEntries([ended], [], '2026-10-16')[0].primaryKind).toBe('completed');
    expect(isTodoInAssociationTodayCategory({ ...ended, pin: true }, new Date('2026-10-19T09:00:00'))).toBe(false);
  });
  test('backfills the selected date without completing the series or touching progress', () => {
    const result = setTodoCompletion({ ...todo, completedUnits: 3 }, true, '2026-10-16', now);
    expect(result.isCompleted).toBe(false);
    expect(result.completedAt).toBeUndefined();
    expect(result.completedUnits).toBe(3);
    expect(result.occurrenceCompletions?.['2026-10-16'].completedAt).toBe(now.toISOString());
    expect(getTodoForOccurrence(result, '2026-10-16').isCompleted).toBe(true);
    expect(getTodoForOccurrence(result, '2026-10-17').isCompleted).toBe(false);
  });

  test('is idempotent and undo preserves other dates', () => {
    const first = setTodoCompletion(todo, true, '2026-10-16', now);
    expect(setTodoCompletion(first, true, '2026-10-16', new Date())).toBe(first);
    const second = setTodoCompletion(first, true, '2026-10-17', now);
    const undone = toggleTodoCompletion(second, '2026-10-16', now);
    expect(undone.occurrenceCompletions?.['2026-10-16']).toBeUndefined();
    expect(undone.occurrenceCompletions?.['2026-10-17']).toBeDefined();
  });

  test('rejects invalid, skipped and non-occurrence dates', () => {
    for (const date of ['2026-02-30', '2026-10-18', '2026-09-30']) {
      expect(setTodoCompletion(todo, true, date, now)).toBe(todo);
    }
  });

  test('can undo historical completions after a rule edit', () => {
    const completed = setTodoCompletion(todo, true, '2026-10-16', now);
    const edited = { ...completed, recurrenceRule: { ...todo.recurrenceRule!, startDate: '2026-10-20' } };
    expect(toggleTodoCompletion(edited, '2026-10-16', now).occurrenceCompletions).toBeUndefined();
  });

  test('does not complete ended series and ordinary tasks retain their original behavior', () => {
    const ended = { ...todo, isCompleted: true };
    expect(setTodoCompletion(ended, true, '2026-10-16', now)).toBe(ended);
    expect(toggleTodoCompletion(ended, undefined, now).isCompleted).toBe(false);
    expect(setTodoCompletion({ ...todo, recurrenceRule: undefined }, true, undefined, now))
      .toMatchObject({ isCompleted: true, completedAt: now.toISOString() });
  });

  test('normalizes malformed persisted maps without discarding valid historical dates', () => {
    expect(normalizeOccurrenceCompletions({
      '2026-10-16': { completedAt: now.toISOString() },
      '2026-02-30': { completedAt: now.toISOString() },
      '2026-10-17': { completedAt: 'bad' },
      '2026-10-18': null
    })).toEqual({ '2026-10-16': { completedAt: now.toISOString() } });
    expect(normalizeOccurrenceCompletions([])).toBeUndefined();
  });
});

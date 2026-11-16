/**
 * @file todoOccurrenceUtils.ts
 * @updated 2026-11-16: Reschedules by skipping the selected occurrence and adding the chosen Maybe date.
 * @updated 2026-11-15: Centralizes skip and single-occurrence rescheduling and repairs legacy skip/completion conflicts.
 * @updated 2026-10-18: Clears abandonment when completing and suppresses occurrence actions on abandoned tasks.
 * @input Todo items, occurrence dates and completion commands
 * @output Sparse completion normalization, dated display state and immutable updates
 * @pos Utility
 * @updated 2026-10-16: Separates single occurrence completion from ending a series.
 */
import type { TodoItem, TodoOccurrenceCompletion } from '../types';
import { setTodoStatus } from './todoStatusUtils';
import { formatDateKey, formatTodoOccurrenceTitle, getTodoOccurrenceScheduledDate, matchesRecurrenceRule, normalizeMaybeDates, normalizeSkipDates, parseDateKey } from './todoScheduleUtils';

export const normalizeOccurrenceCompletions = (value: unknown): TodoItem['occurrenceCompletions'] => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([dateKey, record]) => (
    Boolean(parseDateKey(dateKey)) && record && typeof record.completedAt === 'string'
    && Number.isFinite(Date.parse(record.completedAt))
  )).map(([dateKey, record]) => [dateKey, { completedAt: record.completedAt } as TodoOccurrenceCompletion]);
  return entries.length ? Object.fromEntries(entries) : undefined;
};

export const canCompleteTodoOccurrence = (todo: TodoItem, dateKey: string): boolean => (
  Boolean(parseDateKey(dateKey)) && !todo.isCompleted && !todo.abandonedAt && (
    Boolean(todo.occurrenceCompletions?.[dateKey])
    || matchesRecurrenceRule(todo.recurrenceRule, dateKey)
    || Boolean(todo.recurrenceRule && !todo.recurrenceRule.skipDates?.includes(dateKey)
      && (todo.occurrenceReschedules?.[dateKey] || todo.maybeDates?.includes(dateKey)))
  )
);

export const setTodoOccurrenceSkipped = (todo: TodoItem, dateKey: string, skipped: boolean): TodoItem => {
  if (!todo.recurrenceRule || todo.isCompleted || todo.abandonedAt || !parseDateKey(dateKey)
    || todo.occurrenceCompletions?.[dateKey]) return todo;
  if (skipped && !canCompleteTodoOccurrence(todo, dateKey)) return todo;
  const dates = todo.recurrenceRule.skipDates || [];
  if (dates.includes(dateKey) === skipped) return todo;
  let maybeDates = todo.maybeDates;
  if (skipped) maybeDates = maybeDates?.filter((date) => date !== dateKey);
  else if (!matchesRecurrenceRule({ ...todo.recurrenceRule, skipDates: [] }, dateKey) && !todo.occurrenceReschedules?.[dateKey]) {
    maybeDates = [...new Set([...(maybeDates || []), dateKey])].sort();
  }
  return {
    ...todo,
    maybeDates,
    recurrenceRule: { ...todo.recurrenceRule, skipDates: normalizeSkipDates(skipped ? [...dates, dateKey] : dates.filter((date) => date !== dateKey)) }
  };
};

export const rescheduleTodoOccurrence = (todo: TodoItem, dateKey: string, scheduledDate: string, referenceDate = new Date()): TodoItem => {
  if (!canCompleteTodoOccurrence(todo, dateKey) || todo.occurrenceCompletions?.[dateKey] || !parseDateKey(scheduledDate)
    || scheduledDate < formatDateKey(referenceDate) || scheduledDate === dateKey
    || getTodoOccurrenceScheduledDate(todo, dateKey) === scheduledDate) return todo;
  const skipped = setTodoOccurrenceSkipped(todo, dateKey, true);
  if (skipped === todo) return todo;
  const reschedules = { ...skipped.occurrenceReschedules };
  delete reschedules[dateKey];
  return {
    ...skipped,
    maybeDates: normalizeMaybeDates([...(skipped.maybeDates || []), scheduledDate], referenceDate),
    occurrenceReschedules: Object.keys(reschedules).length ? reschedules : undefined
  };
};

// Display-only projection. Mutations must resolve the live task by id.
export const getTodoForOccurrence = (todo: TodoItem, dateKey: string): TodoItem => {
  const completion = todo.occurrenceCompletions?.[dateKey];
  if (!todo.recurrenceRule || todo.isCompleted || todo.abandonedAt) return todo;
  const title = formatTodoOccurrenceTitle(todo, dateKey);
  if (!completion) return title === todo.title ? todo : { ...todo, title };
  return { ...todo, title, isCompleted: true, completedAt: completion.completedAt };
};

export const setTodoCompletion = (
  todo: TodoItem,
  completed: boolean,
  occurrenceDateKey?: string,
  now = new Date()
): TodoItem => {
  if (todo.abandonedAt) return setTodoStatus(todo, completed ? 'completed' : 'active', now);
  if (!todo.recurrenceRule || (todo.isCompleted && !occurrenceDateKey && !completed)) {
    if (todo.isCompleted === completed) return todo;
    return { ...todo, isCompleted: completed, completedAt: completed ? now.toISOString() : undefined };
  }
  const dateKey = occurrenceDateKey || formatDateKey(now);
  if (!canCompleteTodoOccurrence(todo, dateKey)) return todo;
  if (Boolean(todo.occurrenceCompletions?.[dateKey]) === completed) return todo;
  const completions = { ...todo.occurrenceCompletions };
  if (completed) completions[dateKey] = { completedAt: now.toISOString() };
  else delete completions[dateKey];
  return {
    ...todo,
    occurrenceCompletions: Object.keys(completions).length ? completions : undefined,
    recurrenceRule: {
      ...todo.recurrenceRule,
      skipDates: normalizeSkipDates(todo.recurrenceRule.skipDates?.filter((key) => key !== dateKey))
    }
  };
};

export const toggleTodoCompletion = (todo: TodoItem, occurrenceDateKey?: string, now = new Date()): TodoItem => {
  const completed = todo.recurrenceRule && !todo.isCompleted
    ? Boolean(todo.occurrenceCompletions?.[occurrenceDateKey || formatDateKey(now)])
    : todo.isCompleted;
  return setTodoCompletion(todo, !completed, occurrenceDateKey, now);
};

export const applyTodoCompletionActions = (todo: TodoItem, actions: Array<{
  todoId: string;
  isCompleted: boolean;
  createdAt: number;
  occurrenceDateKey?: string | null;
  actionType?: string;
}>): TodoItem => actions.filter((action) => action.todoId === todo.id && action.actionType !== 'create')
  .sort((left, right) => left.createdAt - right.createdAt)
  .reduce((current, action) => {
    if (current.recurrenceRule && !action.occurrenceDateKey) return current;
    if (!Number.isFinite(action.createdAt)) return current;
    if (current.abandonedAt && action.createdAt <= Date.parse(current.abandonedAt)) return current;
    return setTodoCompletion(current, action.isCompleted, action.occurrenceDateKey || undefined, new Date(action.createdAt));
  }, todo);

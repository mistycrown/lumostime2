/**
 * @file todoScheduleUtils.ts
 * @updated 2026-11-16: Resolves the next pending occurrence from today for all recurring quick actions.
 * @updated 2026-11-15: Preserves skip history and separates rescheduled occurrence identities from display dates.
 * @updated 2026-10-18: Suppresses abandoned tasks from active schedules while preserving dated history.
 * @updated 2026-10-16: Displays occurrence completion on its scheduled date, including preserved history.
 * @input Todo items with optional schedule fields, reference dates
 * @output Week buckets, daily schedule entries, and badge metadata for todo planning views
 * @pos Utility (Todo planning)
 * @updated 2026-10-14: Separates Plan blocks from actual Trace logs across schedule lists, week buckets, and month entries.
 * @description Shared helpers for deriving scheduled, deadline, recurring, maybe, completed, and in-progress todo visibility without creating standalone occurrence records.
 * @updated 2026-06-06: Exposes one shared primary schedule-kind priority so month ordering and bento-week marker colors stay aligned when a single todo matches multiple day badges.
 * @updated 2026-05-18: Canonicalizes persisted recurrence rules on save/load so invalid monthly-day payloads and stale skip-date shapes cannot fan out into render-time crashes after detail-page auto-save.
 * @updated 2026-05-18: Prevented today-category pin views from surfacing recurring todos whose current-day occurrence is explicitly suppressed by `skipDates`, while still allowing true pin-only todos and other explicit today matches through.
 * @updated 2026-05-17: Reordered shared month-entry priority so completed rows win over due/arrange/repeat/maybe/trace when one todo matches multiple day badges, while keeping the continuous trace lane layout unchanged.
 * @updated 2026-05-14: Updated `TodoDateEntry` and `WeekTodoEntry` to include an optional `dateKey`, enabling drag-and-drop logic to identify which specific occurrence is being moved in multi-date `Maybe` schedules.

 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */

import { Log, TodoItem, TodoRecurrenceRule } from '../types';

export interface TodoDateBadges {
  scheduled: boolean;
  deadline: boolean;
  recurring: boolean;
  maybe: boolean;
  planned: boolean;
  completed: boolean;
  inProgress: boolean;
}

export interface WeekTodoEntry {
  todo: TodoItem;
  badges: TodoDateBadges;
  parentTitle?: string;
  dateKey?: string;
  occurrenceDateKey?: string;
}

export interface WeekDayBucket {
  date: string;
  items: WeekTodoEntry[];
}

export type TodoScheduleMatchKind = 'deadline' | 'scheduled' | 'recurring' | 'maybe' | 'planned' | 'completed';
export type TodoScheduleRange = 'today' | 'tomorrow' | 'thisWeek';
export type TodoScheduleEntryKind = TodoScheduleMatchKind | 'completed' | 'inProgress';

export interface TodoScheduleMatch {
  dateKey: string;
  kind: TodoScheduleMatchKind;
  occurrenceDateKey?: string;
}

export interface TodoDateEntry {
  todo: TodoItem;
  badges: TodoDateBadges;
  primaryKind: TodoScheduleEntryKind;
  dateKey?: string;
  occurrenceDateKey?: string;
}

export interface TodoWeekTraceSegment {
  todoId: string;
  entry: TodoDateEntry;
  laneIndex: number;
  startDayIndex: number;
  endDayIndex: number;
  dateKeys: string[];
}

export interface TodoMonthWeekLayout {
  rowEntriesByDate: Record<string, Array<TodoDateEntry | null>>;
  sortedEntriesByDate: Record<string, TodoDateEntry[]>;
  traceSegments: TodoWeekTraceSegment[];
  visibleRowCount: number;
  hiddenCountByDate: Record<string, number>;
}

export const TODO_ASSOCIATION_TODAY_CATEGORY_ID = '__todo_association_today__';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const TODO_RECURRENCE_WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;
const TODO_SCHEDULE_MATCH_PRIORITY: Record<TodoScheduleMatchKind, number> = {
  completed: -1,
  deadline: 0,
  scheduled: 1,
  recurring: 2,
  maybe: 3,
  planned: 4
};
const TODO_SCHEDULE_ENTRY_PRIORITY: Record<TodoScheduleEntryKind, number> = {
  completed: 0,
  deadline: 1,
  scheduled: 2,
  recurring: 3,
  maybe: 4,
  planned: 5,
  inProgress: 6
};

const normalizeDate = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const normalizeMonthlyDayInput = (value: string): string => {
  const sanitized = value.replace(/[^\d]+/g, ' ');
  const hasTrailingSpace = /\s$/.test(sanitized);
  const compact = sanitized
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');

  if (!compact) {
    return '';
  }

  return hasTrailingSpace ? `${compact} ` : compact;
};

export const parseMonthlyDayInput = (value: string): number[] => {
  if (!value.trim()) {
    return [];
  }

  const monthDays = value
    .trim()
    .split(/\s+/)
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item >= 1 && item <= 31);

  return Array.from(new Set(monthDays)).sort((left, right) => left - right);
};

export const formatMonthlyDayInput = (monthDays?: number[], fallbackDay?: number): string => {
  const normalizedDays = Array.isArray(monthDays) && monthDays.length > 0
    ? Array.from(new Set(monthDays
      .map((item) => Number(item))
      .filter((item) => Number.isInteger(item) && item >= 1 && item <= 31)))
      .sort((left, right) => left - right)
    : (Number.isInteger(fallbackDay) && fallbackDay! >= 1 && fallbackDay! <= 31 ? [fallbackDay!] : []);

  return normalizedDays.join(' ');
};

export const formatTodoRecurrenceSummary = (rule?: TodoRecurrenceRule): string | null => {
  if (!rule) {
    return null;
  }

  const interval = Math.max(1, rule.interval || 1);
  const prefix = rule.frequency === 'daily'
    ? (interval > 1 ? `每${interval}天` : '每天')
    : rule.frequency === 'weekly'
      ? (interval > 1 ? `每${interval}周` : '每周')
      : (interval > 1 ? `每${interval}月` : '每月');

  if (rule.frequency === 'daily') {
    return prefix;
  }

  const startDate = parseDateKey(rule.startDate);

  if (rule.frequency === 'weekly') {
    const weekdays = (rule.weekdays?.length ? rule.weekdays : (startDate ? [startDate.getDay()] : []))
      .filter((weekday) => Number.isInteger(weekday) && weekday >= 0 && weekday <= 6);
    const weekdaySummary = Array.from(new Set(weekdays))
      .sort((left, right) => left - right)
      .map((weekday) => TODO_RECURRENCE_WEEKDAY_LABELS[weekday])
      .join('');

    return weekdaySummary ? `${prefix}${weekdaySummary}` : prefix;
  }

  const fallbackDay = startDate?.getDate();
  const monthDaySummary = formatMonthlyDayInput(rule.monthDays, fallbackDay)
    .split(' ')
    .filter(Boolean)
    .join(',');

  return monthDaySummary ? `${prefix} ${monthDaySummary}` : prefix;
};

export const formatDateKey = (date: Date): string => {
  const normalized = normalizeDate(date);
  const year = normalized.getFullYear();
  const month = `${normalized.getMonth() + 1}`.padStart(2, '0');
  const day = `${normalized.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const parseDateKey = (dateKey?: string): Date | null => {
  if (!dateKey) return null;
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return normalizeDate(parsed);
};

export const getStartOfWeek = (date: Date): Date => {
  const normalized = normalizeDate(date);
  const day = normalized.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  const weekStart = new Date(normalized);
  weekStart.setDate(normalized.getDate() + offset);
  return normalizeDate(weekStart);
};

export const getWeekDates = (referenceDate: Date): Date[] => {
  const weekStart = getStartOfWeek(referenceDate);
  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + index);
    return normalizeDate(next);
  });
};

export const getTodayDateKey = (): string => formatDateKey(new Date());

export const normalizeMaybeDates = (
  maybeDates?: string[],
  referenceDate: Date = new Date()
): string[] | undefined => {
  if (!Array.isArray(maybeDates) || maybeDates.length === 0) {
    return undefined;
  }

  const todayDateKey = formatDateKey(referenceDate);
  const normalized = Array.from(new Set(
    maybeDates
      .map((dateKey) => dateKey.trim())
      .filter((dateKey) => Boolean(parseDateKey(dateKey)))
      .filter((dateKey) => dateKey >= todayDateKey)
  )).sort((left, right) => left.localeCompare(right));

  return normalized.length > 0 ? normalized : undefined;
};

export const normalizeTodoMaybeDates = (
  todo: TodoItem,
  referenceDate: Date = new Date()
): TodoItem => {
  const normalizedMaybeDates = normalizeMaybeDates(todo.maybeDates, referenceDate);

  if (normalizedMaybeDates === todo.maybeDates) {
    return todo;
  }

  return {
    ...todo,
    maybeDates: normalizedMaybeDates
  };
};

export const normalizeSkipDates = (
  skipDates?: string[],
  _referenceDate: Date = new Date()
): string[] | undefined => {
  if (!Array.isArray(skipDates) || skipDates.length === 0) {
    return undefined;
  }

  const normalized = Array.from(new Set(
    skipDates
      .map((dateKey) => dateKey.trim())
      .filter((dateKey) => Boolean(parseDateKey(dateKey)))
  )).sort((left, right) => left.localeCompare(right));

  return normalized.length > 0 ? normalized : undefined;
};

const normalizeRecurrenceWeekdays = (
  weekdays?: number[],
  fallbackWeekday?: number
): number[] | undefined => {
  const normalizedWeekdays = Array.isArray(weekdays)
    ? Array.from(new Set(
      weekdays
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 0 && item <= 6)
    )).sort((left, right) => left - right)
    : [];

  if (normalizedWeekdays.length > 0) {
    return normalizedWeekdays;
  }

  if (Number.isInteger(fallbackWeekday) && fallbackWeekday! >= 0 && fallbackWeekday! <= 6) {
    return [fallbackWeekday!];
  }

  return undefined;
};

const normalizeRecurrenceMonthDays = (
  monthDays?: number[],
  fallbackMonthDay?: number
): number[] | undefined => {
  const normalizedMonthDays = Array.isArray(monthDays)
    ? Array.from(new Set(
      monthDays
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 1 && item <= 31)
    )).sort((left, right) => left - right)
    : [];

  if (normalizedMonthDays.length > 0) {
    return normalizedMonthDays;
  }

  if (Number.isInteger(fallbackMonthDay) && fallbackMonthDay! >= 1 && fallbackMonthDay! <= 31) {
    return [fallbackMonthDay!];
  }

  return undefined;
};

export const normalizeTodoRecurrenceRule = (
  rule?: TodoRecurrenceRule,
  referenceDate: Date = new Date()
): TodoRecurrenceRule | undefined => {
  if (!rule) {
    return undefined;
  }

  const startDate = parseDateKey(rule.startDate);
  if (!startDate) {
    return undefined;
  }

  const normalizedStartDate = formatDateKey(startDate);
  const endDate = parseDateKey(rule.endDate);
  const normalizedEndDate = endDate && endDate.getTime() >= startDate.getTime()
    ? formatDateKey(endDate)
    : undefined;
  const normalizedInterval = Number.isFinite(rule.interval)
    ? Math.max(1, Math.round(Number(rule.interval)))
    : 1;
  const normalizedSkipDates = normalizeSkipDates(rule.skipDates, referenceDate);
  const baseRule: TodoRecurrenceRule = {
    frequency: rule.frequency,
    startDate: normalizedStartDate,
    ...(normalizedEndDate ? { endDate: normalizedEndDate } : {}),
    ...(normalizedInterval > 1 ? { interval: normalizedInterval } : {}),
    ...(normalizedSkipDates ? { skipDates: normalizedSkipDates } : {})
  };

  if (rule.frequency === 'weekly') {
    const normalizedWeekdays = normalizeRecurrenceWeekdays(rule.weekdays, startDate.getDay());
    return normalizedWeekdays
      ? {
          ...baseRule,
          weekdays: normalizedWeekdays
        }
      : baseRule;
  }

  if (rule.frequency === 'monthly') {
    const normalizedMonthDays = normalizeRecurrenceMonthDays(rule.monthDays, startDate.getDate());
    if (!normalizedMonthDays) {
      return undefined;
    }

    return {
      ...baseRule,
      monthDays: normalizedMonthDays,
      ...(normalizedMonthDays.includes(31) && rule.fallbackToMonthEnd === true
        ? { fallbackToMonthEnd: true }
        : {})
    };
  }

  return baseRule;
};

export const hasMaybeDate = (
  todo: TodoItem,
  targetDateKey: string,
  referenceDate: Date = new Date()
): boolean => Boolean(normalizeMaybeDates(todo.maybeDates, referenceDate)?.includes(targetDateKey));

const isSuppressedRecurringOccurrenceForDate = (
  todo: TodoItem,
  targetDateKey: string
): boolean => {
  const recurrenceRule = todo.recurrenceRule;

  if (Object.entries(todo.occurrenceReschedules || {}).some(([key, date]) => (
    date === targetDateKey && recurrenceRule?.skipDates?.includes(key)
  ))) return true;

  if (!recurrenceRule?.skipDates?.includes(targetDateKey)) {
    return false;
  }

  return matchesRecurrenceRule({
    ...recurrenceRule,
    skipDates: []
  }, targetDateKey);
};

export const isTodoInAssociationTodayCategory = (
  todo: TodoItem,
  referenceDate: Date = new Date()
): boolean => {
  const todayDateKey = formatDateKey(referenceDate);
  if (todo.abandonedAt) return false;
  if (getTodoOccurrenceDateKeysForDate(todo, todayDateKey).length) return true;
  if (todo.recurrenceRule && todo.isCompleted
    && (!todo.completedAt || formatDateKey(new Date(todo.completedAt)) < todayDateKey)) return false;
  const hasExplicitTodayMatch = todo.scheduledDate === todayDateKey
    || todo.deadlineDate === todayDateKey
    || hasMaybeDate(todo, todayDateKey, referenceDate);
  const hasRecurringMatch = getTodoOccurrenceDateKeysForDate(todo, todayDateKey).length > 0;

  if (!hasExplicitTodayMatch && todo.occurrenceReschedules?.[todayDateKey]
    && todo.occurrenceReschedules[todayDateKey] !== todayDateKey && !hasRecurringMatch) return false;

  if (!hasExplicitTodayMatch && !hasRecurringMatch && isSuppressedRecurringOccurrenceForDate(todo, todayDateKey)) {
    return false;
  }

  return Boolean(todo.pin)
    || hasExplicitTodayMatch
    || hasRecurringMatch;
};

export const getTodoAssociationTodayTodos = (
  todos: TodoItem[],
  referenceDate: Date = new Date(),
  options?: { includeCompleted?: boolean }
): TodoItem[] => todos
  .filter((todo) => options?.includeCompleted || !isTodoCompletedOnDate(todo, formatDateKey(referenceDate)))
  .filter((todo) => isTodoInAssociationTodayCategory(todo, referenceDate))
  .sort((left, right) => {
    const dateKey = formatDateKey(referenceDate);
    const leftCompleted = isTodoCompletedOnDate(left, dateKey);
    const rightCompleted = isTodoCompletedOnDate(right, dateKey);
    if (leftCompleted !== rightCompleted) {
      return Number(leftCompleted) - Number(rightCompleted);
    }

    if (Boolean(left.pin) !== Boolean(right.pin)) {
      return Number(Boolean(right.pin)) - Number(Boolean(left.pin));
    }

    return left.title.localeCompare(right.title, 'zh-CN');
  });

export const getTodoScheduleRangeDateKeys = (
  range: TodoScheduleRange,
  referenceDate: Date = new Date()
): string[] => {
  const normalizedReference = normalizeDate(referenceDate);

  if (range === 'today') {
    return [formatDateKey(normalizedReference)];
  }

  if (range === 'tomorrow') {
    const tomorrow = new Date(normalizedReference);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return [formatDateKey(tomorrow)];
  }

  return getWeekDates(normalizedReference).map((date) => formatDateKey(date));
};

const getDayDiff = (start: Date, end: Date): number =>
  Math.floor((normalizeDate(end).getTime() - normalizeDate(start).getTime()) / ONE_DAY_MS);

const getMonthDiff = (start: Date, end: Date): number =>
  (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());

const getLastDayOfMonth = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

const matchesDailyRule = (rule: TodoRecurrenceRule, targetDate: Date, startDate: Date): boolean => {
  const interval = Math.max(1, rule.interval || 1);
  return getDayDiff(startDate, targetDate) % interval === 0;
};

const matchesWeeklyRule = (rule: TodoRecurrenceRule, targetDate: Date, startDate: Date): boolean => {
  const interval = Math.max(1, rule.interval || 1);
  const weekdays = rule.weekdays?.length ? rule.weekdays : [startDate.getDay()];
  if (!weekdays.includes(targetDate.getDay())) return false;

  const startWeek = getStartOfWeek(startDate);
  const targetWeek = getStartOfWeek(targetDate);
  const weekDiff = Math.floor(getDayDiff(startWeek, targetWeek) / 7);
  return weekDiff % interval === 0;
};

const matchesMonthlyRule = (rule: TodoRecurrenceRule, targetDate: Date, startDate: Date): boolean => {
  const interval = Math.max(1, rule.interval || 1);
  const monthDays = rule.monthDays?.length ? rule.monthDays : [startDate.getDate()];
  const monthDiff = getMonthDiff(startDate, targetDate);
  if (monthDiff % interval !== 0) return false;
  const matchDays = rule.fallbackToMonthEnd
    ? monthDays.map((monthDay) => (
      monthDay === 31
        ? Math.min(monthDay, getLastDayOfMonth(targetDate))
        : monthDay
    ))
    : monthDays;
  return matchDays.includes(targetDate.getDate());
};

export const matchesRecurrenceRule = (rule: TodoRecurrenceRule | undefined, targetDateKey: string): boolean => {
  if (!rule) return false;

  const targetDate = parseDateKey(targetDateKey);
  const startDate = parseDateKey(rule.startDate);
  const endDate = parseDateKey(rule.endDate);
  if (!targetDate || !startDate) return false;
  if (targetDate.getTime() < startDate.getTime()) return false;
  if (endDate && targetDate.getTime() > endDate.getTime()) return false;
  if (rule.skipDates?.includes(targetDateKey)) return false;

  switch (rule.frequency) {
    case 'daily':
      return matchesDailyRule(rule, targetDate, startDate);
    case 'weekly':
      return matchesWeeklyRule(rule, targetDate, startDate);
    case 'monthly':
      return matchesMonthlyRule(rule, targetDate, startDate);
    default:
      return false;
  }
};

export const getTodoOccurrenceScheduledDate = (todo: TodoItem, occurrenceDateKey: string): string => (
  todo.occurrenceReschedules?.[occurrenceDateKey] || occurrenceDateKey
);

export const formatTodoOccurrenceTitle = (todo: TodoItem, occurrenceDateKey?: string): string => (
  occurrenceDateKey && todo.occurrenceReschedules?.[occurrenceDateKey]
    ? `${todo.title} · ${occurrenceDateKey.slice(5).replace('-', '.')}` : todo.title
);

export const normalizeOccurrenceReschedules = (value: unknown): TodoItem['occurrenceReschedules'] => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([source, target]) => (
    Boolean(parseDateKey(source)) && typeof target === 'string' && Boolean(parseDateKey(target)) && source !== target
  ));
  return entries.length ? Object.fromEntries(entries) : undefined;
};

export const getTodoOccurrenceDateKeysForDate = (todo: TodoItem, dateKey: string): string[] => {
  if (!todo.recurrenceRule) return [];
  const candidates = new Set([
    dateKey,
    ...Object.keys(todo.occurrenceReschedules || {}).filter((key) => todo.occurrenceReschedules?.[key] === dateKey)
  ]);
  return [...candidates].filter((key) => {
    if (getTodoOccurrenceScheduledDate(todo, key) !== dateKey) return false;
    if (todo.occurrenceCompletions?.[key]) return true;
    if (todo.isCompleted || todo.abandonedAt || todo.recurrenceRule?.skipDates?.includes(key)) return false;
    return matchesRecurrenceRule(todo.recurrenceRule, key)
      || Boolean(todo.occurrenceReschedules?.[key])
      || (key === dateKey && Boolean(todo.maybeDates?.includes(dateKey)));
  }).sort();
};

export const getDefaultTodoOccurrenceDateKey = (todo: TodoItem, dateKey: string): string | undefined => {
  const keys = getTodoOccurrenceDateKeysForDate(todo, dateKey);
  return keys.find((key) => !todo.occurrenceCompletions?.[key]) || keys[0];
};

export interface TodoOccurrenceTarget {
  occurrenceDateKey: string;
  scheduledDateKey: string;
}

export const getNextPendingTodoOccurrence = (todo: TodoItem, referenceDate = new Date()): TodoOccurrenceTarget | null => {
  if (!todo.recurrenceRule || todo.isCompleted || todo.abandonedAt) return null;
  const today = formatDateKey(referenceDate);
  const candidates: TodoOccurrenceTarget[] = [];
  const addCandidate = (occurrenceDateKey: string, scheduledDateKey: string) => {
    if (!parseDateKey(occurrenceDateKey) || !parseDateKey(scheduledDateKey) || scheduledDateKey < today
      || todo.occurrenceCompletions?.[occurrenceDateKey]
      || !getTodoOccurrenceDateKeysForDate(todo, scheduledDateKey).includes(occurrenceDateKey)) return;
    candidates.push({ occurrenceDateKey, scheduledDateKey });
  };
  Object.entries(todo.occurrenceReschedules || {}).forEach(([source, target]) => addCandidate(source, target));
  (todo.maybeDates || []).forEach((dateKey) => addCandidate(dateKey, dateKey));
  const startDate = parseDateKey(todo.recurrenceRule.startDate);
  const cursor = startDate && startDate.getTime() > referenceDate.getTime() ? startDate : normalizeDate(referenceDate);
  const endDate = parseDateKey(todo.recurrenceRule.endDate);
  for (let index = 0; index < 3660 && (!endDate || cursor <= endDate); index += 1) {
    const dateKey = formatDateKey(cursor);
    if (matchesRecurrenceRule(todo.recurrenceRule, dateKey) && !todo.occurrenceCompletions?.[dateKey]
      && !todo.occurrenceReschedules?.[dateKey]) {
      addCandidate(dateKey, dateKey);
      break;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return candidates.sort((left, right) => left.scheduledDateKey.localeCompare(right.scheduledDateKey)
    || left.occurrenceDateKey.localeCompare(right.occurrenceDateKey))[0] || null;
};

export const isTodoCompletedOnDate = (todo: TodoItem, dateKey: string): boolean => {
  if (todo.isCompleted) return true;
  const keys = getTodoOccurrenceDateKeysForDate(todo, dateKey);
  return keys.length > 0 && keys.every((key) => Boolean(todo.occurrenceCompletions?.[key]));
};

export const getTodoScheduleEntryDateKey = (
  entry: Pick<TodoDateEntry, 'occurrenceDateKey' | 'dateKey'>,
  fallbackDateKey: string
): string => entry.occurrenceDateKey || entry.dateKey || fallbackDateKey;

export const isTodoScheduleEntryCompleted = (
  entry: Pick<TodoDateEntry, 'todo' | 'occurrenceDateKey' | 'dateKey'>,
  fallbackDateKey: string
): boolean => isTodoCompletedOnDate(entry.todo, getTodoScheduleEntryDateKey(entry, fallbackDateKey));

export const getNextRecurrenceOccurrenceDateKey = (
  rule: TodoRecurrenceRule | undefined,
  referenceDate: Date = new Date()
): string | null => {
  if (!rule) {
    return null;
  }

  const startDate = parseDateKey(rule.startDate);
  if (!startDate) {
    return null;
  }

  const normalizedReference = normalizeDate(referenceDate);
  const cursor = startDate.getTime() > normalizedReference.getTime()
    ? new Date(startDate)
    : new Date(normalizedReference);
  const endDate = parseDateKey(rule.endDate);
  const maxIterations = endDate
    ? Math.max(0, Math.floor((endDate.getTime() - cursor.getTime()) / ONE_DAY_MS) + 1)
    : 3660;

  for (let index = 0; index < maxIterations; index += 1) {
    const dateKey = formatDateKey(cursor);
    if (matchesRecurrenceRule(rule, dateKey)) {
      return dateKey;
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return null;
};

const buildTodoLogDateLookup = (logs: Log[], isPlanned: boolean): Map<string, Set<string>> => {
  const lookup = new Map<string, Set<string>>();

  logs.forEach((log) => {
    if (!log.linkedTodoId || Boolean(log.isPlanned) !== isPlanned) return;
    const dateKey = formatDateKey(new Date(log.startTime));
    const current = lookup.get(log.linkedTodoId) || new Set<string>();
    current.add(dateKey);
    lookup.set(log.linkedTodoId, current);
  });

  return lookup;
};

export const buildTodoPlannedLookup = (logs: Log[]): Map<string, Set<string>> =>
  buildTodoLogDateLookup(logs, true);

const normalizeTodoDateBadges = (badges: TodoDateBadges): TodoDateBadges => {
  const normalized = { ...badges };

  if (normalized.deadline) {
    normalized.scheduled = false;
  }

  if (normalized.completed || normalized.planned) {
    normalized.inProgress = false;
  }

  return normalized;
};

export const getTodoDateBadges = (
  todo: TodoItem,
  targetDateKey: string,
  inProgressLookup?: Map<string, Set<string>>,
  plannedLookup?: Map<string, Set<string>>,
  occurrenceDateKey?: string
): TodoDateBadges => {
  const occurrenceKeys = getTodoOccurrenceDateKeysForDate(todo, targetDateKey);
  const keys = occurrenceDateKey ? occurrenceKeys.filter((key) => key === occurrenceDateKey) : occurrenceKeys;
  return normalizeTodoDateBadges({
    scheduled: !todo.abandonedAt && todo.scheduledDate === targetDateKey,
    deadline: !todo.abandonedAt && todo.deadlineDate === targetDateKey,
    recurring: !todo.abandonedAt && keys.some((key) => matchesRecurrenceRule(todo.recurrenceRule, key)
      || Boolean(todo.occurrenceReschedules?.[key])) && (!todo.isCompleted
      || Boolean(todo.completedAt && targetDateKey <= formatDateKey(new Date(todo.completedAt)))),
    maybe: !todo.abandonedAt && (!todo.recurrenceRule || keys.includes(targetDateKey)) && hasMaybeDate(todo, targetDateKey),
    planned: plannedLookup?.get(todo.id)?.has(targetDateKey) || false,
    completed: keys.some((key) => Boolean(todo.occurrenceCompletions?.[key]))
      || (todo.completedAt ? formatDateKey(new Date(todo.completedAt)) === targetDateKey : false),
    inProgress: inProgressLookup?.get(todo.id)?.has(targetDateKey) || false
  });
};

export const getTodoScheduleMatches = (
  todo: TodoItem,
  range: TodoScheduleRange,
  referenceDate: Date = new Date(),
  plannedLookup?: Map<string, Set<string>>
): TodoScheduleMatch[] => {
  if (todo.abandonedAt) return [];
  const dateKeys = getTodoScheduleRangeDateKeys(range, referenceDate);

  return dateKeys.flatMap((dateKey) => (
    buildTodoDateEntriesWithLookup([todo], dateKey, undefined, plannedLookup).flatMap((entry) => {
      const kinds: TodoScheduleMatchKind[] = ['deadline', 'scheduled', 'recurring', 'maybe', 'planned'];
      if (entry.occurrenceDateKey && todo.occurrenceCompletions?.[entry.occurrenceDateKey]) kinds.unshift('completed');
      return kinds.filter((kind) => entry.badges[kind]).map((kind) => ({
        dateKey,
        kind,
        ...(todo.occurrenceReschedules && entry.occurrenceDateKey ? { occurrenceDateKey: entry.occurrenceDateKey } : {})
      }));
    })
  )).sort((left, right) => {
    if (left.dateKey !== right.dateKey) {
      return left.dateKey.localeCompare(right.dateKey);
    }

    return TODO_SCHEDULE_MATCH_PRIORITY[left.kind] - TODO_SCHEDULE_MATCH_PRIORITY[right.kind];
  });
};

export const getPrimaryTodoScheduleEntryKind = (badges: TodoDateBadges): TodoScheduleEntryKind => {
  if (badges.completed) return 'completed';
  if (badges.deadline) return 'deadline';
  if (badges.scheduled) return 'scheduled';
  if (badges.recurring) return 'recurring';
  if (badges.maybe) return 'maybe';
  if (badges.planned) return 'planned';
  return 'inProgress';
};

const getTodoEntryPriority = (badges: TodoDateBadges): number =>
  TODO_SCHEDULE_ENTRY_PRIORITY[getPrimaryTodoScheduleEntryKind(badges)];

const isTraceEntry = (entry: TodoDateEntry | null | undefined): entry is TodoDateEntry =>
  Boolean(entry) && entry.primaryKind === 'inProgress';

interface TodoWeekTraceDayPoint {
  dayIndex: number;
  dateKey: string;
  entry: TodoDateEntry;
  originalIndex: number;
}

interface TodoWeekTraceSegmentDraft {
  todoId: string;
  entry: TodoDateEntry;
  startDayIndex: number;
  endDayIndex: number;
  dateKeys: string[];
  preferredRow: number;
  spanLength: number;
}

const getMedianNumber = (values: number[]): number => {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
};

const buildTodoWeekTraceSegmentDrafts = (
  weekDateKeys: string[],
  entriesByDate: Record<string, TodoDateEntry[]>
): TodoWeekTraceSegmentDraft[] => {
  const tracePointsByTodo = new Map<string, TodoWeekTraceDayPoint[]>();

  weekDateKeys.forEach((dateKey, dayIndex) => {
    (entriesByDate[dateKey] || []).forEach((entry, originalIndex) => {
      if (!isTraceEntry(entry)) {
        return;
      }

      const current = tracePointsByTodo.get(entry.todo.id) || [];
      current.push({
        dayIndex,
        dateKey,
        entry,
        originalIndex
      });
      tracePointsByTodo.set(entry.todo.id, current);
    });
  });

  const segments: TodoWeekTraceSegmentDraft[] = [];

  tracePointsByTodo.forEach((points, todoId) => {
    const sortedPoints = [...points].sort((left, right) => left.dayIndex - right.dayIndex);
    let run: TodoWeekTraceDayPoint[] = [];

    const flushRun = () => {
      if (run.length === 0) {
        return;
      }

      segments.push({
        todoId,
        entry: run[0].entry,
        startDayIndex: run[0].dayIndex,
        endDayIndex: run[run.length - 1].dayIndex,
        dateKeys: run.map((point) => point.dateKey),
        preferredRow: getMedianNumber(run.map((point) => point.originalIndex)),
        spanLength: run.length
      });
      run = [];
    };

    sortedPoints.forEach((point, index) => {
      if (index === 0) {
        run = [point];
        return;
      }

      const previousPoint = sortedPoints[index - 1];
      if (point.dayIndex === previousPoint.dayIndex + 1) {
        run.push(point);
        return;
      }

      flushRun();
      run = [point];
    });

    flushRun();
  });

  return segments;
};

const assignTodoWeekTraceSegmentLanes = (
  segmentDrafts: TodoWeekTraceSegmentDraft[],
  weekLength: number
): TodoWeekTraceSegment[] => {
  const occupiedLanesByDay = Array.from({ length: weekLength }, () => new Set<number>());
  const sortedDrafts = [...segmentDrafts].sort((left, right) => {
    if (left.spanLength !== right.spanLength) {
      return right.spanLength - left.spanLength;
    }

    if (left.startDayIndex !== right.startDayIndex) {
      return left.startDayIndex - right.startDayIndex;
    }

    if (left.preferredRow !== right.preferredRow) {
      return left.preferredRow - right.preferredRow;
    }

    return left.todoId.localeCompare(right.todoId, 'zh-CN');
  });

  return sortedDrafts
    .map((draft) => {
      let laneIndex = 0;

      while (
        Array.from(
          { length: draft.endDayIndex - draft.startDayIndex + 1 },
          (_, offset) => draft.startDayIndex + offset
        ).some((dayIndex) => occupiedLanesByDay[dayIndex]?.has(laneIndex))
      ) {
        laneIndex += 1;
      }

      for (let dayIndex = draft.startDayIndex; dayIndex <= draft.endDayIndex; dayIndex += 1) {
        occupiedLanesByDay[dayIndex]?.add(laneIndex);
      }

      return {
        todoId: draft.todoId,
        entry: draft.entry,
        laneIndex,
        startDayIndex: draft.startDayIndex,
        endDayIndex: draft.endDayIndex,
        dateKeys: draft.dateKeys
      } satisfies TodoWeekTraceSegment;
    })
    .sort((left, right) => {
      if (left.laneIndex !== right.laneIndex) {
        return left.laneIndex - right.laneIndex;
      }

      if (left.startDayIndex !== right.startDayIndex) {
        return left.startDayIndex - right.startDayIndex;
      }

      return left.todoId.localeCompare(right.todoId, 'zh-CN');
    });
};

const buildTodoDateEntriesWithLookup = (
  todos: TodoItem[],
  targetDateKey: string,
  inProgressLookup?: Map<string, Set<string>>,
  plannedLookup?: Map<string, Set<string>>
): TodoDateEntry[] => todos
  .flatMap((todo) => {
    const occurrenceKeys = getTodoOccurrenceDateKeysForDate(todo, targetDateKey);
    const keys: Array<string | undefined> = occurrenceKeys.length ? occurrenceKeys : [undefined];
    return keys.flatMap((occurrenceDateKey) => {
      const badges = getTodoDateBadges(todo, targetDateKey, inProgressLookup, plannedLookup, occurrenceDateKey);
      if (!Object.values(badges).some(Boolean)) return [];
      return [{
        todo,
        badges,
        primaryKind: getPrimaryTodoScheduleEntryKind(badges),
        dateKey: targetDateKey,
        ...(occurrenceDateKey ? { occurrenceDateKey } : {})
      } satisfies TodoDateEntry];
    });
  })
  .sort((left, right) => {
    const priorityDiff = getTodoEntryPriority(left.badges) - getTodoEntryPriority(right.badges);
    if (priorityDiff !== 0) return priorityDiff;
    return left.todo.title.localeCompare(right.todo.title, 'zh-CN');
  });

export const buildTodoDateEntries = (
  todos: TodoItem[],
  logs: Log[],
  targetDateKey: string
): TodoDateEntry[] => {
  const inProgressLookup = buildTodoLogDateLookup(logs, false);
  const plannedLookup = buildTodoPlannedLookup(logs);
  return buildTodoDateEntriesWithLookup(todos, targetDateKey, inProgressLookup, plannedLookup);
};

export const buildTodoDateEntryMap = (
  todos: TodoItem[],
  logs: Log[],
  targetDateKeys: string[]
): Record<string, TodoDateEntry[]> => {
  const inProgressLookup = buildTodoLogDateLookup(logs, false);
  const plannedLookup = buildTodoPlannedLookup(logs);
  const uniqueDateKeys = Array.from(new Set(targetDateKeys));

  return uniqueDateKeys.reduce<Record<string, TodoDateEntry[]>>((accumulator, dateKey) => {
    accumulator[dateKey] = buildTodoDateEntriesWithLookup(todos, dateKey, inProgressLookup, plannedLookup);
    return accumulator;
  }, {});
};

export const buildTodoMonthWeekLayout = (
  weekDateKeys: string[],
  entriesByDate: Record<string, TodoDateEntry[]>,
  visibleEntryCount: number,
  options?: { includeTraceSegments?: boolean }
): TodoMonthWeekLayout => {
  const shouldIncludeTraceSegments = options?.includeTraceSegments ?? true;
  const segmentDrafts = shouldIncludeTraceSegments
    ? buildTodoWeekTraceSegmentDrafts(weekDateKeys, entriesByDate)
    : [];
  const traceSegments = shouldIncludeTraceSegments
    ? assignTodoWeekTraceSegmentLanes(segmentDrafts, weekDateKeys.length)
    : [];
  const segmentLaneByDateAndTodo = new Map<string, number>();

  traceSegments.forEach((segment) => {
    segment.dateKeys.forEach((dateKey) => {
      segmentLaneByDateAndTodo.set(`${dateKey}::${segment.todoId}`, segment.laneIndex);
    });
  });

  let visibleRowCount = 0;
  const rowEntriesByDate = weekDateKeys.reduce<Record<string, Array<TodoDateEntry | null>>>((accumulator, dateKey) => {
    const originalEntries = entriesByDate[dateKey] || [];
    const rowEntries: Array<TodoDateEntry | null | undefined> = [];

    originalEntries.forEach((entry) => {
      if (!isTraceEntry(entry)) {
        return;
      }

      const laneIndex = segmentLaneByDateAndTodo.get(`${dateKey}::${entry.todo.id}`);
      if (laneIndex === undefined) {
        return;
      }

      rowEntries[laneIndex] = entry;
    });

    let nextOpenRowIndex = 0;
    originalEntries.forEach((entry) => {
      if (isTraceEntry(entry)) {
        return;
      }

      while (rowEntries[nextOpenRowIndex] !== undefined) {
        nextOpenRowIndex += 1;
      }

      rowEntries[nextOpenRowIndex] = entry;
      nextOpenRowIndex += 1;
    });

    const normalizedRows = Array.from({ length: rowEntries.length }, (_, index) => rowEntries[index] ?? null);
    visibleRowCount = Math.max(visibleRowCount, normalizedRows.length);
    accumulator[dateKey] = normalizedRows;
    return accumulator;
  }, {});

  const sortedEntriesByDate = weekDateKeys.reduce<Record<string, TodoDateEntry[]>>((accumulator, dateKey) => {
    accumulator[dateKey] = (rowEntriesByDate[dateKey] || []).filter((entry): entry is TodoDateEntry => entry !== null);
    return accumulator;
  }, {});

  const hiddenCountByDate = weekDateKeys.reduce<Record<string, number>>((accumulator, dateKey) => {
    accumulator[dateKey] = Math.max(
      0,
      (rowEntriesByDate[dateKey] || []).slice(visibleEntryCount).filter((entry) => entry !== null).length
    );
    return accumulator;
  }, {});

  return {
    rowEntriesByDate,
    sortedEntriesByDate,
    traceSegments,
    visibleRowCount,
    hiddenCountByDate
  };
};

export const buildWeekTodoBuckets = (todos: TodoItem[], logs: Log[], referenceDate: Date): WeekDayBucket[] => {
  const weekDates = getWeekDates(referenceDate);
  const weekDateKeys = weekDates.map((date) => formatDateKey(date));
  const entriesByDate = buildTodoDateEntryMap(todos, logs, weekDateKeys);
  const todoMap = new Map(todos.map((todo) => [todo.id, todo]));

  return weekDates.map((date) => {
    const dateKey = formatDateKey(date);
    const items = (entriesByDate[dateKey] || []).map(({ todo, badges, occurrenceDateKey }) => {
      const parentTodo = todo.parentTodoId ? todoMap.get(todo.parentTodoId) : null;
      const parentTitle = parentTodo && !parentTodo.parentTodoId && parentTodo.id !== todo.id
        ? parentTodo.title
        : undefined;

      return {
        todo,
        badges,
        parentTitle,
        dateKey,
        ...(occurrenceDateKey ? { occurrenceDateKey } : {})
      };
    });

    return {
      date: dateKey,
      items
    };
  });
};

export const formatWeekTodoLineTitle = (
  entry: Pick<WeekTodoEntry, 'todo' | 'parentTitle' | 'occurrenceDateKey'>
): string => (
  `${formatTodoOccurrenceTitle(entry.todo, entry.occurrenceDateKey)}${entry.parentTitle ? ` @${entry.parentTitle}` : ''}`
);

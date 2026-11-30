/**
 * @file todoRecurringPlanUtils.ts
 * @updated 2026-11-30: Filters inactive and orphaned task plans from timeline displays.
 * @updated 2026-11-15: Reconciles automatic plans by original occurrence identity, including skips and single-date moves.
 * @updated 2026-10-18: Stops recurring auto plans when tasks are abandoned.
 * @updated 2026-10-16: Excludes completed occurrences from automatic Plan replenishment.
 * @input Todo items, timeline logs, and local reference dates
 * @output Normalized recurring Plan configs, occurrence windows, generated Plan logs, and deletion-lock checks
 * @pos Utility (Todo planning)
 * @description Centralizes the Repeat todo auto-Plan rules so details, startup checks, and timeline actions share one behavior.
 * @updated 2026-07-31: Added a shared manual timeline Plan log builder so drag-created and AI-created Plan blocks use the same persisted shape.
 * @updated 2026-07-30: Added the first recurring auto-Plan helper set for finite occurrence materialization and lock-aware deletion.
 * @updated 2026-08-24: Added cancellation/deletion cleanup for future recurring auto-Plan logs from the local start of today.
 */
import { Log, TodoItem, TodoRecurringPlanConfig } from '../types';
import { formatDateKey, getTodoOccurrenceScheduledDate, matchesRecurrenceRule, parseDateKey } from './todoScheduleUtils';
import { getAbandonedTodoFamilyIds } from './todoHierarchyUtils';

export const TIMELINE_PLAN_CATEGORY_ID = '__timeline_plan__';
export const TIMELINE_PLAN_ACTIVITY_ID = '__timeline_plan__';
export const RECURRING_PLAN_SOURCE = 'recurrence-auto' as const;
export const DEFAULT_RECURRING_PLAN_START_MINUTES = 9 * 60;
export const DEFAULT_RECURRING_PLAN_END_MINUTES = 10 * 60;
export const DEFAULT_RECURRING_PLAN_HORIZON_COUNT = 3;
export const MIN_RECURRING_PLAN_HORIZON_COUNT = 1;
export const MAX_RECURRING_PLAN_HORIZON_COUNT = 30;

const DAY_MINUTES = 24 * 60;
const LAST_CLOCK_MINUTE = DAY_MINUTES - 1;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RECURRING_PLAN_DURATION_MINUTES = DEFAULT_RECURRING_PLAN_END_MINUTES - DEFAULT_RECURRING_PLAN_START_MINUTES;

const clampInteger = (value: number, min: number, max: number): number => (
  Math.min(max, Math.max(min, Math.round(value)))
);

export const normalizeClockMinutes = (value: unknown, fallback: number): number => {
  const minutes = typeof value === 'number' && Number.isFinite(value)
    ? Math.round(value)
    : fallback;

  return clampInteger(minutes, 0, LAST_CLOCK_MINUTE);
};

export const normalizeRecurringPlanHorizonCount = (value: unknown): number => {
  const parsed = typeof value === 'number' && Number.isFinite(value)
    ? value
    : Number(value);

  return clampInteger(
    Number.isFinite(parsed) ? parsed : DEFAULT_RECURRING_PLAN_HORIZON_COUNT,
    MIN_RECURRING_PLAN_HORIZON_COUNT,
    MAX_RECURRING_PLAN_HORIZON_COUNT
  );
};

export const normalizeTodoRecurringPlanConfig = (
  config?: TodoRecurringPlanConfig
): TodoRecurringPlanConfig | undefined => {
  if (!config) {
    return undefined;
  }

  const startMinutes = Math.min(
    normalizeClockMinutes(config.startMinutes, DEFAULT_RECURRING_PLAN_START_MINUTES),
    LAST_CLOCK_MINUTE - 1
  );
  const rawEndMinutes = normalizeClockMinutes(config.endMinutes, DEFAULT_RECURRING_PLAN_END_MINUTES);
  const endMinutes = rawEndMinutes > startMinutes
    ? rawEndMinutes
    : Math.min(LAST_CLOCK_MINUTE, startMinutes + DEFAULT_RECURRING_PLAN_DURATION_MINUTES);

  return {
    enabled: config.enabled === true,
    startMinutes,
    endMinutes,
    horizonCount: normalizeRecurringPlanHorizonCount(config.horizonCount)
  };
};

export const formatClockMinutes = (minutes: number): string => {
  const normalized = normalizeClockMinutes(minutes, 0);
  const hours = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

export const parseClockMinutes = (value: string): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
};

interface BuildTimelinePlannedLogOptions {
  idFactory?: () => string;
  title?: string;
  note?: string;
  planSource?: Log['planSource'];
  plannedOccurrenceDate?: string;
}

export const buildTimelinePlannedLog = (
  todo: TodoItem,
  startTime: number,
  endTime: number,
  options: BuildTimelinePlannedLogOptions = {}
): Log | null => {
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
    return null;
  }

  const note = options.note?.trim();

  return {
    id: (options.idFactory || (() => crypto.randomUUID()))(),
    categoryId: TIMELINE_PLAN_CATEGORY_ID,
    activityId: TIMELINE_PLAN_ACTIVITY_ID,
    startTime,
    endTime,
    duration: Math.max(0, Math.round((endTime - startTime) / 1000)),
    title: options.title || `计划 · ${todo.title}`,
    linkedTodoId: todo.id,
    isPlanned: true,
    ...(note ? { note } : {}),
    ...(options.planSource ? { planSource: options.planSource } : {}),
    ...(options.plannedOccurrenceDate ? { plannedOccurrenceDate: options.plannedOccurrenceDate } : {})
  };
};

const buildTimestampOnDate = (dateKey: string, minutes: number): number | null => {
  const date = parseDateKey(dateKey);
  if (!date) {
    return null;
  }

  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date.getTime();
};

const getDayDiff = (start: Date, end: Date): number => (
  Math.floor((end.getTime() - start.getTime()) / ONE_DAY_MS)
);

const getRecurringPlanLogDateKey = (log: Log): string => (
  log.plannedOccurrenceDate || formatDateKey(new Date(log.startTime))
);

export const isRecurringAutoPlanLog = (log: Log): boolean => (
  log.isPlanned === true && log.planSource === RECURRING_PLAN_SOURCE
);

export const filterTimelineScheduleLogs = (logs: Log[], todos: TodoItem[]): Log[] => {
  const todoIds = new Set(todos.map((todo) => todo.id));
  const abandonedIds = getAbandonedTodoFamilyIds(todos);
  return logs.filter((log) => {
    if (!log.isPlanned) return true;
    if (log.linkedTodoId) return todoIds.has(log.linkedTodoId) && !abandonedIds.has(log.linkedTodoId);
    return log.categoryId !== TIMELINE_PLAN_CATEGORY_ID;
  });
};

export const getLocalStartOfDayTimestamp = (referenceDate: Date = new Date()): number => {
  const startOfDay = new Date(referenceDate);
  startOfDay.setHours(0, 0, 0, 0);
  return startOfDay.getTime();
};

export const removeRecurringAutoPlanLogsFromDate = (
  logs: Log[],
  todoIds: string[],
  referenceDate: Date = new Date()
): Log[] => {
  const todoIdSet = new Set(todoIds);
  if (todoIdSet.size === 0) {
    return logs;
  }

  const startOfDayTimestamp = getLocalStartOfDayTimestamp(referenceDate);
  return logs.filter((log) => !(
    isRecurringAutoPlanLog(log)
    && Boolean(log.linkedTodoId && todoIdSet.has(log.linkedTodoId))
    && log.startTime >= startOfDayTimestamp
  ));
};

export const hasPlanForTodoOnDate = (logs: Log[], todoId: string, dateKey: string, scheduledDateKey = dateKey): boolean => (
  logs.some((log) => (
    log.isPlanned === true &&
    log.linkedTodoId === todoId &&
    (log.plannedOccurrenceDate ? log.plannedOccurrenceDate === dateKey
      : dateKey === scheduledDateKey && formatDateKey(new Date(log.startTime)) === dateKey)
  ))
);

export const isTodoRecurringPlanEnabled = (todo?: TodoItem | null): boolean => {
  if (!todo || todo.isCompleted || todo.abandonedAt || todo.parentTodoId || todo.kind === 'quick' || !todo.recurrenceRule) {
    return false;
  }

  return normalizeTodoRecurringPlanConfig(todo.recurringPlan)?.enabled === true;
};

export const isAutoRecurringPlanDeleteLocked = (
  log: Log,
  linkedTodo?: TodoItem | null
): boolean => (
  isRecurringAutoPlanLog(log) && isTodoRecurringPlanEnabled(linkedTodo)
  && !linkedTodo?.occurrenceCompletions?.[getRecurringPlanLogDateKey(log)]
  && !linkedTodo?.recurrenceRule?.skipDates?.includes(getRecurringPlanLogDateKey(log))
);

export const getRecurringPlanOccurrenceDateKeys = (
  todo: TodoItem,
  referenceDate: Date = new Date()
): string[] => {
  const config = normalizeTodoRecurringPlanConfig(todo.recurringPlan);
  const recurrenceRule = todo.recurrenceRule;

  if (!config?.enabled || !recurrenceRule || todo.isCompleted || todo.abandonedAt || todo.parentTodoId || todo.kind === 'quick') {
    return [];
  }

  const recurrenceStartDate = parseDateKey(recurrenceRule.startDate);
  if (!recurrenceStartDate) {
    return [];
  }

  const normalizedReference = parseDateKey(formatDateKey(referenceDate));
  if (!normalizedReference) {
    return [];
  }

  const cursor = recurrenceStartDate.getTime() > normalizedReference.getTime()
    ? new Date(recurrenceStartDate)
    : new Date(normalizedReference);
  const recurrenceEndDate = parseDateKey(recurrenceRule.endDate);
  const maxIterations = recurrenceEndDate
    ? Math.max(0, getDayDiff(cursor, recurrenceEndDate) + 1)
    : 3660;
  const todayDateKey = formatDateKey(referenceDate);
  const movedDateKeys = Object.keys(todo.occurrenceReschedules || {}).filter((key) => (
    getTodoOccurrenceScheduledDate(todo, key) >= todayDateKey
    && !recurrenceRule.skipDates?.includes(key) && !todo.occurrenceCompletions?.[key]
  ));
  const maybeDateKeys = (todo.maybeDates || []).filter((key) => (
    Boolean(parseDateKey(key)) && key >= todayDateKey && !todo.occurrenceReschedules?.[key]
    && !recurrenceRule.skipDates?.includes(key) && !todo.occurrenceCompletions?.[key]
  ));
  const dateKeys: string[] = [];

  for (let index = 0; index < maxIterations && dateKeys.length < config.horizonCount; index += 1) {
    const dateKey = formatDateKey(cursor);
    if (matchesRecurrenceRule(recurrenceRule, dateKey) && !todo.occurrenceCompletions?.[dateKey]
      && !todo.occurrenceReschedules?.[dateKey]) {
      dateKeys.push(dateKey);
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return [...new Set([...movedDateKeys, ...maybeDateKeys, ...dateKeys])].sort((left, right) => (
    getTodoOccurrenceScheduledDate(todo, left).localeCompare(getTodoOccurrenceScheduledDate(todo, right))
    || left.localeCompare(right)
  )).slice(0, config.horizonCount);
};

export const buildRecurringPlanLog = (
  todo: TodoItem,
  dateKey: string,
  idFactory: () => string = () => crypto.randomUUID()
): Log | null => {
  const config = normalizeTodoRecurringPlanConfig(todo.recurringPlan);
  if (!config?.enabled) {
    return null;
  }

  const scheduledDate = getTodoOccurrenceScheduledDate(todo, dateKey);
  const startTime = buildTimestampOnDate(scheduledDate, config.startMinutes);
  const endTime = buildTimestampOnDate(scheduledDate, config.endMinutes);
  if (startTime === null || endTime === null || endTime <= startTime) {
    return null;
  }

  return buildTimelinePlannedLog(todo, startTime, endTime, {
    idFactory,
    title: `Plan · ${todo.title}`,
    planSource: RECURRING_PLAN_SOURCE,
    plannedOccurrenceDate: dateKey
  });
};

export const reconcileRecurringPlanLogs = (
  todos: TodoItem[],
  logs: Log[],
  options?: { referenceDate?: Date; idFactory?: () => string }
): Log[] => {
  const referenceDate = options?.referenceDate || new Date();
  const startOfDay = getLocalStartOfDayTimestamp(referenceDate);
  const today = formatDateKey(referenceDate);
  const todoMap = new Map(todos.map((todo) => [todo.id, todo]));
  const desiredKeys = new Map(todos.map((todo) => [todo.id, new Set(getRecurringPlanOccurrenceDateKeys(todo, referenceDate))]));
  let changed = false;
  const seen = new Set<string>();
  const retained = logs.flatMap((log) => {
    if (!isRecurringAutoPlanLog(log)) return [log];
    const todo = log.linkedTodoId ? todoMap.get(log.linkedTodoId) : undefined;
    const key = getRecurringPlanLogDateKey(log);
    if (todo?.occurrenceCompletions?.[key]) return [log];
    if (todo?.recurrenceRule?.skipDates?.includes(key)) {
      changed = true;
      return [];
    }
    const scheduledDate = todo ? getTodoOccurrenceScheduledDate(todo, key) : key;
    if (log.startTime < startOfDay && scheduledDate < today) return [log];
    const identity = `${log.linkedTodoId}::${key}`;
    if (!todo || !desiredKeys.get(todo.id)?.has(key) || seen.has(identity)) {
      changed = true;
      return [];
    }
    seen.add(identity);
    const expected = buildRecurringPlanLog(todo, key, () => log.id);
    if (!expected) return [log];
    if (log.startTime === expected.startTime && log.endTime === expected.endTime
      && log.title === expected.title && log.plannedOccurrenceDate === key) return [log];
    changed = true;
    return [{ ...log, startTime: expected.startTime, endTime: expected.endTime,
      duration: expected.duration, title: expected.title, plannedOccurrenceDate: key }];
  });
  const insertions = buildRecurringPlanInsertions(todos, retained, options);
  return changed || insertions.length ? [...retained, ...insertions] : logs;
};

export const buildRecurringPlanInsertions = (
  todos: TodoItem[],
  logs: Log[],
  options?: {
    referenceDate?: Date;
    idFactory?: () => string;
  }
): Log[] => {
  const referenceDate = options?.referenceDate || new Date();
  const idFactory = options?.idFactory;
  const accumulatedLogs = [...logs];
  const insertions: Log[] = [];

  todos.forEach((todo) => {
    getRecurringPlanOccurrenceDateKeys(todo, referenceDate).forEach((dateKey) => {
      if (hasPlanForTodoOnDate(accumulatedLogs, todo.id, dateKey, getTodoOccurrenceScheduledDate(todo, dateKey))) {
        return;
      }

      const log = buildRecurringPlanLog(todo, dateKey, idFactory);
      if (!log) {
        return;
      }

      accumulatedLogs.push(log);
      insertions.push(log);
    });
  });

  return insertions;
};

export const buildRecurringPlanTodoSignature = (todos: TodoItem[]): string => JSON.stringify(
  todos
    .map((todo) => ({
      id: todo.id,
      title: todo.title,
      isCompleted: todo.isCompleted,
      abandonedAt: todo.abandonedAt,
      occurrenceCompletions: todo.occurrenceCompletions || null,
      occurrenceReschedules: todo.occurrenceReschedules || null,
      maybeDates: todo.maybeDates || null,
      kind: todo.kind || 'project',
      parentTodoId: todo.parentTodoId || '',
      recurrenceRule: todo.recurrenceRule || null,
      recurringPlan: normalizeTodoRecurringPlanConfig(todo.recurringPlan) || null
    }))
    .sort((left, right) => left.id.localeCompare(right.id))
);

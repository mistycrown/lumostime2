/**
 * @file assistantContextBuilder.ts
 * @updated 2026-11-18: Exposes all available execution labels and categories, including labels not yet attached to tasks.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @updated 2026-11-04: Exposes Plan markers and bounded cross-date foreground Plan candidates for rescheduling.
 * @updated 2026-10-29: Includes structured todo execution tags in compact and JSON assistant dictionaries.
 * @updated 2026-10-26: Exposes application reminder settings in JSON and compact todo dictionaries.
 * @updated 2026-10-18: Excludes abandonment from active summaries and exposes it in todo dictionaries.
 * @updated 2026-10-09: Exposes the full node dictionary in JSON and lossless table contexts.
 * @input App runtime dictionaries, logs, todos, conversation turns, and current session state
 * @output Shared assistant state-context and dictionary-context snapshots for unified turns
 * @pos Service (Assistant Context Builder)
 * @updated 2026-10-06: Includes active attribute types, units, options, and conditions in both dictionary formats.
 * @description Builds the minimal structured context payloads used by the unified assistant-turn architecture so foreground and background flows can share the same state summaries and full candidate dictionaries without duplicating formatting logic in UI components.
 *
 * @updated 2026-05-13: Added an absolute time reference table, renamed machine-facing state fields away from ambiguous today/yesterday labels, and timestamped serialized conversation turns so relative-date reasoning can anchor to explicit dates.
 * @updated 2026-05-06: Added explicit `yesterdayTimelineSummary` alongside `todayTimelineSummary` so assistant state context carries concrete activity records for both recent days.
 * @updated 2026-05-06: Kept `todayTimelineSummary` as the full same-day log list, exposed a separate `timelineReviewSummary` digest, and added structured same-day log candidates to the assistant dictionary context for reliable `edit_log` targeting.
 * @updated 2026-04-27: Simplified prompt state time snapshots to one local-offset ISO current-time anchor and stopped exposing assistant-facing UTC `Z` variants.
 * @updated 2026-04-26: Replaced raw recent-log dictionary payloads with a compact digest builder that excludes today's logs and caps history length for lower token use.
 * @updated 2026-04-26: Added a lossless table-style dictionary digest so candidate dictionaries keep their original fields and structural relationships while still avoiding bulky pretty-printed JSON.
 * @updated 2026-04-26: Started carrying both local-offset and UTC "current time" snapshots so reminder prompts have an unambiguous time anchor.
 * @updated 2026-04-26: Added unified state-context, dictionary-context, and conversation-summary builders for the new single-turn assistant architecture.
 */

import type {
  ActiveSession,
  Category,
  DailyReview,
  Log,
  NoteNode,
  Scope,
  TodoCategory,
  TodoItem
} from '../types';
import type {
  AssistantActivityCategoryDictionaryItem,
  AssistantConversationEntry,
  AssistantLogDictionaryItem,
  AssistantScopeDictionaryItem,
  AssistantTodoCategoryDictionaryItem,
  AssistantTodoDictionaryItem,
  AssistantTurnConversationContext,
  AssistantTurnDictionaryContext,
  AssistantTurnStateContext
} from '../types/assistant';
import { getTodoKind } from '../utils/todoKindUtils';
import { ensureQuickTodoCategory } from '../utils/todoQuickCategoryUtils';
import { getSortedActivityAttributes } from '../utils/activityAttributeUtils';
import { normalizeTodoExecutionTags } from '../utils/todoExecutionTags';
import { discoverExecutionTags } from '../utils/todoExecutionLibrary';
import { todoExecutionLibraryService } from './todoExecutionLibraryService';

interface BuildStateContextParams {
  currentDateTime: string;
  stateContextDate: string;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  activeSessions?: ActiveSession[];
  reminderSummary?: string;
  timelineReviewSummary?: string;
  timelineLimit?: number;
  todoLimit?: number;
}

interface BuildDictionaryContextParams {
  nodes?: NoteNode[];
  categories?: Category[];
  scopes?: Scope[];
  todoCategories?: TodoCategory[];
  todos?: TodoItem[];
  logs?: Log[];
}

interface BuildRecentLogsDigestParams {
  stateContextDate: string;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  limit?: number;
}

interface BuildTimelineSummaryDigestParams {
  stateContextDate: string;
  dailyReviews: DailyReview[];
}

const DEFAULT_TIMELINE_LIMIT = 12;
const DEFAULT_TODO_LIMIT = 8;
const DEFAULT_RECENT_LOG_LIMIT = 20;
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
const NEXT_WEEKDAY_KEYS = ['nextSunday', 'nextMonday', 'nextTuesday', 'nextWednesday', 'nextThursday', 'nextFriday', 'nextSaturday'] as const;

const formatDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTimeRange = (startTime: number, endTime: number): string => {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const startLabel = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
  const endLabel = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
  return `${startLabel}-${endLabel}`;
};

const shiftDateKey = (dateKey: string, offsetDays: number): string => {
  const [year, month, day] = dateKey.split('-').map((value) => Number.parseInt(value, 10));
  if ([year, month, day].some((value) => Number.isNaN(value))) {
    return dateKey;
  }

  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return formatDateKey(date);
};

const parseDateKeyAtNoon = (dateKey: string): Date | null => {
  const [year, month, day] = dateKey.split('-').map((value) => Number.parseInt(value, 10));
  if ([year, month, day].some((value) => Number.isNaN(value))) {
    return null;
  }

  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatWeekRange = (dateKey: string): string | undefined => {
  const date = parseDateKeyAtNoon(dateKey);
  if (!date) {
    return undefined;
  }

  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return `${formatDateKey(start)}..${formatDateKey(end)}`;
};

const buildNextWeekdayDates = (dateKey: string): Record<string, string> | undefined => {
  const date = parseDateKeyAtNoon(dateKey);
  if (!date) {
    return undefined;
  }

  return Object.fromEntries(
    NEXT_WEEKDAY_KEYS.map((key, weekday) => {
      const candidate = new Date(date);
      let delta = (weekday - candidate.getDay() + 7) % 7;
      if (delta === 0) {
        delta = 7;
      }
      candidate.setDate(candidate.getDate() + delta);
      return [key, formatDateKey(candidate)] as const;
    })
  );
};

const getActivityById = (categories: Category[], activityId?: string) => (
  activityId
    ? categories.flatMap((category) => category.activities).find((activity) => activity.id === activityId)
    : undefined
);

const compactInlineText = (value?: string, maxLength = 48): string => {
  const normalized = (value || '').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return '';
  }

  return normalized.length > maxLength
    ? `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`
    : normalized;
};

const formatTodoPath = (todo: TodoItem, todos: TodoItem[]): string => {
  const parentTodo = todo.parentTodoId
    ? todos.find((candidate) => candidate.id === todo.parentTodoId)
    : undefined;
  return parentTodo ? `${parentTodo.title} / ${todo.title}` : todo.title;
};

const encodeExactCell = (value: unknown): string => {
  if (value === undefined) {
    return '-';
  }

  return JSON.stringify(value);
};

const buildExactTableSection = (
  title: string,
  headers: string[],
  rows: unknown[][]
): string => {
  if (rows.length === 0) {
    return `[${title}] rows=0`;
  }

  return [
    `[${title}] rows=${rows.length}`,
    headers.join('\t'),
    ...rows.map((row) => row.map((cell) => encodeExactCell(cell)).join('\t'))
  ].join('\n');
};

const buildLogDigestLine = (
  log: Log,
  categories: Category[],
  todos: TodoItem[]
): string => {
  const category = categories.find((item) => item.id === log.categoryId);
  const activity = category?.activities.find((item) => item.id === log.activityId)
    || getActivityById(categories, log.activityId);
  const linkedTodo = log.linkedTodoId
    ? todos.find((todo) => todo.id === log.linkedTodoId)
    : undefined;
  const label = [category?.name, activity?.name || log.title].filter(Boolean).join(' / ');
  const note = compactInlineText(log.note);

  return [
    log.isPlanned ? '[计划]' : '[实际]',
    formatDateKey(new Date(log.startTime)),
    formatTimeRange(log.startTime, log.endTime),
    label,
    linkedTodo ? `@${linkedTodo.title}` : '',
    note ? `note:${note}` : ''
  ].filter(Boolean).join(' | ');
};

const buildTimelineSummaryLine = (label: string, dateKey: string, summary?: string): string => {
  const trimmedSummary = summary?.trim();
  return trimmedSummary
    ? `${label}（${dateKey}）的 timelineSummary：${trimmedSummary}`
    : `${label}（${dateKey}）还没有填写 timelineSummary。`;
};

const buildDayTimelineSummary = (
  logs: Log[],
  categories: Category[],
  dateKey: string,
  timelineLimit: number
): string => (
  logs
    .filter((log) => formatDateKey(new Date(log.startTime)) === dateKey)
    .sort((left, right) => left.startTime - right.startTime)
    .slice(-timelineLimit)
    .map((log) => {
      const category = categories.find((item) => item.id === log.categoryId);
      const activity = category?.activities.find((item) => item.id === log.activityId)
        || getActivityById(categories, log.activityId);
      const label = [category?.name, activity?.name || log.title].filter(Boolean).join(' / ');
      return `${formatTimeRange(log.startTime, log.endTime)} ${label}${log.note ? `：${log.note}` : ''}`;
    })
    .join('\n')
);

export const assistantContextBuilder = {
  buildForegroundLogCandidates(logs: Log[], dateKey: string): Log[] {
    const targetTime = new Date(`${dateKey}T12:00:00`).getTime();
    const sameDay = logs.filter((log) => formatDateKey(new Date(log.startTime)) === dateKey)
      .sort((left, right) => left.startTime - right.startTime).slice(0, 60);
    const plans = logs.filter((log) => log.isPlanned)
      .sort((left, right) => Math.abs(left.startTime - targetTime) - Math.abs(right.startTime - targetTime)
        || left.startTime - right.startTime).slice(0, 60);
    const latestActual = [...logs].filter((log) => !log.isPlanned)
      .sort((left, right) => right.startTime - left.startTime)[0];
    const candidates = [...sameDay, ...plans, ...(latestActual ? [latestActual] : [])];
    return [...new Map(candidates.map((log) => [log.id, log])).values()];
  },

  summarizeConversationTurns(turns: AssistantConversationEntry[], limit = 30): string {
    return turns
      .slice(-limit)
      .map((turn) => {
        const content = turn.content.trim();
        if (!content) {
          return '';
        }
        const roleLabel = turn.role === 'assistant' ? 'Assistant' : 'User';
        const createdAtLabel = typeof turn.createdAt === 'string' && turn.createdAt.trim()
          ? ` @ ${turn.createdAt.trim()}`
          : '';
        return `${roleLabel}${createdAtLabel}: ${content}`;
      })
      .filter(Boolean)
      .join('\n');
  },

  buildConversationContext(turns: AssistantConversationEntry[], limit = 30): AssistantTurnConversationContext {
    const trimmedTurns = turns
      .map((turn) => ({
        role: turn.role,
        content: turn.content.trim(),
        ...(typeof turn.createdAt === 'string' && turn.createdAt.trim()
          ? { createdAt: turn.createdAt.trim() }
          : {})
      }))
      .filter((turn) => turn.content.length > 0);

    return {
      recentTurns: trimmedTurns.slice(-limit),
        ...(trimmedTurns.length > limit ? { summary: assistantContextBuilder.summarizeConversationTurns(trimmedTurns.slice(0, -limit), limit) } : {})
    };
  },

  buildStateContext(params: BuildStateContextParams): AssistantTurnStateContext {
    const timelineLimit = params.timelineLimit ?? DEFAULT_TIMELINE_LIMIT;
    const todoLimit = params.todoLimit ?? DEFAULT_TODO_LIMIT;
    const previousDate = shiftDateKey(params.stateContextDate, -1);
    const stateDateObject = parseDateKeyAtNoon(params.stateContextDate);
    const timelineSummaryForDate = buildDayTimelineSummary(params.logs, params.categories, params.stateContextDate, timelineLimit);
    const timelineSummaryForPreviousDate = buildDayTimelineSummary(params.logs, params.categories, previousDate, timelineLimit);
    const currentWeekday = stateDateObject ? WEEKDAY_LABELS[stateDateObject.getDay()] : undefined;
    const nextWeekdayDates = buildNextWeekdayDates(params.stateContextDate);

    const activeSessionSummary = (params.activeSessions || []).length === 0
      ? ''
      : (params.activeSessions || []).map((session) => {
        const linkedTodo = session.linkedTodoId
          ? params.todos.find((todo) => todo.id === session.linkedTodoId)
          : undefined;
        return `${session.activityName}${linkedTodo ? ` @${linkedTodo.title}` : ''}`;
      }).join('；');

    const scheduledTodosForDateSummary = params.todos
      .filter((todo) => !todo.isCompleted && !todo.abandonedAt && todo.scheduledDate === params.stateContextDate)
      .slice(0, todoLimit)
      .map((todo) => `- ${formatTodoPath(todo, params.todos)}`)
      .join('\n');

    const pinnedTodoSummary = params.todos
      .filter((todo) => !todo.isCompleted && !todo.abandonedAt && Boolean(todo.pin))
      .slice(0, todoLimit)
      .map((todo) => `- ${formatTodoPath(todo, params.todos)}`)
      .join('\n');

    const overdueTodoSummary = params.todos
      .filter((todo) => !todo.isCompleted && !todo.abandonedAt && typeof todo.deadlineDate === 'string' && todo.deadlineDate < params.stateContextDate)
      .slice(0, todoLimit)
      .map((todo) => `- ${formatTodoPath(todo, params.todos)}（截止 ${todo.deadlineDate}）`)
      .join('\n');

    return {
      currentDateTime: params.currentDateTime,
      stateContextDate: params.stateContextDate,
      currentLocalDate: params.stateContextDate,
      ...(currentWeekday ? { currentWeekday } : {}),
      tomorrowDate: shiftDateKey(params.stateContextDate, 1),
      dayAfterTomorrowDate: shiftDateKey(params.stateContextDate, 2),
      ...(formatWeekRange(params.stateContextDate) ? { currentWeekRange: formatWeekRange(params.stateContextDate)! } : {}),
      ...(nextWeekdayDates ? { nextWeekdayDates } : {}),
      ...(timelineSummaryForDate ? { timelineSummaryForDate } : {}),
      ...(timelineSummaryForPreviousDate ? { timelineSummaryForPreviousDate } : {}),
      ...(params.timelineReviewSummary ? { timelineReviewSummary: params.timelineReviewSummary } : {}),
      ...(activeSessionSummary ? { activeSessionSummary } : {}),
      ...(scheduledTodosForDateSummary ? { scheduledTodosForDateSummary: `以下是安排在 stateContextDate=${params.stateContextDate} 的待办：\n${scheduledTodosForDateSummary}` } : {}),
      ...(pinnedTodoSummary ? { pinnedTodoSummary: `以下是已 Pin 的待办：\n${pinnedTodoSummary}` } : {}),
      ...(overdueTodoSummary ? { overdueTodoSummary: `以下是已经过期但仍未完成的待办：\n${overdueTodoSummary}` } : {}),
      ...(params.reminderSummary ? { reminderSummary: params.reminderSummary } : {})
    };
  },

  buildRecentLogsDigest(params: BuildRecentLogsDigestParams): string | undefined {
    const limit = params.limit ?? DEFAULT_RECENT_LOG_LIMIT;
    const recentLogs = params.logs
      .filter((log) => formatDateKey(new Date(log.startTime)) !== params.stateContextDate)
      .sort((left, right) => right.startTime - left.startTime)
      .slice(0, limit);

    if (recentLogs.length === 0) {
      return undefined;
    }

    return [
      `以下是最近日志摘要：已排除 stateContextDate=${params.stateContextDate} 的记录；当前提供 ${recentLogs.length} 条；最多保留 ${limit} 条；按时间倒序排列。`,
      ...recentLogs.map((log) => buildLogDigestLine(log, params.categories, params.todos))
    ].join('\n');
  },

  buildTimelineSummaryDigest(params: BuildTimelineSummaryDigestParams): string {
    const previousDate = shiftDateKey(params.stateContextDate, -1);
    const currentSummary = params.dailyReviews.find((review) => review.date === params.stateContextDate)?.summary;
    const previousSummary = params.dailyReviews.find((review) => review.date === previousDate)?.summary;

    return [
      '以下是应用状态上下文。',
      buildTimelineSummaryLine('stateContextDate', params.stateContextDate, currentSummary),
      buildTimelineSummaryLine('previousDate', previousDate, previousSummary)
    ].join('\n');
  },

  buildDictionaryDigest(context: AssistantTurnDictionaryContext): string {
    const activityCategoryRows = (context.activityCategories || []).map((category) => ([
      category.id,
      category.name
    ]));

    const activityRows = (context.activityCategories || []).flatMap((category) => (
      category.activities.map((activity) => ([
        category.id,
        activity.id,
        activity.name,
        activity.attributes
      ]))
    ));

    const scopeRows = (context.scopes || []).map((scope) => ([
      scope.id,
      scope.name
    ]));

    const todoCategoryRows = ensureQuickTodoCategory(context.todoCategories || []).map((category) => ([
      category.id,
      category.name
    ]));

    const todoRows = (context.todos || []).map((todo) => {
      const executionTags = normalizeTodoExecutionTags(todo.executionTags);
      return [
        todo.id,
        todo.title,
        getTodoKind(todo),
        todo.path,
        todo.parentTodoId,
        todo.parentTodoTitle,
        todo.categoryId,
        todo.categoryName,
        todo.linkedCategoryId,
        todo.linkedActivityId,
        todo.linkedActivityName,
        todo.defaultScopeIds,
        executionTags.length > 0 ? executionTags : undefined,
        todo.scheduledDate,
        todo.deadlineDate,
        todo.reminders,
        todo.pin,
        todo.isCompleted,
        todo.abandonedAt
      ];
    });

    const logRows = (context.logs || []).map((log) => ([
      log.id,
      log.date,
      log.timeRange,
      log.categoryId,
      log.categoryName,
      log.activityId,
      log.activityName,
      log.linkedTodoId,
      log.linkedTodoTitle,
      log.note,
      Boolean(log.isPlanned)
    ]));

    return [
      '以下是候选词典无损表。字段与应用词典一一对应；活动通过 categoryId 关联分类；子任务通过 parentTodoId 关联主任务；日志候选中的 id 可直接用于 edit_log；数组字段保持 JSON 数组；空值记为 - 。',
      buildExactTableSection('ActivityCategories', ['id', 'name'], activityCategoryRows),
      buildExactTableSection('Activities', ['categoryId', 'id', 'name', 'attributes'], activityRows),
      buildExactTableSection('Scopes', ['id', 'name'], scopeRows),
      buildExactTableSection('Nodes', ['id', 'name', 'aliases', 'description', 'categoryId'], (context.nodes || []).map((node) => [node.id, node.name, node.aliases, node.description, node.categoryId])),
      buildExactTableSection('TodoCategories', ['id', 'name'], todoCategoryRows),
      buildExactTableSection('TodoExecutionCategories', ['id', 'name'], (context.todoExecutionCategories || []).map(({ id, name }) => [id, name])),
      buildExactTableSection('TodoExecutionTags', ['id', 'name', 'group', 'source', 'categoryId'], (context.todoExecutionTags || []).map((tag) => [tag.id, tag.name, tag.group, tag.source, tag.categoryId])),
      buildExactTableSection('Todos', ['id', 'title', 'kind', 'path', 'parentTodoId', 'parentTodoTitle', 'categoryId', 'categoryName', 'linkedCategoryId', 'linkedActivityId', 'linkedActivityName', 'defaultScopeIds', 'executionTags', 'scheduledDate', 'deadlineDate', 'reminders', 'pin', 'isCompleted', 'abandonedAt'], todoRows),
      buildExactTableSection('Logs', ['id', 'date', 'timeRange', 'categoryId', 'categoryName', 'activityId', 'activityName', 'linkedTodoId', 'linkedTodoTitle', 'note', 'isPlanned'], logRows)
    ].join('\n\n');
  },

  buildDictionaryContext(params: BuildDictionaryContextParams): AssistantTurnDictionaryContext {
    const executionLibrary = discoverExecutionTags(todoExecutionLibraryService.getSnapshot(), params.todos || []);
    const activityCategories: AssistantActivityCategoryDictionaryItem[] = (params.categories || []).map((category) => ({
      id: category.id,
      name: category.name,
      activities: category.activities.map((activity) => ({
        id: activity.id,
        name: activity.name,
        ...(activity.attributes?.length ? {
          attributes: getSortedActivityAttributes(activity).filter((attribute) => !attribute.isArchived).map((attribute) => ({
            id: attribute.id,
            name: attribute.name,
            type: attribute.type,
            ...(attribute.unit ? { unit: attribute.unit } : {}),
            ...(attribute.displayCondition ? { displayCondition: {
              attributeId: attribute.displayCondition.attributeId,
              optionIds: [...attribute.displayCondition.optionIds]
            } } : {}),
            ...(attribute.options ? { options: attribute.options.filter((option) => !option.isArchived)
              .map((option) => ({ id: option.id, label: option.label })) } : {})
          }))
        } : {})
      }))
    }));

    const scopes: AssistantScopeDictionaryItem[] = (params.scopes || []).map((scope) => ({
      id: scope.id,
      name: scope.name
    }));

    const todoCategories: AssistantTodoCategoryDictionaryItem[] = ensureQuickTodoCategory(params.todoCategories || []).map((category) => ({
      id: category.id,
      name: category.name
    }));

    const todos: AssistantTodoDictionaryItem[] = (params.todos || []).map((todo) => {
      const parentTodo = todo.parentTodoId
        ? (params.todos || []).find((candidate) => candidate.id === todo.parentTodoId)
        : undefined;
      const category = todo.categoryId
        ? (params.todoCategories || []).find((candidate) => candidate.id === todo.categoryId)
        : undefined;
      const linkedActivity = getActivityById(params.categories || [], todo.linkedActivityId);
      return {
        id: todo.id,
        title: todo.title,
        kind: getTodoKind(todo),
        ...(parentTodo ? { path: `${parentTodo.title} / ${todo.title}`, parentTodoId: parentTodo.id, parentTodoTitle: parentTodo.title } : {}),
        ...(todo.categoryId ? { categoryId: todo.categoryId } : {}),
        ...(category?.name ? { categoryName: category.name } : {}),
        ...(todo.linkedCategoryId ? { linkedCategoryId: todo.linkedCategoryId } : {}),
        ...(todo.linkedActivityId ? { linkedActivityId: todo.linkedActivityId } : {}),
        ...(linkedActivity?.name ? { linkedActivityName: linkedActivity.name } : {}),
        ...(todo.defaultScopeIds?.length ? { defaultScopeIds: todo.defaultScopeIds } : {}),
        ...(normalizeTodoExecutionTags(todo.executionTags).length > 0 ? { executionTags: normalizeTodoExecutionTags(todo.executionTags) } : {}),
        ...(todo.scheduledDate ? { scheduledDate: todo.scheduledDate } : {}),
        ...(todo.deadlineDate ? { deadlineDate: todo.deadlineDate } : {}),
        ...(todo.reminders ? { reminders: todo.reminders } : {}),
        isCompleted: todo.isCompleted,
        ...(todo.abandonedAt ? { abandonedAt: todo.abandonedAt } : {}),
        pin: Boolean(todo.pin)
      };
    });

    const logs: AssistantLogDictionaryItem[] = (params.logs || []).map((log) => {
      const category = (params.categories || []).find((candidate) => candidate.id === log.categoryId);
      const activity = category?.activities.find((candidate) => candidate.id === log.activityId)
        || getActivityById(params.categories || [], log.activityId);
      const linkedTodo = log.linkedTodoId
        ? (params.todos || []).find((candidate) => candidate.id === log.linkedTodoId)
        : undefined;

      return {
        id: log.id,
        isPlanned: Boolean(log.isPlanned),
        date: formatDateKey(new Date(log.startTime)),
        timeRange: formatTimeRange(log.startTime, log.endTime),
        ...(log.categoryId ? { categoryId: log.categoryId } : {}),
        ...(category?.name ? { categoryName: category.name } : {}),
        ...(log.activityId ? { activityId: log.activityId } : {}),
        ...(activity?.name || log.title ? { activityName: activity?.name || log.title || '' } : {}),
        ...(linkedTodo?.id ? { linkedTodoId: linkedTodo.id, linkedTodoTitle: linkedTodo.title } : {}),
        ...(typeof log.note === 'string' && log.note.trim() ? { note: log.note.trim() } : {})
      };
    });

    return {
      todoExecutionCategories: executionLibrary.categories,
      todoExecutionTags: executionLibrary.tags,
      ...(activityCategories.length > 0 ? { activityCategories } : {}),
      nodes: (params.nodes || []).map(({ id, name, aliases, description, categoryId }) => ({ id, name, aliases: [...aliases], description, ...(categoryId ? { categoryId } : {}) })),
      ...(scopes.length > 0 ? { scopes } : {}),
      ...(todoCategories.length > 0 ? { todoCategories } : {}),
      ...(todos.length > 0 ? { todos } : {}),
      ...(logs.length > 0 ? { logs } : {})
    };
  }
};


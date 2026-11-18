/**
 * @file assistantActionExecutor.ts
 * @updated 2026-11-18: Applies reversible task execution-tag changes using current library identities and validates nested writes atomically.
 * @updated 2026-11-16: Preserves self-belief group membership during AI writes.
 * @updated 2026-11-04: Reschedules virtual Plan blocks and rolls back plan batches without changing todo progress.
 * @updated 2026-10-26: Executes reversible todo reminder patches with atomic date/time validation.
 * @updated 2026-10-18: Preserves principle group membership during AI writes.
 * @updated 2026-10-09: Executes reversible node writes and links AI notes to dictionary nodes.
 * @input Current logs/todos plus runtime dictionaries, principle-library storage, and assistant tool-call payloads
 * @output Applied assistant action summaries together with the next local logs/todos state
 * @pos Service (Assistant Action Executor)
 * @updated 2026-10-06: Validates AI log attributes against the resolved activity and preserves result snapshots.
 * @description Executes AI-planned log/todo/subtask/edit/principle/self-belief tool calls against local app data using shared helpers so the UI can reuse one execution layer instead of keeping tool application logic inside a modal component.
 *
 * @updated 2026-09-20: Allows the quick-add-backfill flow to persist the reserved virtual quick-punch category when local matching fails.
 * @updated 2026-08-12: Added ordered todo-and-plan execution that resolves one-turn temporary todo references into persisted ids.
 * @updated 2026-08-24: Added reverse-order batch rollback for retrying foreground assistant replies without retaining their tool effects.
 * @updated 2026-07-31: Added `create_planned_log` execution for AI-created todo-linked timeline Plan blocks.
 * @updated 2026-07-06: Added create_principle and create_self_belief tool-call execution with localStorage writeback and undo snapshots.
 * @updated 2026-05-18: `create_todo` actions can now create nested direct subtasks in the same pass, and the applied snapshot records those child ids so the UI can undo the whole bundle cleanly.
 * @updated 2026-05-13: Added explicit todo kind handling so assistant-created quick reminders can skip activity linkage while still resolving into the reserved 小事 category.
 * @updated 2026-04-26: Extracted local assistant tool-call execution, save/delete helpers, action snapshots, and subtask-date stripping into a shared service for the unified AI assistant architecture.
 */

import type {
  AutoLinkRule,
  ActivityAttributeValue,
  Category,
  Log,
  NoteNode,
  Scope,
  TodoCategory,
  TodoItem,
  TodoExecutionTag,
  TodoReminders,
  TodoRecurrenceRule
} from '../types';
import type {
  AIPlannedLogToolCall,
  AICreateSubtaskToolCall,
  AICreatePrincipleToolCall,
  AICreateSelfBeliefToolCall,
  AIEditLogToolCall,
  AITodoNestedSubtaskArgs,
  AITodoToolCall,
  AITodoUpdateToolCall
} from './aiService';
import type { AIBackfillToolCall, AIQuickAddNoteToolCall } from './quickAddService';
import { formatDateKey, normalizeAIBackfillToolCalls, normalizeBackfillDate, parseTimeOnDateKey } from '../utils/aiBackfillUtils';
import { getTodoProgressTrackingMode, syncSubtaskProgressToParentTodos } from '../utils/todoProgressUtils';
import { getNextChildOrder, normalizeTodoHierarchy, syncDirectChildTodosWithParent } from '../utils/todoHierarchyUtils';
import { getTodoKind, isQuickTodo } from '../utils/todoKindUtils';
import {
  ensureQuickTodoCategory,
  getQuickTodoCategory,
  QUICK_TODO_CATEGORY_ID
} from '../utils/todoQuickCategoryUtils';
import { updateLocalDataTimestamp } from '../utils/localDataTimestamp';
import { buildTimelinePlannedLog } from '../utils/todoRecurringPlanUtils';
import { validateAILogAttributeValues } from '../utils/aiLogAttributeUtils';
import { applyAINodeUpdate, linkAINoteNodes, type AINodeSnapshot } from '../utils/aiNodeUtils';
import { applyAITodoReminderPatch } from '../utils/aiTodoReminderUtils';
import { normalizeAITodoExecutionTags } from '../utils/aiTodoExecutionTagUtils';
import { normalizeTodoExecutionTags } from '../utils/todoExecutionTags';
import { discoverExecutionTags } from '../utils/todoExecutionLibrary';
import { todoExecutionLibraryService } from './todoExecutionLibraryService';
import type { AssistantToolCall, AssistantUpsertNodeToolCall } from '../types/assistant';

export interface AppliedUpsertNodeAction {
  actionId: string;
  kind: 'upsert_node';
  status: AppliedActionStatus;
  snapshot: AINodeSnapshot;
  errorMessage?: string;
}

export type AppliedActionStatus = 'applied' | 'undone' | 'failed';

export interface AppliedCreateLogSnapshot {
  logId?: string;
  startTime: number;
  endTime: number;
  description: string;
  categoryId: string;
  categoryName: string;
  activityId: string;
  activityName: string;
  scopeIds: string[];
  scopeNames: string[];
  linkedTodoId?: string;
  linkedTodoTitle?: string;
  progressIncrement?: number;
  attributeValues?: ActivityAttributeValue[];
}

export interface AppliedCreateLogAction {
  actionId: string;
  kind: 'create_log';
  status: AppliedActionStatus;
  snapshot: AppliedCreateLogSnapshot;
  errorMessage?: string;
}

export interface AppliedCreatePlannedLogSnapshot {
  logId?: string;
  todoId: string;
  todoTitle: string;
  startTime: number;
  endTime: number;
  note?: string;
}

export interface AppliedCreatePlannedLogAction {
  actionId: string;
  kind: 'create_planned_log';
  status: AppliedActionStatus;
  snapshot: AppliedCreatePlannedLogSnapshot;
  errorMessage?: string;
}

export interface AppliedCreateTodoSnapshot {
  todoId?: string;
  title: string;
  executionTags?: TodoExecutionTag[];
  kind?: TodoItem['kind'];
  categoryId: string;
  categoryName: string;
  linkedCategoryId?: string;
  linkedCategoryName?: string;
  linkedActivityId?: string;
  linkedActivityName?: string;
  defaultScopeIds: string[];
  defaultScopeNames: string[];
  note?: string;
  scheduledDate?: string;
  deadlineDate?: string;
  reminders?: TodoReminders;
  recurrenceRule?: TodoRecurrenceRule;
  createdSubtaskIds?: string[];
  createdSubtaskReminders?: TodoReminders[];
}

export interface AppliedCreateTodoAction {
  actionId: string;
  kind: 'create_todo';
  status: AppliedActionStatus;
  snapshot: AppliedCreateTodoSnapshot;
  errorMessage?: string;
}

export interface AppliedUpdateTodoSnapshot {
  todoId?: string;
  previousTodo?: TodoItem;
  nextTodo?: TodoItem;
}

export interface AppliedUpdateTodoAction {
  actionId: string;
  kind: 'update_todo';
  status: AppliedActionStatus;
  snapshot: AppliedUpdateTodoSnapshot;
  errorMessage?: string;
}

export interface AppliedCreateSubtaskSnapshot extends AppliedCreateTodoSnapshot {
  parentTodoId?: string;
  parentTodoTitle?: string;
}

export interface AppliedCreateSubtaskAction {
  actionId: string;
  kind: 'create_subtask';
  status: AppliedActionStatus;
  snapshot: AppliedCreateSubtaskSnapshot;
  errorMessage?: string;
}

export interface AppliedEditLogSnapshot {
  logId?: string;
  previousLog?: Log;
  nextLog?: Log;
}

export interface AppliedEditLogAction {
  actionId: string;
  kind: 'edit_log';
  status: AppliedActionStatus;
  snapshot: AppliedEditLogSnapshot;
  errorMessage?: string;
}

export interface AppliedCreatePrincipleSnapshot {
  principleId?: string;
  previousPrinciple?: StoredPrinciple;
  nextPrinciple?: StoredPrinciple;
  title: string;
  frontText?: string;
  backText?: string;
  descriptions?: AppliedCreateSelfBeliefDescriptionSnapshot[];
}

export interface AppliedCreatePrincipleAction {
  actionId: string;
  kind: 'create_principle';
  status: AppliedActionStatus;
  snapshot: AppliedCreatePrincipleSnapshot;
  errorMessage?: string;
}

export interface AppliedCreateSelfBeliefDescriptionSnapshot {
  id: string;
  text: string;
  date?: string;
  source: 'manual' | 'ai';
  createdAt: string;
  updatedAt: string;
}

export interface AppliedCreateSelfBeliefSnapshot {
  selfBeliefId?: string;
  previousSelfBelief?: StoredSelfBelief;
  nextSelfBelief?: StoredSelfBelief;
  title: string;
  descriptions: AppliedCreateSelfBeliefDescriptionSnapshot[];
}

export interface AppliedCreateSelfBeliefAction {
  actionId: string;
  kind: 'create_self_belief';
  status: AppliedActionStatus;
  snapshot: AppliedCreateSelfBeliefSnapshot;
  errorMessage?: string;
}

export type AppliedChatAction =
  | AppliedUpsertNodeAction
  | AppliedCreateLogAction
  | AppliedCreatePlannedLogAction
  | AppliedCreateTodoAction
  | AppliedUpdateTodoAction
  | AppliedCreateSubtaskAction
  | AppliedEditLogAction
  | AppliedCreatePrincipleAction
  | AppliedCreateSelfBeliefAction;

export interface AssistantActionExecutionContext {
  nodes?: NoteNode[];
  defaultDateKey: string;
  logs: Log[];
  todos: TodoItem[];
  categories: Category[];
  scopes: Scope[];
  todoCategories: TodoCategory[];
  autoApplyAutoLinkRules: boolean;
  autoLinkRules: AutoLinkRule[];
}

export interface AssistantActionExecutionResult {
  nextNodes?: NoteNode[];
  actions: AppliedChatAction[];
  nextLogs: Log[];
  nextTodos: TodoItem[];
}

const dedupeStringArray = (values: Array<string | undefined | null>): string[] => (
  Array.from(new Set(values.filter((value): value is string => Boolean(value && value.trim())).map((value) => value.trim())))
);

const QUICK_PUNCH_CATEGORY_ID = 'uncategorized';
const QUICK_PUNCH_CATEGORY_NAME = '未分类';
const QUICK_PUNCH_ACTIVITY_ID = 'quick_punch';
const QUICK_PUNCH_ACTIVITY_NAME = '快速打点';

const getRuleScopeIdsForActivity = (
  context: AssistantActionExecutionContext,
  activityId?: string
): string[] => (
  context.autoApplyAutoLinkRules && activityId
    ? context.autoLinkRules
      .filter((rule) => rule.activityId === activityId)
      .map((rule) => rule.scopeId)
    : []
);

const getScopeNames = (
  context: AssistantActionExecutionContext,
  scopeIds: string[]
): string[] => (
  scopeIds
    .map((scopeId) => context.scopes.find((scope) => scope.id === scopeId)?.name)
    .filter((name): name is string => Boolean(name))
);

const getActivityCategory = (
  context: AssistantActionExecutionContext,
  activityId?: string
): Category | undefined => (
  activityId
    ? context.categories.find((category) => category.activities.some((activity) => activity.id === activityId))
    : undefined
);

const getActivityById = (
  context: AssistantActionExecutionContext,
  activityId?: string
) => (
  activityId
    ? context.categories.flatMap((category) => category.activities).find((activity) => activity.id === activityId)
    : undefined
);

const hasExplicitSubtaskDateRequest = (text: string): boolean => {
  const normalized = text.trim().toLowerCase();
  const datePattern = /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}\b/;
  const explicitDateKeywords = [
    '安排',
    '排到',
    '排在',
    '哪天',
    '什么时候',
    '时间',
    '提醒',
    'remind',
    '日期',
    '今天',
    '明天',
    '后天',
    '这周',
    '本周',
    '下周',
    '周一',
    '周二',
    '周三',
    '周四',
    '周五',
    '周六',
    '周日',
    '星期一',
    '星期二',
    '星期三',
    '星期四',
    '星期五',
    '星期六',
    '星期天',
    '星期日',
    '截止',
    'deadline',
    'due'
  ];

  return datePattern.test(normalized)
    || explicitDateKeywords.some((keyword) => normalized.includes(keyword));
};

const stripSubtaskDatesIfNotRequested = (
  toolCalls: AICreateSubtaskToolCall[],
  sourceText: string
): AICreateSubtaskToolCall[] => {
  if (hasExplicitSubtaskDateRequest(sourceText)) {
    return toolCalls;
  }

  return toolCalls.map((toolCall) => ({
    ...toolCall,
    args: {
      parentTodoId: toolCall.args.parentTodoId,
      title: toolCall.args.title,
      ...(toolCall.args.executionTags !== undefined ? { executionTags: toolCall.args.executionTags } : {}),
      ...(toolCall.args.note ? { note: toolCall.args.note } : {})
    }
  }));
};

const stripNestedSubtaskDatesIfNotRequested = (
  subtasks: AITodoNestedSubtaskArgs[],
  sourceText: string
): AITodoNestedSubtaskArgs[] => {
  if (hasExplicitSubtaskDateRequest(sourceText)) {
    return subtasks;
  }

  return subtasks.map((subtask) => ({
    title: subtask.title,
    ...(subtask.executionTags !== undefined ? { executionTags: subtask.executionTags } : {}),
    ...(subtask.note ? { note: subtask.note } : {})
  }));
};

const formatTimeKey = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export const applyTodoSave = (currentTodos: TodoItem[], todo: TodoItem): TodoItem[] => {
  const normalizedTodo = normalizeTodoHierarchy(todo, currentTodos);
  const exists = currentTodos.find((item) => item.id === normalizedTodo.id);
  let nextTodos = exists
    ? currentTodos.map((item) => (item.id === normalizedTodo.id ? normalizedTodo : item))
    : [normalizedTodo, ...currentTodos];

  if (!normalizedTodo.parentTodoId) {
    nextTodos = syncDirectChildTodosWithParent(nextTodos, normalizedTodo);
  }

  return syncSubtaskProgressToParentTodos(nextTodos);
};

const resolveAITodoExecutionTags = (value: unknown, todos: TodoItem[]): TodoExecutionTag[] => {
  const library = discoverExecutionTags(todoExecutionLibraryService.getSnapshot(), todos);
  const selected = normalizeAITodoExecutionTags(value).map((tag) => {
    const existing = library.tags.find((item) => item.id === tag.id);
    if (!existing || library.deletedTagIds.includes(tag.id)) {
      throw new Error(`执行标签“${tag.name}”已删除或不存在，请使用现有标签`);
    }
    return { ...existing };
  });
  return normalizeTodoExecutionTags(selected);
};

const createSubtaskTodo = (
  currentTodos: TodoItem[],
  parentTodo: TodoItem,
  args: AITodoNestedSubtaskArgs
): { nextTodos: TodoItem[]; newTodo: TodoItem } => {
  const newTodo: TodoItem = {
    id: crypto.randomUUID(),
    categoryId: parentTodo.categoryId,
    parentTodoId: parentTodo.id,
    childOrder: getNextChildOrder(currentTodos, parentTodo.id),
    title: args.title.trim(),
    isCompleted: false,
    pin: false,
    completedUnits: 0,
    ...(args.executionTags !== undefined ? { executionTags: resolveAITodoExecutionTags(args.executionTags, currentTodos) } : {}),
    ...(args.note ? { note: args.note } : {}),
    ...(args.scheduledDate ? { scheduledDate: args.scheduledDate } : {}),
    ...(args.deadlineDate ? { deadlineDate: args.deadlineDate } : {})
  };

  newTodo.reminders = applyAITodoReminderPatch(newTodo, args.reminders);

  return {
    nextTodos: applyTodoSave(currentTodos, newTodo),
    newTodo
  };
};

export const applyLogSave = (
  currentLogs: Log[],
  currentTodos: TodoItem[],
  nextLog: Log
): { logs: Log[]; todos: TodoItem[] } => {
  const existingLog = currentLogs.find((log) => log.id === nextLog.id);
  const nextTodos = [...currentTodos];

  if (nextLog.linkedTodoId || existingLog?.linkedTodoId) {
    if (existingLog?.linkedTodoId && !existingLog.isPlanned) {
      const oldTodoIndex = nextTodos.findIndex((todo) => todo.id === existingLog.linkedTodoId);
      if (oldTodoIndex >= 0 && getTodoProgressTrackingMode(nextTodos[oldTodoIndex], nextTodos) === 'manual') {
        nextTodos[oldTodoIndex] = {
          ...nextTodos[oldTodoIndex],
          isProgress: true,
          progressTrackingMode: 'manual',
          completedUnits: Math.max(0, (nextTodos[oldTodoIndex].completedUnits || 0) - (existingLog.progressIncrement || 0))
        };
      }
    }

    if (nextLog.linkedTodoId && !nextLog.isPlanned) {
      const newTodoIndex = nextTodos.findIndex((todo) => todo.id === nextLog.linkedTodoId);
      if (newTodoIndex >= 0 && getTodoProgressTrackingMode(nextTodos[newTodoIndex], nextTodos) === 'manual') {
        nextTodos[newTodoIndex] = {
          ...nextTodos[newTodoIndex],
          isProgress: true,
          progressTrackingMode: 'manual',
          completedUnits: Math.max(0, (nextTodos[newTodoIndex].completedUnits || 0) + (nextLog.progressIncrement || 0))
        };
      }
    }
  }

  const nextLogs = existingLog
    ? currentLogs.map((log) => (log.id === nextLog.id ? nextLog : log))
    : [nextLog, ...currentLogs];

  return {
    logs: nextLogs,
    todos: nextTodos
  };
};

export const applyLogDelete = (
  currentLogs: Log[],
  currentTodos: TodoItem[],
  logId: string
): { logs: Log[]; todos: TodoItem[] } => {
  const existingLog = currentLogs.find((log) => log.id === logId);
  if (!existingLog) {
    return {
      logs: currentLogs,
      todos: currentTodos
    };
  }

  const nextTodos: TodoItem[] = currentTodos.map((todo) => {
    if (existingLog.isPlanned || todo.id !== existingLog.linkedTodoId || getTodoProgressTrackingMode(todo, currentTodos) !== 'manual') {
      return todo;
    }

    return {
      ...todo,
      isProgress: true,
      progressTrackingMode: 'manual',
      completedUnits: Math.max(0, (todo.completedUnits || 0) - (existingLog.progressIncrement || 0))
    };
  });

  return {
    logs: currentLogs.filter((log) => log.id !== logId),
    todos: nextTodos
  };
};

export interface AppliedChatActionRollbackResult {
  nodes: NoteNode[];
  logs: Log[];
  todos: TodoItem[];
  undoneActionIds: string[];
}

export const getPlannedArrangementActions = (actions: AppliedChatAction[]): Array<AppliedCreatePlannedLogAction | AppliedEditLogAction> => (
  actions.filter((action): action is AppliedCreatePlannedLogAction | AppliedEditLogAction => action.status === 'applied' && (
    action.kind === 'create_planned_log'
    || (action.kind === 'edit_log' && action.snapshot.previousLog?.isPlanned === true)
  ))
);

export const rollbackPlannedArrangement = (
  actions: AppliedChatAction[],
  logs: Log[],
  todos: TodoItem[]
): AppliedChatActionRollbackResult => {
  const eligibleActions = getPlannedArrangementActions(actions).filter((action) => {
    const liveLog = logs.find((log) => log.id === action.snapshot.logId);
    // A completed block is now an actual record; a deleted edit target must stay deleted.
    return liveLog ? liveLog.isPlanned === true : action.kind === 'create_planned_log';
  });
  return rollbackAppliedChatActions(eligibleActions, logs, todos);
};

const assertRollbackSnapshot = (action: AppliedChatAction) => {
  if (action.kind === 'upsert_node' && (!action.snapshot.nodeId || !action.snapshot.nextNode)) {
    throw new Error('AI node snapshot is missing its node.');
  }
  if (action.kind === 'create_log' || action.kind === 'create_planned_log') {
    if (!action.snapshot.logId) {
      throw new Error('AI action snapshot is missing its created item id.');
    }
    return;
  }

  if (action.kind === 'create_todo' || action.kind === 'create_subtask') {
    if (!action.snapshot.todoId) {
      throw new Error('AI action snapshot is missing its created item id.');
    }
    return;
  }

  if (action.kind === 'update_todo' && !action.snapshot.previousTodo) {
    throw new Error('AI todo update snapshot is missing its previous value.');
  }

  if (action.kind === 'edit_log' && !action.snapshot.previousLog) {
    throw new Error('AI log edit snapshot is missing its previous value.');
  }

  if (action.kind === 'create_principle' && !action.snapshot.principleId) {
    throw new Error('AI principle snapshot is missing its id.');
  }

  if (action.kind === 'create_self_belief' && !action.snapshot.selfBeliefId) {
    throw new Error('AI self-belief snapshot is missing its id.');
  }
};

const buildActionId = (): string => crypto.randomUUID();
const PRINCIPLES_STORAGE_KEY = 'lumostime_principles';
const SELF_BELIEFS_STORAGE_KEY = 'lumostime_self_beliefs';
const PRINCIPLE_LIBRARY_CHANGED_EVENT = 'principleLibraryChanged';
const SELF_BELIEF_LIBRARY_CHANGED_EVENT = 'selfBeliefLibraryChanged';

export interface StoredPrinciple {
  groupId?: string;
  id: string;
  title: string;
  frontText: string;
  backText: string;
  descriptions?: AppliedCreateSelfBeliefDescriptionSnapshot[];
}

export interface StoredSelfBelief {
  id: string;
  title: string;
  descriptions: AppliedCreateSelfBeliefDescriptionSnapshot[];
  groupId?: string;
  createdAt: string;
  updatedAt: string;
}

const readJsonArrayFromStorage = (key: string): unknown[] => {
  if (typeof localStorage === 'undefined') {
    return [];
  }

  const stored = localStorage.getItem(key);
  if (!stored) {
    return [];
  }

  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error(`[assistantActionExecutor] Failed to parse ${key}`, error);
    return [];
  }
};

const writeJsonArrayToStorage = (key: string, eventName: string, value: unknown[]) => {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(key, JSON.stringify(value));
  updateLocalDataTimestamp();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(eventName));
  }
};

const normalizeStoredPrinciples = (value: unknown[]): StoredPrinciple[] => (
  value.flatMap((item): StoredPrinciple[] => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const candidate = item as Partial<StoredPrinciple>;
    const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
    const frontText = typeof candidate.frontText === 'string' ? candidate.frontText.trim() : '';
    if (!title || !frontText) {
      return [];
    }

    return [{
      id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : crypto.randomUUID(),
      title,
      frontText,
      ...(typeof candidate.groupId === 'string' && candidate.groupId.trim() ? { groupId: candidate.groupId.trim() } : {}),
      backText: typeof candidate.backText === 'string' ? candidate.backText.trim() : '',
      ...(Array.isArray((candidate as Partial<StoredPrinciple>).descriptions)
        ? { descriptions: normalizeStoredDescriptions((candidate as Partial<StoredPrinciple>).descriptions, formatTodayDateKey()) }
        : {})
    }];
  })
);

const normalizeStoredDescriptions = (value: unknown, fallbackDate: string): AppliedCreateSelfBeliefDescriptionSnapshot[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): AppliedCreateSelfBeliefDescriptionSnapshot[] => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const candidate = item as Partial<AppliedCreateSelfBeliefDescriptionSnapshot>;
    const text = typeof candidate.text === 'string' ? candidate.text.trim() : '';
    if (!text) {
      return [];
    }

    const now = new Date().toISOString();
    return [{
      id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : crypto.randomUUID(),
      text,
      date: typeof candidate.date === 'string' && candidate.date.trim() ? candidate.date.trim() : fallbackDate,
      source: candidate.source === 'manual' ? 'manual' : 'ai',
      createdAt: typeof candidate.createdAt === 'string' && candidate.createdAt.trim() ? candidate.createdAt.trim() : now,
      updatedAt: typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim() ? candidate.updatedAt.trim() : now
    }];
  });
};

const normalizeStoredSelfBeliefs = (value: unknown[], fallbackDate: string): StoredSelfBelief[] => (
  value.flatMap((item): StoredSelfBelief[] => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const candidate = item as Partial<StoredSelfBelief> & { evidence?: unknown[] };
    const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
    if (!title) {
      return [];
    }

    const now = new Date().toISOString();
    const rawDescriptions = Array.isArray(candidate.descriptions)
      ? candidate.descriptions
      : Array.isArray(candidate.evidence)
        ? candidate.evidence
        : [];

    return [{
      id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : crypto.randomUUID(),
      title,
      descriptions: normalizeStoredDescriptions(rawDescriptions, fallbackDate),
      ...(typeof candidate.groupId === 'string' && candidate.groupId.trim() ? { groupId: candidate.groupId.trim() } : {}),
      createdAt: typeof candidate.createdAt === 'string' && candidate.createdAt.trim() ? candidate.createdAt.trim() : now,
      updatedAt: typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim() ? candidate.updatedAt.trim() : now
    }];
  })
);

const formatTodayDateKey = (): string => formatDateKey(new Date());

const loadStoredPrinciples = (): StoredPrinciple[] => normalizeStoredPrinciples(readJsonArrayFromStorage(PRINCIPLES_STORAGE_KEY));

const saveStoredPrinciples = (principles: StoredPrinciple[]) => {
  writeJsonArrayToStorage(PRINCIPLES_STORAGE_KEY, PRINCIPLE_LIBRARY_CHANGED_EVENT, principles);
};

const loadStoredSelfBeliefs = (): StoredSelfBelief[] => (
  normalizeStoredSelfBeliefs(readJsonArrayFromStorage(SELF_BELIEFS_STORAGE_KEY), formatTodayDateKey())
);

const saveStoredSelfBeliefs = (selfBeliefs: StoredSelfBelief[]) => {
  writeJsonArrayToStorage(SELF_BELIEFS_STORAGE_KEY, SELF_BELIEF_LIBRARY_CHANGED_EVENT, selfBeliefs);
};

export const removeStoredPrincipleById = (principleId: string): boolean => {
  const principles = loadStoredPrinciples();
  const nextPrinciples = principles.filter((principle) => principle.id !== principleId);
  if (nextPrinciples.length === principles.length) {
    return false;
  }

  saveStoredPrinciples(nextPrinciples);
  return true;
};

export const restoreStoredPrinciple = (principle: StoredPrinciple): boolean => {
  const principles = loadStoredPrinciples();
  const exists = principles.some((item) => item.id === principle.id);
  const nextPrinciples = exists
    ? principles.map((item) => (item.id === principle.id ? principle : item))
    : [principle, ...principles];
  saveStoredPrinciples(nextPrinciples);
  return true;
};

export const getStoredPrincipleById = (principleId: string): StoredPrinciple | undefined => (
  loadStoredPrinciples().find((principle) => principle.id === principleId)
);

export const updateStoredPrinciple = (principle: StoredPrinciple): boolean => {
  const principles = loadStoredPrinciples();
  const exists = principles.some((item) => item.id === principle.id);
  if (!exists) {
    return false;
  }

  saveStoredPrinciples(principles.map((item) => (
    item.id === principle.id ? principle : item
  )));
  return true;
};

export const removeStoredSelfBeliefById = (selfBeliefId: string): boolean => {
  const selfBeliefs = loadStoredSelfBeliefs();
  const nextSelfBeliefs = selfBeliefs.filter((selfBelief) => selfBelief.id !== selfBeliefId);
  if (nextSelfBeliefs.length === selfBeliefs.length) {
    return false;
  }

  saveStoredSelfBeliefs(nextSelfBeliefs);
  return true;
};

export const restoreStoredSelfBelief = (selfBelief: StoredSelfBelief): boolean => {
  const selfBeliefs = loadStoredSelfBeliefs();
  const exists = selfBeliefs.some((item) => item.id === selfBelief.id);
  const nextSelfBeliefs = exists
    ? selfBeliefs.map((item) => (item.id === selfBelief.id ? selfBelief : item))
    : [selfBelief, ...selfBeliefs];
  saveStoredSelfBeliefs(nextSelfBeliefs);
  return true;
};

export const getStoredSelfBeliefById = (selfBeliefId: string): StoredSelfBelief | undefined => (
  loadStoredSelfBeliefs().find((selfBelief) => selfBelief.id === selfBeliefId)
);

export const updateStoredSelfBelief = (selfBelief: StoredSelfBelief): boolean => {
  const selfBeliefs = loadStoredSelfBeliefs();
  const exists = selfBeliefs.some((item) => item.id === selfBelief.id);
  if (!exists) {
    return false;
  }

  saveStoredSelfBeliefs(selfBeliefs.map((item) => (
    item.id === selfBelief.id ? selfBelief : item
  )));
  return true;
};

export const rollbackAppliedChatActions = (
  actions: AppliedChatAction[],
  logs: Log[],
  todos: TodoItem[],
  nodes: NoteNode[] = []
): AppliedChatActionRollbackResult => {
  const actionsToUndo = actions.filter((action) => action.status === 'applied');
  actionsToUndo.forEach(assertRollbackSnapshot);

  let nextLogs = [...logs];
  let nextTodos = [...todos];
  let nextNodes = [...nodes];
  let nextPrinciples = loadStoredPrinciples();
  let nextSelfBeliefs = loadStoredSelfBeliefs();
  let principlesChanged = false;
  let selfBeliefsChanged = false;

  [...actionsToUndo].reverse().forEach((action) => {
    switch (action.kind) {
      case 'upsert_node': {
        const { nodeId, previousNode, previousLog } = action.snapshot;
        nextNodes = previousNode
          ? nextNodes.some((node) => node.id === nodeId)
            ? nextNodes.map((node) => node.id === nodeId ? previousNode : node)
            : [...nextNodes, previousNode]
          : nextNodes.filter((node) => node.id !== nodeId);
        if (previousLog) nextLogs = nextLogs.map((log) => log.id === previousLog.id ? previousLog : log);
        return;
      }
      case 'create_log':
      case 'create_planned_log': {
        const logId = action.snapshot.logId;
        if (!logId) {
          return;
        }
        const result = applyLogDelete(nextLogs, nextTodos, logId);
        nextLogs = result.logs;
        nextTodos = result.todos;
        return;
      }
      case 'create_todo': {
        const todoId = action.snapshot.todoId;
        if (!todoId) {
          return;
        }
        const todoIds = new Set([todoId, ...(action.snapshot.createdSubtaskIds || [])]);
        nextTodos = nextTodos.filter((todo) => !todoIds.has(todo.id));
        return;
      }
      case 'create_subtask': {
        const todoId = action.snapshot.todoId;
        if (!todoId) {
          return;
        }
        nextTodos = nextTodos.filter((todo) => todo.id !== todoId);
        return;
      }
      case 'update_todo':
        nextTodos = applyTodoSave(nextTodos, action.snapshot.previousTodo!);
        return;
      case 'edit_log': {
        const result = applyLogSave(nextLogs, nextTodos, action.snapshot.previousLog!);
        nextLogs = result.logs;
        nextTodos = result.todos;
        return;
      }
      case 'create_principle': {
        const principleId = action.snapshot.principleId;
        if (!principleId) {
          return;
        }
        nextPrinciples = action.snapshot.previousPrinciple
          ? nextPrinciples.some((item) => item.id === principleId)
            ? nextPrinciples.map((item) => (
              item.id === principleId ? action.snapshot.previousPrinciple! : item
            ))
            : [action.snapshot.previousPrinciple, ...nextPrinciples]
          : nextPrinciples.filter((item) => item.id !== principleId);
        principlesChanged = true;
        return;
      }
      case 'create_self_belief': {
        const selfBeliefId = action.snapshot.selfBeliefId;
        if (!selfBeliefId) {
          return;
        }
        nextSelfBeliefs = action.snapshot.previousSelfBelief
          ? nextSelfBeliefs.some((item) => item.id === selfBeliefId)
            ? nextSelfBeliefs.map((item) => (
              item.id === selfBeliefId ? action.snapshot.previousSelfBelief! : item
            ))
            : [action.snapshot.previousSelfBelief, ...nextSelfBeliefs]
          : nextSelfBeliefs.filter((item) => item.id !== selfBeliefId);
        selfBeliefsChanged = true;
        return;
      }
    }
  });

  if (principlesChanged) {
    saveStoredPrinciples(nextPrinciples);
  }
  if (selfBeliefsChanged) {
    saveStoredSelfBeliefs(nextSelfBeliefs);
  }

  return {
    logs: nextLogs,
    todos: nextTodos,
    nodes: nextNodes,
    undoneActionIds: actionsToUndo.map((action) => action.actionId)
  };
};

export const assistantActionExecutor = {
  applyForegroundToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AssistantToolCall[],
    sourceText: string,
    queriedLibraries: { principles: boolean; selfBeliefs: boolean }
  ): AssistantActionExecutionResult {
    let current = context;
    const actions: AppliedChatAction[] = [];
    const collect = (result: AssistantActionExecutionResult) => {
      actions.push(...result.actions);
      current = { ...current, logs: result.nextLogs, todos: result.nextTodos, nodes: result.nextNodes || current.nodes };
    };
    collect(assistantActionExecutor.applyLogToolCalls(current, toolCalls.filter((call): call is AIBackfillToolCall => call.toolName === 'create_log')));
    collect(assistantActionExecutor.applyTodoAndPlannedLogToolCalls(current, toolCalls.filter((call): call is AITodoToolCall | AIPlannedLogToolCall => call.toolName === 'create_todo' || call.toolName === 'create_planned_log'), sourceText));
    collect(assistantActionExecutor.applyTodoUpdateToolCalls(current, toolCalls.filter((call): call is AITodoUpdateToolCall => call.toolName === 'update_todo')));
    collect(assistantActionExecutor.applyCreateSubtaskToolCalls(current, toolCalls.filter((call): call is AICreateSubtaskToolCall => call.toolName === 'create_subtask'), sourceText));
    collect(assistantActionExecutor.applyEditLogToolCalls(current, toolCalls.filter((call): call is AIEditLogToolCall => call.toolName === 'edit_log')));
    collect(assistantActionExecutor.applyNodeToolCalls(current, toolCalls.filter((call): call is AssistantUpsertNodeToolCall => call.toolName === 'upsert_node')));
    const principles = toolCalls.filter((call): call is AICreatePrincipleToolCall => call.toolName === 'create_principle');
    const selfBeliefs = toolCalls.filter((call): call is AICreateSelfBeliefToolCall => call.toolName === 'create_self_belief');
    actions.push(...(queriedLibraries.principles
      ? assistantActionExecutor.applyPrincipleToolCalls(principles)
      : assistantActionExecutor.buildRejectedPrincipleActions(principles, '添加或修改原则前需要先查询现有原则库。')));
    actions.push(...(queriedLibraries.selfBeliefs
      ? assistantActionExecutor.applySelfBeliefToolCalls(selfBeliefs)
      : assistantActionExecutor.buildRejectedSelfBeliefActions(selfBeliefs, '添加或修改自我认知前需要先查询现有自我认知。')));
    return { actions, nextLogs: current.logs, nextTodos: current.todos, nextNodes: current.nodes };
  },
  applyNodeToolCalls(context: AssistantActionExecutionContext, toolCalls: AssistantUpsertNodeToolCall[]): AssistantActionExecutionResult {
    let nextNodes = context.nodes || [];
    let nextLogs = context.logs;
    const actions: AppliedChatAction[] = [];
    toolCalls.forEach(({ args }) => {
      try {
        const result = applyAINodeUpdate(nextNodes, nextLogs, args);
        nextNodes = result.nodes;
        nextLogs = result.logs;
        actions.push({ actionId: buildActionId(), kind: 'upsert_node', status: 'applied', snapshot: result.snapshot });
      } catch (error) {
        actions.push({ actionId: buildActionId(), kind: 'upsert_node', status: 'failed',
          snapshot: { nodeId: args.nodeId, name: args.name || '' }, errorMessage: error instanceof Error ? error.message : '节点修改失败。' });
      }
    });
    return { actions, nextNodes, nextLogs, nextTodos: context.todos };
  },
  buildRejectedPrincipleActions(toolCalls: AICreatePrincipleToolCall[], errorMessage: string): AppliedChatAction[] {
    return toolCalls.map((toolCall) => ({
      actionId: buildActionId(),
      kind: 'create_principle',
      status: 'failed',
      errorMessage,
      snapshot: {
        principleId: toolCall.args.id,
        title: toolCall.args.title?.trim() || '未保存原则',
        ...(toolCall.args.frontText?.trim() ? { frontText: toolCall.args.frontText.trim() } : {}),
        ...(toolCall.args.backText?.trim() ? { backText: toolCall.args.backText.trim() } : {})
      }
    }));
  },

  buildRejectedSelfBeliefActions(toolCalls: AICreateSelfBeliefToolCall[], errorMessage: string): AppliedChatAction[] {
    return toolCalls.map((toolCall) => ({
      actionId: buildActionId(),
      kind: 'create_self_belief',
      status: 'failed',
      errorMessage,
      snapshot: {
        selfBeliefId: toolCall.args.id,
        title: toolCall.args.title?.trim() || '未保存自我认知',
        descriptions: []
      }
    }));
  },

  applyPrincipleToolCalls(toolCalls: AICreatePrincipleToolCall[]): AppliedChatAction[] {
    const actions: AppliedChatAction[] = [];
    const principles = loadStoredPrinciples();
    let nextPrinciples = [...principles];

    toolCalls.forEach((toolCall) => {
      const targetId = toolCall.args.id?.trim();
      const previousPrinciple = targetId
        ? nextPrinciples.find((principle) => principle.id === targetId)
        : undefined;
      const title = toolCall.args.title?.trim() || previousPrinciple?.title || '';
      const frontText = toolCall.args.frontText?.trim() || previousPrinciple?.frontText || '';
      const backText = toolCall.args.backText?.trim() || '';
      const now = new Date().toISOString();
      const today = formatTodayDateKey();
      const newDescriptions = (toolCall.args.descriptions || []).flatMap((description): AppliedCreateSelfBeliefDescriptionSnapshot[] => {
        const text = description.text.trim();
        if (!text) {
          return [];
        }

        return [{
          id: crypto.randomUUID(),
          text,
          date: description.date || today,
          source: 'ai',
          createdAt: now,
          updatedAt: now
        }];
      });

      if (targetId && !previousPrinciple) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_principle',
          status: 'failed',
          errorMessage: '没有找到要修改的原则，我先没有自动保存。',
          snapshot: {
            principleId: targetId,
            title: title || '未找到原则',
            ...(frontText ? { frontText } : {}),
            ...(backText ? { backText } : {}),
            ...(newDescriptions.length > 0 ? { descriptions: newDescriptions } : {})
          }
        });
        return;
      }

      if (!title || (!targetId && !frontText)) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_principle',
          status: 'failed',
          errorMessage: '这条原则缺少标题或正面内容，我先没有自动保存。',
          snapshot: {
            title: title || '未命名原则',
            ...(frontText ? { frontText } : {}),
            ...(backText ? { backText } : {})
          }
        });
        return;
      }

      const nextPrinciple: StoredPrinciple = {
        ...(previousPrinciple?.groupId ? { groupId: previousPrinciple.groupId } : {}),
        id: previousPrinciple?.id || crypto.randomUUID(),
        title,
        frontText,
        backText: toolCall.args.backText !== undefined
          ? backText
          : previousPrinciple?.backText || '',
        descriptions: [
          ...(previousPrinciple?.descriptions || []),
          ...newDescriptions
        ]
      };
      nextPrinciples = previousPrinciple
        ? nextPrinciples.map((principle) => (principle.id === previousPrinciple.id ? nextPrinciple : principle))
        : [nextPrinciple, ...nextPrinciples];
      actions.push({
        actionId: buildActionId(),
        kind: 'create_principle',
        status: 'applied',
        snapshot: {
          principleId: nextPrinciple.id,
          ...(previousPrinciple ? { previousPrinciple } : {}),
          nextPrinciple,
          title: nextPrinciple.title,
          frontText: nextPrinciple.frontText,
          ...(nextPrinciple.backText ? { backText: nextPrinciple.backText } : {}),
          ...(nextPrinciple.descriptions && nextPrinciple.descriptions.length > 0 ? { descriptions: nextPrinciple.descriptions } : {})
        }
      });
    });

    if (actions.some((action) => action.kind === 'create_principle' && action.status === 'applied')) {
      saveStoredPrinciples(nextPrinciples);
    }

    return actions;
  },

  applySelfBeliefToolCalls(toolCalls: AICreateSelfBeliefToolCall[]): AppliedChatAction[] {
    const actions: AppliedChatAction[] = [];
    const selfBeliefs = loadStoredSelfBeliefs();
    let nextSelfBeliefs = [...selfBeliefs];

    toolCalls.forEach((toolCall) => {
      const targetId = toolCall.args.id?.trim();
      const previousSelfBelief = targetId
        ? nextSelfBeliefs.find((selfBelief) => selfBelief.id === targetId)
        : undefined;
      const title = toolCall.args.title?.trim() || previousSelfBelief?.title || '';
      if (targetId && !previousSelfBelief) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_self_belief',
          status: 'failed',
          errorMessage: '没有找到要修改的自我认知，我先没有自动保存。',
          snapshot: {
            selfBeliefId: targetId,
            title: title || '未找到自我认知',
            descriptions: []
          }
        });
        return;
      }

      if (!title) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_self_belief',
          status: 'failed',
          errorMessage: '这条自我认知缺少标题，我先没有自动保存。',
          snapshot: {
            title: '未命名自我认知',
            descriptions: []
          }
        });
        return;
      }

      const now = new Date().toISOString();
      const today = formatTodayDateKey();
      const descriptions = (toolCall.args.descriptions || []).flatMap((description): AppliedCreateSelfBeliefDescriptionSnapshot[] => {
        const text = description.text.trim();
        if (!text) {
          return [];
        }

        return [{
          id: crypto.randomUUID(),
          text,
          date: description.date || today,
          source: 'ai',
          createdAt: now,
          updatedAt: now
        }];
      });
      const newSelfBelief: StoredSelfBelief = {
        id: previousSelfBelief?.id || crypto.randomUUID(),
        title,
        descriptions: [
          ...(previousSelfBelief?.descriptions || []),
          ...descriptions
        ],
        ...(previousSelfBelief?.groupId ? { groupId: previousSelfBelief.groupId } : {}),
        createdAt: previousSelfBelief?.createdAt || now,
        updatedAt: now
      };

      nextSelfBeliefs = previousSelfBelief
        ? nextSelfBeliefs.map((selfBelief) => (selfBelief.id === previousSelfBelief.id ? newSelfBelief : selfBelief))
        : [newSelfBelief, ...nextSelfBeliefs];
      actions.push({
        actionId: buildActionId(),
        kind: 'create_self_belief',
        status: 'applied',
        snapshot: {
          selfBeliefId: newSelfBelief.id,
          ...(previousSelfBelief ? { previousSelfBelief } : {}),
          nextSelfBelief: newSelfBelief,
          title: newSelfBelief.title,
          descriptions: newSelfBelief.descriptions
        }
      });
    });

    if (actions.some((action) => action.kind === 'create_self_belief' && action.status === 'applied')) {
      saveStoredSelfBeliefs(nextSelfBeliefs);
    }

    return actions;
  },

  applyAppendLogNotesToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AIQuickAddNoteToolCall[],
    sourceText: string
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextLogs = [...context.logs];
    let nextTodos = [...context.todos];
    const now = Date.now();
    const nearestLog = [...nextLogs].sort((left, right) => {
      const distance = (log: Log) => now < log.startTime
        ? log.startTime - now
        : now > log.endTime
          ? now - log.endTime
          : 0;
      return distance(left) - distance(right);
    })[0];

    toolCalls.forEach((toolCall) => {
      const groupedItems = new Map<string, string[]>();
      toolCall.args.items.forEach((item) => {
        const text = item.text;
        if (!text.trim() || !sourceText.includes(text)) {
          return;
        }

        const targetLog = nextLogs.find((log) => log.id === item.logId) || nearestLog;
        if (!targetLog) {
          return;
        }

        const currentItems = groupedItems.get(targetLog.id) || [];
        groupedItems.set(targetLog.id, [...currentItems, linkAINoteNodes(text, context.nodes || [], item.nodeIds)]);
      });

      groupedItems.forEach((items, logId) => {
        const currentLog = nextLogs.find((log) => log.id === logId);
        if (!currentLog) {
          return;
        }

        const appendedText = items.join('\n');
        const currentNote = currentLog.note || '';
        const nextLog: Log = {
          ...currentLog,
          note: currentNote ? `${currentNote}\n${appendedText}` : appendedText
        };
        const saveResult = applyLogSave(nextLogs, nextTodos, nextLog);
        nextLogs = saveResult.logs;
        nextTodos = saveResult.todos;
        actions.push({
          actionId: buildActionId(),
          kind: 'edit_log',
          status: 'applied',
          snapshot: {
            logId: nextLog.id,
            previousLog: currentLog,
            nextLog
          }
        });
      });

      if (toolCall.args.items.length > 0 && actions.length === 0) {
        actions.push({
          actionId: buildActionId(),
          kind: 'edit_log',
          status: 'failed',
          errorMessage: '没有找到可追加备注的已有活动记录。',
          snapshot: {}
        });
      }
    });

    return {
      actions,
      nextLogs,
      nextTodos
    };
  },

  applyLogToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AIBackfillToolCall[]
  ): AssistantActionExecutionResult {
    const normalizedToolCalls = normalizeAIBackfillToolCalls(toolCalls, context.defaultDateKey);
    const actions: AppliedChatAction[] = [];
    let nextLogs = [...context.logs];
    let nextTodos = [...context.todos];

    normalizedToolCalls.forEach((toolCall) => {
      const { args } = toolCall;
      const actionDate = args.date || context.defaultDateKey;
      const startTime = parseTimeOnDateKey(actionDate, args.startTime);
      const endTime = parseTimeOnDateKey(actionDate, args.endTime);
      const category = context.categories.find((item) => item.id === args.categoryId)
        || context.categories.find((item) => item.activities.some((activity) => activity.id === args.activityId));
      const activity = category?.activities.find((item) => item.id === args.activityId)
        || context.categories.flatMap((item) => item.activities).find((item) => item.id === args.activityId);
      const isQuickPunchFallback = args.categoryId === QUICK_PUNCH_CATEGORY_ID && args.activityId === QUICK_PUNCH_ACTIVITY_ID;
      const resolvedCategoryId = category?.id || (isQuickPunchFallback ? QUICK_PUNCH_CATEGORY_ID : args.categoryId);
      const resolvedCategoryName = category?.name || (isQuickPunchFallback ? QUICK_PUNCH_CATEGORY_NAME : '未知分类');
      const resolvedActivityId = activity?.id || (isQuickPunchFallback ? QUICK_PUNCH_ACTIVITY_ID : args.activityId);
      const resolvedActivityName = activity?.name || (isQuickPunchFallback ? QUICK_PUNCH_ACTIVITY_NAME : '未知活动');
      const linkedTodo = args.linkedTodoId
        ? nextTodos.find((todo) => todo.id === args.linkedTodoId)
        : undefined;

      if (!startTime || !endTime || endTime <= startTime || ((!category || !activity) && !isQuickPunchFallback)) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_log',
          status: 'failed',
          errorMessage: '这条补记的时间或分类信息不完整，我先没有自动应用。',
          snapshot: {
            startTime: startTime || Date.now(),
            endTime: endTime || Date.now(),
            description: args.description || '',
            categoryId: resolvedCategoryId,
            categoryName: resolvedCategoryName,
            activityId: resolvedActivityId,
            activityName: resolvedActivityName,
            scopeIds: [],
            scopeNames: []
          }
        });
        return;
      }

      const scopeIds = dedupeStringArray([
        ...(args.scopeIds || []),
        ...(linkedTodo?.defaultScopeIds || []),
        ...getRuleScopeIdsForActivity(context, resolvedActivityId)
      ]).filter((scopeId) => context.scopes.some((scope) => scope.id === scopeId));

      const progressIncrement = (
        linkedTodo
        && typeof args.progressIncrement === 'number'
        && args.progressIncrement > 0
        && getTodoProgressTrackingMode(linkedTodo, nextTodos) === 'manual'
      )
        ? Math.max(1, Math.round(args.progressIncrement))
        : undefined;

      if (linkedTodo && progressIncrement) {
        const todoIndex = nextTodos.findIndex((todo) => todo.id === linkedTodo.id);
        if (todoIndex >= 0) {
          nextTodos[todoIndex] = {
            ...nextTodos[todoIndex],
            isProgress: true,
            progressTrackingMode: 'manual',
            completedUnits: Math.max(0, (nextTodos[todoIndex].completedUnits || 0) + progressIncrement)
          };
        }
      }

      const attributeValues = validateAILogAttributeValues(args.attributeValues, activity);
      const newLog: Log = {
        id: crypto.randomUUID(),
        categoryId: resolvedCategoryId,
        activityId: resolvedActivityId,
        title: resolvedActivityName,
        startTime,
        endTime,
        duration: Math.max(0, (endTime - startTime) / 1000),
        note: linkAINoteNodes(args.description || '', context.nodes || []),
        ...(attributeValues.length > 0 ? { attributeValues } : {}),
        ...(scopeIds.length > 0 ? { scopeIds } : {}),
        ...(linkedTodo ? { linkedTodoId: linkedTodo.id } : {}),
        ...(progressIncrement ? { progressIncrement } : {})
      };

      const saveResult = applyLogSave(nextLogs, nextTodos, newLog);
      nextLogs = saveResult.logs;
      nextTodos = saveResult.todos;
      actions.push({
        actionId: buildActionId(),
        kind: 'create_log',
        status: 'applied',
        snapshot: {
          logId: newLog.id,
          startTime,
          endTime,
          description: args.description,
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          activityId: resolvedActivityId,
          activityName: resolvedActivityName,
          scopeIds,
          scopeNames: getScopeNames(context, scopeIds),
          ...(attributeValues.length > 0 ? { attributeValues } : {}),
          ...(linkedTodo ? { linkedTodoId: linkedTodo.id, linkedTodoTitle: linkedTodo.title } : {}),
          ...(progressIncrement ? { progressIncrement } : {})
        }
      });
    });

    return {
      actions,
      nextLogs,
      nextTodos
    };
  },

  applyPlannedLogToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AIPlannedLogToolCall[]
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextLogs = [...context.logs];
    let nextTodos = [...context.todos];

    toolCalls.forEach((toolCall) => {
      const { args } = toolCall;
      const actionDate = normalizeBackfillDate(args.date, context.defaultDateKey);
      const startTime = parseTimeOnDateKey(actionDate, args.startTime);
      const endTime = parseTimeOnDateKey(actionDate, args.endTime);
      const linkedTodo = nextTodos.find((todo) => todo.id === args.todoId);

      if (!startTime || !endTime || endTime <= startTime || !linkedTodo) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_planned_log',
          status: 'failed',
          errorMessage: '这条计划的时间或待办信息不完整，我先没有自动应用。',
          snapshot: {
            todoId: args.todoId || args.todoRef || '',
            todoTitle: linkedTodo?.title || '未知待办',
            startTime: startTime || Date.now(),
            endTime: endTime || Date.now(),
            ...(args.note ? { note: args.note } : {})
          }
        });
        return;
      }

      const plannedLog = buildTimelinePlannedLog(linkedTodo, startTime, endTime, {
        note: args.note
      });
      if (!plannedLog) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_planned_log',
          status: 'failed',
          errorMessage: '这条计划的时间范围无效，我先没有自动应用。',
          snapshot: {
            todoId: linkedTodo.id,
            todoTitle: linkedTodo.title,
            startTime,
            endTime,
            ...(args.note ? { note: args.note } : {})
          }
        });
        return;
      }

      const saveResult = applyLogSave(nextLogs, nextTodos, plannedLog);
      nextLogs = saveResult.logs;
      nextTodos = saveResult.todos;
      actions.push({
        actionId: buildActionId(),
        kind: 'create_planned_log',
        status: 'applied',
        snapshot: {
          logId: plannedLog.id,
          todoId: linkedTodo.id,
          todoTitle: linkedTodo.title,
          startTime,
          endTime,
          ...(args.note ? { note: args.note } : {})
        }
      });
    });

    return {
      actions,
      nextLogs,
      nextTodos
    };
  },

  applyTodoAndPlannedLogToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: Array<AITodoToolCall | AIPlannedLogToolCall>,
    sourceText: string = ''
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    const todoIdsByClientRef = new Map<string, string>();
    let nextLogs = [...context.logs];
    let nextTodos = [...context.todos];

    toolCalls.forEach((toolCall) => {
      const currentContext = {
        ...context,
        logs: nextLogs,
        todos: nextTodos
      };

      if (toolCall.toolName === 'create_todo') {
        const result = this.applyTodoToolCalls(currentContext, [toolCall], sourceText);
        nextLogs = result.nextLogs;
        nextTodos = result.nextTodos;
        actions.push(...result.actions);

        const createdTodoId = result.actions[0]?.kind === 'create_todo'
          && result.actions[0].status === 'applied'
          ? result.actions[0].snapshot.todoId
          : undefined;
        const clientRef = toolCall.args.clientRef?.trim();
        if (clientRef && createdTodoId) {
          todoIdsByClientRef.set(clientRef, createdTodoId);
        }
        return;
      }

      const resolvedTodoId = toolCall.args.todoId || (toolCall.args.todoRef
        ? todoIdsByClientRef.get(toolCall.args.todoRef)
        : undefined);
      const result = this.applyPlannedLogToolCalls(currentContext, [{
        ...toolCall,
        args: {
          ...toolCall.args,
          ...(resolvedTodoId ? { todoId: resolvedTodoId } : {})
        }
      }]);
      nextLogs = result.nextLogs;
      nextTodos = result.nextTodos;
      actions.push(...result.actions);
    });

    return { actions, nextLogs, nextTodos };
  },

  applyTodoToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AITodoToolCall[],
    sourceText: string = ''
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextTodos = [...context.todos];

    toolCalls.forEach((toolCall) => {
      const { args } = toolCall;
      const todoKind = getTodoKind(args);
      const normalizedTodoCategories = ensureQuickTodoCategory(context.todoCategories);
      const quickTodoCategory = getQuickTodoCategory(normalizedTodoCategories);
      const resolvedTodoCategory = todoKind === 'quick'
        ? quickTodoCategory
        : normalizedTodoCategories.find((category) => category.id === args.categoryId && category.id !== QUICK_TODO_CATEGORY_ID)
          || normalizedTodoCategories.find((category) => category.id !== QUICK_TODO_CATEGORY_ID)
          || quickTodoCategory;
      const resolvedLinkedCategoryId = args.linkedCategoryId
        || (args.linkedActivityId
          ? context.categories.find((category) => category.activities.some((activity) => activity.id === args.linkedActivityId))?.id
          : undefined);
      const resolvedLinkedCategory = resolvedLinkedCategoryId
        ? context.categories.find((category) => category.id === resolvedLinkedCategoryId)
        : undefined;
      const resolvedActivity = args.linkedActivityId
        ? resolvedLinkedCategory?.activities.find((activity) => activity.id === args.linkedActivityId)
          || getActivityById(context, args.linkedActivityId)
        : undefined;

      const requiresLinkedActivity = todoKind !== 'quick';
      if (!resolvedTodoCategory || !args.title.trim() || (requiresLinkedActivity && (!args.linkedActivityId || !resolvedActivity || !resolvedLinkedCategoryId))) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_todo',
          status: 'failed',
          errorMessage: '这条待办缺少标题、分类，或没能识别出要关联的活动，我先没有自动创建。',
          snapshot: {
            title: args.title || '未命名待办',
            categoryId: resolvedTodoCategory?.id || '',
            categoryName: resolvedTodoCategory?.name || '未知分类',
            defaultScopeIds: [],
            defaultScopeNames: []
          }
        });
        return;
      }

      const defaultScopeIds = todoKind === 'quick'
        ? []
        : dedupeStringArray([
            ...(args.defaultScopeIds || []),
            ...getRuleScopeIdsForActivity(context, args.linkedActivityId)
          ]).filter((scopeId) => context.scopes.some((scope) => scope.id === scopeId));

      const newTodo: TodoItem = {
        id: crypto.randomUUID(),
        kind: todoKind,
        categoryId: todoKind === 'quick' ? QUICK_TODO_CATEGORY_ID : resolvedTodoCategory.id,
        title: args.title.trim(),
        isCompleted: false,
        pin: false,
        completedUnits: 0,
        ...(todoKind !== 'quick' && resolvedLinkedCategoryId ? { linkedCategoryId: resolvedLinkedCategoryId } : {}),
        ...(todoKind !== 'quick' && args.linkedActivityId ? { linkedActivityId: args.linkedActivityId } : {}),
        ...(todoKind !== 'quick' && defaultScopeIds.length > 0 ? { defaultScopeIds } : {}),
        ...(args.note ? { note: args.note } : {}),
        ...(args.scheduledDate ? { scheduledDate: args.scheduledDate } : {}),
        ...(args.deadlineDate ? { deadlineDate: args.deadlineDate } : {}),
        ...(todoKind !== 'quick' && args.recurrenceRule ? { recurrenceRule: args.recurrenceRule } : {})
      };

      try {
        if (args.executionTags !== undefined) newTodo.executionTags = resolveAITodoExecutionTags(args.executionTags, nextTodos);
        newTodo.reminders = applyAITodoReminderPatch(newTodo, args.reminders);
        // Validate children before saving any part of the parent/child bundle.
        for (const child of args.subtasks || []) {
          if (child.executionTags !== undefined) resolveAITodoExecutionTags(child.executionTags, nextTodos);
          applyAITodoReminderPatch({ ...newTodo, scheduledDate: child.scheduledDate,
            deadlineDate: child.deadlineDate, recurrenceRule: undefined, reminders: undefined }, child.reminders);
        }
      } catch (error) {
        actions.push({ actionId: buildActionId(), kind: 'create_todo', status: 'failed',
          errorMessage: error instanceof Error ? error.message : '待办提醒设置失败',
          snapshot: { title: newTodo.title, categoryId: newTodo.categoryId,
            categoryName: resolvedTodoCategory.name, defaultScopeIds: [], defaultScopeNames: [] } });
        return;
      }

      nextTodos = applyTodoSave(nextTodos, newTodo);
      const createdSubtaskIds: string[] = [];
      const createdSubtaskReminders: TodoReminders[] = [];
      const nestedSubtasks = stripNestedSubtaskDatesIfNotRequested(
        (args.subtasks || []).filter((subtask) => Boolean(subtask.title.trim())),
        sourceText
      );

      nestedSubtasks.forEach((subtaskArgs) => {
        const liveParentTodo = nextTodos.find((todo) => todo.id === newTodo.id) || newTodo;
        const subtaskResult = createSubtaskTodo(nextTodos, liveParentTodo, subtaskArgs);
        nextTodos = subtaskResult.nextTodos;
        createdSubtaskIds.push(subtaskResult.newTodo.id);
        if (subtaskResult.newTodo.reminders) createdSubtaskReminders.push(subtaskResult.newTodo.reminders);
      });

      actions.push({
        actionId: buildActionId(),
        kind: 'create_todo',
        status: 'applied',
        snapshot: {
          todoId: newTodo.id,
          title: newTodo.title,
          ...(newTodo.executionTags !== undefined ? { executionTags: newTodo.executionTags } : {}),
          kind: todoKind,
          categoryId: newTodo.categoryId,
          categoryName: resolvedTodoCategory.name,
          ...(todoKind !== 'quick' && resolvedLinkedCategoryId ? { linkedCategoryId: resolvedLinkedCategoryId } : {}),
          ...(todoKind !== 'quick' && resolvedLinkedCategory ? { linkedCategoryName: resolvedLinkedCategory.name } : {}),
          ...(todoKind !== 'quick' && args.linkedActivityId ? { linkedActivityId: args.linkedActivityId } : {}),
          ...(todoKind !== 'quick' && resolvedActivity ? { linkedActivityName: resolvedActivity.name } : {}),
          defaultScopeIds,
          defaultScopeNames: getScopeNames(context, defaultScopeIds),
          ...(args.note ? { note: args.note } : {}),
          ...(args.scheduledDate ? { scheduledDate: args.scheduledDate } : {}),
          ...(args.deadlineDate ? { deadlineDate: args.deadlineDate } : {}),
          ...(newTodo.reminders ? { reminders: newTodo.reminders } : {}),
          ...(todoKind !== 'quick' && args.recurrenceRule ? { recurrenceRule: args.recurrenceRule } : {}),
          ...(createdSubtaskIds.length > 0 ? { createdSubtaskIds } : {}),
          ...(createdSubtaskReminders.length ? { createdSubtaskReminders } : {})
        }
      });
    });

    return {
      actions,
      nextLogs: context.logs,
      nextTodos
    };
  },

  applyTodoUpdateToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AITodoUpdateToolCall[]
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextTodos = [...context.todos];

    toolCalls.forEach((toolCall) => {
      const { args } = toolCall;
      const currentTodo = nextTodos.find((todo) => todo.id === args.todoId);
      if (!currentTodo) {
        actions.push({
          actionId: buildActionId(),
          kind: 'update_todo',
          status: 'failed',
          errorMessage: '没有找到要修改的待办，我先没有自动应用。',
          snapshot: {
            todoId: args.todoId
          }
        });
        return;
      }

      const patch = args.patch;
      const normalizedTodoCategories = ensureQuickTodoCategory(context.todoCategories);
      const quickTodoCategory = getQuickTodoCategory(normalizedTodoCategories);
      const nextKind = patch.kind || getTodoKind(currentTodo);
      const resolvedActivity = patch.linkedActivityId === undefined
        ? undefined
        : patch.linkedActivityId === null
          ? null
          : getActivityById(context, patch.linkedActivityId);
      const resolvedLinkedCategory = patch.linkedActivityId === undefined
        ? undefined
        : patch.linkedActivityId === null
          ? null
          : getActivityCategory(context, patch.linkedActivityId);

      if (patch.linkedActivityId && (!resolvedActivity || !resolvedLinkedCategory)) {
        actions.push({
          actionId: buildActionId(),
          kind: 'update_todo',
          status: 'failed',
          errorMessage: '要关联的活动没有匹配成功，这次我先没有自动修改待办。',
          snapshot: {
            todoId: currentTodo.id,
            previousTodo: currentTodo
          }
        });
        return;
      }

      const nextDefaultScopeIds = patch.defaultScopeIds === undefined
        ? currentTodo.defaultScopeIds
        : patch.defaultScopeIds === null
          ? undefined
          : dedupeStringArray(patch.defaultScopeIds).filter((scopeId) => context.scopes.some((scope) => scope.id === scopeId));

      const nextTitle = patch.title === undefined ? currentTodo.title : patch.title.trim();
      if (!nextTitle) {
        actions.push({
          actionId: buildActionId(),
          kind: 'update_todo',
          status: 'failed',
          errorMessage: '修改后的待办标题不能为空，我先没有自动应用。',
          snapshot: {
            todoId: currentTodo.id,
            previousTodo: currentTodo
          }
        });
        return;
      }

      const nextLinkedCategoryId = patch.linkedActivityId !== undefined
        ? (resolvedLinkedCategory?.id || undefined)
        : patch.linkedCategoryId === undefined
          ? currentTodo.linkedCategoryId
          : patch.linkedCategoryId || undefined;

      const nextLinkedActivityId = patch.linkedActivityId === undefined
        ? currentTodo.linkedActivityId
        : patch.linkedActivityId || undefined;
      const nextCategoryId = patch.categoryId !== undefined
        ? patch.categoryId
        : nextKind === 'quick'
          ? QUICK_TODO_CATEGORY_ID
          : isQuickTodo(currentTodo)
            ? (normalizedTodoCategories.find((category) => category.id !== QUICK_TODO_CATEGORY_ID)?.id || quickTodoCategory.id)
            : currentTodo.categoryId;

      const shouldClearRecurrence = !currentTodo.parentTodoId
        && (patch.scheduledDate !== undefined || patch.deadlineDate !== undefined)
        && patch.recurrenceRule === undefined;

      const nextTodo: TodoItem = {
        ...currentTodo,
        kind: nextKind,
        title: nextTitle,
        ...(patch.note !== undefined ? { note: patch.note || undefined } : {}),
        categoryId: nextCategoryId,
        ...(
          nextKind === 'quick'
            ? {
                linkedCategoryId: undefined,
                linkedActivityId: undefined,
                defaultScopeIds: undefined,
                isProgress: false,
                progressTrackingMode: 'none',
                totalAmount: undefined,
                unitAmount: undefined,
                completedUnits: 0,
                heatmapMin: undefined,
                heatmapMax: undefined,
                coverImage: undefined,
                recurrenceRule: undefined,
                parentTodoId: undefined,
                childOrder: undefined
              }
            : {}
        ),
        ...(nextKind !== 'quick' && (patch.linkedCategoryId !== undefined || patch.linkedActivityId !== undefined) ? { linkedCategoryId: nextLinkedCategoryId } : {}),
        ...(nextKind !== 'quick' && patch.linkedActivityId !== undefined ? { linkedActivityId: nextLinkedActivityId } : {}),
        ...(nextKind !== 'quick' && patch.defaultScopeIds !== undefined ? { defaultScopeIds: nextDefaultScopeIds } : {}),
        ...(patch.scheduledDate !== undefined ? { scheduledDate: patch.scheduledDate || undefined } : {}),
        ...(patch.deadlineDate !== undefined ? { deadlineDate: patch.deadlineDate || undefined } : {}),
        ...(nextKind !== 'quick' && !currentTodo.parentTodoId && patch.recurrenceRule !== undefined ? { recurrenceRule: patch.recurrenceRule || undefined } : {}),
        ...(nextKind !== 'quick' && !currentTodo.parentTodoId && shouldClearRecurrence ? { recurrenceRule: undefined } : {}),
        ...(typeof patch.pin === 'boolean' ? { pin: patch.pin } : {}),
        ...(typeof patch.isCompleted === 'boolean'
          ? {
              isCompleted: patch.isCompleted,
              completedAt: patch.isCompleted
                ? (currentTodo.isCompleted ? currentTodo.completedAt : new Date().toISOString())
                : undefined
            }
          : {})
      };

      try {
        if (patch.executionTags !== undefined) nextTodo.executionTags = resolveAITodoExecutionTags(patch.executionTags, nextTodos);
        nextTodo.reminders = applyAITodoReminderPatch(nextTodo, patch.reminders);
      } catch (error) {
        actions.push({ actionId: buildActionId(), kind: 'update_todo', status: 'failed',
          errorMessage: error instanceof Error ? error.message : '待办提醒设置失败',
          snapshot: { todoId: currentTodo.id, previousTodo: currentTodo } });
        return;
      }

      nextTodos = applyTodoSave(nextTodos, nextTodo);
      actions.push({
        actionId: buildActionId(),
        kind: 'update_todo',
        status: 'applied',
        snapshot: {
          todoId: nextTodo.id,
          previousTodo: currentTodo,
          nextTodo
        }
      });
    });

    return {
      actions,
      nextLogs: context.logs,
      nextTodos
    };
  },

  applyCreateSubtaskToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AICreateSubtaskToolCall[],
    sourceText: string
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextTodos = [...context.todos];

    stripSubtaskDatesIfNotRequested(toolCalls, sourceText).forEach((toolCall) => {
      const { args } = toolCall;
      const parentTodo = nextTodos.find((todo) => todo.id === args.parentTodoId);

      if (!parentTodo || parentTodo.parentTodoId || parentTodo.recurrenceRule || !args.title.trim()) {
        actions.push({
          actionId: buildActionId(),
          kind: 'create_subtask',
          status: 'failed',
          errorMessage: '没有找到可挂载的主任务，或主任务不允许再添加子任务，这次我先没有自动创建。',
          snapshot: {
            title: args.title || '未命名子任务',
            categoryId: parentTodo?.categoryId || '',
            categoryName: context.todoCategories.find((category) => category.id === parentTodo?.categoryId)?.name || '未知分类',
            defaultScopeIds: parentTodo?.defaultScopeIds || [],
            defaultScopeNames: getScopeNames(context, parentTodo?.defaultScopeIds || []),
            parentTodoId: args.parentTodoId,
            parentTodoTitle: parentTodo?.title
          }
        });
        return;
      }

      const resolvedCategory = context.todoCategories.find((category) => category.id === parentTodo.categoryId);
      try {
        if (args.executionTags !== undefined) resolveAITodoExecutionTags(args.executionTags, nextTodos);
        applyAITodoReminderPatch({ ...parentTodo, scheduledDate: args.scheduledDate,
          deadlineDate: args.deadlineDate, reminders: undefined }, args.reminders);
      } catch (error) {
        actions.push({ actionId: buildActionId(), kind: 'create_subtask', status: 'failed',
          errorMessage: error instanceof Error ? error.message : '待办提醒设置失败',
          snapshot: { title: args.title, categoryId: parentTodo.categoryId,
            categoryName: resolvedCategory?.name || '', defaultScopeIds: [], defaultScopeNames: [] } });
        return;
      }
      const subtaskResult = createSubtaskTodo(nextTodos, parentTodo, args);
      nextTodos = subtaskResult.nextTodos;
      const liveSubtask = nextTodos.find((todo) => todo.id === subtaskResult.newTodo.id) || subtaskResult.newTodo;
      actions.push({
        actionId: buildActionId(),
        kind: 'create_subtask',
        status: 'applied',
        snapshot: {
          todoId: liveSubtask.id,
          title: liveSubtask.title,
          ...(liveSubtask.executionTags !== undefined ? { executionTags: liveSubtask.executionTags } : {}),
          categoryId: liveSubtask.categoryId,
          categoryName: resolvedCategory?.name || '',
          defaultScopeIds: liveSubtask.defaultScopeIds || [],
          defaultScopeNames: getScopeNames(context, liveSubtask.defaultScopeIds || []),
          ...(liveSubtask.note ? { note: liveSubtask.note } : {}),
          ...(liveSubtask.scheduledDate ? { scheduledDate: liveSubtask.scheduledDate } : {}),
          ...(liveSubtask.deadlineDate ? { deadlineDate: liveSubtask.deadlineDate } : {}),
          ...(liveSubtask.reminders ? { reminders: liveSubtask.reminders } : {}),
          parentTodoId: parentTodo.id,
          parentTodoTitle: parentTodo.title
        }
      });
    });

    return {
      actions,
      nextLogs: context.logs,
      nextTodos
    };
  },

  applyEditLogToolCalls(
    context: AssistantActionExecutionContext,
    toolCalls: AIEditLogToolCall[]
  ): AssistantActionExecutionResult {
    const actions: AppliedChatAction[] = [];
    let nextLogs = [...context.logs];
    let nextTodos = [...context.todos];

    toolCalls.forEach((toolCall) => {
      const { args } = toolCall;
      const currentLog = nextLogs.find((log) => log.id === args.logId);
      if (!currentLog) {
        actions.push({
          actionId: buildActionId(),
          kind: 'edit_log',
          status: 'failed',
          errorMessage: '没有找到要修改的记录，我先没有自动应用。',
          snapshot: {
            logId: args.logId
          }
        });
        return;
      }

      const targetDateKey = args.patch.date || formatDateKey(new Date(currentLog.startTime));
      const startTime = args.patch.startTime
        ? parseTimeOnDateKey(targetDateKey, args.patch.startTime)
        : parseTimeOnDateKey(targetDateKey, formatTimeKey(currentLog.startTime));
      const endTime = args.patch.endTime
        ? parseTimeOnDateKey(targetDateKey, args.patch.endTime)
        : parseTimeOnDateKey(targetDateKey, formatTimeKey(currentLog.endTime));

      if (currentLog.isPlanned) {
        if (startTime === null || endTime === null || !Number.isFinite(startTime) || !Number.isFinite(endTime)
          || formatDateKey(new Date(startTime)) !== targetDateKey || endTime <= startTime) {
          actions.push({
            actionId: buildActionId(), kind: 'edit_log', status: 'failed',
            errorMessage: '计划时间无效，请提供同一天内结束晚于开始的时间段。',
            snapshot: { logId: currentLog.id, previousLog: currentLog }
          });
          return;
        }
        const nextLog: Log = {
          ...currentLog,
          startTime,
          endTime,
          duration: (endTime - startTime) / 1000,
          ...(args.patch.note !== undefined ? { note: linkAINoteNodes(args.patch.note || '', context.nodes || []) } : {})
        };
        const result = applyLogSave(nextLogs, nextTodos, nextLog);
        nextLogs = result.logs;
        nextTodos = result.todos;
        actions.push({
          actionId: buildActionId(), kind: 'edit_log', status: 'applied',
          snapshot: { logId: currentLog.id, previousLog: currentLog, nextLog }
        });
        return;
      }

      const resolvedActivity = args.patch.activityId
        ? getActivityById(context, args.patch.activityId)
        : undefined;
      const resolvedActivityCategory = args.patch.activityId
        ? getActivityCategory(context, args.patch.activityId)
        : undefined;
      const resolvedCategory = args.patch.categoryId
        ? context.categories.find((category) => category.id === args.patch.categoryId)
        : undefined;

      const nextCategory = resolvedActivityCategory
        || resolvedCategory
        || context.categories.find((category) => category.id === currentLog.categoryId);
      const nextActivity = resolvedActivity
        || nextCategory?.activities.find((activity) => activity.id === currentLog.activityId)
        || getActivityById(context, currentLog.activityId);

      if (!startTime || !endTime || endTime <= startTime || !nextCategory || !nextActivity) {
        actions.push({
          actionId: buildActionId(),
          kind: 'edit_log',
          status: 'failed',
          errorMessage: '这条记录修改后的时间或活动信息不完整，我先没有自动应用。',
          snapshot: {
            logId: currentLog.id,
            previousLog: currentLog
          }
        });
        return;
      }

      const nextLinkedTodoId = args.patch.linkedTodoId === undefined
        ? currentLog.linkedTodoId
        : args.patch.linkedTodoId || undefined;
      if (nextLinkedTodoId && !nextTodos.some((todo) => todo.id === nextLinkedTodoId)) {
        actions.push({
          actionId: buildActionId(),
          kind: 'edit_log',
          status: 'failed',
          errorMessage: '要关联的待办没有匹配成功，这次我先没有自动修改记录。',
          snapshot: {
            logId: currentLog.id,
            previousLog: currentLog
          }
        });
        return;
      }

      const nextScopeIds = args.patch.scopeIds === undefined
        ? currentLog.scopeIds
        : args.patch.scopeIds === null
          ? undefined
          : dedupeStringArray(args.patch.scopeIds).filter((scopeId) => context.scopes.some((scope) => scope.id === scopeId));

      const nextLog: Log = {
        ...currentLog,
        categoryId: nextCategory.id,
        activityId: nextActivity.id,
        title: nextActivity.name,
        startTime,
        endTime,
        duration: Math.max(0, (endTime - startTime) / 1000),
        ...(args.patch.note !== undefined ? { note: linkAINoteNodes(args.patch.note || '', context.nodes || []) } : {}),
        ...(args.patch.linkedTodoId !== undefined ? { linkedTodoId: nextLinkedTodoId } : {}),
        ...(args.patch.scopeIds !== undefined ? { scopeIds: nextScopeIds } : {})
      };

      const saveResult = applyLogSave(nextLogs, nextTodos, nextLog);
      nextLogs = saveResult.logs;
      nextTodos = saveResult.todos;
      actions.push({
        actionId: buildActionId(),
        kind: 'edit_log',
        status: 'applied',
        snapshot: {
          logId: nextLog.id,
          previousLog: currentLog,
          nextLog
        }
      });
    });

    return {
      actions,
      nextLogs,
      nextTodos
    };
  }
};

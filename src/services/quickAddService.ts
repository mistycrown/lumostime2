/**
 * @file quickAddService.ts
 * @updated 2026-11-18: Preserves explicitly requested task execution labels in AI quick-add.
 * @updated 2026-10-26: Adds application reminder fields and live permissions to quick-add todo requests.
 * @updated 2026-10-09: Accepts dictionary node references while keeping note fragments verbatim.
 * @input AI configuration, user quick-add descriptions, and runtime dictionaries
 * @output Structured one-turn quick-add tool calls for todos, backfills, and notes
 * @pos Service (AI Quick Add)
 * @updated 2026-10-06: Extracts optional ID-based attributes for quick-add backfills.
 * @description Keeps all quick-add prompts, contracts, and normalization isolated from the general AI service.
 * @updated 2026-09-23: Supplies local date context and normalizes relative dates for quick-add todos.
 */

import type { AssistantTurnDictionaryContext } from '../types/assistant';
import type { ActivityAttributeValue } from '../types';
import { normalizeAILogAttributeValues } from '../utils/aiLogAttributeUtils';
import { normalizeAITodoReminderPatch } from '../utils/aiTodoReminderUtils';
import { normalizeAITodoExecutionTags } from '../utils/aiTodoExecutionTagUtils';
import { buildAssistantTodoReminderPermissionPrompt, getAssistantTodoReminderStatus } from './assistantTodoReminderService';
import { aiService, type AIRequestOptions, type AITodoToolCall, type AIDebugExchange } from './aiService';

export interface AIBackfillCreateLogArgs {
  date: string;
  startTime: string;
  endTime: string;
  description: string;
  categoryId: string;
  activityId: string;
  scopeIds?: string[];
  linkedTodoId?: string;
  progressIncrement?: number;
  attributeValues?: ActivityAttributeValue[];
}

export interface AIBackfillToolCall {
  toolName: 'create_log';
  args: AIBackfillCreateLogArgs;
}

export interface AIQuickAddTodoResult {
  toolCall?: AITodoToolCall;
  debug: AIDebugExchange;
}

export interface AIQuickAddTodoTimeContext {
  currentDateTime?: string;
  currentDateKey?: string;
}

export interface AIQuickAddBackfillCreateLogArgs {
  date?: string;
  startTime?: string;
  endTime?: string;
  description: string;
  categoryId?: string;
  activityId?: string;
  scopeIds?: string[];
  categoryName?: string;
  activityName?: string;
  attributeValues?: ActivityAttributeValue[];
}

export interface AIQuickAddBackfillToolCall {
  toolName: 'create_log';
  args: AIQuickAddBackfillCreateLogArgs;
}

export interface AIQuickAddBackfillResult {
  toolCall?: AIQuickAddBackfillToolCall;
  debug: AIDebugExchange;
}

export interface AIQuickAddBackfillTimeContext {
  currentDateTime?: string;
  todayTimelineSummary?: string;
}

export interface AIQuickAddNoteItem {
  logId?: string;
  text: string;
  nodeIds?: string[];
}

export interface AIQuickAddNoteToolCall {
  toolName: 'append_log_notes';
  args: {
    items: AIQuickAddNoteItem[];
  };
}

export interface AIQuickAddNoteResult {
  toolCall?: AIQuickAddNoteToolCall;
  debug: AIDebugExchange;
}

export interface AIQuickAddNoteTimeContext {
  currentDateTime?: string;
}

const normalizeText = (value: unknown): string | undefined => (
  typeof value === 'string' && value.trim() ? value.trim() : undefined
);

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const addDaysToDateKey = (dateKey: string, dayOffset: number): string => {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + dayOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getRelativeDateOffset = (value: string): number | undefined => {
  if (value.includes('大后天')) return 3;
  if (value.includes('后天')) return 2;
  if (value.includes('明天')) return 1;
  if (value.includes('今天')) return 0;
  return undefined;
};

const getRelativeWeekdayDate = (value: string, currentDateKey: string): string | undefined => {
  const match = value.match(/(下周|下星期|本周|本星期)([一二三四五六日天])/);
  if (!match) {
    return undefined;
  }

  const weekday = '一二三四五六日'.indexOf(match[2] === '天' ? '日' : match[2]);
  if (weekday < 0) {
    return undefined;
  }

  const currentDate = new Date(`${currentDateKey}T00:00:00`);
  const currentWeekday = (currentDate.getDay() + 6) % 7;
  const offset = match[1].startsWith('下')
    ? 7 - currentWeekday + weekday
    : (weekday - currentWeekday + 7) % 7;
  return addDaysToDateKey(currentDateKey, offset);
};

const resolveQuickAddDate = (
  value: unknown,
  description: string,
  currentDateKey?: string
): string | undefined => {
  const candidate = normalizeText(value);
  if (candidate && DATE_KEY_PATTERN.test(candidate)) {
    return candidate;
  }

  if (!currentDateKey || !DATE_KEY_PATTERN.test(currentDateKey)) {
    return undefined;
  }

  const relativeText = candidate || description;
  const offset = getRelativeDateOffset(relativeText);
  if (offset !== undefined) {
    return addDaysToDateKey(currentDateKey, offset);
  }

  return getRelativeWeekdayDate(relativeText, currentDateKey);
};

const normalizeQuickAddTodoToolCall = (
  item: any,
  description: string,
  currentDateKey?: string
) => {
  if (item?.toolName !== 'create_todo') {
    return item;
  }

  const args = item.args || {};
  const scheduledDate = resolveQuickAddDate(args.scheduledDate, description, currentDateKey);
  const deadlineDate = resolveQuickAddDate(args.deadlineDate, '', currentDateKey);
  return {
    ...item,
    args: {
      ...args,
      kind: 'project',
      ...(args.reminders !== undefined ? { reminders: normalizeAITodoReminderPatch(args.reminders) } : {}),
      ...(args.executionTags !== undefined ? { executionTags: normalizeAITodoExecutionTags(args.executionTags) } : {}),
      ...(scheduledDate ? { scheduledDate } : {}),
      ...(deadlineDate ? { deadlineDate } : {})
    }
  };
};

export const quickAddService = {
  requestQuickAddTodoWithDebug: async (
    description: string,
    options: AIRequestOptions = {},
    dictionaryContext: AssistantTurnDictionaryContext = {},
    timeContext: AIQuickAddTodoTimeContext = {}
  ): Promise<AIQuickAddTodoResult> => {
    const normalizedDescription = description.trim();
    const currentDateTime = timeContext.currentDateTime?.trim() || 'not provided';
    const currentDateKey = timeContext.currentDateKey?.trim() || 'not provided';
    const systemPrompt = [
      'You are the structured tool caller for quick-add todos.',
      'Create exactly one todo from the user description. Do not chat, explain, summarize, or call another tool.',
      'Return JSON: {"toolCalls":[{"toolName":"create_todo","args":{"title":"todo title","kind":"project","categoryId":"todo category id","linkedCategoryId":"activity category id","linkedActivityId":"activity id","defaultScopeIds":["scope id"],"note":"optional note","scheduledDate":"YYYY-MM-DD","deadlineDate":"YYYY-MM-DD"}}]}.',
      `Current local datetime: ${currentDateTime}`,
      `Current local date key: ${currentDateKey}`,
      'Convert relative dates such as 今天、明天、后天、下周一 into an absolute YYYY-MM-DD value using the supplied current local date key. Never put relative words in scheduledDate or deadlineDate.',
      'Keep the key information from the user description. Select ids only from the supplied dictionary.',
      'For explicitly requested task execution labels (energy, scene or time), include args.executionTags as an array of complete tag objects selected from dictionary.todoExecutionTags, preserving id, name, group, source and optional categoryId. These are separate from linkedActivityId and defaultScopeIds. Select at most one energy tag. Do not invent tags or change the tag library. Omit executionTags unless requested.',
      'Do not use the reserved quick category; use a normal todo category and linked activity when possible.',
      'If the description contains an explicit note/date/deadline, preserve it in note/scheduledDate/deadlineDate without inventing information.',
      'For a requested todo reminder, include args.reminders: {"scheduledDate":{"daysBefore":0,"time":"09:00","calendarSync":true}} (or deadlineDate). daysBefore is source date minus reminder date in calendar days; time is local HH:mm. calendarSync is true only when the user explicitly asks to sync system calendar. Omit reminders unless requested. Never create top-level AI reminders for this todo.',
      'A reminder requires its source date. If the user gives only a reminder datetime for this new todo, use that date as scheduledDate. Do not invent a reminder time.',
      buildAssistantTodoReminderPermissionPrompt(await getAssistantTodoReminderStatus()),
      JSON.stringify(dictionaryContext)
    ].join('\n');

    const { result, debug } = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt: normalizedDescription,
      normalizeResult: (rawValue: any) => {
        const rawToolCalls = Array.isArray(rawValue?.toolCalls)
          ? rawValue.toolCalls.map((item: any) => normalizeQuickAddTodoToolCall(
            item,
            normalizedDescription,
            timeContext.currentDateKey
          ))
          : [];
        const toolCall = rawToolCalls.find((item: any) => item?.toolName === 'create_todo') as AITodoToolCall | undefined;
        return { toolCall };
      }
    }, options);

    return { toolCall: result.toolCall, debug };
  },

  requestQuickAddBackfillWithDebug: async (
    description: string,
    options: AIRequestOptions = {},
    dictionaryContext: AssistantTurnDictionaryContext = {},
    timeContext: AIQuickAddBackfillTimeContext = {}
  ): Promise<AIQuickAddBackfillResult> => {
    const currentDateTime = timeContext.currentDateTime?.trim();
    const todayTimelineSummary = timeContext.todayTimelineSummary?.trim();
    const systemPrompt = [
      'You are the structured tool caller for quick-add backfills.',
      'Create exactly one already-happened timeline log from the user description. Do not chat, explain, summarize, or call another tool.',
      'Return JSON: {"toolCalls":[{"toolName":"create_log","args":{"date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","description":"original backfill content","categoryId":"activity category id","activityId":"activity id","scopeIds":["scope id"],"attributeValues":[]}}]}.',
      `Current local time: ${currentDateTime || 'not provided'}`,
      `Target-day timeline summary: ${todayTimelineSummary || 'none'}`,
      'Preserve all key information from the user description. Select ids only from the supplied dictionary; leave ids empty when no reliable match exists.',
      'attributeValues is optional. Fill only existing, active attributes belonging to the selected activity, using facts explicitly provided by the user. Never invent attributes, options, measurements, or subjective ratings; omit unknown values.',
      'Use {"attributeId":"id","value":"text"} for text, {"attributeId":"id","value":5} for numbers in the configured unit, {"attributeId":"id","optionId":"option id"} for single choice, and {"attributeId":"id","optionIds":["option id"]} for multi choice. Match clear synonyms to supplied options only. Include conditional attributes only when the parent single-choice value satisfies displayCondition; include that parent value too. Preserve the facts in description as well.',
      'For cross-midnight events, numeric measurements describe the whole event. The app keeps those measurements on the first segment only to avoid double-counting.',
      JSON.stringify(dictionaryContext)
    ].join('\n');

    const { result, debug } = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt: description.trim(),
      normalizeResult: (rawValue: any) => {
        const rawToolCall = Array.isArray(rawValue?.toolCalls)
          ? rawValue.toolCalls.find((item: any) => item?.toolName === 'create_log')
          : undefined;
        if (!rawToolCall?.args || typeof rawToolCall.args !== 'object') {
          return { toolCall: undefined };
        }
        const args = rawToolCall.args as Record<string, unknown>;
        const normalizedDescription = normalizeText(args.description) || description.trim();
        if (!normalizedDescription) {
          return { toolCall: undefined };
        }
        return {
          toolCall: {
            toolName: 'create_log' as const,
            args: {
              ...(normalizeText(args.date) ? { date: normalizeText(args.date) } : {}),
              ...(normalizeText(args.startTime) ? { startTime: normalizeText(args.startTime) } : {}),
              ...(normalizeText(args.endTime) ? { endTime: normalizeText(args.endTime) } : {}),
              description: normalizedDescription,
              ...(normalizeText(args.categoryId) ? { categoryId: normalizeText(args.categoryId) } : {}),
              ...(normalizeText(args.activityId) ? { activityId: normalizeText(args.activityId) } : {}),
              ...(Array.isArray(args.scopeIds) ? { scopeIds: args.scopeIds.map((scopeId) => String(scopeId).trim()).filter(Boolean) } : {}),
              ...(normalizeText(args.categoryName) ? { categoryName: normalizeText(args.categoryName) } : {}),
              ...(normalizeText(args.activityName) ? { activityName: normalizeText(args.activityName) } : {}),
              ...(Array.isArray(args.attributeValues) ? { attributeValues: normalizeAILogAttributeValues(args.attributeValues) } : {})
            }
          }
        };
      }
    }, options);

    return { toolCall: result.toolCall, debug };
  },

  requestQuickAddNoteWithDebug: async (
    description: string,
    options: AIRequestOptions = {},
    dictionaryContext: AssistantTurnDictionaryContext = {},
    timeContext: AIQuickAddNoteTimeContext = {}
  ): Promise<AIQuickAddNoteResult> => {
    const currentDateTime = timeContext.currentDateTime?.trim() || 'not provided';
    const systemPrompt = [
      'You are the structured tool caller for quick-add notes.',
      'Split the user text into contiguous fragments without rewriting, summarizing, translating, correcting, or adding any words.',
      'Assign every fragment to one existing timeline log from the provided logs dictionary by log id.',
      'Use the current local time, date, time ranges, activity names, and existing notes to choose the best log.',
      'If a fragment cannot be matched confidently, assign it to the log nearest to the current local time. Never create a log and never edit or delete an existing note.',
      'Return JSON only: {"toolCalls":[{"toolName":"append_log_notes","args":{"items":[{"logId":"existing log id","text":"exact contiguous user fragment"}]}}]}.',
      'The text values must be exact contiguous substrings of the user input. Keep the original order. Do not return empty fragments.',
      'When a fragment mentions an existing node by its name or alias, include its exact dictionary id in optional nodeIds. Keep text verbatim; the app will add [[name]] or [[alias丨name]] links. Never invent nodes or ids.',
      `Current local time: ${currentDateTime}`,
      JSON.stringify(dictionaryContext)
    ].join('\n');

    const { result, debug } = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt: description,
      normalizeResult: (rawValue: any) => {
        const rawToolCall = Array.isArray(rawValue?.toolCalls)
          ? rawValue.toolCalls.find((item: any) => item?.toolName === 'append_log_notes')
          : undefined;
        const rawItems = rawToolCall?.args?.items;
        if (!Array.isArray(rawItems)) {
          return { toolCall: undefined };
        }
        const items = rawItems.flatMap((item: any) => {
          const text = typeof item?.text === 'string' ? item.text : '';
          if (!text.trim()) return [];
          const logId = normalizeText(item?.logId);
          const rawNodeIds: unknown[] = Array.isArray(item.nodeIds) ? item.nodeIds : [];
          const nodeIds = [...new Set(rawNodeIds.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())).map((id) => id.trim()))];
          return [{ ...(logId ? { logId } : {}), text, ...(nodeIds?.length ? { nodeIds } : {}) }];
        });
        return items.length > 0
          ? { toolCall: { toolName: 'append_log_notes' as const, args: { items } } }
          : { toolCall: undefined };
      }
    }, options);

    return { toolCall: result.toolCall, debug };
  }
};

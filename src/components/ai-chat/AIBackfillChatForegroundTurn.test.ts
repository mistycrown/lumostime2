/**
 * @file AIBackfillChatForegroundTurn.test.ts
 * @updated 2026-11-04: Keeps successful replies and actions when memory/reminder persistence fails.
 * @input Foreground local-query normalization helpers plus dictionary-like category/scope fixtures
 * @output Regression coverage for log-query routing and filter-expression name normalization
 * @pos Test (AI Foreground Turn)
 * @description Verifies that foreground local log queries normalize filter-expression tokens to display names instead of raw ids before execution.
 * @updated 2026-07-06: Added coverage that converts `#writing %paper` into name-based filter tokens for log retrieval.
 * @updated 2026-09-23: Keeps assertions aligned with the local-query request contract.
 * @updated 2026-09-23: Covers native user-turn notification for new foreground messages.
 */

import { describe, expect, it, vi } from 'vitest';
import { runOrdinaryForegroundTurn } from './AIBackfillChatForegroundTurn';
import {
  normalizeLocalQueryRequestForExecution,
  prepareForegroundTurn
} from './AIBackfillChatForegroundTurn';

describe('foreground memory persistence failure', () => {
  it.each(['memory', 'reminders'] as const)('keeps the generated reply and successful actions when %s cannot be saved', async (failedStore) => {
    const controller = new AbortController();
    const replacePendingWithResult = vi.fn();
    const getRetryableAIErrorMessage = vi.fn();
    const notifyAssistantTaskStateChanged = vi.fn();
    const appliedActions = [{ status: 'applied', toolName: 'create_log' }];
    const notice = failedStore === 'memory' ? '记忆未保存' : '提醒未保存';
    const error = new Error(`本地存储空间不足，${notice}。`);
    error.name = failedStore === 'memory' ? 'AssistantMemoryStorageError' : 'AssistantReminderStorageError';
    const options = {
      activePersona: {}, activeRequestRef: { current: { controller, pendingMessageId: 'pending' } },
      controller, pendingMessageId: 'pending', sessionId: 'session', userMessageId: 'user', now: Date.now(),
      assistantMemoryEnabled: true, debugMode: false, trimmedText: 'record activity', historyBeforeCurrent: [],
      buildPromptLayers: async () => ({ basePrompt: '', foregroundModePrompt: '' }),
      narrowConversationContext: vi.fn(), buildStateContext: vi.fn(), buildDictionaryContext: vi.fn(),
      buildDreamContext: vi.fn(), buildForegroundAssistantMemory: vi.fn(), buildForegroundAssistantReminderSummary: vi.fn(),
      handleRunUnifiedTurn: vi.fn().mockResolvedValue({ output: {
        assistantReply: '记录已添加', memoryAction: 'update_memory', memoryPatch: {},
        toolCalls: [{ toolName: 'create_log', args: {} }]
      } }),
      applyUnifiedToolCalls: vi.fn(() => appliedActions),
      applyUnifiedReminders: () => {
        if (failedStore === 'reminders') throw error;
        return { before: [], updates: [] };
      },
      applyAssistantMemoryPatch: () => { if (failedStore === 'memory') throw error; return null; },
      resolveAssistantReplyContent: (output: { assistantReply: string }) => output.assistantReply,
      resolveForegroundAssistantReply: (value: string) => value, resolveAssistantDisplayParts: vi.fn(),
      replacePendingWithResult, getRetryableAIErrorMessage, notifyAssistantTaskStateChanged, setIsLoading: vi.fn(),
      isAbortError: () => false, getErrorDebugSections: vi.fn(),
      categories: [], logs: [], todos: [], todoCategories: [], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    };
    await runOrdinaryForegroundTurn(options as unknown as Parameters<typeof runOrdinaryForegroundTurn>[0]);
    expect(replacePendingWithResult).toHaveBeenLastCalledWith('session', 'pending',
      expect.stringContaining('记录已添加'), expect.objectContaining({ appliedActions }));
    expect(replacePendingWithResult.mock.calls.at(-1)![2]).toContain(notice);
    expect(getRetryableAIErrorMessage).not.toHaveBeenCalled();
    expect(notifyAssistantTaskStateChanged).toHaveBeenCalledOnce();
  });
});

describe('foreground local-query normalization contract', () => {
  it('converts id-like filter-expression tokens into display names before executing log queries', () => {
    const normalized = normalizeLocalQueryRequestForExecution(
      '帮我找一下最近写论文的记录',
      {
        mode: 'filter_expression',
        targets: ['logs'],
        query: '#writing %paper'
      },
      [{
        id: 'study',
        name: '学习',
        icon: '📚',
        color: '#000000',
        activities: [{
          id: 'writing',
          name: '写作',
          icon: '✍️',
          color: '#000000'
        }]
      }] as any,
      [{
        id: 'paper',
        name: '论文',
        icon: '📝',
        color: '#000000'
      }] as any,
      [{
        id: 'todo-paper-3',
        title: '完成毕业论文第三章',
        categoryId: 'project',
        isCompleted: false
      }] as any,
      [{
        id: 'project',
        name: '项目',
        icon: '🧩'
      }] as any
    );

    expect(normalized.mode).toBe('filter_expression');
    expect(normalized.targets).toEqual(['logs']);
    expect(normalized.query).toBe('#写作 %论文');
  });



  it('treats a larger limit on the same query as a valid progressive follow-up', () => {
    const first = normalizeLocalQueryRequestForExecution(
      '?????????????',
      {
        mode: 'filter_expression',
        targets: ['logs'],
        query: '#writing %paper',
        limit: 20
      },
      [{
        id: 'study',
        name: '??',
        icon: '??',
        color: '#000000',
        activities: [{
          id: 'writing',
          name: '??',
          icon: '??',
          color: '#000000'
        }]
      }] as any,
      [{
        id: 'paper',
        name: '??',
        icon: '??',
        color: '#000000'
      }] as any,
      [],
      []
    );

    const second = normalizeLocalQueryRequestForExecution(
      '?????????????',
      {
        mode: 'filter_expression',
        targets: ['logs'],
        query: '#writing %paper',
        limit: 50
      },
      [{
        id: 'study',
        name: '??',
        icon: '??',
        color: '#000000',
        activities: [{
          id: 'writing',
          name: '??',
          icon: '??',
          color: '#000000'
        }]
      }] as any,
      [{
        id: 'paper',
        name: '??',
        icon: '??',
        color: '#000000'
      }] as any,
      [],
      []
    );

    expect(first.query).toBe('#?? %??');
    expect(second.query).toBe('#?? %??');
    expect(first.limit).toBe(20);
    expect(second.limit).toBe(50);
  });

  it('routes todo-like lookups to keyword search instead of log filter expressions', () => {
    const normalized = normalizeLocalQueryRequestForExecution(
      '帮我找一下论文相关待办',
      {
        mode: 'filter_expression',
        targets: ['all'],
        query: '#writing'
      },
      [],
      [],
      [],
      []
    );

    expect(normalized.mode).toBe('keyword_search');
    expect(normalized.targets).toEqual(['todos', 'reviews', 'categories', 'activities', 'scopes']);
    expect(normalized.query).toBe('#writing');
  });
});

describe('foreground retry preparation', () => {
  it('replaces a reply without tool actions in place', () => {
    let session: any = {
      id: 'session-1',
      title: 'Test',
      personaId: 'persona-1',
      createdAt: 1,
      updatedAt: 1,
      messages: [
        { id: 'user-1', role: 'user', content: 'Question', createdAt: 1 },
        { id: 'assistant-1', role: 'assistant', content: 'Old reply', createdAt: 2, retryInput: 'Question' }
      ]
    };

    const result = prepareForegroundTurn({
      activeSession: session,
      buildRetryConversationHistory: () => [],
      conversationHistoryCache: new Map(),
      createSessionTitleFromUserMessage: (value) => value,
      isMonthlyReviewTemplateSession: false,
      isWeeklyReviewTemplateSession: false,
      mutateSession: (_sessionId, updater) => {
        session = updater(session);
      },
      notifyUserTurn: async () => undefined,
      onNotifyUserTurnError: () => undefined,
      replaceMessageId: 'assistant-1',
      retrySourceUserMessageId: 'user-1',
      setInputText: () => undefined,
      trimmedText: 'Question'
    });

    expect(result.canRetryInPlace).toBe(true);
    expect(result.pendingMessageId).toBe('assistant-1');
    expect(session.messages).toHaveLength(2);
    expect(session.messages[1]).toMatchObject({
      id: 'assistant-1',
      role: 'assistant',
      tone: 'pending'
    });
  });

  it('notifies the native assistant for a new foreground user turn', () => {
    const session: any = {
      id: 'session-2',
      title: 'Test',
      personaId: 'persona-1',
      createdAt: 1,
      updatedAt: 1,
      messages: []
    };
    let notification: { text: string; at: string } | null = null;

    prepareForegroundTurn({
      activeSession: session,
      buildRetryConversationHistory: () => [],
      conversationHistoryCache: new Map(),
      createSessionTitleFromUserMessage: (value) => value,
      isMonthlyReviewTemplateSession: false,
      isWeeklyReviewTemplateSession: false,
      mutateSession: () => undefined,
      notifyUserTurn: async (text, at) => {
        notification = { text, at };
      },
      onNotifyUserTurnError: () => undefined,
      setInputText: () => undefined,
      trimmedText: 'Hello assistant'
    });

    expect(notification).toMatchObject({ text: 'Hello assistant' });
    expect(notification?.at).toEqual(expect.any(String));
  });
});

/**
 * @file AIBackfillChatReviewWriteback.test.ts
 * @updated 2026-11-22: Verifies failed daily newspapers retain their retry target.
 * @updated 2026-11-22: Verifies daily newspaper writebacks use only their summarized conversation context.
 * @input Review writeback errors and debug-mode callbacks
 * @output Regression coverage for debug data on failed writeback messages
 * @pos Test (AI Review Writeback)
 * @description Verifies failed newspaper requests keep their request diagnostics on the assistant message.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AIDebugExchange } from '../../services/aiService';
import type { AssistantMemory, AssistantTurnStateContext } from '../../types/assistant';

const mocks = vi.hoisted(() => ({
  requestStructuredJsonWithDebug: vi.fn(),
  buildWritebackPrompts: vi.fn()
}));

vi.mock('../../services/aiService', () => ({
  aiService: {
    requestStructuredJsonWithDebug: mocks.requestStructuredJsonWithDebug
  }
}));

vi.mock('../../services/dailyNewspaperService', () => ({
  dailyNewspaperService: {
    buildWritebackPrompts: mocks.buildWritebackPrompts
  }
}));

import { runDailyNewspaperWriteback } from './AIBackfillChatReviewWriteback';

describe('runDailyNewspaperWriteback', () => {
  beforeEach(() => {
    mocks.requestStructuredJsonWithDebug.mockReset();
    mocks.buildWritebackPrompts.mockReset();
    mocks.buildWritebackPrompts.mockResolvedValue({ systemPrompt: 'system', userPrompt: 'user' });
  });

  it('attaches request diagnostics to failed messages while debug mode is enabled', async () => {
    const debugExchange = {
      provider: 'openai',
      requestedAt: '2026-11-22T00:00:00.000Z',
      completedAt: '2026-11-22T00:00:01.000Z',
      request: { url: 'https://example.test', method: 'POST', headers: {}, body: { messages: [] } },
      response: { status: 200, ok: true, body: {} }
    } satisfies AIDebugExchange;
    const error = Object.assign(new Error('AI 没有返回 write_daily_newspaper 工具调用。'), { debug: debugExchange });
    mocks.requestStructuredJsonWithDebug.mockRejectedValue(error);
    const debugSections = [{ label: '日报小报写入', exchange: debugExchange }];
    const getErrorDebugSections = vi.fn(() => debugSections);
    const replacePendingWithResult = vi.fn();

    await runDailyNewspaperWriteback({
      activeRequestRef: { current: null },
      assistantMemoryEnabled: false,
      addToast: vi.fn(),
      applyUnifiedToolCalls: vi.fn(),
      buildConversationHistory: () => [],
      buildDreamContext: () => undefined,
      buildForegroundAssistantMemory: () => ({
        version: 1,
        updatedAt: '2026-11-22T00:00:00.000Z',
        profileMemory: [],
        preferenceMemory: [],
        activeReminders: [],
        recentDecisions: []
      } satisfies AssistantMemory),
      buildForegroundAssistantReminderSummary: () => undefined,
      buildPersonaPrompt: () => '',
      buildStateContext: () => ({
        currentDateTime: '2026-11-22T00:00:00.000Z',
        stateContextDate: '2026-11-22'
      } satisfies AssistantTurnStateContext),
      debugMode: true,
      getErrorDebugSections,
      getConversationSummary: () => '',
      getRetryableAIErrorMessage: () => 'AI 没有返回 write_daily_newspaper 工具调用。',
      isAbortError: () => false,
      mutateSession: vi.fn(),
      params: {
        createdReview: false,
        dailyReview: { id: 'review', date: '2026-11-22' } as never,
        dayDataText: '',
        mergeMode: 'overwrite'
      },
      replacePendingWithResult,
      resolveSessionPersona: () => ({ assistantSelfName: '', systemPrompt: '' } as never),
      session: { id: 'session', messages: [] } as never,
      setDailyNewspaperWritebackConfirmation: vi.fn(),
      setDailyReviews: vi.fn(),
      setInputText: vi.fn(),
      setIsHistoryPanelOpen: vi.fn(),
      setIsLoading: vi.fn(),
      setIsPersonaPanelOpen: vi.fn()
    });

    expect(mocks.requestStructuredJsonWithDebug.mock.calls[0][0]).not.toHaveProperty('conversationHistory');
    expect(getErrorDebugSections).toHaveBeenCalledWith(error, '日报小报写入', true);
    expect(replacePendingWithResult).toHaveBeenLastCalledWith(
      'session',
      expect.any(String),
      'AI 没有返回 write_daily_newspaper 工具调用。',
      expect.objectContaining({
        tone: 'error',
        debugSections,
        dailyNewspaperRetry: {
          dailyReviewId: 'review',
          date: '2026-11-22',
          createdReview: false,
          mergeMode: 'overwrite'
        }
      })
    );
  });
});

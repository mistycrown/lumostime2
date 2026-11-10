/**
 * @file AIBackfillChatBackgroundRecovery.test.ts
 * @updated 2026-11-03: Covers native failure recovery and pending-trigger retention during an in-flight native request.
 * @updated 2026-10-11: Verifies toast names use the recovered reply destination rather than a missing or obsolete session.
 * @input Background dispatch callbacks with a deleted conversation target
 * @output Regression coverage for reminder and system-trigger delivery without an existing chat
 * @pos Test (AI Background Workflow)
 * @updated 2026-10-04: Verifies triggers reach the orchestrator and use the recovered notification destination.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', () => ({ useCallback: (callback: unknown) => callback, useRef: (value: unknown) => ({ current: value }) }));

import { useAIBackfillChatBackgroundDispatch } from './useAIBackfillChatBackgroundDispatch';
import { useAIBackfillChatBackgroundTriggers } from './useAIBackfillChatBackgroundTriggers';

const createOptions = () => ({
  assistantAgentConfig: { enabled: true },
  isAssistantBackgroundContextReady: true,
  getBackgroundTargetSession: vi.fn(() => undefined),
  conversationHistoryCache: new Map(),
  processingDueReminderIdsRef: { current: new Set() },
  processingAssistantTriggerIdsRef: { current: new Set() },
  handledAssistantTriggerIdsRef: { current: new Set() },
  assistantOrchestratorService: {
    runSystemTurn: vi.fn().mockResolvedValue({
      surfacedMessage: 'Reminder', targetSessionId: 'recovered-session', persistedMessageId: 'recovered-message'
    })
  },
  assistantReminderQueueService: { recordDispatchAttempt: vi.fn() },
  assistantScheduledTaskService: { consumeTriggeredReminder: vi.fn() },
  AssistantAgent: {
    acknowledgeSystemTrigger: vi.fn().mockResolvedValue(undefined),
    listDiagnostics: vi.fn().mockResolvedValue({ entries: [] })
  },
  normalizeAssistantNativeDiagnostics: (entries: unknown) => entries,
  buildBackgroundTurnRequest: vi.fn((request) => request),
  buildAssistantReminderDueTrigger: vi.fn((reminder) => ({ type: 'reminder_due', metadata: { reminderId: reminder.id } })),
  shouldShowBackgroundSystemNotification: vi.fn(() => true),
  reloadPersistedChatSessions: vi.fn(),
  syncAssistantScheduledTasks: vi.fn(),
  refreshAssistantMemorySnapshot: vi.fn(),
  refreshAssistantNativeDiagnostics: vi.fn(),
  isOpenRef: { current: false },
  onUnreadAssistantMessage: vi.fn(),
  getBackgroundPersonaDisplayName: vi.fn((session) => session === 'recovered-session' ? '半两' : 'AI'),
  addToast: vi.fn()
});

describe('background delivery after conversation deletion', () => {
  const reminderTrigger = {
    id: 'reminder_due:reminder-1', type: 'reminder_due' as const, source: 'system' as const,
    text: 'Reminder', createdAt: '2026-11-03T10:00:00+08:00', metadata: { reminderId: 'reminder-1' }
  };
  const nativeEvent = (type: string, minute: number) => ({
    id: `${type}-${minute}`, triggerId: reminderTrigger.id, type,
    createdAt: `2026-11-03T10:0${minute}:00+08:00`, message: type
  });

  it('recovers a failed native reminder even when an older start record remains', async () => {
    const options = createOptions();
    options.AssistantAgent.listDiagnostics.mockResolvedValue({ entries: [
      nativeEvent('native_request_started', 0), nativeEvent('native_request_failed', 1)
    ] });
    await useAIBackfillChatBackgroundTriggers(options).handleAssistantSystemTrigger(reminderTrigger);
    expect(options.assistantOrchestratorService.runSystemTurn).toHaveBeenCalledTimes(1);
    expect(options.AssistantAgent.acknowledgeSystemTrigger).toHaveBeenCalledWith({ id: reminderTrigger.id });
  });

  it('retains the pending Web fallback while the latest native attempt is running', async () => {
    const options = createOptions();
    options.AssistantAgent.listDiagnostics.mockResolvedValue({ entries: [
      nativeEvent('native_request_failed', 1), nativeEvent('native_request_started', 2)
    ] });
    const { handleAssistantSystemTrigger } = useAIBackfillChatBackgroundTriggers(options);
    await handleAssistantSystemTrigger(reminderTrigger);
    expect(options.assistantOrchestratorService.runSystemTurn).not.toHaveBeenCalled();
    expect(options.AssistantAgent.acknowledgeSystemTrigger).not.toHaveBeenCalled();
    expect(options.handledAssistantTriggerIdsRef.current.size).toBe(0);

    options.AssistantAgent.listDiagnostics.mockResolvedValue({ entries: [
      nativeEvent('native_request_started', 2), nativeEvent('native_request_failed', 3)
    ] });
    await handleAssistantSystemTrigger(reminderTrigger);
    expect(options.assistantOrchestratorService.runSystemTurn).toHaveBeenCalledTimes(1);
  });

  it('acknowledges completed native reminders without sending a duplicate request', async () => {
    const options = createOptions();
    options.AssistantAgent.listDiagnostics.mockResolvedValue({ entries: [
      nativeEvent('native_request_completed', 1), nativeEvent('native_request_started', 0)
    ] });
    await useAIBackfillChatBackgroundTriggers(options).handleAssistantSystemTrigger(reminderTrigger);
    expect(options.assistantOrchestratorService.runSystemTurn).not.toHaveBeenCalled();
    expect(options.AssistantAgent.acknowledgeSystemTrigger).toHaveBeenCalledWith({ id: reminderTrigger.id });
  });

  it('dispatches a due reminder without a target and surfaces its recovered location', async () => {
    const options = createOptions();
    const { dispatchDueReminder } = useAIBackfillChatBackgroundDispatch(options);
    dispatchDueReminder({ id: 'reminder-1', text: 'Reminder' } as any);
    await vi.waitFor(() => expect(options.processingDueReminderIdsRef.current.size).toBe(0));
    expect(options.assistantOrchestratorService.runSystemTurn).toHaveBeenCalledWith(expect.objectContaining({
      targetSession: undefined, conversationHistory: []
    }));
    expect(options.onUnreadAssistantMessage).toHaveBeenCalledWith(1, {
      targetSessionId: 'recovered-session', targetMessageId: 'recovered-message'
    });
    expect(options.addToast).toHaveBeenCalledWith('info', '半两：Reminder');
    expect(options.assistantScheduledTaskService.consumeTriggeredReminder).toHaveBeenCalledWith('reminder-1', expect.any(String));
  });

  it('handles and acknowledges a check-in even when its conversation was deleted', async () => {
    const options = createOptions();
    const { handleAssistantSystemTrigger } = useAIBackfillChatBackgroundTriggers(options);
    await handleAssistantSystemTrigger({
      id: 'trigger-1', type: 'checkin', source: 'system', text: 'Check in', createdAt: new Date().toISOString()
    });
    expect(options.assistantOrchestratorService.runSystemTurn).toHaveBeenCalledWith(expect.objectContaining({
      targetSession: undefined, conversationHistory: []
    }));
    expect(options.AssistantAgent.acknowledgeSystemTrigger).toHaveBeenCalledWith({ id: 'trigger-1' });
    expect(options.onUnreadAssistantMessage).toHaveBeenCalledWith(1, {
      targetSessionId: 'recovered-session', targetMessageId: 'recovered-message'
    });
    expect(options.addToast).toHaveBeenCalledWith('info', '半两：Reminder');
    expect(options.processingAssistantTriggerIdsRef.current.size).toBe(0);
  });

  it('sends a submitted log and its reply to the recovered conversation', async () => {
    const base = createOptions();
    const session = {
      id: 'recovered-session', title: 'Chat', createdAt: 1, updatedAt: 1,
      personaId: 'builtin-default', contextCacheEnabled: true,
      messages: [{ id: 'log-message', role: 'user', content: 'Completed a log', createdAt: 1 }]
    };
    const options = {
      ...base,
      assistantOrchestratorService: {
        ...base.assistantOrchestratorService,
        persistBackgroundUserMessage: vi.fn(() => ({ sessionId: session.id, messageId: 'log-message' }))
      },
      reloadPersistedChatSessions: vi.fn(() => [session]),
      matchesAssistantLogSubmissionTrigger: vi.fn(() => true),
      upsertLogForAssistantContext: vi.fn(() => []),
      buildAssistantLogSubmissionUserMessage: vi.fn(() => 'Completed a log'),
      buildAssistantLogSubmissionTrigger: vi.fn(() => ({ id: 'log-trigger', type: 'log_submitted' })),
      buildConversationHistoryFromMessages: vi.fn(() => [])
    };
    const { handleAssistantLogSubmittedEvent } = useAIBackfillChatBackgroundTriggers(options);
    await handleAssistantLogSubmittedEvent({ detail: { log: { id: 'log-1' } } } as any);
    expect(options.assistantOrchestratorService.persistBackgroundUserMessage).toHaveBeenCalledWith('Completed a log', undefined);
    expect(options.assistantOrchestratorService.runSystemTurn).toHaveBeenCalledWith(expect.objectContaining({ targetSession: session }));
    expect(options.buildConversationHistoryFromMessages).toHaveBeenCalledWith(session, session.messages);
  });
});

/**
 * @file assistantOrchestratorService.test.ts
 * @updated 2026-11-22: Covers opt-in persistence for background request snapshots.
 * @updated 2026-11-06: Covers native failures followed by successful retries and legacy failed deduplication records.
 * @updated 2026-10-14: Covers native completion times, timezone equivalence, fallback timestamps, and delayed hydration order.
 * @updated 2026-10-11: Covers startup readiness, persistent native deduplication after history pruning, and migration from existing messages.
 * @input Mocked assistant turns, native diagnostics, memory, reminders, and persisted chats
 * @output Regression coverage for background assistant orchestration and native result hydration
 * @pos Test (Assistant Orchestrator)
 * @description Verifies reply/silent decisions, side effects, history, notifications, and native background hydration.
 * @updated 2026-10-04: Covers creating and reusing background conversations after deletion, notification navigation, and silent outcomes.
 * @updated 2026-09-04: Added coverage for structured AI reminder removal and memory synchronization.
 * @updated 2026-09-03: Updated assistant config fixtures after removing the base polling interval.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantMemory, AssistantNativeDiagnosticEntry, AssistantReminder } from '../types/assistant';

vi.mock('./assistantAgentConfigService', () => ({
  assistantAgentConfigService: {
    getConfig: vi.fn()
  }
}));

vi.mock('./assistantPromptService', () => ({
  assistantPromptService: {
    getAssistantBasePrompt: vi.fn(),
    getBackgroundModePrompt: vi.fn()
  }
}));

vi.mock('./assistantContextBuilder', () => ({
  assistantContextBuilder: {
    buildConversationContext: vi.fn()
  }
}));

vi.mock('./assistantTurnService', () => ({
  assistantTurnService: {
    runUnifiedTurn: vi.fn()
  }
}));

vi.mock('./assistantMemoryService', () => ({
  assistantMemoryService: {
    getMemory: vi.fn(),
    applyPatch: vi.fn(),
    appendDecisionSummary: vi.fn(),
    replaceActiveReminders: vi.fn()
  }
}));

vi.mock('./assistantReminderQueueService', () => ({
  assistantReminderQueueService: {
    enqueueReminder: vi.fn(),
    listReminders: vi.fn(),
    removeReminder: vi.fn()
  }
}));

vi.mock('../plugins/AssistantAgentPlugin', () => ({
  default: {
    showAssistantNotification: vi.fn()
  }
}));

import { assistantAgentConfigService } from './assistantAgentConfigService';
import { assistantContextBuilder } from './assistantContextBuilder';
import { assistantMemoryService } from './assistantMemoryService';
import { assistantOrchestratorService } from './assistantOrchestratorService';
import { assistantPromptService } from './assistantPromptService';
import { assistantReminderQueueService } from './assistantReminderQueueService';
import { assistantTurnService } from './assistantTurnService';
import AssistantAgent from '../plugins/AssistantAgentPlugin';
import { aiChatStorageService } from './aiChatStorageService';

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

const baseMemory: AssistantMemory = {
  version: 1,
  updatedAt: '2026-04-27T10:00:00.000Z',
  profileMemory: [],
  preferenceMemory: [],
  activeReminders: [],
  recentDecisions: []
};

const debugExchange = {
  provider: 'openai' as const,
  requestedAt: '2026-04-27T10:00:00.000Z',
  completedAt: '2026-04-27T10:00:01.000Z',
  request: {
    url: 'https://example.com',
    method: 'POST',
    headers: {},
    body: {}
  },
  response: {
    status: 200,
    ok: true,
    body: {}
  }
};

describe('assistantOrchestratorService', () => {
  beforeEach(async () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });

    vi.clearAllMocks();
    await aiChatStorageService.initialize();

    vi.mocked(assistantAgentConfigService.getConfig).mockReturnValue({
      enabled: true,
      enableRandomCheckin: true,
      minCheckinMinutes: 15,
      maxCheckinMinutes: 60,
      quietHoursEnabled: false,
      minimumNudgeGapMinutes: 15,
      longTermMemoryEnabled: true,
      logSubmissionTriggerEnabled: false,
      logSubmissionTriggerActivityIds: [],
      letterEnabled: false,
      letterFrequencyDays: 2
    });
    vi.mocked(assistantPromptService.getAssistantBasePrompt).mockResolvedValue('base prompt');
    vi.mocked(assistantPromptService.getBackgroundModePrompt).mockResolvedValue('background prompt');
    vi.mocked(assistantContextBuilder.buildConversationContext).mockReturnValue({
      recentTurns: []
    });
    vi.mocked(assistantMemoryService.getMemory).mockReturnValue(baseMemory);
    vi.mocked(assistantMemoryService.applyPatch).mockReturnValue({
      ...baseMemory,
      lastKnownState: '还在写东西'
    });
    vi.mocked(assistantMemoryService.appendDecisionSummary).mockImplementation((summary: string) => ({
      ...baseMemory,
      recentDecisions: [summary]
    }));
    vi.mocked(assistantMemoryService.replaceActiveReminders).mockImplementation((reminders: AssistantReminder[]) => ({
      ...baseMemory,
      activeReminders: reminders
    }));
    vi.mocked(assistantReminderQueueService.listReminders).mockReturnValue([]);
    vi.mocked(AssistantAgent.showAssistantNotification).mockResolvedValue(undefined);
  });

  it('records readable silent summaries, reasons, and side effects in memory and history', async () => {
    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'silent',
        memoryAction: 'update_memory',
        memoryPatch: {
          lastKnownState: '还在写东西'
        },
        decisionSummary: '这次先不打扰：用户可能仍在专注。已处理：更新了当前状态摘要；记录了最近决策摘要。',
        silentReason: 'active_focus_protection',
        silentSideEffects: ['更新了当前状态摘要']
      },
      debug: debugExchange
    });

    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-1',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline',
      includeDebugInPersistedMessage: true
    });

    expect(result.decision.action).toBe('silent');
    expect(result.decision.decisionSummary).toBe('这次先不打扰：用户可能仍在专注。已处理：更新了当前状态摘要；记录了最近决策摘要。');
    expect(result.decision.silentReason).toBe('active_focus_protection');
    expect(result.decision.silentSideEffects).toEqual([
      '更新了当前状态摘要',
      '记录了最近决策摘要'
    ]);
    expect(assistantMemoryService.appendDecisionSummary).not.toHaveBeenCalled();

    const history = assistantOrchestratorService.listBackgroundCallHistory();
    expect(history).toHaveLength(1);
    expect(history[0].triggerId).toBe('trigger-1');
    expect(history[0].decisionSummary).toBe('这次先不打扰：用户可能仍在专注。已处理：更新了当前状态摘要；记录了最近决策摘要。');
    expect(history[0].silentReason).toBe('active_focus_protection');
    expect(history[0].sideEffects).toEqual([
      '更新了当前状态摘要',
      '记录了最近决策摘要'
    ]);
    expect(history[0].debugExchange).toEqual(debugExchange);
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
  });

  it('does not surface stray reply text when the model explicitly chooses silent', async () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-silent-web',
      title: 'Silent web test',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));
    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'silent',
        assistantReply: 'This text must not be surfaced.',
        memoryAction: 'no_update',
        decisionSummary: 'The assistant chose not to interrupt.'
      },
      debug: debugExchange
    });

    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-silent-web',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      targetSessionId: 'session-silent-web',
      showSystemNotification: true,
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline'
    });

    expect(result.decision.action).toBe('silent');
    expect(result.decision.message).toBeUndefined();
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
    expect(assistantOrchestratorService.listBackgroundCallHistory()[0].debugExchange).toBeUndefined();
    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions[0].messages).toHaveLength(0);
  });

  it('builds a fallback silent summary when the model omits one', async () => {
    const enqueuedReminder: AssistantReminder = {
      id: 'reminder-1',
      type: 'self_followup',
      dueAt: '2026-04-27T11:00:00.000Z',
      status: 'pending',
      text: '半小时后再看看',
      source: 'agent',
      createdAt: '2026-04-27T10:00:10.000Z'
    };

    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'silent',
        memoryAction: 'no_update',
        reminders: [{
          dueAt: '2026-04-27T11:00:00.000Z',
          text: '半小时后再看看',
          type: 'self_followup'
        }],
        silentReason: 'followup_already_scheduled'
      },
      debug: debugExchange
    });
    vi.mocked(assistantReminderQueueService.enqueueReminder).mockReturnValue(enqueuedReminder);
    vi.mocked(assistantReminderQueueService.listReminders).mockReturnValue([enqueuedReminder]);

    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-2',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline'
    });

    expect(result.decision.decisionSummary).toContain('这次先不打扰：后续关注已经安排好了。');
    expect(result.decision.decisionSummary).toContain('新增了 1 条后续提醒');
    expect(result.decision.silentSideEffects).toEqual([
      '新增了 1 条后续提醒',
      '记录了最近决策摘要'
    ]);
  });

  it('applies structured reminder removal actions and syncs long-term memory', async () => {
    const existingReminder: AssistantReminder = {
      id: 'reminder-to-remove',
      type: 'self_followup',
      dueAt: '2026-04-27T11:00:00.000Z',
      status: 'pending',
      text: '检查论文提纲',
      source: 'agent',
      createdAt: '2026-04-27T10:00:00.000Z'
    };

    let queuedReminders = [existingReminder];
    vi.mocked(assistantReminderQueueService.listReminders).mockImplementation(() => queuedReminders);
    vi.mocked(assistantReminderQueueService.removeReminder).mockImplementation(() => {
      queuedReminders = [];
      return existingReminder;
    });
    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'reply',
        assistantReply: '已移除这条提醒。',
        reminderActions: [{ action: 'remove', reminderId: existingReminder.id }],
        memoryAction: 'no_update'
      },
      debug: debugExchange
    });

    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-remove-reminder',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline'
    });

    expect(assistantReminderQueueService.removeReminder).toHaveBeenCalledWith(existingReminder.id);
    expect(assistantMemoryService.replaceActiveReminders).toHaveBeenCalledWith([]);
    expect(result.decision.reminderActions).toEqual([
      { action: 'remove', reminderId: existingReminder.id }
    ]);
  });

  it('persists background replies with display parts and uses persona title for notifications', async () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));
    localStorage.setItem('lumostime_ai_chat_personas_v1', JSON.stringify([{
      id: 'persona-1',
      name: '赛博导师'
    }]));

    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'reply',
        assistantReply: '先去写提纲\n\n写完再回来告诉我',
        reasoning: {
          parts: [{
            text: '先判断用户更需要一句短提醒。'
          }]
        },
        memoryAction: 'no_update'
      },
      debug: debugExchange
    });

    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-3',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      targetSessionId: 'session-1',
      showSystemNotification: true,
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline',
      includeDebugInPersistedMessage: true
    });

    expect(result.surfacedMessage).toBe('先去写提纲\n\n写完再回来告诉我');
    expect(result.decision.messageParts).toEqual(['先去写提纲', '写完再回来告诉我']);

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions).toHaveLength(1);
    expect(persistedSessions[0].messages).toHaveLength(1);
    expect(persistedSessions[0].messages[0].content).toBe('先去写提纲\n\n写完再回来告诉我');
    expect(persistedSessions[0].messages[0].reasoning).toEqual({
      parts: [{
        text: '先判断用户更需要一句短提醒。'
      }]
    });
    expect(persistedSessions[0].messages[0].displayParts).toEqual(['先去写提纲', '写完再回来告诉我']);

    expect(AssistantAgent.showAssistantNotification).toHaveBeenCalledTimes(1);
    expect(AssistantAgent.showAssistantNotification).toHaveBeenCalledWith(expect.objectContaining({
      title: '赛博导师',
      body: '先去写提纲\n\n写完再回来告诉我',
      targetSessionId: 'session-1'
    }));
    const history = assistantOrchestratorService.listBackgroundCallHistory();
    expect(history[0].triggerId).toBe('trigger-3');
    expect(history[0].debugExchange).toEqual(debugExchange);
  });

  it('persists a background user message into the targeted session and resolves persona display names', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-user-message',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));
    localStorage.setItem('lumostime_ai_chat_personas_v1', JSON.stringify([{
      id: 'persona-1',
      name: '赛博导师'
    }]));

    const location = assistantOrchestratorService.persistBackgroundUserMessage(
      '刚刚完成了 写代码，耗时 45 分钟。',
      'session-user-message'
    );

    expect(location).toEqual({
      sessionId: 'session-user-message',
      messageId: expect.any(String)
    });
    expect(assistantOrchestratorService.getBackgroundPersonaDisplayName('session-user-message')).toBe('赛博导师');

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions[0].messages).toHaveLength(1);
    expect(persistedSessions[0].messages[0]).toEqual(expect.objectContaining({
      role: 'user',
      content: '刚刚完成了 写代码，耗时 45 分钟。'
    }));
  });

  it('falls back only to the latest ordinary conversation with a real user turn', async () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([
      {
        id: 'template-session',
        title: '周复盘',
        createdAt: 1,
        updatedAt: 999,
        personaId: 'persona-template',
        contextCacheEnabled: true,
        templateMeta: {
          templateType: 'weekly_review'
        },
        messages: [
          {
            id: 'template-user',
            role: 'user',
            content: '写一下这周复盘',
            createdAt: 999
          }
        ]
      },
      {
        id: 'assistant-only-session',
        title: '系统回灌',
        createdAt: 1,
        updatedAt: 800,
        personaId: 'persona-assistant-only',
        contextCacheEnabled: true,
        messages: [
          {
            id: 'assistant-only',
            role: 'assistant',
            content: '我在。',
            createdAt: 800
          }
        ]
      },
      {
        id: 'ordinary-session',
        title: '普通对话',
        createdAt: 1,
        updatedAt: 700,
        personaId: 'persona-normal',
        contextCacheEnabled: true,
        messages: [
          {
            id: 'ordinary-user',
            role: 'user',
            content: '我先去写方案',
            createdAt: 700
          }
        ]
      }
    ]));

    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: {
        mode: 'background',
        outcome: 'reply',
        assistantReply: '写完了回来告诉我。',
        memoryAction: 'no_update'
      },
      debug: debugExchange
    });

    await assistantOrchestratorService.runSystemTurn({
      trigger: {
        id: 'trigger-fallback-session',
        type: 'checkin',
        source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z',
        text: 'check in'
      },
      currentDateTime: '2026-04-27T18:00:00+08:00',
      defaultDate: '2026-04-27',
      todayTimelineSummary: 'timeline'
    });

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions.find((session: any) => session.id === 'ordinary-session')?.messages).toHaveLength(2);
    expect(persistedSessions.find((session: any) => session.id === 'ordinary-session')?.messages[1]?.content).toBe('写完了回来告诉我。');
    expect(persistedSessions.find((session: any) => session.id === 'template-session')?.messages).toHaveLength(1);
    expect(persistedSessions.find((session: any) => session.id === 'assistant-only-session')?.messages).toHaveLength(1);
  });

  it.each([{ sessions: [] }, { sessions: [{
    id: 'template', title: 'Review', createdAt: 1, updatedAt: 1,
    personaId: 'builtin-default', contextCacheEnabled: true,
    templateMeta: { templateType: 'weekly_review' },
    messages: [{ id: 'user', role: 'user', content: 'Review', createdAt: 1 }]
  }] }])('creates and reuses a conversation after the active target is deleted (%j)', async ({ sessions }) => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify(sessions));
    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: { mode: 'background', outcome: 'reply', assistantReply: 'Reminder message', memoryAction: 'no_update' },
      debug: debugExchange
    });
    const request = {
      trigger: { id: 'deleted-target-reminder', type: 'reminder_due' as const, source: 'system' as const,
        createdAt: '2026-04-27T10:00:00.000Z', text: 'Reminder due' },
      targetSessionId: 'deleted-session', showSystemNotification: true,
      currentDateTime: '2026-04-27T18:00:00+08:00', defaultDate: '2026-04-27', todayTimelineSummary: 'timeline'
    };
    const first = await assistantOrchestratorService.runSystemTurn(request);
    const second = await assistantOrchestratorService.runSystemTurn({
      ...request, trigger: { ...request.trigger, id: 'next-reminder' }
    });
    const persisted = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persisted).toHaveLength(sessions.length + 1);
    expect(persisted.slice(0, sessions.length)).toEqual(sessions);
    const created = persisted[sessions.length];
    expect(created.id).not.toBe('deleted-session');
    expect(created).toMatchObject({ title: '新对话', personaId: 'builtin-default', contextCacheEnabled: true });
    expect(created.messages.map((message: any) => message.content)).toEqual(['Reminder message', 'Reminder message']);
    expect(first.targetSessionId).toBe(created.id);
    expect(second.targetSessionId).toBe(created.id);
    expect(AssistantAgent.showAssistantNotification).toHaveBeenCalledWith(expect.objectContaining({
      targetSessionId: created.id, targetMessageId: first.persistedMessageId
    }));
    expect(assistantOrchestratorService.listBackgroundCallHistory()[0]).toMatchObject({
      targetSessionId: created.id, persistedMessageId: second.persistedMessageId
    });
  });

  it('does not create a conversation for a silent turn or a persona-name lookup', async () => {
    expect(assistantOrchestratorService.getBackgroundPersonaDisplayName('deleted-session')).toBe('AI');
    vi.mocked(assistantTurnService.runUnifiedTurn).mockResolvedValue({
      output: { mode: 'background', outcome: 'silent', memoryAction: 'no_update' }, debug: debugExchange
    });
    await assistantOrchestratorService.runSystemTurn({
      trigger: { id: 'silent-no-session', type: 'checkin', source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z', text: 'Check in' },
      currentDateTime: '2026-04-27T18:00:00+08:00', defaultDate: '2026-04-27', todayTimelineSummary: 'timeline'
    });
    expect(localStorage.getItem('lumostime_ai_chat_sessions_v1')).toBeNull();
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
  });

  it('creates a new destination if the targeted conversation is deleted while AI is responding', async () => {
    aiChatStorageService.setSessions([{
      id: 'in-flight-session', title: 'Chat', createdAt: 1, updatedAt: 1,
      personaId: 'builtin-default', contextCacheEnabled: true, messages: []
    }]);
    vi.mocked(assistantTurnService.runUnifiedTurn).mockImplementation(async () => {
      aiChatStorageService.setSessions([]);
      return {
        output: { mode: 'background', outcome: 'reply', assistantReply: 'Recovered reply', memoryAction: 'no_update' },
        debug: debugExchange
      };
    });
    const result = await assistantOrchestratorService.runSystemTurn({
      trigger: { id: 'in-flight-trigger', type: 'checkin', source: 'system',
        createdAt: '2026-04-27T10:00:00.000Z', text: 'Check in' },
      targetSessionId: 'in-flight-session', showSystemNotification: true,
      currentDateTime: '2026-04-27T18:00:00+08:00', defaultDate: '2026-04-27', todayTimelineSummary: 'timeline'
    });
    const persisted = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persisted).toHaveLength(1);
    expect(result.targetSessionId).toBe(persisted[0].id);
    expect(result.targetSessionId).not.toBe('in-flight-session');
    expect(persisted[0].messages[0].content).toBe('Recovered reply');
  });

  it('hydrates native replies into a new conversation once after deletion', () => {
    const entries: AssistantNativeDiagnosticEntry[] = [{
      id: 'native-deleted', createdAt: '2026-04-27T10:00:01.000Z',
      type: 'native_request_completed', level: 'success', message: 'Completed',
      triggerId: 'native-deleted-trigger', triggerType: 'reminder_due',
      context: { requestedAt: '2026-04-27T10:00:00.000Z', completedAt: '2026-04-27T10:00:01.000Z',
        outcome: 'reply', assistantReply: 'Native reminder', nativeNotificationShown: 'true' }
    }];
    const first = assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { targetSessionId: 'deleted-session' });
    const second = assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { targetSessionId: 'deleted-session' });
    const persisted = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persisted).toHaveLength(1);
    expect(persisted[0].messages).toHaveLength(1);
    expect(persisted[0].messages[0].content).toBe('Native reminder');
    expect(first.surfacedMessageLocations[0].sessionId).toBe(persisted[0].id);
    expect(second.surfacedMessages).toEqual([]);
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
  });

  it.each([false, true])('hydrates a successful native retry after failure (legacy handled flag: %s)', (legacy) => {
    const failed: AssistantNativeDiagnosticEntry = {
      id: 'retry-failed', triggerId: 'retry-trigger', triggerType: 'checkin',
      type: 'native_request_failed', level: 'error', message: 'Network error',
      createdAt: '2026-11-06T10:00:00+08:00'
    };
    const completed: AssistantNativeDiagnosticEntry = {
      ...failed, id: 'retry-completed', type: 'native_request_completed', level: 'success',
      createdAt: '2026-11-06T10:01:00+08:00', message: 'Completed',
      context: { outcome: 'reply', assistantReply: 'Recovered check-in', nativeNotificationShown: 'true' }
    };
    assistantOrchestratorService.hydrateNativeCompletedReplies([failed]);
    expect(JSON.parse(localStorage.getItem('lumostime_assistant_native_handled_trigger_ids_v1')!)).not.toContain('retry-trigger');
    if (legacy) {
      localStorage.setItem('lumostime_assistant_native_handled_trigger_ids_v1', JSON.stringify(['retry-trigger']));
    }
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies([completed, failed]).surfacedMessages).toEqual(['Recovered check-in']);
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies([failed, completed]).surfacedMessages).toEqual([]);
    expect(assistantOrchestratorService.listBackgroundCallHistory().find((entry) => entry.triggerId === failed.triggerId)?.status).toBe('completed');
    expect((aiChatStorageService.getSessions()[0] as any).messages).toHaveLength(1);
  });

  it('hydrates a successful native retry when failure and completion are first read together', () => {
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies([{
      id: 'batched-failed', triggerId: 'batched-trigger', triggerType: 'checkin',
      type: 'native_request_failed', level: 'error', message: 'Network error',
      createdAt: '2026-11-06T10:00:00+08:00'
    }, {
      id: 'batched-completed', triggerId: 'batched-trigger', triggerType: 'checkin',
      type: 'native_request_completed', level: 'success', message: 'Completed',
      createdAt: '2026-11-06T10:01:00+08:00',
      context: { outcome: 'reply', assistantReply: 'Batched check-in' }
    }]).surfacedMessages).toEqual(['Batched check-in']);
  });

  it('defers native replies until persisted storage is ready without consuming them', () => {
    const entries: AssistantNativeDiagnosticEntry[] = [{
      id: 'startup-reply', createdAt: '2026-10-11T10:00:01.000Z',
      type: 'native_request_completed', level: 'success', message: 'Completed',
      triggerId: 'startup-trigger', triggerType: 'checkin',
      context: { outcome: 'reply', assistantReply: 'New reply' }
    }];
    const readiness = vi.spyOn(aiChatStorageService, 'isReady').mockReturnValueOnce(false);
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies(entries).surfacedMessages).toEqual([]);
    expect(localStorage.getItem('lumostime_assistant_native_handled_trigger_ids_v1')).toBeNull();
    expect(aiChatStorageService.getSessions()).toEqual([]);
    readiness.mockRestore();
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies(entries).surfacedMessages).toEqual(['New reply']);
  });

  it('does not replay a delivered native reply after debug history and its conversation are cleared', () => {
    const entries: AssistantNativeDiagnosticEntry[] = [{
      id: 'read-reply', createdAt: '2026-10-11T10:00:01.000Z',
      type: 'native_request_completed', level: 'success', message: 'Completed',
      triggerId: 'read-trigger', triggerType: 'checkin',
      context: { outcome: 'reply', assistantReply: 'Already read' }
    }];
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies(entries).surfacedMessages).toEqual(['Already read']);
    assistantOrchestratorService.clearBackgroundCallHistory();
    aiChatStorageService.setSessions([]);
    // Simulate a restarted WebView using only its persisted local data.
    const savedTriggerIds = localStorage.getItem('lumostime_assistant_native_handled_trigger_ids_v1')!;
    Object.defineProperty(globalThis, 'localStorage', { value: createLocalStorageMock(), configurable: true });
    localStorage.setItem('lumostime_assistant_native_handled_trigger_ids_v1', savedTriggerIds);
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { showSystemNotification: true })).toMatchObject({
      surfacedMessages: [], didHydrateHistory: false, didUpdateMemory: false, didUpdateReminders: false
    });
    expect(aiChatStorageService.getSessions()).toEqual([]);
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies([{
      ...entries[0], id: 'new-reply', triggerId: 'new-trigger',
      context: { outcome: 'reply', assistantReply: 'New unread reply' }
    }]).surfacedMessages).toEqual(['New unread reply']);
  });

  it('recognizes legacy delivered messages when their capped debug history no longer contains the trigger', () => {
    aiChatStorageService.setSessions([{
      id: 'read-session', title: 'Chat', createdAt: 1, updatedAt: 1,
      personaId: 'persona-1', contextCacheEnabled: true,
      messages: [{ id: 'read-message', role: 'assistant', content: 'Already read', createdAt: 1,
        backgroundDebugHistoryId: 'native:legacy-read-trigger' }]
    }]);
    const result = assistantOrchestratorService.hydrateNativeCompletedReplies([{
      id: 'legacy-reply', createdAt: '2026-10-11T10:00:01.000Z',
      type: 'native_request_completed', level: 'success', message: 'Completed',
      triggerId: 'legacy-read-trigger', triggerType: 'checkin',
      context: { outcome: 'reply', assistantReply: 'Already read' }
    }], { showSystemNotification: true });
    expect(result.surfacedMessages).toEqual([]);
    expect((aiChatStorageService.getSessions()[0] as any).messages).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('lumostime_assistant_native_handled_trigger_ids_v1')!)).toContain('legacy-read-trigger');
    expect(assistantMemoryService.appendDecisionSummary).not.toHaveBeenCalled();
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
  });

  it('resolves a recovered conversation name from persisted personas', () => {
    aiChatStorageService.setSessions([{
      id: 'recovered-session', title: 'Chat', createdAt: 1, updatedAt: 1,
      personaId: 'renamed-persona', contextCacheEnabled: true,
      messages: [{ id: 'user-message', role: 'user', content: 'Hello', createdAt: 1 }]
    }]);
    localStorage.setItem('lumostime_ai_chat_personas_v1', JSON.stringify([{ id: 'renamed-persona', name: '半两' }]));
    expect(assistantOrchestratorService.getBackgroundPersonaDisplayName('recovered-session')).toBe('半两');
    expect(assistantOrchestratorService.getBackgroundPersonaDisplayName()).toBe('半两');
  });

  it('persists a submitted-log user message when its target no longer exists', () => {
    const location = assistantOrchestratorService.persistBackgroundUserMessage('Completed a log', 'deleted-session');
    const persisted = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persisted).toHaveLength(1);
    expect(location?.sessionId).toBe(persisted[0].id);
    expect(persisted[0].messages[0]).toMatchObject({ role: 'user', content: 'Completed a log' });
  });

  it('repairs an existing 09:00 bubble from its 11:00 native completion without replaying it', () => {
    const earlyTime = Date.parse('2026-10-14T09:15:00+08:00');
    const completedAt = '2026-10-14T11:00:05+08:00';
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'repair-session', title: 'Chat', createdAt: 1, updatedAt: earlyTime,
      personaId: 'builtin-default', contextCacheEnabled: true,
      messages: [
        { id: 'old-reminder', role: 'assistant', content: 'Reminder', createdAt: earlyTime, backgroundDebugHistoryId: 'native:repair-trigger' },
        { id: 'ordinary-user', role: 'user', content: 'Hello', createdAt: Date.parse('2026-10-14T10:00:00+08:00') }
      ]
    }]));
    const entries: AssistantNativeDiagnosticEntry[] = [{
      id: 'repair-result', type: 'native_request_completed', level: 'success',
      createdAt: completedAt, message: 'Completed', triggerId: 'repair-trigger', triggerType: 'reminder_due',
      context: { completedAt, assistantReply: 'Reminder' }
    }];

    const result = assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { showSystemNotification: true });
    expect(result).toMatchObject({ didUpdateMessageTimes: true, surfacedMessages: [], didUpdateMemory: false });
    const [session] = aiChatStorageService.getSessions() as any[];
    expect(session.messages.map((message: any) => message.id)).toEqual(['ordinary-user', 'old-reminder']);
    expect(session.messages[1].createdAt).toBe(Date.parse(completedAt));
    expect(session.updatedAt).toBe(Date.parse(completedAt));
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
    expect(assistantMemoryService.appendDecisionSummary).not.toHaveBeenCalled();
    expect(assistantOrchestratorService.hydrateNativeCompletedReplies(entries).didUpdateMessageTimes).toBe(false);
  });

  it.each([
    '2026-10-14T11:00:05+08:00',
    '2026-10-14T03:00:05.000Z'
  ])('keeps native completion time %s when reopening after a later conversation turn', (completedAt) => {
    const laterTime = Date.parse('2026-10-14T12:30:00+08:00');
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'time-session', title: 'Chat', createdAt: 1, updatedAt: laterTime,
      personaId: 'builtin-default', contextCacheEnabled: true,
      messages: [{ id: 'later-message', role: 'user', content: 'Hello', createdAt: laterTime }]
    }]));
    const entries: AssistantNativeDiagnosticEntry[] = [{
      id: 'time-result', type: 'native_request_completed', level: 'success',
      createdAt: '2026-10-14T11:00:06+08:00', message: 'Completed',
      triggerId: 'time-trigger', triggerType: 'reminder_due',
      context: { requestedAt: '2026-10-14T11:00:00+08:00', completedAt, assistantReply: 'Reminder' }
    }];

    assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { targetSessionId: 'time-session' });
    assistantOrchestratorService.hydrateNativeCompletedReplies(entries, { targetSessionId: 'time-session' });
    const [session] = aiChatStorageService.getSessions() as any[];
    expect(session.messages).toHaveLength(2);
    expect(session.messages[0]).toMatchObject({ content: 'Reminder', createdAt: Date.parse('2026-10-14T03:00:05Z') });
    expect(session.messages[1].id).toBe('later-message');
    expect(session.updatedAt).toBe(laterTime);
  });

  it.each([undefined, 'invalid'])('falls back to diagnostic time when native completion time is %s', (completedAt) => {
    const createdAt = '2026-10-15T00:00:05+08:00';
    assistantOrchestratorService.hydrateNativeCompletedReplies([{
      id: 'fallback-result', type: 'native_request_completed', level: 'success',
      createdAt, message: 'Completed', triggerId: 'fallback-trigger', triggerType: 'reminder_due',
      context: { ...(completedAt ? { completedAt } : {}), assistantReply: 'Reminder' }
    }]);
    const [session] = aiChatStorageService.getSessions() as any[];
    expect(session.messages[0].createdAt).toBe(Date.parse(createdAt));
  });

  it('hydrates native completed replies into persisted chat sessions only once', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));

    const diagnostics: AssistantNativeDiagnosticEntry[] = [{
      id: 'diagnostic-1',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T09:34:54.830+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-1',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T09:34:50.519+08:00',
        completedAt: '2026-05-01T09:34:54.830+08:00',
        assistantReply: '距离上次说话已经过去 9 小时了。还在吗？',
        decisionSummary: '用户 9 小时未回复，发送简短确认消息。',
        requestProvider: 'openai',
        requestModel: 'gpt-test',
        requestUrl: 'https://example.test/v1/chat/completions',
        requestMethod: 'POST',
        requestBodyJson: JSON.stringify({
          model: 'gpt-test',
          messages: [
            { role: 'system', content: '=== Assistant Base Prompt ===\nbase prompt' },
            { role: 'user', content: '=== Trigger ===\n{\n  "type": "checkin"\n}' }
          ],
          response_format: { type: 'json_object' }
        }),
        responseStatus: '200',
        responseBodyJson: JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                outcome: 'reply',
                assistantReply: '距离上次说话已经过去 9 小时了。还在吗？',
                decisionSummary: '用户 9 小时未回复，发送简短确认消息。'
              })
            }
          }]
        })
      }
    }];

    const firstHydration = assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1'
    });
    const secondHydration = assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1'
    });

    expect(firstHydration.surfacedMessages).toEqual(['距离上次说话已经过去 9 小时了。还在吗？']);
    expect(secondHydration.surfacedMessages).toEqual([]);

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions).toHaveLength(1);
    expect(persistedSessions[0].messages).toHaveLength(1);
    expect(persistedSessions[0].messages[0].content).toBe('距离上次说话已经过去 9 小时了。还在吗？');

    const history = assistantOrchestratorService.listBackgroundCallHistory();
    expect(history).toHaveLength(1);
    expect(history[0].triggerId).toBe('native-trigger-1');
    expect(history[0].targetSessionId).toBe('session-1');
    expect(history[0].action).toBe('send_message');
    expect(history[0].message).toBe('距离上次说话已经过去 9 小时了。还在吗？');
    expect(history[0].debugExchange?.provider).toBe('openai');
    expect(history[0].debugExchange?.request.url).toBe('https://example.test/v1/chat/completions');
    expect((history[0].debugExchange?.request.body as any)?.messages?.[0]?.content).toContain('=== Assistant Base Prompt ===');
  });

  it('shows a system notification for hydrated native replies when requested', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));
    localStorage.setItem('lumostime_ai_chat_personas_v1', JSON.stringify([{
      id: 'persona-1',
      name: '赛博导师'
    }]));

    const diagnostics: AssistantNativeDiagnosticEntry[] = [{
      id: 'diagnostic-notify-1',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T10:00:00.000+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-notify-1',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T09:59:58.000+08:00',
        completedAt: '2026-05-01T10:00:00.000+08:00',
        assistantReply: '记得回来告诉我进展。',
        decisionSummary: '发出一条简短跟进提醒。'
      }
    }];

    assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1',
      showSystemNotification: true
    });

    expect(AssistantAgent.showAssistantNotification).toHaveBeenCalledTimes(1);
    expect(AssistantAgent.showAssistantNotification).toHaveBeenCalledWith(expect.objectContaining({
      title: '赛博导师',
      body: '记得回来告诉我进展。',
      targetSessionId: 'session-1'
    }));
  });

  it('does not hydrate or notify stray reply text from an explicit native silent outcome', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-silent-native',
      title: 'Silent native test',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));

    const hydration = assistantOrchestratorService.hydrateNativeCompletedReplies([{
      id: 'diagnostic-silent-native',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T10:10:00.000+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-silent',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T10:09:58.000+08:00',
        completedAt: '2026-05-01T10:10:00.000+08:00',
        outcome: 'silent',
        assistantReply: 'This text must not be surfaced.',
        decisionSummary: 'The assistant chose not to interrupt.'
      }
    }], {
      targetSessionId: 'session-silent-native',
      showSystemNotification: true
    });

    expect(hydration.surfacedMessages).toEqual([]);
    expect(AssistantAgent.showAssistantNotification).not.toHaveBeenCalled();
    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions[0].messages).toHaveLength(0);
    expect(assistantOrchestratorService.listBackgroundCallHistory()[0].action).toBe('silent');
  });

  it('ignores null-like native assistant replies during hydration', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));

    const diagnostics: AssistantNativeDiagnosticEntry[] = [{
      id: 'diagnostic-null-1',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T11:53:00.000+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-null-1',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T11:52:58.000+08:00',
        completedAt: '2026-05-01T11:53:00.000+08:00',
        assistantReply: 'null',
        decisionSummary: 'null'
      }
    }];

    const hydration = assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1'
    });

    expect(hydration.surfacedMessages).toEqual([]);

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions[0].messages).toHaveLength(0);

    const history = assistantOrchestratorService.listBackgroundCallHistory();
    expect(history).toHaveLength(1);
    expect(history[0].action).toBe('silent');
    expect(history[0].message).toBeUndefined();
  });

  it('applies native memory patches and decision summaries during hydration', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));

    const diagnostics: AssistantNativeDiagnosticEntry[] = [{
      id: 'diagnostic-memory-1',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T12:00:00.000+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-memory-1',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T11:59:58.000+08:00',
        completedAt: '2026-05-01T12:00:00.000+08:00',
        assistantReply: '我记住你刚刚在处理电脑恢复后的状态了。',
        decisionSummary: '记录了用户刚恢复电脑、当前在重连工作流。',
        memoryAction: 'update_memory',
        memoryPatch: JSON.stringify({
          lastKnownState: '刚处理完电脑恢复，正在回到工作流。',
          workingMemorySummary: '需要重新接续中断前的任务。',
          recentDecisions: ['优先帮助用户恢复上下文']
        })
      }
    }];

    const hydration = assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1'
    });

    expect(hydration.surfacedMessages).toEqual(['我记住你刚刚在处理电脑恢复后的状态了。']);
    expect(hydration.didUpdateMemory).toBe(true);
    expect(assistantMemoryService.applyPatch).toHaveBeenCalledWith({
      lastKnownState: '刚处理完电脑恢复，正在回到工作流。',
      workingMemorySummary: '需要重新接续中断前的任务。',
      recentDecisions: ['优先帮助用户恢复上下文']
    });
    expect(assistantMemoryService.appendDecisionSummary).not.toHaveBeenCalled();

    const persistedSessions = JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]');
    expect(persistedSessions[0].messages).toHaveLength(1);
    expect(persistedSessions[0].messages[0].memoryUpdates).toEqual([
      { label: '当前状态', items: ['还在写东西'] }
    ]);

    const history = assistantOrchestratorService.listBackgroundCallHistory();
    expect(history[0].memoryAction).toBe('update_memory');
    expect(history[0].decisionSummary).toBe('记录了用户刚恢复电脑、当前在重连工作流。');
  });

  it('marks native hydration as memory-updated even when the patch produces no visible diff sections', () => {
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{
      id: 'session-1',
      title: '测试会话',
      createdAt: 1,
      updatedAt: 1,
      personaId: 'persona-1',
      contextCacheEnabled: true,
      messages: []
    }]));

    vi.mocked(assistantMemoryService.getMemory).mockReturnValue({
      ...baseMemory,
      lastKnownState: '用户可能已经休息了'
    });
    vi.mocked(assistantMemoryService.applyPatch).mockReturnValue({
      ...baseMemory,
      lastKnownState: '用户可能已经休息了'
    });

    const diagnostics: AssistantNativeDiagnosticEntry[] = [{
      id: 'diagnostic-memory-2',
      type: 'native_request_completed',
      level: 'success',
      createdAt: '2026-05-01T12:10:00.000+08:00',
      message: 'Native background AI request completed',
      triggerId: 'native-trigger-memory-2',
      triggerType: 'checkin',
      context: {
        requestedAt: '2026-05-01T12:09:58.000+08:00',
        completedAt: '2026-05-01T12:10:00.000+08:00',
        memoryAction: 'update_memory',
        memoryPatch: JSON.stringify({
          lastKnownState: '用户可能已经休息了'
        }),
        decisionSummary: '确认当前仍应视为休息时段。'
      }
    }];

    const hydration = assistantOrchestratorService.hydrateNativeCompletedReplies(diagnostics, {
      targetSessionId: 'session-1'
    });

    expect(hydration.didUpdateMemory).toBe(true);
    expect(assistantMemoryService.applyPatch).toHaveBeenCalledWith({
      lastKnownState: '用户可能已经休息了'
    });
    expect(assistantMemoryService.appendDecisionSummary).not.toHaveBeenCalled();
  });
});

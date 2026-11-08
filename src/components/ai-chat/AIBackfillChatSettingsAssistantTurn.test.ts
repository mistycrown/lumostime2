/**
 * @file AIBackfillChatSettingsAssistantTurn.test.ts
 * @input Deferred read-only runtime replies and shared foreground lifecycle state
 * @output Regression coverage for duplicate submission and cancellation/retry races
 * @pos Test (AI Settings Assistant Lifecycle)
 * @updated 2026-11-08: Ensures late cancelled requests cannot clear a newer request with the same reply id.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../services/settingsAssistantService', () => ({ runSettingsAssistantTurn: vi.fn() }));
import { runSettingsAssistantTurn } from '../../services/settingsAssistantService';
import { runSettingsAssistantChatTurn } from './AIBackfillChatSettingsAssistantTurn';
import type { AIChatSession } from './AIBackfillChatShared';

const resolvers: ((value: string) => void)[] = [];
const fixture = () => {
  let session: AIChatSession = {
    id: 'session', title: '设置助手', createdAt: 1, updatedAt: 1, personaId: 'default', contextCacheEnabled: true,
    templateMeta: { templateType: 'settings_assistant', stage: 'ready' },
    messages: [{ id: 'reply', role: 'assistant', content: '请求失败', tone: 'error', createdAt: 1 }]
  };
  let activeId: string | null = null;
  let loading = false;
  const options: Parameters<typeof runSettingsAssistantChatTurn>[0] = {
    session, text: '查看设置', retryOptions: { replaceMessageId: 'reply', retrySourceUserMessageId: 'user' },
    activeRequestRef: { current: null }, conversationHistoryCache: new Map(), buildRetryConversationHistory: () => [],
    mutateSession: (_id, update) => { session = update(session); },
    replacePendingWithResult: vi.fn(), readContext: vi.fn(), platform: 'web', debugMode: false,
    setActiveRequestId: (value) => { activeId = typeof value === 'function' ? value(activeId) : value; },
    setIsLoading: (value) => { loading = value; }, setInputText: vi.fn(), setIsHistoryPanelOpen: vi.fn(),
    setIsPersonaPanelOpen: vi.fn(), getRetryableAIErrorMessage: String
  };
  return { options, getLoading: () => loading, getActiveId: () => activeId };
};

beforeEach(() => {
  resolvers.length = 0;
  vi.mocked(runSettingsAssistantTurn).mockReset().mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
});

describe('settings assistant foreground lifecycle', () => {
  it('does not submit twice before React applies its loading state', async () => {
    const { options } = fixture();
    const pending = runSettingsAssistantChatTurn(options);
    await runSettingsAssistantChatTurn(options);
    expect(runSettingsAssistantTurn).toHaveBeenCalledOnce();
    resolvers[0]('查询完成');
    await pending;
  });

  it('leaves a replacement request intact when a cancelled request resolves late', async () => {
    const { options, getLoading, getActiveId } = fixture();
    const old = runSettingsAssistantChatTurn(options);
    options.activeRequestRef.current!.controller.abort();
    options.activeRequestRef.current = null;
    const current = runSettingsAssistantChatTurn(options);
    const newController = options.activeRequestRef.current!.controller;
    resolvers[0]('旧回复');
    await old;
    expect(options.activeRequestRef.current?.controller).toBe(newController);
    expect(getLoading()).toBe(true);
    expect(getActiveId()).toBe('reply');
    expect(options.replacePendingWithResult).not.toHaveBeenCalled();
    resolvers[1]('新回复');
    await current;
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', 'reply', '新回复', { debugSections: [] });
    expect(options.activeRequestRef.current).toBeNull();
    expect(getLoading()).toBe(false);
  });
});

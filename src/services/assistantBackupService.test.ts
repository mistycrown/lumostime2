/**
 * @file assistantBackupService.test.ts
 * @updated 2026-11-22: Verifies debug snapshots are excluded from background-history export.
 * @updated 2026-11-15: Rejects malformed and unconfirmed empty chat restores before changing local AI data.
 * @updated 2026-11-11: Covers canonical backup precedence over stale legacy memory and Dream copies.
 * @input Mocked AI storage and unified AI backup payloads
 * @output Regression coverage for AI persona, prompt block, shortcut, and memory backup and live restore notifications
 * @pos Test (AI Backup)
 * @description Verifies that global AI chat state round-trips through the main backup and notifies mounted chat interfaces after restore.
 * @updated 2026-10-05: Exercises real assistant config persistence to verify device-local enablement across backup and legacy restore.
 * @updated 2026-09-03: Added persona and long-term memory cloud-sync backup and restore regression coverage.
 * @updated 2026-09-21: Added independent shortcut backup and restore coverage.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => false)
  }
}));

vi.mock('../plugins/AssistantAgentPlugin', () => ({
  default: {
    syncNativeAIConfig: vi.fn()
  }
}));

vi.mock('../components/ai-chat/AIBackfillChatInitialization', () => ({
  ACTIVE_SESSION_KEY: 'test_active_session',
  CHAT_CUSTOM_PROMPT_BLOCKS_KEY: 'test_custom_prompt_blocks',
  CHAT_SHORTCUTS_KEY: 'test_shortcuts',
  CHAT_PERSONAS_KEY: 'test_personas',
  CHAT_SESSIONS_KEY: 'test_sessions',
  DEBUG_MODE_KEY: 'test_debug_mode',
  USER_PROFILE_KEY: 'test_user_profile'
}));

vi.mock('./aiService', () => ({
  aiService: {
    getCurrentPreset: vi.fn(() => ({
      id: 'preset-1',
      name: 'Preset',
      config: { provider: 'openai', apiKey: 'secret', modelName: 'model-1' }
    })),
    getPresets: vi.fn(() => [{
      id: 'preset-1',
      name: 'Preset',
      config: { provider: 'openai', apiKey: 'secret', modelName: 'model-1' }
    }])
  }
}));

vi.mock('./assistantMemoryService', () => ({
  assistantMemoryService: {
    getMemory: vi.fn(() => ({})),
    saveMemory: vi.fn()
  }
}));

vi.mock('./assistantLetterService', () => ({
  assistantLetterService: {
    listLetters: vi.fn(() => []),
    replaceLetters: vi.fn()
  }
}));

vi.mock('./assistantOrchestratorService', () => ({
  assistantOrchestratorService: {
    getAssistantDecisionEventName: vi.fn(() => 'test:assistant-updated'),
    getBackgroundCallHistoryStorageKey: vi.fn(() => 'test_background_history'),
    listBackgroundCallHistory: vi.fn(() => [])
  }
}));

vi.mock('./assistantReminderQueueService', () => ({
  assistantReminderQueueService: {
    listReminders: vi.fn(() => []),
    saveReminders: vi.fn()
  }
}));

vi.mock('./assistantScheduledTaskService', () => ({
  assistantScheduledTaskService: {
    listTasks: vi.fn(() => []),
    saveTasks: vi.fn(),
    syncScheduledTaskReminders: vi.fn()
  }
}));

vi.mock('./dreamService', () => ({
  dreamService: {
    getState: vi.fn(() => ({})),
    saveState: vi.fn()
  }
}));

import {
  ASSISTANT_CHAT_RESTORED_EVENT,
  type AssistantChatRestoredDetail
} from '../utils/aiBackupChange';
import { assistantMemoryService } from './assistantMemoryService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { assistantBackupService } from './assistantBackupService';
import { assistantOrchestratorService } from './assistantOrchestratorService';
import { dreamService } from './dreamService';
import { aiChatStorageService } from './aiChatStorageService';

const createLocalStorageMock = () => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear()
  };
};

describe('assistantBackupService AI chat state', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
    Object.defineProperty(globalThis, 'window', {
      value: new EventTarget(),
      configurable: true
    });
    vi.mocked(assistantMemoryService.getMemory).mockReset().mockReturnValue({} as any);
    vi.mocked(assistantMemoryService.saveMemory).mockReset();
    vi.mocked(assistantOrchestratorService.listBackgroundCallHistory).mockReset().mockReturnValue([]);
  });

  const seedLocalChat = () => {
    const sessions = [{ id: 'local-session', personaId: 'local-persona', messages: [{ id: 'message-1', role: 'user', content: 'Keep my conversation.', createdAt: 1 }] }];
    const personas = [{ id: 'local-persona', name: 'My persona' }];
    aiChatStorageService.setSessions(sessions);
    localStorage.setItem('test_personas', JSON.stringify(personas));
    localStorage.setItem('test_active_session', 'local-session');
    return { sessions, personas };
  };

  it.each([
    { sessions: [], personas: [] },
    { sessions: [{ id: 'placeholder', messages: [] }], personas: [{ id: 'builtin-default', name: 'Default', isBuiltIn: true }] }
  ])('preserves local chat and personas when an unconfirmed restore resets them', async (chat) => {
    const original = seedLocalChat();
    const restored = vi.fn();
    window.addEventListener(ASSISTANT_CHAT_RESTORED_EVENT, restored);

    await expect(assistantBackupService.applyBackupPayload({
      chat: { ...chat, activeSessionId: '' },
      assistant: { memory: { version: 1, profileMemory: ['Do not apply partially.'] } }
    })).rejects.toThrow();

    expect(aiChatStorageService.getSessions()).toEqual(original.sessions);
    expect(JSON.parse(localStorage.getItem('test_personas') || '[]')).toEqual(original.personas);
    expect(localStorage.getItem('test_active_session')).toBe('local-session');
    expect(assistantMemoryService.saveMemory).not.toHaveBeenCalled();
    expect(restored).not.toHaveBeenCalled();
  });

  it.each([
    { sessions: null },
    { sessions: 'invalid' },
    { sessions: [{}] },
    { sessions: [{ id: 'bad-session', messages: {} }] },
    { sessions: [{ id: 'bad-session', messages: [{ id: 'message', role: 'user', content: 'Invalid tone', createdAt: 1, tone: 'invalid' }] }] },
    { personas: {} },
    { personas: [null] },
    { personas: [{ id: 'invalid-persona' }] },
    { personas: [{ id: 'invalid-persona', name: 'Invalid', isBuiltIn: 'false' }] }
  ])('rejects malformed chat fields even for an explicitly requested replacement', async (chat) => {
    const original = seedLocalChat();

    await expect(assistantBackupService.applyBackupPayload({ chat }, { mode: 'replace' })).rejects.toThrow();

    expect(aiChatStorageService.getSessions()).toEqual(original.sessions);
    expect(JSON.parse(localStorage.getItem('test_personas') || '[]')).toEqual(original.personas);
  });

  it('allows an explicit replacement to clear chats and custom personas', async () => {
    seedLocalChat();

    await assistantBackupService.applyBackupPayload({ chat: { sessions: [], personas: [], activeSessionId: '' } }, { mode: 'replace' });

    expect(aiChatStorageService.getSessions()).toEqual([]);
    expect(JSON.parse(localStorage.getItem('test_personas') || '[]')).toEqual([]);
    expect(localStorage.getItem('test_active_session')).toBeNull();
  });

  it('protects custom personas even when the incoming backup has chat sync disabled', async () => {
    const original = seedLocalChat();

    await expect(assistantBackupService.applyBackupPayload({ chat: { chatSyncEnabled: false, sessions: [], personas: [] } })).rejects.toThrow();

    expect(aiChatStorageService.getSessions()).toEqual(original.sessions);
    expect(JSON.parse(localStorage.getItem('test_personas') || '[]')).toEqual(original.personas);
  });

  it.each([true, false])('excludes local enablement (%s) while backing up other assistant settings', (enabled) => {
    assistantAgentConfigService.saveConfig({ enabled, minCheckinMinutes: 30, letterEnabled: true });

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.assistant.agentConfig).not.toHaveProperty('enabled');
    expect(payload.assistant.agentConfig).toEqual(expect.objectContaining({ minCheckinMinutes: 30, letterEnabled: true }));
    expect(assistantAgentConfigService.getConfig().enabled).toBe(enabled);
  });

  it.each([true, false])('preserves local enablement (%s) when a legacy backup contains the opposite switch', async (enabled) => {
    assistantAgentConfigService.saveConfig({ enabled });

    await assistantBackupService.applyBackupPayload({
      assistant: { agentConfig: { enabled: !enabled, minCheckinMinutes: 25, longTermMemoryEnabled: false } }
    });

    expect(assistantAgentConfigService.getConfig()).toEqual(expect.objectContaining({
      enabled, minCheckinMinutes: 25, longTermMemoryEnabled: false
    }));
  });

  it('keeps a new device disabled when restoring an enabled legacy backup', async () => {
    await assistantBackupService.applyBackupPayload({
      assistant: { agentConfig: { enabled: true, letterFrequencyDays: 5 } }
    });

    expect(assistantAgentConfigService.getConfig()).toEqual(expect.objectContaining({ enabled: false, letterFrequencyDays: 5 }));
  });

  it('round-trips shared settings between devices while preserving the receiving switch', async () => {
    assistantAgentConfigService.saveConfig({ enabled: false, minCheckinMinutes: 25 });
    const payload = assistantBackupService.buildBackupPayload();
    localStorage.clear();
    assistantAgentConfigService.saveConfig({ enabled: true });

    await assistantBackupService.applyBackupPayload(payload);

    expect(assistantAgentConfigService.getConfig()).toEqual(expect.objectContaining({ enabled: true, minCheckinMinutes: 25 }));
  });

  it('includes every global custom prompt block in the unified backup payload', () => {
    const blocks = [
      { id: 'block-1', title: 'Language', content: 'Reply in Chinese.', enabled: true },
      { id: 'block-2', title: 'Format', content: 'Keep replies concise.', enabled: false }
    ];
    localStorage.setItem('test_custom_prompt_blocks', JSON.stringify(blocks));

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.chat.customPromptBlocks).toEqual(blocks);
  });

  it('keeps shortcuts separate from custom prompt blocks in the unified backup payload', () => {
    const blocks = [{ id: 'block-1', title: 'Persona', content: 'Use Chinese.', enabled: true }];
    const shortcuts = [{ id: 'shortcut-1', title: '整理今天', content: '帮我整理今天的记录。', enabled: true }];
    localStorage.setItem('test_custom_prompt_blocks', JSON.stringify(blocks));
    localStorage.setItem('test_shortcuts', JSON.stringify(shortcuts));

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.chat.customPromptBlocks).toEqual(blocks);
    expect(payload.chat.shortcuts).toEqual(shortcuts);
  });

  it('includes personas and long-term memory in the unified backup payload', () => {
    const personas = [{ id: 'persona-1', name: 'Cloud persona' }];
    const memory = { version: 1, profileMemory: ['Prefers concise answers'] };
    localStorage.setItem('test_personas', JSON.stringify(personas));
    vi.mocked(assistantMemoryService.getMemory).mockReturnValue(memory as any);

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.chat.personas).toEqual(personas);
    expect(payload.assistant.memory).toBeUndefined();
    expect(payload.memoryLibrary?.version).toBe(2);
    expect(payload.dream).toBeUndefined();
  });

  it('does not reimport legacy memory or deleted Dream categories when a canonical backup is restored', async () => {
    const library = assistantBackupService.buildBackupPayload().memoryLibrary!;
    await assistantBackupService.applyBackupPayload({
      memoryLibrary: library,
      assistant: { memory: { version: 1, profileMemory: ['已删除的旧记忆'] } },
      dream: { version: 1, topics: [{ id: 'deleted-topic', title: '已删除的旧方面' }], entries: [] }
    });
    expect(assistantMemoryService.saveMemory).not.toHaveBeenCalled();
    expect(dreamService.saveState).not.toHaveBeenCalled();
  });

  it('includes chat sessions and background history by default', () => {
    const sessions = [{ id: 'session-1', messages: [{ id: 'message-1', role: 'user', content: 'hello' }] }];
    const history = [{ id: 'history-1', triggerType: 'checkin', debugExchange: { request: { body: {} } } }];
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify(sessions));
    vi.mocked(assistantOrchestratorService.listBackgroundCallHistory).mockReturnValue(history as any);

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.chat.chatSyncEnabled).toBe(true);
    expect(payload.chat.sessions).toEqual(sessions);
    expect(payload.assistant.backgroundCallHistory).toEqual([{ id: 'history-1', triggerType: 'checkin' }]);
  });

  it('excludes chat sessions and history when chat sync is disabled', () => {
    localStorage.setItem('lumostime_ai_chat_sync_enabled_v1', 'false');
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify([{ id: 'local-session' }]));
    vi.mocked(assistantOrchestratorService.listBackgroundCallHistory).mockReturnValue([{ id: 'local-history' }] as any);

    const payload = assistantBackupService.buildBackupPayload();

    expect(payload.chat.chatSyncEnabled).toBe(false);
    expect(payload.chat.sessions).toEqual([]);
    expect(payload.chat.activeSessionId).toBe('');
    expect(payload.assistant.backgroundCallHistory).toEqual([]);
  });

  it('does not clear local chat history when restoring a payload with chat sync disabled', async () => {
    const sessions = [{ id: 'local-session', messages: [{ id: 'message-1' }] }];
    localStorage.setItem('lumostime_ai_chat_sessions_v1', JSON.stringify(sessions));

    await assistantBackupService.applyBackupPayload({
      chat: {
        chatSyncEnabled: false,
        sessions: [],
        activeSessionId: ''
      }
    });

    expect(JSON.parse(localStorage.getItem('lumostime_ai_chat_sessions_v1') || '[]')).toEqual(sessions);
  });

  it('restores prompt blocks and emits the live chat restore event', async () => {
    const blocks = [
      { id: 'block-cloud', title: 'Cloud', content: 'Restored content.', enabled: true }
    ];
    const restoredEvent = vi.fn<(event: Event) => void>();
    window.addEventListener(ASSISTANT_CHAT_RESTORED_EVENT, restoredEvent);

    const personas = [{ id: 'persona-cloud', name: 'Cloud persona' }];
    const memory = { version: 1, profileMemory: ['Cloud memory'] };
    vi.mocked(assistantMemoryService.getMemory).mockReturnValue(memory as any);
    await assistantBackupService.applyBackupPayload({
      chat: {
        customPromptBlocks: blocks,
        personas
      },
      assistant: { memory }
    });

    expect(JSON.parse(localStorage.getItem('test_custom_prompt_blocks') || '[]')).toEqual(blocks);
    expect(restoredEvent).toHaveBeenCalledTimes(1);
    const event = restoredEvent.mock.calls[0][0] as CustomEvent<AssistantChatRestoredDetail>;
    expect(event.detail.customPromptBlocks).toEqual(blocks);
    expect(event.detail.personas).toEqual(personas);
    expect(event.detail.memory).toEqual(memory);
    expect(assistantMemoryService.saveMemory).toHaveBeenCalledWith(memory);
  });

  it('restores shortcuts independently and emits them in the live chat restore event', async () => {
    const shortcuts = [{ id: 'shortcut-cloud', title: '整理今天', content: '帮我整理今天的记录。', enabled: true }];
    const restoredEvent = vi.fn<(event: Event) => void>();
    window.addEventListener(ASSISTANT_CHAT_RESTORED_EVENT, restoredEvent);

    await assistantBackupService.applyBackupPayload({
      chat: { shortcuts }
    });

    expect(JSON.parse(localStorage.getItem('test_shortcuts') || '[]')).toEqual(shortcuts);
    const event = restoredEvent.mock.calls[0][0] as CustomEvent<AssistantChatRestoredDetail>;
    expect(event.detail.shortcuts).toEqual(shortcuts);
  });

  it('preserves local persona and prompt state when an older backup omits those fields', async () => {
    const localPersonas = [{ id: 'local-persona', name: 'Local persona' }];
    const localBlocks = [{ id: 'local-block', title: 'Local', content: 'Keep me.', enabled: true }];
    localStorage.setItem('test_personas', JSON.stringify(localPersonas));
    localStorage.setItem('test_custom_prompt_blocks', JSON.stringify(localBlocks));
    const restoredEvent = vi.fn<(event: Event) => void>();
    window.addEventListener(ASSISTANT_CHAT_RESTORED_EVENT, restoredEvent);

    await assistantBackupService.applyBackupPayload({ chat: { sessions: [] } });

    expect(JSON.parse(localStorage.getItem('test_personas') || '[]')).toEqual(localPersonas);
    expect(JSON.parse(localStorage.getItem('test_custom_prompt_blocks') || '[]')).toEqual(localBlocks);
    const event = restoredEvent.mock.calls[0][0] as CustomEvent<AssistantChatRestoredDetail>;
    expect(event.detail).not.toHaveProperty('personas');
    expect(event.detail).not.toHaveProperty('customPromptBlocks');
  });
});

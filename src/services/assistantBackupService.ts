/**
 * @file assistantBackupService.ts
 * @updated 2026-11-22: Excludes local debug snapshots from exports and cloud payloads.
 * @updated 2026-11-19: Includes source and message counts when backup validation blocks an AI chat reset.
 * @updated 2026-11-15: Validates chat restores before any mutation and requires explicit replacement for empty/default resets.
 * @updated 2026-11-11: Exports only canonical memory and imports old memory/Dream payloads only when no canonical library exists in the backup.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @input Local AI chat, assistant-agent, Dream, and preset storage state
 * @output Unified AI backup payloads plus restore helpers for export/import/cloud sync
 * @pos Service (AI Backup)
 * @description Centralizes all AI-related data that should travel inside the app's main backup JSON, while explicitly excluding API keys and preserving any compatible local keys during restore.
 * @updated 2026-10-05: Excludes background assistant enablement from backups and preserves the local switch when restoring legacy payloads.
 * @updated 2026-09-03: Dispatches a dedicated chat-restore event with persona, prompt block, and memory state so mounted chat UIs cannot overwrite restored cloud data with stale state.
 * @updated 2026-09-14: Filters chat sessions and background history from unified backups when chat sync is disabled, without clearing local history on restore.
 * @updated 2026-07-04: Added assistant-letter export and restore so scheduled AI letters travel inside the unified backup payload.
 * @updated 2026-05-17: Added unified AI backup export/restore helpers covering chat sessions, persona settings, background assistant state, Dream state, and sanitized AI presets.
 */

import { Capacitor } from '@capacitor/core';
import AssistantAgent from '../plugins/AssistantAgentPlugin';
import {
  ASSISTANT_CHAT_RESTORED_EVENT,
  type AssistantChatRestoredDetail
} from '../utils/aiBackupChange';
import {
  ACTIVE_SESSION_KEY,
  CHAT_CUSTOM_PROMPT_BLOCKS_KEY,
  CHAT_SHORTCUTS_KEY,
  CHAT_PERSONAS_KEY,
  DEBUG_MODE_KEY,
  USER_PROFILE_KEY
} from '../components/ai-chat/AIBackfillChatInitialization';
import { aiService, type AIConfig, type AIPreset } from './aiService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { assistantMemoryService } from './assistantMemoryService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import type { MemoryLibrary } from '../types/assistantMemory';
import type { MemoryDreamRun } from '../types/assistantMemory';
import { assistantLetterService } from './assistantLetterService';
import { assistantOrchestratorService } from './assistantOrchestratorService';
import { assistantReminderQueueService } from './assistantReminderQueueService';
import { assistantScheduledTaskService } from './assistantScheduledTaskService';
import { dreamService } from './dreamService';
import { aiChatStorageService } from './aiChatStorageService';
import { AIChatRestoreError, getAIChatRestoreIssue, getBackupChatCounts } from '../utils/aiChatRestoreSafety';
import { logAIChatDiagnostic } from '../utils/aiChatDiagnostics';
import { stripAIStorageDebugData } from '../utils/aiStorageDebugBudget';

const AI_CONFIG_KEY = 'lumostime_ai_config';
const AI_PRESETS_KEY = 'lumostime_ai_presets';
const AI_CURRENT_PRESET_KEY = 'lumostime_ai_current_preset';
const CHAT_SYNC_ENABLED_STORAGE_KEY = 'lumostime_ai_chat_sync_enabled_v1';

type SanitizedAIConfig = Omit<AIConfig, 'apiKey'>;
type AIBackupRestoreOptions = { mode?: 'merge' | 'replace'; source?: 'backup_restore' | 'cloud_restore' };

interface SanitizedAIPreset {
  id: string;
  name: string;
  config: SanitizedAIConfig;
}

interface AIBackupPresetState {
  presets: SanitizedAIPreset[];
  currentPresetId: string;
}

interface AIBackupChatState {
  sessions: unknown[];
  chatSyncEnabled: boolean;
  activeSessionId: string;
  personas: unknown[];
  customPromptBlocks: unknown[];
  shortcuts: unknown[];
  debugMode: boolean;
  userProfile: unknown;
}

interface AIBackupAssistantState {
  agentConfig: unknown;
  memory?: unknown;
  reminders: unknown[];
  scheduledTasks: unknown[];
  backgroundCallHistory: unknown[];
  letters: unknown[];
}

export interface AIBackupPayload {
  memoryLibrary?: MemoryLibrary;
  memoryMigrationSnapshot?: unknown;
  memoryDreamRuns?: MemoryDreamRun[];
  version: 1;
  exportedAt: string;
  chat: AIBackupChatState;
  presets: AIBackupPresetState;
  assistant: AIBackupAssistantState;
  dream?: unknown;
}

const safeParseJson = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error('[assistantBackupService] Failed to parse JSON', error);
    return fallback;
  }
};

const hasOwn = (value: unknown, key: string): boolean => (
  Boolean(value)
  && typeof value === 'object'
  && Object.prototype.hasOwnProperty.call(value, key)
);

const isChatSyncEnabled = (): boolean => (
  localStorage.getItem(CHAT_SYNC_ENABLED_STORAGE_KEY) !== 'false'
);

const sanitizeAIConfig = (config: AIConfig): SanitizedAIConfig => ({
  provider: config.provider,
  ...(config.baseUrl ? { baseUrl: config.baseUrl } : {}),
  modelName: config.modelName
});

const sanitizeAIPreset = (preset: AIPreset): SanitizedAIPreset => ({
  id: preset.id,
  name: preset.name,
  config: sanitizeAIConfig(preset.config)
});

const normalizeSanitizedAIConfig = (value: unknown): SanitizedAIConfig | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Partial<SanitizedAIConfig>;
  const provider = candidate.provider === 'gemini' ? 'gemini' : candidate.provider === 'openai' ? 'openai' : '';
  const modelName = typeof candidate.modelName === 'string' ? candidate.modelName.trim() : '';
  const baseUrl = typeof candidate.baseUrl === 'string' ? candidate.baseUrl.trim() : '';
  if (!provider || !modelName) {
    return null;
  }

  return {
    provider,
    ...(baseUrl ? { baseUrl } : {}),
    modelName
  };
};

const normalizeSanitizedAIPreset = (value: unknown): SanitizedAIPreset | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Partial<SanitizedAIPreset>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
  const config = normalizeSanitizedAIConfig(candidate.config);
  if (!id || !name || !config) {
    return null;
  }

  return {
    id,
    name,
    config
  };
};

const readSanitizedPresetStateFromBackup = (value: unknown): AIBackupPresetState | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Partial<AIBackupPresetState>;
  const presets = Array.isArray(candidate.presets)
    ? candidate.presets
      .map(normalizeSanitizedAIPreset)
      .filter((item): item is SanitizedAIPreset => Boolean(item))
    : [];
  const currentPresetId = typeof candidate.currentPresetId === 'string'
    ? candidate.currentPresetId.trim()
    : '';

  if (presets.length === 0) {
    return null;
  }

  return {
    presets,
    currentPresetId
  };
};

const restoreSanitizedPresetState = async (value: unknown): Promise<void> => {
  const incomingState = readSanitizedPresetStateFromBackup(value);
  if (!incomingState) {
    return;
  }

  const existingPresets = aiService.getPresets();
  const existingPresetMap = new Map(existingPresets.map((preset) => [preset.id, preset]));
  const nextPresets: AIPreset[] = incomingState.presets.map((preset) => {
    const existingPreset = existingPresetMap.get(preset.id);
    return {
      id: preset.id,
      name: preset.name,
      config: {
        provider: preset.config.provider,
        apiKey: existingPreset?.config.apiKey || '',
        ...(preset.config.baseUrl ? { baseUrl: preset.config.baseUrl } : {}),
        modelName: preset.config.modelName
      }
    };
  });
  const resolvedCurrentPresetId = nextPresets.some((preset) => preset.id === incomingState.currentPresetId)
    ? incomingState.currentPresetId
    : nextPresets[0].id;
  const currentPreset = nextPresets.find((preset) => preset.id === resolvedCurrentPresetId) || nextPresets[0];

  localStorage.setItem(AI_PRESETS_KEY, JSON.stringify(nextPresets));
  localStorage.setItem(AI_CURRENT_PRESET_KEY, resolvedCurrentPresetId);
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(currentPreset.config));

  if (Capacitor.isNativePlatform()) {
    try {
      await AssistantAgent.syncNativeAIConfig(currentPreset.config);
    } catch (error) {
      console.error('[assistantBackupService] Failed to sync restored native AI config', error);
    }
  }
};

const dispatchAssistantChatRestored = (detail: AssistantChatRestoredDetail): void => {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new CustomEvent(assistantOrchestratorService.getAssistantDecisionEventName()));
  window.dispatchEvent(new CustomEvent<AssistantChatRestoredDetail>(ASSISTANT_CHAT_RESTORED_EVENT, {
    detail
  }));
};

export const assistantBackupService = {
  assertCanApplyBackupPayload(
    value: unknown,
    options: AIBackupRestoreOptions = {}
  ): void {
    const local = {
      chat: {
        chatSyncEnabled: isChatSyncEnabled(),
        sessions: aiChatStorageService.getSessions(),
        personas: safeParseJson<unknown>(localStorage.getItem(CHAT_PERSONAS_KEY), [])
      }
    };
    const issue = getAIChatRestoreIssue(local, value);
    if (issue && (issue === 'invalid_chat' || options.mode !== 'replace')) {
      logAIChatDiagnostic({
        source: options.source ?? 'backup_restore',
        reason: issue,
        outcome: 'blocked',
        before: getBackupChatCounts(local),
        after: getBackupChatCounts(value)
      });
      throw new AIChatRestoreError(issue);
    }
  },

  buildBackupPayload(): AIBackupPayload {
    const currentPreset = aiService.getCurrentPreset();
    return {
      version: 1,
      memoryLibrary: assistantMemoryLibraryService.getLibrary(),
      memoryMigrationSnapshot: assistantMemoryLibraryService.getMigrationSnapshot(),
      memoryDreamRuns: stripAIStorageDebugData(dreamService.listRuns?.() || [], 'runs'),
      exportedAt: new Date().toISOString(),
      chat: {
        sessions: isChatSyncEnabled() ? stripAIStorageDebugData(aiChatStorageService.getSessions(), 'sessions') : [],
        chatSyncEnabled: isChatSyncEnabled(),
        activeSessionId: isChatSyncEnabled() ? localStorage.getItem(ACTIVE_SESSION_KEY) || '' : '',
        personas: safeParseJson<unknown[]>(localStorage.getItem(CHAT_PERSONAS_KEY), []),
        customPromptBlocks: safeParseJson<unknown[]>(localStorage.getItem(CHAT_CUSTOM_PROMPT_BLOCKS_KEY), []),
        shortcuts: safeParseJson<unknown[]>(localStorage.getItem(CHAT_SHORTCUTS_KEY), []),
        debugMode: localStorage.getItem(DEBUG_MODE_KEY) === 'true',
        userProfile: safeParseJson<unknown>(localStorage.getItem(USER_PROFILE_KEY), null)
      },
      presets: {
        presets: aiService.getPresets().map(sanitizeAIPreset),
        currentPresetId: currentPreset.id
      },
      assistant: {
        agentConfig: assistantAgentConfigService.getSyncableConfig(),
        reminders: assistantReminderQueueService.listReminders(),
        scheduledTasks: assistantScheduledTaskService.listTasks(),
        backgroundCallHistory: isChatSyncEnabled()
          ? stripAIStorageDebugData(assistantOrchestratorService.listBackgroundCallHistory(), 'history')
          : [],
        letters: assistantLetterService.listLetters()
      }
    };
  },

  async applyBackupPayload(
    value: unknown,
    options: AIBackupRestoreOptions = {}
  ): Promise<void> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return;
    }

    await aiChatStorageService.flush();
    this.assertCanApplyBackupPayload(value, options);

    const payload = value as Partial<AIBackupPayload>;
    if (payload.memoryLibrary) {
      if (options.mode === 'replace') assistantMemoryLibraryService.replaceLibrary(payload.memoryLibrary);
      else assistantMemoryLibraryService.mergeLibrary(payload.memoryLibrary);
    }
    if (payload.memoryMigrationSnapshot) assistantMemoryLibraryService.restoreMigrationSnapshot(payload.memoryMigrationSnapshot);
    if (Array.isArray(payload.memoryDreamRuns)) dreamService.restoreRuns?.(payload.memoryDreamRuns);
    let restoredCustomPromptBlocks: unknown[] | null = null;
    let restoredShortcuts: unknown[] | null = null;
    let restoredPersonas: unknown[] | null = null;
    let restoredMemory: unknown = undefined;
    let shouldRestoreChatHistory = true;

    if (payload.chat && typeof payload.chat === 'object') {
      const chat = payload.chat as Partial<AIBackupChatState>;
      const incomingChatSyncEnabled = chat.chatSyncEnabled !== false;
      const localChatSyncEnabled = isChatSyncEnabled();
      shouldRestoreChatHistory = incomingChatSyncEnabled && localChatSyncEnabled;
      if (hasOwn(chat, 'sessions') && shouldRestoreChatHistory) {
        aiChatStorageService.setSessions(Array.isArray(chat.sessions) ? chat.sessions : [], options.source ?? 'backup_restore');
      }
      if (hasOwn(chat, 'activeSessionId') && shouldRestoreChatHistory) {
        const activeSessionId = typeof chat.activeSessionId === 'string' ? chat.activeSessionId.trim() : '';
        if (activeSessionId) {
          localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
        } else {
          localStorage.removeItem(ACTIVE_SESSION_KEY);
        }
      }
      if (hasOwn(chat, 'personas')) {
        restoredPersonas = Array.isArray(chat.personas) ? chat.personas : [];
        localStorage.setItem(CHAT_PERSONAS_KEY, JSON.stringify(restoredPersonas));
      }
      if (hasOwn(chat, 'customPromptBlocks')) {
        restoredCustomPromptBlocks = Array.isArray(chat.customPromptBlocks) ? chat.customPromptBlocks : [];
        localStorage.setItem(CHAT_CUSTOM_PROMPT_BLOCKS_KEY, JSON.stringify(restoredCustomPromptBlocks));
      }
      if (hasOwn(chat, 'shortcuts')) {
        restoredShortcuts = Array.isArray(chat.shortcuts) ? chat.shortcuts : [];
        localStorage.setItem(CHAT_SHORTCUTS_KEY, JSON.stringify(restoredShortcuts));
      }
      if (hasOwn(chat, 'debugMode')) {
        localStorage.setItem(DEBUG_MODE_KEY, String(chat.debugMode === true));
      }
      if (hasOwn(chat, 'userProfile')) {
        localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(chat.userProfile ?? null));
      }
    }

    await restoreSanitizedPresetState(payload.presets);

    if (payload.assistant && typeof payload.assistant === 'object') {
      const assistant = payload.assistant as Partial<AIBackupAssistantState>;
      if (hasOwn(assistant, 'agentConfig') && assistant.agentConfig && typeof assistant.agentConfig === 'object') {
        assistantAgentConfigService.saveConfig({
          ...assistant.agentConfig,
          enabled: assistantAgentConfigService.getConfig().enabled
        });
      }
      if (!payload.memoryLibrary && hasOwn(assistant, 'memory') && assistant.memory && typeof assistant.memory === 'object') {
        assistantMemoryService.saveMemory(assistant.memory as any);
        restoredMemory = assistantMemoryService.getMemory();
      }
      if (hasOwn(assistant, 'scheduledTasks')) {
        assistantScheduledTaskService.saveTasks(Array.isArray(assistant.scheduledTasks) ? assistant.scheduledTasks as any[] : []);
      }
      if (hasOwn(assistant, 'reminders')) {
        assistantReminderQueueService.saveReminders(Array.isArray(assistant.reminders) ? assistant.reminders as any[] : []);
      }
      if (hasOwn(assistant, 'scheduledTasks') || hasOwn(assistant, 'reminders')) {
        assistantScheduledTaskService.syncScheduledTaskReminders();
      }
      if (hasOwn(assistant, 'backgroundCallHistory') && shouldRestoreChatHistory) {
        aiChatStorageService.setBackgroundHistory(
          Array.isArray(assistant.backgroundCallHistory) ? assistant.backgroundCallHistory : []
        );
      }
      if (hasOwn(assistant, 'letters')) {
        assistantLetterService.replaceLetters(Array.isArray(assistant.letters) ? assistant.letters as any[] : []);
      }
    }

    if (!payload.memoryLibrary && hasOwn(payload, 'dream') && payload.dream && typeof payload.dream === 'object') {
      dreamService.saveState(payload.dream as any);
    }

    await aiChatStorageService.flush();
    dispatchAssistantChatRestored({
      ...(restoredCustomPromptBlocks ? { customPromptBlocks: restoredCustomPromptBlocks } : {}),
      ...(restoredShortcuts ? { shortcuts: restoredShortcuts } : {}),
      ...(restoredPersonas ? { personas: restoredPersonas } : {}),
      ...(restoredMemory !== undefined ? { memory: restoredMemory } : {})
    });
  }
};

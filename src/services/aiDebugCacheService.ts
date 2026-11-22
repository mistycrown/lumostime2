/**
 * @file aiDebugCacheService.ts
 * @updated 2026-11-22: Includes Android native diagnostics in explicit cache cleanup.
 * @input Persisted chat, background history and memory organizer records
 * @output Independent removal of request snapshots with business records preserved
 * @pos Service (AI Diagnostics)
 * @updated 2026-11-22: Adds a durable debug-cache clear operation.
 */
import { Capacitor } from '@capacitor/core';
import AssistantAgent from '../plugins/AssistantAgentPlugin';
import { aiChatStorageService } from './aiChatStorageService';
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { stripAIStorageDebugData } from '../utils/aiStorageDebugBudget';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';

export const aiDebugCacheService = {
  async clear(): Promise<void> {
    await aiChatStorageService.flush();
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      await AssistantAgent.clearDiagnostics();
    }
    aiChatStorageService.setSessions(stripAIStorageDebugData(aiChatStorageService.getSessions(), 'sessions'));
    aiChatStorageService.setBackgroundHistory(stripAIStorageDebugData(aiChatStorageService.getBackgroundHistory(), 'history'));
    assistantMemoryDreamService.clearDebugCache();
    await aiChatStorageService.flush();
    notifyAIBackupDataChanged();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('lumostime:assistant-chat-updated'));
  }
};

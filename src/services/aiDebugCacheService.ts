/**
 * @file aiDebugCacheService.ts
 * @updated 2026-11-22: Counts and clears diagnostics from local and Android storage.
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

const countStoredDebugEntries = (records: unknown[], kind: 'sessions' | 'history' | 'runs'): number => {
  if (kind === 'sessions') {
    return records.reduce<number>((count, session) => {
      if (!session || typeof session !== 'object' || !Array.isArray((session as { messages?: unknown[] }).messages)) return count;
      return count + (session as { messages: Array<{ debugSections?: unknown }> }).messages.reduce((messageCount, message) => (
        messageCount + (Array.isArray(message.debugSections) ? message.debugSections.length : 0)
      ), 0);
    }, 0);
  }
  return records.reduce<number>((count, record) => {
    if (!record || typeof record !== 'object') return count;
    const candidate = record as { debugExchange?: unknown; debugExchanges?: unknown };
    if (kind === 'history') return count + (candidate.debugExchange ? 1 : 0);
    return count + (Array.isArray(candidate.debugExchanges) ? candidate.debugExchanges.length : 0);
  }, 0);
};

export const aiDebugCacheService = {
  async clear(): Promise<number> {
    await aiChatStorageService.flush();
    const sessions = aiChatStorageService.getSessions();
    const history = aiChatStorageService.getBackgroundHistory();
    const runs = assistantMemoryDreamService.listRuns();
    let count = countStoredDebugEntries(sessions, 'sessions')
      + countStoredDebugEntries(history, 'history')
      + countStoredDebugEntries(runs, 'runs');
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      const diagnostics = await AssistantAgent.listDiagnostics();
      count += diagnostics.entries.filter(entry => Boolean(
        entry.context?.requestBodyJson || entry.context?.responseBodyJson
      )).length;
      await AssistantAgent.clearDiagnostics();
    }
    aiChatStorageService.setSessions(stripAIStorageDebugData(sessions, 'sessions'));
    aiChatStorageService.setBackgroundHistory(stripAIStorageDebugData(history, 'history'));
    assistantMemoryDreamService.clearDebugCache();
    await aiChatStorageService.flush();
    notifyAIBackupDataChanged();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('lumostime:assistant-chat-updated'));
    return count;
  }
};

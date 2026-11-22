/**
 * @file aiDebugCacheService.test.ts
 * @updated 2026-11-22: Checks record counts and Android diagnostic cleanup coverage.
 * @input Persisted diagnostic snapshots with business records
 * @output Cache cleanup and persistence regression checks
 * @pos Test (AI Diagnostics)
 * @updated 2026-11-22: Verifies cleanup preserves organizer history and chat messages.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { aiDebugCacheService } from './aiDebugCacheService';
import { aiChatStorageService } from './aiChatStorageService';
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import type { AIDebugExchange } from './aiService';
import { Capacitor } from '@capacitor/core';
vi.mock('../plugins/AssistantAgentPlugin', () => ({ default: {
  clearDiagnostics: vi.fn().mockResolvedValue(undefined),
  listDiagnostics: vi.fn().mockResolvedValue({ entries: [] })
} }));
import AssistantAgent from '../plugins/AssistantAgentPlugin';

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it('durably clears only cached diagnostics and leaves history, progress and undo data intact', async () => {
  const exchange: AIDebugExchange = {
    provider: 'openai', requestedAt: '2026-11-22T01:00:00Z', completedAt: '2026-11-22T01:00:01Z',
    request: { url: 'https://example.test', method: 'POST', headers: {}, body: { prompt: 'debug' } },
    response: { status: 200, ok: true, body: { operations: [] } }
  };
  aiChatStorageService.setSessions([{ id: 'session', messages: [{ id: 'message', content: 'keep reply', memoryBefore: { version: 1 }, debugSections: [{ label: 'debug', exchange }] }] }]);
  aiChatStorageService.setBackgroundHistory([{ id: 'history', message: 'keep background', debugExchange: exchange }]);
  assistantMemoryDreamService.saveRun({ id: 'run', status: 'completed', startedAt: '2026-11-22', changes: [], conflicts: [], processedEvidenceCount: 20, debugExchanges: [exchange] });

  await expect(aiDebugCacheService.clear()).resolves.toBe(3);
  await expect(aiDebugCacheService.clear()).resolves.toBe(0);

  expect(aiChatStorageService.getSessions()).toEqual([{ id: 'session', messages: [{ id: 'message', content: 'keep reply', memoryBefore: { version: 1 } }] }]);
  expect(aiChatStorageService.getBackgroundHistory()).toEqual([{ id: 'history', message: 'keep background' }]);
  expect(assistantMemoryDreamService.listRuns()[0]).toMatchObject({ id: 'run', processedEvidenceCount: 20 });
  expect(assistantMemoryDreamService.listRuns()[0].debugExchanges).toBeUndefined();
});

it('does not write placeholder records if existing chat storage cannot be loaded', async () => {
  vi.spyOn(aiChatStorageService, 'flush').mockRejectedValue(new Error('storage unavailable'));
  const write = vi.spyOn(aiChatStorageService, 'setSessions');
  await expect(aiDebugCacheService.clear()).rejects.toThrow('storage unavailable');
  expect(write).not.toHaveBeenCalled();
});

it('also clears native request diagnostics on Android', async () => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  const clearDiagnostics = vi.spyOn(AssistantAgent, 'clearDiagnostics').mockResolvedValue();
  vi.mocked(AssistantAgent.listDiagnostics).mockResolvedValue({ entries: [
    { id: 'request', context: { requestBodyJson: '{"messages":[]}' } },
    { id: 'status-only', context: { requestedAt: '2026-11-22' } }
  ] } as never);
  await expect(aiDebugCacheService.clear()).resolves.toBe(1);
  expect(clearDiagnostics).toHaveBeenCalledOnce();
});

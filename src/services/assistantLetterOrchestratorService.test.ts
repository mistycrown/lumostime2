/** @file assistantLetterOrchestratorService.test.ts @input A due letter trigger and model output @output Regression coverage that letter generation never writes memory @updated 2026-11-12 */
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requestStructuredJsonWithDebug: vi.fn(),
  getConfig: vi.fn(),
  buildDictionaryDigest: vi.fn(),
  buildSuccessPatch: vi.fn(),
  saveLetter: vi.fn(),
  getMemory: vi.fn(),
  applyPatch: vi.fn(),
  buildMemoryContext: vi.fn(),
  upsertBackgroundCallHistoryEntry: vi.fn(),
  getAssistantBasePrompt: vi.fn(),
  getAssistantLetterModePrompt: vi.fn(),
  getMemoryRulesPrompt: vi.fn()
}));

vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: mocks.requestStructuredJsonWithDebug } }));
vi.mock('./assistantAgentConfigService', () => ({ assistantAgentConfigService: { getConfig: mocks.getConfig, saveConfig: vi.fn() } }));
vi.mock('./assistantContextBuilder', () => ({ assistantContextBuilder: { buildDictionaryDigest: mocks.buildDictionaryDigest, buildConversationContext: vi.fn(() => []) } }));
vi.mock('./assistantLetterScheduler', () => ({ assistantLetterScheduler: { buildSuccessPatch: mocks.buildSuccessPatch } }));
vi.mock('./assistantLetterService', () => ({ assistantLetterService: { saveLetter: mocks.saveLetter } }));
vi.mock('./assistantMemoryService', () => ({ assistantMemoryService: { getMemory: mocks.getMemory, applyPatch: mocks.applyPatch } }));
vi.mock('./assistantMemoryRetrievalService', () => ({ assistantMemoryRetrievalService: { buildMemoryContext: mocks.buildMemoryContext } }));
vi.mock('./assistantOrchestratorService', () => ({ assistantOrchestratorService: { upsertBackgroundCallHistoryEntry: mocks.upsertBackgroundCallHistoryEntry } }));
vi.mock('./assistantPromptService', () => ({ assistantPromptService: {
  getAssistantBasePrompt: mocks.getAssistantBasePrompt,
  getAssistantLetterModePrompt: mocks.getAssistantLetterModePrompt,
  getMemoryRulesPrompt: mocks.getMemoryRulesPrompt
} }));

import { assistantLetterOrchestratorService } from './assistantLetterOrchestratorService';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getConfig.mockReturnValue({ longTermMemoryEnabled: true, nextLetterAt: '2026-11-12T18:00:00+08:00' });
  mocks.buildDictionaryDigest.mockReturnValue('词典为空');
  mocks.buildSuccessPatch.mockReturnValue(null);
  mocks.getMemory.mockReturnValue({ version: 1, updatedAt: '2026-11-12T00:00:00+08:00', profileMemory: [], preferenceMemory: [], activeReminders: [], recentDecisions: [] });
  mocks.buildMemoryContext.mockResolvedValue({ libraryEpoch: 'epoch-1', aspects: [], entries: [], catalog: [], estimatedTokens: 0 });
  mocks.getAssistantBasePrompt.mockResolvedValue('基础提示词');
  mocks.getAssistantLetterModePrompt.mockResolvedValue('来信只读记忆，不更新记忆。');
  mocks.getMemoryRulesPrompt.mockResolvedValue('不应注入的记忆写入规则');
  mocks.requestStructuredJsonWithDebug.mockImplementation(async (request: any) => ({
    result: request.normalizeResult({
      title: '一封信',
      preview: '给你写一封信。',
      content: '今天想起一件小事。\n\n于是写下这封信。',
      memoryAction: 'update_memory',
      memoryPatch: { operations: [{ type: 'delete', id: 'entry-1', expectedRevision: 1 }] }
    }),
    debug: { requestedAt: '2026-11-12T18:00:00+08:00', completedAt: '2026-11-12T18:00:01+08:00' }
  }));
});

it('keeps letter generation read-only even if the model returns a memory patch', async () => {
  const result = await assistantLetterOrchestratorService.runDueLetter({
    trigger: { id: 'trigger-1', type: 'assistant_letter_due', text: '生成来信', createdAt: '2026-11-12T18:00:00+08:00' } as any,
    currentDateTime: '2026-11-12T18:00:00+08:00',
    defaultDate: '2026-11-12',
    todayTimelineSummary: '今天的记录'
  });

  const request = mocks.requestStructuredJsonWithDebug.mock.calls[0][0];
  expect(request.systemPrompt).toContain('"memoryAction": "no_update"');
  expect(request.systemPrompt).not.toContain('"memoryPatch"');
  expect(request.systemPrompt).not.toContain('不应注入的记忆写入规则');
  expect(mocks.getMemoryRulesPrompt).not.toHaveBeenCalled();
  expect(mocks.applyPatch).not.toHaveBeenCalled();
  expect(result.updatedMemory).toBe(mocks.getMemory.mock.results[0].value);
  expect(mocks.upsertBackgroundCallHistoryEntry).toHaveBeenLastCalledWith(expect.objectContaining({ memoryAction: 'no_update' }));
});

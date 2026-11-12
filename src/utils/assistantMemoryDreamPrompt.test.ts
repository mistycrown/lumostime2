/** @file assistantMemoryDreamPrompt.test.ts @input Visible Dream date/focus commands @output Date-range parser coverage @updated 2026-11-12 */
import { expect, it, vi } from 'vitest';
import { parseDreamMonthSelection, runDreamCommand } from '../components/ai-chat/AIBackfillChatDreamFlow';
import { assistantMemoryDreamService } from '../services/assistantMemoryDreamService';

const localDate = (date: Date): string => date.toISOString().slice(0, 10);

it('parses a ranged organization command with a custom focus instruction', () => {
  expect(parseDreamMonthSelection('20260101-20260114 重点关注论文项目', localDate)).toMatchObject({
    startDate: '2026-01-01',
    endDate: '2026-01-14',
    focusInstruction: '重点关注论文项目'
  });
});

it('keeps legacy month commands compatible', () => {
  expect(parseDreamMonthSelection('dream 202601', localDate)).toMatchObject({
    startDate: '2026-01-01',
    endDate: '2026-01-31'
  });
});
it('shows progress and attaches each model exchange to the foreground result only in debug mode', async () => {
  let debugFailure = false;
  const organize = vi.spyOn(assistantMemoryDreamService, 'organizeMemory').mockImplementation(async options => {
    options.onProgress?.({ phase: 'analyzing', batchIndex: 1, batchTotal: 1, evidenceCount: 2, message: '正在分析第 1 批材料' });
    return { id: 'run', status: debugFailure ? 'failed' : 'completed', error: debugFailure ? 'Request timed out' : undefined, startedAt: '', changes: [], conflicts: [], debugExchanges: [{} as any] };
  });
  try {
    for (const testCase of [{ debugMode: true, failed: false }, { debugMode: false, failed: false }, { debugMode: true, failed: true }]) {
      const { debugMode } = testCase;
      debugFailure = testCase.failed;
      let session = { id: 's', messages: [] as any[] };
      const progress: string[] = [];
      const replace = vi.fn();
      await runDreamCommand({
        session, selectedMonth: parseDreamMonthSelection('20261101-20261114 关注论文', localDate), debugMode,
        activeRequestRef: { current: null },
        mutateSession: (_id: string, update: any) => { session = update(session); progress.push(session.messages.at(-1).content); },
        replacePendingWithResult: replace, refreshDreamSnapshot: vi.fn(), setInputText: vi.fn(), setIsLoading: vi.fn(),
        getRetryableAIErrorMessage: () => '请求超时了，可以点击重试。',
        setIsHistoryPanelOpen: vi.fn(), setIsPersonaPanelOpen: vi.fn()
      } as any);
      expect(progress).toContain('正在分析第 1 批材料');
      expect(replace.mock.calls[0][3].debugSections?.length || 0).toBe(debugMode ? 1 : 0);
      if (debugFailure) {
        expect(replace.mock.calls[0][3]).toMatchObject({ tone: 'error', retryInput: 'memory-organize', dreamRetryYearMonth: '20261101-20261114 关注论文' });
        expect(replace.mock.calls[0][2]).toContain('请求超时');
      }
      expect(organize.mock.lastCall?.[0]).toMatchObject({ range: { start: '2026-11-01', end: '2026-11-14' }, focusInstruction: '关注论文' });
    }
  } finally { organize.mockRestore(); }
});

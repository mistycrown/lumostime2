/** @file assistantMemoryEvidenceService.test.ts @input Synthetic persisted sources @output Cross-session batching and edited-source regressions @updated 2026-11-10 */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./aiChatStorageService', () => ({ aiChatStorageService: { initialize: vi.fn(async () => {}), getSessions: vi.fn(() => []) } }));
vi.mock('../repositories/dataRepository', () => ({ dataRepository: { loadDataContextSnapshot: vi.fn(async () => ({ logs: [], todos: [] })), loadReviewEntriesSnapshot: vi.fn(async () => ({ dailyReviews: [], weeklyReviews: [], monthlyReviews: [] })) } }));
import { aiChatStorageService } from './aiChatStorageService';
import { dataRepository } from '../repositories/dataRepository';
import { assistantMemoryEvidenceService as service } from './assistantMemoryEvidenceService';
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue([]);
  vi.mocked(dataRepository.loadDataContextSnapshot).mockResolvedValue({ logs: [], todos: [] } as any);
  vi.mocked(dataRepository.loadReviewEntriesSnapshot).mockResolvedValue({ dailyReviews: [], weeklyReviews: [], monthlyReviews: [] } as any);
});
it('includes accurate project names and parent relationships even outside a historical evidence range', async () => {
  vi.mocked(dataRepository.loadDataContextSnapshot).mockResolvedValue({ logs: [], todos: [
    { id: 'p', title: '正式项目名称', createdAt: 1 },
    { id: 'c', title: '数据验证', parentTodoId: 'p', isCompleted: true, categoryId: 'research' }
  ], todoCategories: [{ id: 'research', name: '科研' }] } as any);
  const context = await service.getProjectContext();
  expect(context.todos).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'p', title: '正式项目名称' }),
    expect.objectContaining({ parentTodoId: 'p', isCompleted: true })
  ]));
  expect(context.categories).toEqual([{ id: 'research', name: '科研' }]);
});
it('ignores repository sample records while keeping persisted sources', async () => {
  vi.mocked(dataRepository.loadDataContextSnapshot).mockResolvedValue({
    logs: [{ id: 'sample-log', startTime: 1 }],
    todos: [{ id: 'actual-todo', title: 'Persisted task', createdAt: 2 }],
    hasStoredLogs: false,
    hasStoredTodos: true
  } as any);
  vi.mocked(dataRepository.loadReviewEntriesSnapshot).mockResolvedValue({
    dailyReviews: [{ id: 'sample-review', date: 1 }],
    weeklyReviews: [], monthlyReviews: [], hasStoredDailyReviews: false
  } as any);
  const evidence = (await service.collectMemoryEvidence({})).items;
  expect(evidence.map(item => item.id)).toEqual(['todo:actual-todo:0']);
});
it('processes more than 200 sources across sessions and excludes assistant/Dream prose', async () => {
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue(Array.from({ length: 3 }, (_, s) => ({ id: `s${s}`, messages: Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, role: 'user', content: `事实${s}-${i}`, createdAt: i + 1 })) })) as any);
  const processed: Record<string, string> = {}; let count = 0;
  for (let i = 0; i < 3; i++) {
    const batch = await service.collectMemoryEvidence(processed, Date.now());
    count += batch.items.length; batch.items.forEach(item => { processed[item.id] = item.version; });
  }
  expect(count).toBe(300);
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue([{ id: 's', messages: [{ id: 'a', role: 'assistant', content: 'inferred fact' }, { id: 'b', role: 'user', content: 'dream' }] }] as any);
  expect((await service.collectMemoryEvidence({})).items).toHaveLength(0);
});
it('detects edits to old sources and rejects deleted/changed source refs', async () => {
  const sessions = [{ id: 's', messages: [{ id: 'a', role: 'user', content: 'old', createdAt: 1 }] }];
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue(sessions as any);
  const first = (await service.collectMemoryEvidence({})).items[0];
  sessions[0].messages[0].content = 'corrected';
  expect((await service.collectMemoryEvidence({ [first.id]: first.version })).items[0].content).toBe('corrected');
  expect(await service.validateEvidenceRefs([first])).toBe(false);
  sessions[0].messages = [];
  expect(await service.validateEvidenceRefs([first])).toBe(false);
});
it('splits long source texts without losing their tails', async () => {
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue([{ id: 's', messages: [{ id: 'a', role: 'user', content: '中'.repeat(12001), createdAt: 1 }] }] as any);
  const batch = await service.collectMemoryEvidence({});
  expect(batch.items.map(item => item.content).join('')).toBe('中'.repeat(12001));
});
it('revisits only the selected local date range for a historical run', async () => {
  vi.mocked(aiChatStorageService.getSessions).mockReturnValue([{ id: 's', messages: [
    { id: 'old', role: 'user', content: 'old', createdAt: '2026-10-31T12:00:00Z' },
    { id: 'selected', role: 'user', content: 'selected', createdAt: '2026-11-05T12:00:00Z' },
    { id: 'new', role: 'user', content: 'new', createdAt: '2026-11-10T12:00:00Z' }
  ] }] as any);
  const range = { start: '2026-11-01', end: '2026-11-07' };
  expect((await service.collectMemoryEvidence({}, Date.now(), 200, range)).items.map(item => item.content)).toEqual(['selected']);
});

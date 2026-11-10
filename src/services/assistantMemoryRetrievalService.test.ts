/** @file assistantMemoryRetrievalService.test.ts @input Mixed memory library @output Budget, recency and relevant retrieval regressions @updated 2026-11-10 */
import { beforeEach, expect, it, vi } from 'vitest';
import { assistantMemoryLibraryService as service } from './assistantMemoryLibraryService';
import { selectMemoryContext, lexicalMemoryScore, assistantMemoryRetrievalService } from './assistantMemoryRetrievalService';
vi.mock('./assistantMemoryEmbeddingService', () => ({ assistantMemoryEmbeddingService: { scoreEntries: vi.fn(async () => { throw new Error('offline'); }) } }));
beforeEach(() => localStorage.clear());
it('selects core and recent progress while unrelated historical memories remain absent', () => {
  const library = service.getLibrary();
  service.applyOperations([
    { type: 'create', content: '我在读博士', folderId: 'about-me' },
    { type: 'create', content: '论文第三章进展', folderId: 'ongoing' },
    { type: 'create', content: '昨天去过青岛', folderId: 'past' },
    { type: 'create', content: '论文写作适合上午', folderId: 'patterns' }
  ], { actor: 'user', epoch: library.epoch });
  const selected = selectMemoryContext(service.getLibrary(), '论文进展');
  expect(selected.entries.map(entry => entry.content)).toContain('论文写作适合上午');
  expect(selected.entries.map(entry => entry.content)).not.toContain('昨天去过青岛');
  expect(selectMemoryContext(service.getLibrary(), '天气').entries.some(entry => entry.folderId === 'past')).toBe(false);
});
it('bounds 100 entries without silently cropping a selected text and exposes omissions', () => {
  service.applyOperations(Array.from({ length: 100 }, (_, i) => ({ type: 'create' as const, folderId: 'about-me', content: `${i}:` + '中'.repeat(100) })), { actor: 'user', epoch: service.getLibrary().epoch });
  const pack = selectMemoryContext(service.getLibrary(), '', 500);
  expect(pack.estimatedTokens).toBeLessThanOrEqual(500);
  expect(pack.entries.length).toBeLessThan(100);
  expect(pack.omittedIds.length + pack.entries.length).toBe(100);
  for (const item of pack.entries) expect(item.content).toBe(service.getLibrary().entries.find(entry => entry.id === item.id)?.content);
});
it('never retrieves archived/deleted text and honors semantic scores', () => {
  const library = service.getLibrary();
  service.applyOperations([{ type: 'create', folderId: 'past', content: 'semantic-only' }], { actor: 'assistant', epoch: library.epoch });
  const entry = service.getLibrary().entries[0];
  expect(selectMemoryContext(service.getLibrary(), 'different', 1600, { [entry.id]: 0.9 }).entries).toHaveLength(1);
  service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 1 }], { actor: 'user', epoch: library.epoch });
  expect(selectMemoryContext(service.getLibrary(), 'semantic-only').entries).toHaveLength(0);
});
it('matches Chinese phrases without requiring the entire question to be a substring', () => {
  expect(lexicalMemoryScore('论文正在写第四章', '现在论文进展怎样')).toBeGreaterThan(0);
});
it('continues local retrieval after semantic request failure', async () => {
  service.applyOperations([{ type: 'create', folderId: 'patterns', content: '论文工作' }], { actor: 'assistant', epoch: service.getLibrary().epoch });
  const result = await assistantMemoryRetrievalService.buildMemoryContext('论文');
  expect(result.entries).toHaveLength(1);
});

/** @file assistantMemoryRetrievalService.test.ts @input File-like memory layers @output Always-on, keyword and catalog regressions @updated 2026-11-11 */
import { beforeEach, expect, it, vi } from 'vitest';
import { assistantMemoryLibraryService as service } from './assistantMemoryLibraryService';
import { selectMemoryContext, lexicalMemoryScore, matchesMemoryKeywords, assistantMemoryRetrievalService } from './assistantMemoryRetrievalService';
vi.mock('./assistantMemoryEmbeddingService', () => ({ assistantMemoryEmbeddingService: { scoreEntries: vi.fn(async () => { throw new Error('offline'); }) } }));
beforeEach(() => localStorage.clear());
it('always sends identity and active events, expands keyword hits and catalogs the rest', () => {
  const epoch = service.getLibrary().epoch;
  service.applyOperations([
    { type: 'create', title: '身份', content: '我在读博士', folderId: 'about-me' },
    { type: 'create', title: '论文', keywords: ['论文'], content: '第三章进行中', folderId: 'events', eventStatus: 'active' },
    { type: 'create', title: '青岛旅行', keywords: ['青岛'], content: '去年去过青岛', folderId: 'events', eventStatus: 'ended' },
    { type: 'create', title: '导师', keywords: ['导师'], content: '导师建议修改实验', folderId: 'entities' }
  ], { actor: 'user', epoch });
  const ordinary = selectMemoryContext(service.getLibrary(), '今天怎样');
  expect(ordinary.entries.map(entry => entry.title)).toEqual(['身份', '论文']);
  expect(ordinary.catalog?.map(entry => entry.title)).toContain('青岛旅行');
  expect(selectMemoryContext(service.getLibrary(), '导师怎么说').entries.map(entry => entry.title)).toContain('导师');
});
it('obligatory records survive a small budget and every other title remains queryable', () => {
  const epoch = service.getLibrary().epoch;
  service.applyOperations(Array.from({ length: 20 }, (_, i) => ({ type: 'create' as const, folderId: 'about-me', content: `${i}:` + '中'.repeat(100) })), { actor: 'user', epoch });
  service.applyOperations([{ type: 'create', folderId: 'aspects', title: '写作', keywords: ['写作'], content: '写作规律' }], { actor: 'assistant', epoch });
  const pack = selectMemoryContext(service.getLibrary(), '', 500);
  expect(pack.entries).toHaveLength(20);
  expect(pack.catalog).toHaveLength(1);
  expect(pack.catalog?.[0].title).toBe('写作');
  expect(pack.omittedIds).toHaveLength(0);
  expect(pack.estimatedTokens).toBeGreaterThan(500);
});
it('excludes deleted records and honors semantic matches', () => {
  const epoch = service.getLibrary().epoch;
  service.applyOperations([{ type: 'create', folderId: 'entities', content: 'semantic-only' }], { actor: 'assistant', epoch });
  const entry = service.getLibrary().entries[0];
  expect(selectMemoryContext(service.getLibrary(), 'different', 1600, { [entry.id]: 0.9 }).entries).toHaveLength(1);
  service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 1 }], { actor: 'user', epoch });
  expect(selectMemoryContext(service.getLibrary(), 'semantic-only').entries).toHaveLength(0);
});
it('matches Chinese phrases without requiring the entire question to be a substring', () => {
  expect(lexicalMemoryScore('论文正在写第四章', '现在论文进展怎样')).toBeGreaterThan(0);
});
it('uses literal keyword terms, leaving records without keywords in the catalog', () => {
  expect(matchesMemoryKeywords(['C++'], '正在学习 C++')).toBe(true);
  expect(matchesMemoryKeywords(['art'], 'start')).toBe(false);
  expect(matchesMemoryKeywords(['art'], 'art project')).toBe(true);
  expect(matchesMemoryKeywords(['小王'], '今天见了小王')).toBe(true);
  const epoch = service.getLibrary().epoch;
  service.applyOperations([{ type: 'create', folderId: 'entities', title: '小王', content: '小王的背景' }], { actor: 'assistant', epoch });
  const missing = selectMemoryContext(service.getLibrary(), '小王');
  expect(missing.entries).toHaveLength(0);
  expect(missing.catalog?.[0].keywords).toEqual([]);
  const entry = service.getLibrary().entries[0];
  service.applyOperations([{ type: 'update', id: entry.id, expectedRevision: entry.revision, keywords: ['小王'] }], { actor: 'user', epoch });
  expect(selectMemoryContext(service.getLibrary(), '今天见了小王').entries).toHaveLength(1);
});
it('continues local retrieval after semantic request failure', async () => {
  service.applyOperations([{ type: 'create', folderId: 'aspects', title: '论文工作', keywords: ['论文'], content: '论文工作' }], { actor: 'assistant', epoch: service.getLibrary().epoch });
  const result = await assistantMemoryRetrievalService.buildMemoryContext('论文');
  expect(result.entries).toHaveLength(1);
});

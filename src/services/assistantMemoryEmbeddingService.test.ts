/** @file assistantMemoryEmbeddingService.test.ts @input Stub OpenAI-compatible responses @output Ordering, dimensions and failure regressions @updated 2026-11-10 */
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { assistantMemoryEmbeddingService as service, cosineSimilarity } from './assistantMemoryEmbeddingService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
beforeEach(() => { localStorage.clear(); assistantMemoryConfigService.saveConfig({ embedding: { enabled: true, baseUrl: 'https://example.test/v1', model: 'test-embedding', apiKey: 'test-key' } }); });
afterEach(() => vi.unstubAllGlobals());
it('sorts indexed responses and posts the explicit embedding model', async () => {
  const fetcher = vi.fn(async (_url: string, _options: RequestInit) => ({ ok: true, json: async () => ({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: [1, 0] }] }) }));
  vi.stubGlobal('fetch', fetcher);
  expect(await service.embedTexts(['a', 'b'])).toEqual([[1, 0], [0, 1]]);
  expect(fetcher.mock.calls[0][0]).toBe('https://example.test/v1/embeddings');
  expect(JSON.parse((fetcher.mock.calls[0] as any)[1].body).model).toBe('test-embedding');
});
it('rejects 401, corrupt dimensions and duplicate response indexes', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401 })));
  await expect(service.embedTexts(['a'])).rejects.toThrow('401');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ index: 0, embedding: [1] }, { index: 1, embedding: [1, 2] }] }) })));
  await expect(service.embedTexts(['a', 'b'])).rejects.toThrow('向量响应格式');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ index: 0, embedding: [1] }, { index: 0, embedding: [1] }] }) })));
  await expect(service.embedTexts(['a', 'b'])).rejects.toThrow('向量响应格式');
});
it('rejects absent configuration and mismatched similarity dimensions', async () => {
  assistantMemoryConfigService.saveConfig({ embedding: { enabled: false, baseUrl: '', model: '', apiKey: '' } });
  await expect(service.embedTexts(['a'])).rejects.toThrow('请先配置');
  expect(cosineSimilarity([1, 0], [1])).toBe(0);
  expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
});

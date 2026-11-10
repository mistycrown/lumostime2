/**
 * @file assistantMemoryEmbeddingService.ts
 * @input Explicit OpenAI-compatible embedding configuration and texts
 * @output Semantic scores; rebuildable IndexedDB vectors, never formal backup data
 * @updated 2026-11-10: Optional embeddings with indexed response validation and bounded timeouts.
 */
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { MemoryEntry } from '../types/assistantMemory';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { memoryFingerprint } from '../utils/assistantMemoryMigration';

const openCache = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
  const request = indexedDB.open('lumostime_memory_vectors', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('vectors');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function cacheGet(key: string): Promise<number[] | undefined> {
  try { const db = await openCache(); return await new Promise((resolve, reject) => {
    const tx = db.transaction('vectors', 'readonly'); const request = tx.objectStore('vectors').get(key);
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); tx.oncomplete = () => db.close();
  }); } catch { return undefined; }
}
async function cacheSet(key: string, vector: number[]): Promise<void> {
  try { const db = await openCache(); await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('vectors', 'readwrite'); tx.objectStore('vectors').put(vector, key);
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
  }); } catch { /* Rebuildable cache may be unavailable. */ }
}
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  const norm = Math.hypot(...a) * Math.hypot(...b);
  return norm ? a.reduce((sum, value, index) => sum + value * b[index], 0) / norm : 0;
}
export const assistantMemoryEmbeddingService = {
  async embedTexts(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    const config = assistantMemoryConfigService.getConfig().embedding;
    if (!config.enabled || !config.baseUrl || !config.model || !config.apiKey) throw new Error('请先配置向量模型');
    if (texts.length > 16) throw new Error('单批最多 16 条');
    const url = `${config.baseUrl.replace(/\/$/, '').replace(/\/embeddings$/, '')}/embeddings`;
    if (!/^https?:\/\//.test(url)) throw new Error('服务地址无效');
    const headers = { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' };
    const body = { model: config.model, input: texts, encoding_format: 'float' };
    const timeout = AbortSignal.timeout(2000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let json: any;
    if (Capacitor.isNativePlatform()) {
      const response = await Promise.race([
        CapacitorHttp.post({ url, headers, data: body, connectTimeout: 2000, readTimeout: 2000 }),
        new Promise<never>((_, reject) => combined.addEventListener('abort', () => reject(new Error('向量请求超时')), { once: true }))
      ]);
      if (response.status < 200 || response.status >= 300) throw new Error(`向量服务错误 (${response.status})`);
      json = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
    } else {
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: combined });
      if (!response.ok) throw new Error(`向量服务错误 (${response.status})`);
      json = await response.json();
    }
    if (!Array.isArray(json.data) || json.data.length !== texts.length) throw new Error('向量响应数量不匹配');
    const sorted = [...json.data].sort((a, b) => a.index - b.index);
    const dimensions = sorted[0]?.embedding?.length;
    if (!dimensions || sorted.some((item, i) => item.index !== i || !Array.isArray(item.embedding) || item.embedding.length !== dimensions || item.embedding.some((value: unknown) => typeof value !== 'number' || !Number.isFinite(value)))) throw new Error('向量响应格式无效');
    return sorted.map(item => item.embedding);
  },
  async scoreEntries(query: string, entries: MemoryEntry[]): Promise<Record<string, number>> {
    const config = assistantMemoryConfigService.getConfig().embedding;
    if (!config.enabled || !query.trim()) return {};
    const generation = JSON.stringify([config.baseUrl, config.model]);
    const keyFor = (entry: MemoryEntry) => `${generation}:${entry.id}:${memoryFingerprint(entry.content)}`;
    const vectors = await Promise.all(entries.map(entry => cacheGet(keyFor(entry))));
    // Index construction continues in bounded batches. Current turn never waits for the full library.
    const [q] = await this.embedTexts([query]);
    const missing = entries.filter((_, index) => !vectors[index] || vectors[index]!.length !== q.length);
    void this.indexEntries(missing, generation).catch(() => undefined);
    const scores: Record<string, number> = {};
    entries.forEach((entry, i) => {
      if (vectors[i]?.length === q.length) {
        const score = cosineSimilarity(q, vectors[i]!);
        if (score >= 0.35) scores[entry.id] = score;
      }
    });
    return scores;
  },
  async indexEntries(entries: MemoryEntry[], generation: string): Promise<void> {
    if (activeIndex === generation) return;
    activeIndex = generation;
    try {
      for (let i = 0; i < entries.length; i += 16) {
        const current = assistantMemoryConfigService.getConfig().embedding;
        if (!current.enabled || JSON.stringify([current.baseUrl, current.model]) !== generation) return;
        const batch = entries.slice(i, i + 16);
        const vectors = await this.embedTexts(batch.map(entry => entry.content));
        await Promise.all(batch.map((entry, index) => cacheSet(`${generation}:${entry.id}:${memoryFingerprint(entry.content)}`, vectors[index])));
      }
    } finally { if (activeIndex === generation) activeIndex = undefined; }
  }
};
let activeIndex: string | undefined;

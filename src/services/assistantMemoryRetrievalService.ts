/**
 * @file assistantMemoryRetrievalService.ts
 * @input Query and a canonical library
 * @output Budgeted core, recent-progress and relevant memory projections
 * @updated 2026-11-10: Unicode lexical retrieval with optional semantic scoring.
 */
import type { MemoryContextPack, MemoryEntry, MemoryLibrary } from '../types/assistantMemory';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryEmbeddingService } from './assistantMemoryEmbeddingService';

export const estimateMemoryTokens = (text: string): number => Math.ceil([...text].reduce((sum, char) => sum + (/[^\x00-\x7f]/.test(char) ? 1 : 0.27), 0));
export function lexicalMemoryScore(content: string, query: string): number {
  const text = content.toLocaleLowerCase();
  const terms = query.toLocaleLowerCase().match(/[a-z0-9_-]{2,}|[\p{Script=Han}]{2,}/gu) || [];
  const grams = new Set(terms.flatMap(term => /\p{Script=Han}/u.test(term) ? Array.from({ length: term.length - 1 }, (_, i) => term.slice(i, i + 2)) : [term]));
  return [...grams].reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
}
export function selectMemoryContext(library: MemoryLibrary, query = '', tokenBudget = 1600, semantic: Record<string, number> = {}): MemoryContextPack {
  const live = library.entries.filter(entry => !entry.deletedAt && !entry.archived);
  const score = (entry: MemoryEntry) => lexicalMemoryScore(entry.content, query) + Math.max(0, semantic[entry.id] || 0) * 4;
  const core = live.filter(entry => entry.folderId === 'about-me' || entry.pinned)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || score(b) - score(a) || a.createdAt.localeCompare(b.createdAt));
  const ongoing = live.filter(entry => entry.folderId === 'ongoing' && !entry.pinned)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || score(b) - score(a));
  const related = live.filter(entry => !entry.pinned && entry.folderId !== 'ongoing' && entry.folderId !== 'about-me' && score(entry) > 0)
    .sort((a, b) => score(b) - score(a));
  const entries: MemoryContextPack['entries'] = [];
  let estimatedTokens = 40;
  const included = new Set<string>();
  const take = (candidates: MemoryEntry[], allowance: number) => {
    let used = 0;
    for (const entry of candidates) {
      if (included.has(entry.id)) continue;
      const projection = { id: entry.id, revision: entry.revision, folderId: entry.folderId, content: entry.content, sourceRefs: entry.sourceRefs.map(ref => ({ ...ref, label: ref.label?.slice(0, 120) })) };
      const cost = estimateMemoryTokens(JSON.stringify(projection));
      if (used + cost > allowance || estimatedTokens + cost > tokenBudget) continue;
      used += cost; estimatedTokens += cost; included.add(entry.id); entries.push(projection);
    }
  };
  take(core, Math.min(500, tokenBudget * 0.4));
  take(ongoing, Math.min(500, tokenBudget * 0.3));
  take(related, tokenBudget - estimatedTokens);
  take([...core, ...ongoing], tokenBudget - estimatedTokens);
  return { libraryEpoch: library.epoch, entries, estimatedTokens, omittedIds: live.filter(entry => !included.has(entry.id)).map(entry => entry.id) };
}
export const assistantMemoryRetrievalService = {
  buildLocalContext(query = '', tokenBudget = 1600): MemoryContextPack {
    if (!assistantMemoryConfigService.isEnabled()) return { libraryEpoch: '', entries: [], estimatedTokens: 0, omittedIds: [] };
    try { return selectMemoryContext(assistantMemoryLibraryService.getLibrary(), query, tokenBudget); }
    catch { return { libraryEpoch: '', entries: [], estimatedTokens: 0, omittedIds: [] }; }
  },
  async buildMemoryContext(query = '', tokenBudget = 1600): Promise<MemoryContextPack> {
    if (!assistantMemoryConfigService.isEnabled()) return this.buildLocalContext(query, tokenBudget);
    let library: MemoryLibrary;
    try { library = assistantMemoryLibraryService.getLibrary(); } catch { return this.buildLocalContext(query, tokenBudget); }
    let semantic = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      semantic = await Promise.race([
        assistantMemoryEmbeddingService.scoreEntries(query, library.entries.filter(entry => !entry.deletedAt && !entry.archived)),
        new Promise<Record<string, number>>(resolve => { timer = setTimeout(() => resolve({}), 2000); })
      ]);
    } catch { /* Local retrieval remains available offline. */ } finally { if (timer) clearTimeout(timer); }
    // Re-read after the network await: edits, deletes and disabled memory take effect immediately.
    if (!assistantMemoryConfigService.isEnabled()) return this.buildLocalContext(query, tokenBudget);
    try { return selectMemoryContext(assistantMemoryLibraryService.getLibrary(), query, tokenBudget, semantic); }
    catch { return this.buildLocalContext(query, tokenBudget); }
  },
  searchMemory(query: string) {
    if (!assistantMemoryConfigService.isEnabled()) return [];
    return assistantMemoryLibraryService.getLibrary().entries.filter(entry => !entry.deletedAt && !entry.archived)
      .map(entry => ({ entry, score: lexicalMemoryScore(entry.content, query) }))
      .filter(hit => hit.score > 0).sort((a, b) => b.score - a.score).slice(0, 20);
  },
  readMemoryEntry(id: string): MemoryEntry | undefined {
    if (!assistantMemoryConfigService.isEnabled()) return undefined;
    return assistantMemoryLibraryService.getLibrary().entries.find(entry => entry.id === id && !entry.deletedAt && !entry.archived);
  }
};

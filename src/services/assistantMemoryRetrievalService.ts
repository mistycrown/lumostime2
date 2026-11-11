/**
 * @file assistantMemoryRetrievalService.ts
 * @input Conversation query and canonical file-like memory library
 * @output Always-on identity/active events, keyword hits and compact catalog
 * @updated 2026-11-11: Includes aspect category IDs alongside retrieved files.
 */
import type { MemoryContextPack, MemoryEntry, MemoryLibrary } from '../types/assistantMemory';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryEmbeddingService } from './assistantMemoryEmbeddingService';

export const estimateMemoryTokens = (value: string): number => Math.ceil([...value].reduce((sum, char) => sum + (/[^\x00-\x7f]/.test(char) ? 1 : 0.27), 0));
export function lexicalMemoryScore(content: string, query: string): number {
  const text = content.toLocaleLowerCase();
  const terms = query.toLocaleLowerCase().match(/[a-z0-9_-]{2,}|[\p{Script=Han}]{2,}/gu) || [];
  const grams = new Set(terms.flatMap(term => /\p{Script=Han}/u.test(term) ? Array.from({ length: term.length - 1 }, (_, i) => term.slice(i, i + 2)) : [term]));
  return [...grams].reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
}
const indexText = (entry: MemoryEntry): string => [entry.title, ...(entry.keywords || [])].filter(Boolean).join(' ');
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const matchesMemoryKeywords = (keywords: string[] | undefined, query: string): boolean => Boolean(query.trim()) &&
  (keywords || []).some(value => {
    const keyword = value.trim();
    if (!keyword) return false;
    const literal = escapeRegExp(keyword);
    const pattern = /^[a-z0-9_-]+$/i.test(keyword)
      ? `(^|[^\\p{L}\\p{N}_])${literal}(?=$|[^\\p{L}\\p{N}_])`
      : literal;
    return new RegExp(pattern, 'iu').test(query);
  });
const keywordHit = (entry: MemoryEntry, query: string): boolean => matchesMemoryKeywords(entry.keywords, query);
const fullRecord = (entry: MemoryEntry): MemoryContextPack['entries'][number] => ({
  id: entry.id, revision: entry.revision, folderId: entry.folderId, aspectId: entry.aspectId, title: entry.title, keywords: entry.keywords,
  writtenAt: entry.writtenAt, eventStatus: entry.eventStatus, timeline: entry.timeline, content: entry.content,
  sourceRefs: entry.sourceRefs.map(ref => ({ ...ref, label: ref.label?.slice(0, 120) }))
});
export function selectMemoryContext(library: MemoryLibrary, query = '', tokenBudget = 1600, semantic: Record<string, number> = {}): MemoryContextPack {
  const live = library.entries.filter(entry => !entry.deletedAt && !entry.archived);
  const entries: MemoryContextPack['entries'] = [];
  const catalog: NonNullable<MemoryContextPack['catalog']> = [];
  const included = new Set<string>();
  let estimatedTokens = 40;
  const appendFull = (entry: MemoryEntry, required = false) => {
    if (included.has(entry.id)) return;
    const record = fullRecord(entry);
    const cost = estimateMemoryTokens(JSON.stringify(record));
    if (!required && estimatedTokens + cost > tokenBudget) return;
    entries.push(record); included.add(entry.id); estimatedTokens += cost;
  };
  live.filter(entry => entry.folderId === 'about-me' || (entry.folderId === 'events' && entry.eventStatus === 'active'))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach(entry => appendFull(entry, true));
  const relevant = live.filter(entry => !included.has(entry.id) && (keywordHit(entry, query) || (semantic[entry.id] || 0) >= 0.35))
    .sort((a, b) => (Number(keywordHit(b, query)) + (semantic[b.id] || 0)) - (Number(keywordHit(a, query)) + (semantic[a.id] || 0)) || b.updatedAt.localeCompare(a.updatedAt));
  for (const entry of relevant) appendFull(entry);
  for (const entry of live.filter(item => !included.has(item.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const record = { id: entry.id, revision: entry.revision, folderId: entry.folderId, aspectId: entry.aspectId,
      title: entry.title || entry.content.slice(0, 40), keywords: entry.keywords || [] };
    const cost = estimateMemoryTokens(JSON.stringify(record));
    if (estimatedTokens + cost > tokenBudget) continue;
    catalog.push(record); included.add(entry.id); estimatedTokens += cost;
  }
  return { libraryEpoch: library.epoch, aspects: (library.aspects || []).filter(aspect => !aspect.deletedAt).map(({ id, title }) => ({ id, title })), entries, catalog, estimatedTokens,
    omittedIds: live.filter(entry => !included.has(entry.id)).map(entry => entry.id) };
}
export const assistantMemoryRetrievalService = {
  buildLocalContext(query = '', tokenBudget = 1600): MemoryContextPack {
    if (!assistantMemoryConfigService.isEnabled()) return { libraryEpoch: '', aspects: [], entries: [], catalog: [], estimatedTokens: 0, omittedIds: [] };
    try { return selectMemoryContext(assistantMemoryLibraryService.getLibrary(), query, tokenBudget); }
    catch { return { libraryEpoch: '', entries: [], catalog: [], estimatedTokens: 0, omittedIds: [] }; }
  },
  async buildMemoryContext(query = '', tokenBudget = 1600): Promise<MemoryContextPack> {
    if (!assistantMemoryConfigService.isEnabled()) return this.buildLocalContext(query, tokenBudget);
    let library: MemoryLibrary;
    try { library = assistantMemoryLibraryService.getLibrary(); } catch { return this.buildLocalContext(query, tokenBudget); }
    let semantic: Record<string, number> = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      semantic = await Promise.race([
        assistantMemoryEmbeddingService.scoreEntries(query, library.entries.filter(entry => !entry.deletedAt && !entry.archived)),
        new Promise<Record<string, number>>(resolve => { timer = setTimeout(() => resolve({}), 2000); })
      ]);
    } catch { /* Local keyword retrieval remains available offline. */ } finally { if (timer) clearTimeout(timer); }
    if (!assistantMemoryConfigService.isEnabled()) return this.buildLocalContext(query, tokenBudget);
    try { return selectMemoryContext(assistantMemoryLibraryService.getLibrary(), query, tokenBudget, semantic); }
    catch { return this.buildLocalContext(query, tokenBudget); }
  },
  searchMemory(query: string) {
    if (!assistantMemoryConfigService.isEnabled()) return [];
    return assistantMemoryLibraryService.getLibrary().entries.filter(entry => !entry.deletedAt && !entry.archived)
      .map(entry => ({ entry, score: lexicalMemoryScore(`${indexText(entry)} ${entry.content}`, query) }))
      .filter(hit => hit.score > 0).sort((a, b) => b.score - a.score).slice(0, 20);
  },
  readMemoryEntry(id: string): MemoryEntry | undefined {
    if (!assistantMemoryConfigService.isEnabled()) return undefined;
    return assistantMemoryLibraryService.getLibrary().entries.find(entry => entry.id === id && !entry.deletedAt && !entry.archived);
  }
};

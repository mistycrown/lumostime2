/**
 * @file assistantMemoryStructure.ts
 * @input Legacy or current canonical memory records
 * @output Four-section file-like records without losing their original text or provenance
 * @updated 2026-11-11: Migrates old folders and adds title, keywords, written date and event timeline.
 */
import { MEMORY_FOLDER_DEFAULTS } from '../constants/assistantMemoryDefaults';
import type { MemoryEntry, MemoryLibrary, MemoryTimelinePoint } from '../types/assistantMemory';

const known = new Set(MEMORY_FOLDER_DEFAULTS.map(folder => folder.id));
export const memoryDate = (value: string | undefined): string => {
  const parsed = value ? new Date(value) : new Date(Number.NaN);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : '1970-01-01';
};
export const memoryTitle = (content: string): string => content.trim().split(/[\n。！？.!?]/)[0].trim().slice(0, 40) || '未命名记忆';
export const normalizeMemoryKeywords = (value: unknown): string[] => Array.isArray(value)
  ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))].slice(0, 20)
  : [];
export const memorySection = (folderId: string): string => folderId === 'about-me' ? folderId
  : folderId === 'ongoing' || folderId === 'past' || folderId === 'events' ? 'events'
  : folderId === 'entities' ? 'entities' : 'aspects';
export const normalizeMemoryTimeline = (value: unknown): MemoryTimelinePoint[] => {
  if (!Array.isArray(value)) return [];
  const points: MemoryTimelinePoint[] = value.filter(item => item && typeof item.date === 'string' && typeof item.description === 'string' && item.description.trim())
    .map(item => ({ date: memoryDate(item.date), ...(item.endDate ? { endDate: memoryDate(item.endDate) } : {}), description: item.description.trim() }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return points.reduce<MemoryTimelinePoint[]>((merged, point) => {
    const previous = merged.at(-1);
    if (previous && previous.description === point.description) {
      const nextDay = new Date(`${previous.endDate || previous.date}T00:00:00Z`);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      if (point.date <= nextDay.toISOString().slice(0, 10)) {
        previous.endDate = [previous.endDate || previous.date, point.endDate || point.date].sort().at(-1);
        return merged;
      }
    }
    merged.push(point); return merged;
  }, []);
};
export const mergeMemoryTimeline = (existing: MemoryTimelinePoint[] = [], incoming: MemoryTimelinePoint[] = []): MemoryTimelinePoint[] => {
  const byDate = new Map(existing.map(point => [point.date, point]));
  for (const point of incoming) byDate.set(point.date, point);
  return normalizeMemoryTimeline([...byDate.values()]);
};

export function normalizeMemoryEntry(entry: MemoryEntry, oldFolderName?: string): MemoryEntry {
  const folderId = memorySection(entry.folderId);
  const keywords = normalizeMemoryKeywords(entry.keywords);
  if (oldFolderName && !known.has(entry.folderId) && !keywords.includes(oldFolderName)) keywords.push(oldFolderName);
  if (!keywords.length) keywords.push((entry.title?.trim() || memoryTitle(entry.content)).slice(0, 20));
  const writtenAt = memoryDate(entry.writtenAt || entry.createdAt || entry.updatedAt);
  const timeline = normalizeMemoryTimeline(entry.timeline);
  if (folderId === 'events' && !timeline.length && entry.content.trim()) timeline.push({ date: writtenAt, description: entry.content });
  return {
    ...entry,
    folderId,
    title: entry.title?.trim() || memoryTitle(entry.content),
    keywords,
    writtenAt,
    eventStatus: folderId === 'events' ? (entry.eventStatus || (entry.folderId === 'past' ? 'ended' : 'active')) : undefined,
    timeline: folderId === 'events' ? timeline : undefined,
    attentionEnabled: folderId === 'aspects' ? entry.attentionEnabled !== false : undefined
  };
}

export function normalizeMemoryLibrary(library: MemoryLibrary): MemoryLibrary {
  const names = new Map(library.folders.map(folder => [folder.id, folder.name]));
  const folders = MEMORY_FOLDER_DEFAULTS.map(defaultFolder => {
    const existing = library.folders.find(folder => folder.id === defaultFolder.id);
    return { ...defaultFolder, builtIn: true, updatedAt: existing?.updatedAt || '1970-01-01T00:00:00.000Z' };
  });
  return { ...library, schemaVersion: 3, folders,
    entries: library.entries.map(entry => normalizeMemoryEntry(entry, names.get(entry.folderId))) };
}

/**
 * @file assistantMemoryStructure.ts
 * @updated 2026-11-12: Drops obsolete manual-lock metadata while preserving file identity and revisions.
 * @input Legacy or current canonical memory records
 * @output Four-section file-like records without losing their original text or provenance
 * @updated 2026-11-11: Separates aspect categories from their memory entries.
 */
import { MEMORY_FOLDER_DEFAULTS } from '../constants/assistantMemoryDefaults';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
import { memoryFingerprint } from './assistantMemoryMigration';
import type { MemoryAspect, MemoryEntry, MemoryLibrary, MemoryTimelinePoint } from '../types/assistantMemory';

export const UNFILED_ASPECT_ID = 'aspect-unfiled';
const OLD_DATE = '1970-01-01T00:00:00.000Z';
const presetAspects = (): MemoryAspect[] => DREAM_TOPIC_PRESETS.map(topic => ({ id: topic.id, title: topic.title,
  note: topic.note, enabled: true, createdAt: OLD_DATE, updatedAt: OLD_DATE }));
const legacyAspectId = (topicId: string): string => DREAM_TOPIC_PRESETS.some(topic => topic.id === topicId)
  ? topicId : `legacy-aspect-${memoryFingerprint(`dream-topic:${topicId}`)}`;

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

export function normalizeMemoryEntry(entry: MemoryEntry): MemoryEntry {
  const { userProtected: _obsoleteLock, ...unlockedEntry } = entry as MemoryEntry & { userProtected?: unknown };
  const folderId = memorySection(entry.folderId);
  const keywords = normalizeMemoryKeywords(entry.keywords);
  const writtenAt = memoryDate(entry.writtenAt || entry.createdAt || entry.updatedAt);
  const timeline = normalizeMemoryTimeline(entry.timeline);
  if (folderId === 'events' && !timeline.length && entry.content.trim()) timeline.push({ date: writtenAt, description: entry.content });
  return {
    ...unlockedEntry,
    folderId,
    title: entry.title?.trim() || memoryTitle(entry.content),
    keywords,
    writtenAt,
    eventStatus: folderId === 'events' ? (entry.eventStatus || (entry.folderId === 'past' ? 'ended' : 'active')) : undefined,
    timeline: folderId === 'events' ? timeline : undefined,
    attentionEnabled: undefined,
    aspectId: folderId === 'aspects' ? entry.aspectId : undefined
  };
}

export function normalizeMemoryLibrary(library: MemoryLibrary, oldDream?: { entries?: Array<{ id?: string; topicId?: string }> }): MemoryLibrary {
  const folders = MEMORY_FOLDER_DEFAULTS.map(defaultFolder => {
    const existing = library.folders.find(folder => folder.id === defaultFolder.id);
    return { ...defaultFolder, builtIn: true, updatedAt: existing?.updatedAt || OLD_DATE };
  });
  const aspects = [...(library.aspects || [])];
  for (const entry of library.entries.filter(item => item.legacyGroup === 'dream-topic' && !item.deletedAt)) {
    if (!aspects.some(aspect => aspect.id === entry.id)) aspects.push({ id: entry.id, title: entry.title || memoryTitle(entry.content),
      note: entry.content === entry.title ? '' : entry.content, enabled: entry.attentionEnabled !== false,
      createdAt: entry.createdAt, updatedAt: entry.updatedAt });
  }
  if (library.schemaVersion !== 5 && !aspects.length) aspects.push(...presetAspects());
  const dreamTopicByEntry = new Map((oldDream?.entries || []).filter(item => item.id && item.topicId)
    .map(item => [`dream:${item.id}`, legacyAspectId(item.topicId!)]));
  const entries = library.entries.filter(entry => entry.legacyGroup !== 'dream-topic').map(entry => {
    const normalized = normalizeMemoryEntry(library.schemaVersion === 3 && entry.origin === 'legacy' && entry.revision === 1
      ? { ...entry, keywords: [] } : entry);
    if (normalized.folderId !== 'aspects' || normalized.deletedAt) return normalized;
    const sourceLabel = entry.legacyGroup === 'dream' ? entry.sourceRefs[0]?.label || '' : '';
    const labeledAspect = aspects.find(aspect => sourceLabel === aspect.title || sourceLabel.startsWith(`${aspect.title} ·`));
    const linked = [normalized.aspectId, entry.legacyKey ? dreamTopicByEntry.get(entry.legacyKey) : undefined, labeledAspect?.id]
      .find(id => aspects.some(aspect => aspect.id === id && !aspect.deletedAt));
    return { ...normalized, aspectId: linked || UNFILED_ASPECT_ID };
  });
  if (entries.some(entry => entry.aspectId === UNFILED_ASPECT_ID) && !aspects.some(aspect => aspect.id === UNFILED_ASPECT_ID)) {
    aspects.push({ id: UNFILED_ASPECT_ID, title: '未分类', enabled: false, createdAt: OLD_DATE, updatedAt: OLD_DATE });
  }
  return { ...library, schemaVersion: 5, folders, aspects, entries };
}

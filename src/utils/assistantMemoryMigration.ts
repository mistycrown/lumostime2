/**
 * @file assistantMemoryMigration.ts
 * @input Unmodified legacy memory/Dream JSON objects
 * @output Stable, lossless migration entries with source provenance
 * @updated 2026-11-11: Links old Dream content to its aspect category.
 */
import type { MemoryEntry } from '../types/assistantMemory';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';

export const memoryFingerprint = (text: string): string => {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
};
const strings = (value: unknown): string[] => (Array.isArray(value) ? value : [value])
  .filter((item): item is string => typeof item === 'string' && Boolean(item.trim()));

export function migrateLegacyMemory(memory: any, dream: any): MemoryEntry[] {
  const entries: MemoryEntry[] = [];
  const oldTime = typeof memory?.updatedAt === 'string' ? memory.updatedAt : '1970-01-01T00:00:00.000Z';
  const append = (content: string, folderId: string, key: string, time: string, group: string, extra: Partial<MemoryEntry> = {}) => {
    entries.push({ id: `legacy-${memoryFingerprint(key)}`, folderId, content, revision: 1,
      createdAt: time, updatedAt: time, lastEvidenceAt: '1970-01-01T00:00:00.000Z',
      origin: 'legacy', userProtected: group !== 'dream', pinned: false,
      sourceRefs: [{ id: `legacy:${memoryFingerprint(key)}`, version: memoryFingerprint(content), occurredAt: time, label: group }],
      legacyKey: key, legacyGroup: group, ...extra });
  };
  for (const group of ['profileMemory', 'preferenceMemory']) {
    for (const text of strings(memory?.[group])) append(text, 'about-me', `${group}:${text.trim()}`, oldTime, group);
  }
  for (const text of strings(memory?.workingMemorySummary)) append(text, 'ongoing', `workingMemorySummary:${text.trim()}`, oldTime, '旧工作摘要');
  for (const entry of Array.isArray(dream?.entries) ? dream.entries : []) {
    if (typeof entry?.content !== 'string' || !entry.content.trim()) continue;
    const topic = dream?.topics?.find((item: any) => item.id === entry.topicId);
    const time = entry.updatedAt || entry.observedAt || oldTime;
    append(entry.content, 'patterns', `dream:${entry.id || memoryFingerprint(entry.content)}`, time, 'dream', {
      aspectId: topic ? (DREAM_TOPIC_PRESETS.some(preset => preset.id === topic.id) ? topic.id
        : `legacy-aspect-${memoryFingerprint(`dream-topic:${topic.id || topic.title}`)}`) : undefined,
      archived: entry.status === 'archived',
      sourceRefs: [{ id: `dream:${entry.id}`, version: memoryFingerprint(entry.content),
        occurredAt: entry.observedAt || entry.observedRangeEnd || oldTime,
        label: [topic?.title || entry.topicId, entry.observedRangeStart, entry.observedRangeEnd, entry.sourceSummary].filter(Boolean).join(' · ') }]
    });
  }
  return entries;
}

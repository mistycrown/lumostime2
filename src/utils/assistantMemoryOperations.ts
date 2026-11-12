/** @file assistantMemoryOperations.ts @input Untrusted model JSON @output Valid file-like memory operations @updated 2026-11-12: Accepts an unambiguous folder name in type as a create operation. */
import type { MemoryEventStatus, MemoryOperation } from '../types/assistantMemory';
import { normalizeMemoryKeywords, normalizeMemoryTimeline } from './assistantMemoryStructure';
const status = (value: unknown): MemoryEventStatus | undefined => value === 'active' || value === 'paused' || value === 'ended' ? value : undefined;
const fields = (item: any) => ({
  ...(typeof item.title === 'string' ? { title: item.title } : {}),
  ...(typeof item.aspectId === 'string' ? { aspectId: item.aspectId } : {}),
  ...(Array.isArray(item.keywords) ? { keywords: normalizeMemoryKeywords(item.keywords) } : {}),
  ...(typeof item.writtenAt === 'string' ? { writtenAt: item.writtenAt } : {}),
  ...(status(item.eventStatus) ? { eventStatus: status(item.eventStatus) } : {}),
  ...(Array.isArray(item.timeline) ? { timeline: normalizeMemoryTimeline(item.timeline) } : {}),
  ...(typeof item.attentionEnabled === 'boolean' ? { attentionEnabled: item.attentionEnabled } : {})
});
export function normalizeMemoryOperations(value: unknown): MemoryOperation[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item): MemoryOperation[] => {
    if (!item || typeof item !== 'object') return [];
    const folderAsCreate = ['about-me', 'events', 'entities', 'aspects'].includes(item.type)
      && item.type === item.folderId && !item.id && item.expectedRevision === undefined;
    if ((item.type === 'create' || folderAsCreate) && typeof item.folderId === 'string' && typeof item.content === 'string') {
      return [{ type: 'create', folderId: item.folderId, content: item.content, ...fields(item) }];
    }
    if (typeof item.id !== 'string' || !Number.isInteger(item.expectedRevision) || item.expectedRevision < 1) return [];
    if (item.type === 'delete') return [{ type: 'delete', id: item.id, expectedRevision: item.expectedRevision }];
    if (item.type === 'update' && (typeof item.content === 'string' || typeof item.folderId === 'string' || typeof item.aspectId === 'string' || typeof item.title === 'string' || Array.isArray(item.keywords)
      || typeof item.writtenAt === 'string' || Array.isArray(item.timeline) || typeof item.eventStatus === 'string' || typeof item.attentionEnabled === 'boolean')) {
      return [{ type: 'update', id: item.id, expectedRevision: item.expectedRevision,
        ...(typeof item.content === 'string' ? { content: item.content } : {}),
        ...(typeof item.folderId === 'string' ? { folderId: item.folderId } : {}), ...fields(item) }];
    }
    return [];
  });
}

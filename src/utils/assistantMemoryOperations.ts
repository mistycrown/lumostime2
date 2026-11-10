/** @file assistantMemoryOperations.ts @input Untrusted model JSON @output Valid operation shapes @updated 2026-11-10 */
import type { MemoryOperation } from '../types/assistantMemory';
export function normalizeMemoryOperations(value: unknown): MemoryOperation[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item): MemoryOperation[] => {
    if (!item || typeof item !== 'object') return [];
    if (item.type === 'create' && typeof item.folderId === 'string' && typeof item.content === 'string') {
      return [{ type: 'create', folderId: item.folderId, content: item.content }];
    }
    if (typeof item.id !== 'string' || !Number.isInteger(item.expectedRevision) || item.expectedRevision < 1) return [];
    if (item.type === 'delete') return [{ type: 'delete', id: item.id, expectedRevision: item.expectedRevision }];
    if (item.type === 'update' && (typeof item.content === 'string' || typeof item.folderId === 'string')) {
      return [{ type: 'update', id: item.id, expectedRevision: item.expectedRevision,
        ...(typeof item.content === 'string' ? { content: item.content } : {}),
        ...(typeof item.folderId === 'string' ? { folderId: item.folderId } : {}) }];
    }
    return [];
  });
}

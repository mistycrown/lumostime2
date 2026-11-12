/** @file assistantMemoryFormatMigrationService.test.ts @input Legacy files and model rewrites @output Explicit migration scope and concurrent-edit protection @updated 2026-11-12 */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./assistantMemoryEvidenceService', () => ({ assistantMemoryEvidenceService: { getProjectContext: vi.fn(async () => ({ todos: [], categories: [] })) } }));
import { aiService } from './aiService';
import { assistantMemoryLibraryService as library } from './assistantMemoryLibraryService';
import { assistantMemoryFormatMigrationService as migration } from './assistantMemoryFormatMigrationService';
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
it('reclassifies an explicitly selected protected profile without allowing unrelated edits or deletions', async () => {
  library.importLegacy({ profileMemory: ['论文项目正在验证'], updatedAt: '2026-11-01T00:00:00Z' });
  const original = library.getLibrary().entries[0];
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValue({ result: { operations: [
    { type: 'update', id: original.id, expectedRevision: original.revision, folderId: 'events', title: '论文项目', keywords: [], eventStatus: 'active' },
    { type: 'delete', id: original.id, expectedRevision: original.revision + 1 },
    { type: 'update', id: 'unrelated', expectedRevision: 1, content: '不应写入' }
  ] }, debug: {} } as any);
  const result = await migration.migrate();
  expect(result.changes).toHaveLength(1);
  expect(library.getLibrary().entries[0]).toMatchObject({ folderId: 'events', title: '论文项目', sourceRefs: original.sourceRefs });
  expect(library.getLibrary().entries[0].deletedAt).toBeUndefined();
});
it('preserves an edit made while migration was running', async () => {
  library.importLegacy({ profileMemory: ['旧内容'] });
  const original = library.getLibrary().entries[0];
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockImplementation(async () => {
    library.applyOperations([{ type: 'update', id: original.id, expectedRevision: original.revision, content: '用户新内容' }], { actor: 'user', epoch: library.getLibrary().epoch });
    return { result: { operations: [{ type: 'update', id: original.id, expectedRevision: original.revision, content: '模型旧内容' }] } } as any;
  });
  const result = await migration.migrate();
  expect(result.conflicts).toHaveLength(1);
  expect(library.getLibrary().entries[0].content).toBe('用户新内容');
});

/** @file assistantMemoryLibraryService.test.ts @input Legacy data, operations and merges @output Migration, capacity, conflict and deletion regressions @updated 2026-11-10 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantMemoryLibraryService as service } from './assistantMemoryLibraryService';
import { LEGACY_MEMORY_KEY, LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { migrateLegacyMemory } from '../utils/assistantMemoryMigration';
const create = (content: string, actor: 'user' | 'assistant' | 'dream' = 'user', folderId = 'about-me') => service.applyOperations([{ type: 'create', content, folderId }], { actor, epoch: service.getLibrary().epoch });
beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
describe('unified memory repository', () => {
  it('saves 100 entries without truncation and keeps stable read timestamps', () => {
    const epoch = service.getLibrary().epoch;
    service.applyOperations(Array.from({ length: 100 }, (_, i) => ({ type: 'create' as const, content: `记忆 ${i}`, folderId: 'about-me' })), { actor: 'user', epoch });
    const raw = localStorage.getItem(service.getStorageKey());
    expect(service.getLibrary().entries).toHaveLength(100);
    expect(localStorage.getItem(service.getStorageKey())).toBe(raw);
  });
  it('rejects empty, oversized and unknown-folder writes without cropping content', () => {
    expect(create(' ').conflicts).toHaveLength(1);
    expect(create('x'.repeat(8001)).conflicts).toHaveLength(1);
    expect(create('text', 'user', 'missing').conflicts).toHaveLength(1);
    expect(service.getLibrary().entries).toHaveLength(0);
  });
  it('moves entries without changing identity and rejects stale revisions', () => {
    const entry = create('work', 'assistant').changes[0].after;
    const epoch = service.getLibrary().epoch;
    const moved = service.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 1, folderId: 'ongoing' }], { actor: 'assistant', epoch });
    expect(moved.changes[0].after.id).toBe(entry.id);
    expect(service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 1 }], { actor: 'assistant', epoch }).conflicts).toHaveLength(1);
    expect(service.getLibrary().entries[0].folderId).toBe('ongoing');
  });
  it('protects manual content from automatic updates and deletes', () => {
    const entry = create('manual').changes[0].after;
    expect(entry.userProtected).toBe(true);
    for (const type of ['delete', 'update'] as const) expect(service.applyOperations([{ type, id: entry.id, expectedRevision: 1, content: 'changed' }], { actor: 'dream', epoch: service.getLibrary().epoch }).conflicts).toHaveLength(1);
  });
  it('only advances lastEvidenceAt when new actual evidence is supplied', () => {
    const entry = create('project', 'assistant', 'ongoing').changes[0].after;
    const result = service.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 1, content: 'rewrite' }], { actor: 'dream', epoch: service.getLibrary().epoch });
    expect(result.changes[0].after.lastEvidenceAt).toBe(entry.lastEvidenceAt);
  });
  it('keeps the old durable value when storage rejects a write', () => {
    create('saved'); const raw = localStorage.getItem(service.getStorageKey());
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => { if (key === service.getStorageKey()) throw new DOMException('full', 'QuotaExceededError'); write(key, value); });
    expect(() => create('unsaved')).toThrow('记忆未保存');
    expect(localStorage.getItem(service.getStorageKey())).toBe(raw);
  });
  it('deduplicates operation retries', () => {
    const epoch = service.getLibrary().epoch;
    const options = { actor: 'assistant' as const, epoch, operationId: 'same-turn' };
    service.applyOperations([{ type: 'create', content: 'first', folderId: 'about-me' }], options);
    service.applyOperations([{ type: 'create', content: 'paraphrased retry', folderId: 'about-me' }], options);
    expect(service.getLibrary().entries).toHaveLength(1);
  });
  it('does not resurrect deleted entries from newer ordinary backup edits', () => {
    const entry = create('deleted').changes[0].after;
    const backup = service.getLibrary();
    backup.entries[0].updatedAt = '2099-01-01T00:00:00Z';
    service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 1 }], { actor: 'user', epoch: backup.epoch });
    service.mergeLibrary(backup);
    expect(service.getLibrary().entries[0].deletedAt).toBeTruthy();
    expect(create('deleted', 'assistant').changes).toHaveLength(0);
  });
  it('changes reset epoch and blocks late responses after clearing', () => {
    const epoch = service.getLibrary().epoch;
    create('old'); service.clearLibrary();
    expect(service.getLibrary().epoch).not.toBe(epoch);
    expect(service.applyOperations([{ type: 'create', content: 'late', folderId: 'about-me' }], { actor: 'dream', epoch }).conflicts).toHaveLength(1);
  });
  it('does not undo a newer user edit or delete during retry', () => {
    const result = create('chat memory', 'assistant'); const entry = result.changes[0].after;
    service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 1 }], { actor: 'user', epoch: result.epoch });
    expect(service.revertChanges(result).changes).toHaveLength(0);
    expect(service.getLibrary().entries[0].deletedAt).toBeTruthy();
  });
  it('deletes custom folders by moving entries and retains built-ins', () => {
    const library = service.createFolder('custom'); const folder = library.folders.at(-1)!;
    const entry = create('custom entry', 'user', folder.id).changes[0].after;
    service.moveAndDeleteFolder(folder.id, 'past');
    expect(service.getLibrary().entries.find(item => item.id === entry.id)?.folderId).toBe('past');
    expect(() => service.moveAndDeleteFolder('about-me', 'past')).toThrow();
  });
});
describe('lossless legacy migration', () => {
  it('migrates 30 facts, long strings, summary and Dream provenance but no stale state or decisions', () => {
    const memory = { profileMemory: Array.from({ length: 30 }, (_, i) => `profile-${i}`), preferenceMemory: ['x'.repeat(9000)], workingMemorySummary: 'old work', lastKnownState: 'stale state', recentDecisions: ['agent decision'], updatedAt: '2026-01-01T00:00:00Z' };
    const dream = { topics: [{ id: 'custom', title: '自定义主题' }], entries: [{ id: 'd', topicId: 'custom', content: 'old pattern', status: 'archived', observedRangeStart: '2025-01-01', observedRangeEnd: '2025-02-01' }] };
    localStorage.setItem(LEGACY_MEMORY_KEY, JSON.stringify(memory)); localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify(dream));
    const library = service.getLibrary();
    expect(library.entries).toHaveLength(33);
    expect(library.entries.find(item => item.content.startsWith('xxx'))?.content.length).toBe(9000);
    expect(library.entries.find(item => item.content === 'old work')?.lastEvidenceAt).toContain('1970');
    const pattern = library.entries.find(item => item.content === 'old pattern')!;
    expect(pattern.folderId).toBe('patterns'); expect(pattern.archived).toBe(true);
    expect(pattern.sourceRefs[0].label).toContain('自定义主题');
    expect(library.entries.some(item => item.content === 'stale state' || item.content === 'agent decision')).toBe(false);
    expect(localStorage.getItem(`${service.getStorageKey()}:legacy-snapshot`)).toContain('old work');
    service.importLegacy(memory, dream); expect(service.getLibrary().entries).toHaveLength(33);
  });
  it('does not revive a deleted legacy source after old backup import or clear', () => {
    const memory = { profileMemory: ['legacy'] };
    service.importLegacy(memory); const library = service.getLibrary();
    service.applyOperations([{ type: 'delete', id: library.entries[0].id, expectedRevision: 1 }], { actor: 'user', epoch: library.epoch });
    service.importLegacy(memory); service.clearLibrary(); service.importLegacy(memory);
    expect(service.getLibrary().entries.filter(item => !item.deletedAt)).toHaveLength(0);
  });
  it('generates deterministic IDs without inventing evidence dates', () => {
    expect(migrateLegacyMemory({ profileMemory: ['x'] }, null)).toEqual(migrateLegacyMemory({ profileMemory: ['x'] }, null));
  });
});

/** @file assistantMemoryBackup.test.ts @input Versioned backup merges @output Tombstone/restore and snapshot round-trip regressions @updated 2026-11-10 */
import { beforeEach, expect, it } from 'vitest';
import { assistantMemoryLibraryService as service } from './assistantMemoryLibraryService';
beforeEach(() => localStorage.clear());
it('round-trips fixed sections, pin metadata, sources and tombstones', () => {
  const folder = service.getLibrary().folders.find(item => item.id === 'aspects')!;
  const epoch = service.getLibrary().epoch;
  const created = service.applyOperations([{ type: 'create', folderId: folder.id, title: '长期关注', keywords: ['研究'], writtenAt: '2026-11-10', content: '完整文本', pinned: true, sourceRefs: [{ id: 's', version: '1', occurredAt: '2026-11-10' }] }], { actor: 'user', epoch });
  service.applyOperations([{ type: 'delete', id: created.changes[0].after.id, expectedRevision: 1 }], { actor: 'user', epoch });
  const exported = JSON.parse(JSON.stringify(service.getLibrary()));
  localStorage.clear(); const restored = service.mergeLibrary(exported);
  expect(restored.entries[0]).toMatchObject({ title: '长期关注', keywords: ['研究'], writtenAt: '2026-11-10', content: '完整文本', pinned: true, sourceRefs: [{ id: 's', version: '1', occurredAt: '2026-11-10' }] });
  expect(restored.entries[0]).not.toHaveProperty('userProtected');
  expect(restored.entries[0].deletedAt).toBeTruthy();
  expect(restored.folders.map(item => item.id)).toEqual(['about-me', 'events', 'entities', 'aspects']);
});
it('round-trips aspect categories separately from their memory files', () => {
  const aspect = service.createAspect({ title: '写作模式', note: '关注写作中的变化' }).aspects!.find(item => item.title === '写作模式')!;
  service.updateAspect(aspect.id, { enabled: false });
  service.applyOperations([{ type: 'create', folderId: 'aspects', aspectId: aspect.id, title: '夜间修改', content: '夜里更容易修改' }],
    { actor: 'user', epoch: service.getLibrary().epoch });
  const exported = JSON.parse(JSON.stringify(service.getLibrary()));
  localStorage.clear();
  const restored = service.mergeLibrary(exported);
  expect(restored.aspects?.find(item => item.id === aspect.id)).toMatchObject({ title: '写作模式', note: '关注写作中的变化', enabled: false });
  expect(restored.entries[0].aspectId).toBe(aspect.id);
});
it('permits only a restore referring to the exact deletion and ignores its obsolete tombstone', () => {
  const result = service.applyOperations([{ type: 'create', folderId: 'about-me', content: 'fact' }], { actor: 'user', epoch: service.getLibrary().epoch });
  const id = result.changes[0].after.id;
  service.applyOperations([{ type: 'delete', id, expectedRevision: 1 }], { actor: 'user', epoch: result.epoch });
  const tombstone = service.getLibrary();
  service.applyOperations([{ type: 'restore', id, expectedRevision: 2 }], { actor: 'user', epoch: result.epoch });
  const restored = service.getLibrary();
  service.mergeLibrary(tombstone);
  expect(service.getLibrary().entries[0].deletedAt).toBeUndefined();
  service.replaceLibrary(tombstone); service.mergeLibrary(restored);
  expect(service.getLibrary().entries[0].deletedAt).toBeUndefined();
});
it('changes epoch for explicit replacement, keeping late-operation rejection', () => {
  const original = service.getLibrary(); service.replaceLibrary(original);
  expect(service.getLibrary().epoch).not.toBe(original.epoch);
});
it('does not create a sync revision when the same backup is merged again', () => {
  const exported = service.getLibrary();
  const first = service.mergeLibrary(exported);
  expect(service.mergeLibrary(exported).updatedAt).toBe(first.updatedAt);
});
it('rejects malformed backup entries without damaging the current library', () => {
  const library = service.getLibrary();
  const malformed = JSON.parse(JSON.stringify(library));
  malformed.entries.push({ id: 'broken', folderId: 'about-me', content: 'fact', revision: 1, updatedAt: new Date().toISOString() });
  expect(() => service.mergeLibrary(malformed)).toThrow();
  expect(service.getLibrary()).toEqual(library);
});

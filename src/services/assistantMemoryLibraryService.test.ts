/** @file assistantMemoryLibraryService.test.ts @input Legacy data, operations and merges @output Migration, capacity, conflict and deletion regressions @updated 2026-11-10 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantMemoryLibraryService as service } from './assistantMemoryLibraryService';
import { LEGACY_MEMORY_KEY, LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { memoryFingerprint, migrateLegacyMemory } from '../utils/assistantMemoryMigration';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
it('empties trash while preventing old backups and the same AI evidence from resurrecting it', () => {
  localStorage.clear();
  const epoch = service.getLibrary().epoch;
  const sourceRefs = [{ id: 'log:old', version: 'v1', occurredAt: '2026-11-01T00:00:00Z' }];
  const created = service.applyOperations([{ type: 'create', folderId: 'events', title: '旧项目', content: '已删除的内容', sourceRefs }], { actor: 'assistant', epoch });
  const oldBackup = service.getLibrary();
  const entry = created.changes[0].after;
  service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: entry.revision }], { actor: 'user', epoch });
  service.emptyTrash();
  expect(service.getLibrary().entries).toHaveLength(0);
  expect(JSON.stringify(service.getLibrary().purgedEntries)).not.toContain(entry.content);
  service.mergeLibrary(oldBackup);
  expect(service.getLibrary().entries).toHaveLength(0);
  const repeat = service.applyOperations([{ type: 'create', folderId: 'events', content: '同来源的改写', sourceRefs }], { actor: 'assistant', epoch });
  expect(repeat.changes).toHaveLength(0);
});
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
    expect(service.getLibrary().entries[0].folderId).toBe('events');
  });
  it('allows automatic updates and deletes after manual creation and editing', () => {
    const entry = create('manual').changes[0].after;
    const epoch = service.getLibrary().epoch;
    expect(entry).not.toHaveProperty('userProtected');
    service.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 1, content: 'user edit' }], { actor: 'user', epoch });
    const updated = service.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 2, content: 'new evidence' }], { actor: 'dream', epoch });
    expect(updated.changes[0].after.content).toBe('new evidence');
    expect(service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: 3 }], { actor: 'assistant', epoch }).changes[0].after.deletedAt).toBeTruthy();
  });
  it('removes legacy lock flags on load and backup import without changing revisions or content', () => {
    const created = create('legacy manual').changes[0].after;
    const legacy = { ...service.getLibrary(), entries: [{ ...created, userProtected: true }] };
    localStorage.setItem(service.getStorageKey(), JSON.stringify(legacy));
    expect(service.getLibrary().entries[0]).not.toHaveProperty('userProtected');
    expect(service.getLibrary().entries[0]).toMatchObject({ id: created.id, revision: created.revision, content: created.content });
    localStorage.clear();
    expect(service.mergeLibrary(legacy).entries[0]).not.toHaveProperty('userProtected');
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
  it('keeps exactly four fixed sections and places custom concerns under aspects', () => {
    expect(service.getLibrary().folders.map(folder => folder.id)).toEqual(['about-me', 'events', 'entities', 'aspects']);
    expect(() => service.createFolder('custom')).toThrow();
    expect(() => service.renameFolder('events', 'custom')).toThrow();
    expect(() => service.moveAndDeleteFolder('events', 'aspects')).toThrow();
    const entry = create('custom concern', 'user', 'aspects').changes[0].after;
    expect(entry.folderId).toBe('aspects');
    expect(entry.title).toBeTruthy(); expect(entry.writtenAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('tracks one event file, appends dated states and coalesces adjacent identical days', () => {
    const epoch = service.getLibrary().epoch;
    const first = service.applyOperations([{ type: 'create', folderId: 'events', title: '论文', keywords: ['论文'], content: '正在写论文',
      eventStatus: 'active', timeline: [{ date: '2026-11-01', description: '写第一章' }] }], { actor: 'assistant', epoch }).changes[0].after;
    expect(service.applyOperations([{ type: 'create', folderId: 'events', title: '论文', content: '继续写论文' }], { actor: 'assistant', epoch }).conflicts).toHaveLength(1);
    const updated = service.applyOperations([{ type: 'update', id: first.id, expectedRevision: 1,
      timeline: [{ date: '2026-11-02', description: '写第一章' }, { date: '2026-11-03', description: '写第二章' }] }], { actor: 'dream', epoch }).changes[0].after;
    expect(updated.timeline).toEqual([{ date: '2026-11-01', endDate: '2026-11-02', description: '写第一章' }, { date: '2026-11-03', description: '写第二章' }]);
  });
});
describe('lossless legacy migration', () => {
  it('keeps aspect categories separate from files and prevents deleting a populated category', () => {
    const aspect = service.createAspect({ title: '科研', note: '关注项目推进' }).aspects!.find(item => item.title === '科研')!;
    const epoch = service.getLibrary().epoch;
    const entry = service.applyOperations([{ type: 'create', folderId: 'aspects', aspectId: aspect.id, title: '实验进展', content: '开始采集' }], { actor: 'user', epoch }).changes[0].after;
    expect(service.getLibrary().entries).toHaveLength(1);
    expect(service.getLibrary().aspects?.find(item => item.id === aspect.id)?.note).toBe('关注项目推进');
    expect(() => service.deleteAspect(aspect.id)).toThrow('请先移动或删除');
    service.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: entry.revision }], { actor: 'user', epoch });
    service.deleteAspect(aspect.id);
    expect(service.getLibrary().aspects?.find(item => item.id === aspect.id)?.deletedAt).toBeTruthy();
    const restored = service.applyOperations([{ type: 'restore', id: entry.id, expectedRevision: 2 }], { actor: 'user', epoch });
    expect(restored.changes[0].after.aspectId).toBe('aspect-unfiled');
  });
  it('does not duplicate built-in aspect categories when old Dream defaults appear', () => {
    const initial = service.getLibrary().aspects!;
    service.importLegacy(undefined, { topics: DREAM_TOPIC_PRESETS.map(topic => ({ ...topic, enabled: true })), entries: [] });
    expect(service.getLibrary().aspects?.map(item => item.id)).toEqual(initial.map(item => item.id));
  });
  it('upgrades the existing v2 library without losing custom-folder text or old event history', () => {
    const original = service.getLibrary();
    const legacy = { ...original, schemaVersion: undefined,
      folders: [...original.folders, { id: 'ongoing', name: '正在做的事', updatedAt: '2026-01-01' }, { id: 'custom', name: '研究方向', updatedAt: '2026-01-01' }],
      entries: [
        { ...create('论文推进', 'assistant', 'events').changes[0].after, folderId: 'ongoing', title: undefined, keywords: undefined, timeline: undefined },
        { ...create('关注实验', 'assistant', 'aspects').changes[0].after, folderId: 'custom', title: undefined, keywords: undefined }
      ] };
    localStorage.setItem(service.getStorageKey(), JSON.stringify(legacy));
    const upgraded = service.getLibrary();
    expect(upgraded.folders.map(folder => folder.id)).toEqual(['about-me', 'events', 'entities', 'aspects']);
    expect(upgraded.entries[0]).toMatchObject({ folderId: 'events', title: '论文推进', eventStatus: 'active' });
    expect(upgraded.entries[0].timeline).toHaveLength(1);
    expect(upgraded.entries.map(entry => entry.keywords)).toEqual([[], []]);
    expect(localStorage.getItem(`${service.getStorageKey()}:v2-snapshot`)).toContain('研究方向');
  });
  it('migrates 30 facts, long strings, summary and Dream provenance but no stale state or decisions', () => {
    const memory = { profileMemory: Array.from({ length: 30 }, (_, i) => `profile-${i}`), preferenceMemory: ['x'.repeat(9000)], workingMemorySummary: 'old work', lastKnownState: 'stale state', recentDecisions: ['agent decision'], updatedAt: '2026-01-01T00:00:00Z' };
    const dream = { topics: [{ id: 'custom', title: '自定义主题' }], entries: [{ id: 'd', topicId: 'custom', content: 'old pattern', status: 'archived', observedRangeStart: '2025-01-01', observedRangeEnd: '2025-02-01' }] };
    localStorage.setItem(LEGACY_MEMORY_KEY, JSON.stringify(memory)); localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify(dream));
    const library = service.getLibrary();
    expect(library.entries).toHaveLength(33);
    expect(library.entries.find(item => item.content.startsWith('xxx'))?.content.length).toBe(9000);
    expect(library.entries.find(item => item.content === 'old work')?.lastEvidenceAt).toContain('1970');
    const pattern = library.entries.find(item => item.content === 'old pattern')!;
    expect(pattern.folderId).toBe('aspects'); expect(pattern.archived).toBe(true);
    const aspect = library.aspects?.find(item => item.title === '自定义主题');
    expect(aspect).toBeTruthy();
    expect(pattern.aspectId).toBe(aspect?.id);
    expect(library.entries.every(item => item.keywords?.length === 0)).toBe(true);
    expect(pattern.sourceRefs[0].label).toContain('自定义主题');
    expect(library.entries.some(item => item.content === 'stale state' || item.content === 'agent decision')).toBe(false);
    expect(localStorage.getItem(`${service.getStorageKey()}:legacy-snapshot`)).toContain('old work');
    service.importLegacy(memory, dream); expect(service.getLibrary().entries).toHaveLength(33);
  });
  it('converts an existing topic-as-entry and links its old Dream content', () => {
    const previous = service.getLibrary();
    const topicId = 'old-topic';
    const topicKey = `dream-topic:${topicId}`;
    const topicEntryId = `legacy-aspect-${memoryFingerprint(topicKey)}`;
    const time = '2026-01-01T00:00:00.000Z';
    const topicEntry = { id: topicEntryId, folderId: 'aspects', title: '生活节律', content: '关注作息规律', keywords: [],
      revision: 2, createdAt: time, updatedAt: time, lastEvidenceAt: time, userProtected: true, pinned: false, origin: 'legacy',
      legacyKey: topicKey, legacyGroup: 'dream-topic', attentionEnabled: false, sourceRefs: [] };
    const contentEntry = { ...topicEntry, id: `legacy-${memoryFingerprint('dream:observation')}`, title: '夜间工作', content: '晚上更能集中', revision: 1,
      userProtected: false, legacyKey: 'dream:observation', legacyGroup: 'dream', attentionEnabled: undefined };
    localStorage.setItem(service.getStorageKey(), JSON.stringify({ ...previous, schemaVersion: 4, aspects: undefined, entries: [topicEntry, contentEntry] }));
    localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify({ topics: [{ id: topicId, title: '生活节律' }],
      entries: [{ id: 'observation', topicId, content: '晚上更能集中' }] }));
    const upgraded = service.getLibrary();
    expect(upgraded.entries).toHaveLength(1);
    expect(upgraded.aspects?.find(item => item.id === topicEntryId)).toMatchObject({ title: '生活节律', note: '关注作息规律', enabled: false });
    expect(upgraded.entries[0].aspectId).toBe(topicEntryId);
    localStorage.removeItem(LEGACY_DREAM_KEY);
    const restored = service.replaceLibrary({ ...previous, schemaVersion: 4, aspects: undefined,
      entries: [topicEntry, { ...contentEntry, sourceRefs: [{ id: 'dream:observation', version: '1', occurredAt: time, label: '生活节律 · 来源' }] }] } as any);
    expect(restored.entries[0].aspectId).toBe(topicEntryId);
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
  it('clears only known inferred v3 keywords and keeps later manual edits', () => {
    const epoch = service.getLibrary().epoch;
    const created = service.applyOperations([
      { type: 'create', folderId: 'entities', title: '旧地点', content: '地点背景' },
      { type: 'create', folderId: 'aspects', title: '真实主题', keywords: ['研究'], content: '研究内容' }
    ], { actor: 'assistant', epoch }).changes.map(change => change.after);
    const old = { ...service.getLibrary(), schemaVersion: undefined, entries: created.map(entry => ({ ...entry, keywords: undefined })) };
    localStorage.setItem(`${service.getStorageKey()}:v2-snapshot`, JSON.stringify(old));
    const current = { ...service.getLibrary(), schemaVersion: 3 as const, entries: [
      { ...created[0], keywords: ['旧地点'] },
      { ...created[1], keywords: ['手动关键词'], revision: 2, userProtected: true }
    ] };
    localStorage.setItem(service.getStorageKey(), JSON.stringify(current));
    const upgraded = service.getLibrary();
    expect(upgraded.schemaVersion).toBe(5);
    expect(upgraded.entries.map(entry => entry.keywords)).toEqual([[], ['手动关键词']]);
    expect(service.getLibrary().entries[0].keywords).toEqual([]);
  });
});

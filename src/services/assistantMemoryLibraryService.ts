/**
 * @file assistantMemoryLibraryService.ts
 * @updated 2026-11-12: Removes manual locking and migrates obsolete protection flags on load.
 * @updated 2026-11-12: Empties deleted files while retaining compact anti-resurrection markers.
 * @input Versioned operations, legacy sources and backup merges
 * @output Atomic durable folder library, tombstones and actual changes
 * @updated 2026-11-11: Stores aspect categories separately and migrates old Dream topics into them.
 */
import type { MemoryApplyResult, MemoryEntry, MemoryLibrary, MemoryOperation } from '../types/assistantMemory';
import { MEMORY_CONTENT_LIMIT, MEMORY_FOLDER_DEFAULTS, MEMORY_LIBRARY_CHANGED, MEMORY_LIBRARY_KEY } from '../constants/assistantMemoryDefaults';
import { LEGACY_MEMORY_KEY, LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { migrateLegacyMemory } from '../utils/assistantMemoryMigration';
import { memoryDate, memorySection, memoryTitle, mergeMemoryTimeline, normalizeMemoryEntry, normalizeMemoryKeywords, normalizeMemoryLibrary, normalizeMemoryTimeline, UNFILED_ASPECT_ID } from '../utils/assistantMemoryStructure';
import { memoryFingerprint } from '../utils/assistantMemoryMigration';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import { assistantRuntimeStateService } from './assistantRuntimeStateService';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';

const parse = (raw: string | null): any => raw ? JSON.parse(raw) : undefined;
const now = () => new Date().toISOString();
const isValidLibrary = (value: unknown): value is MemoryLibrary => {
  if (!value || typeof value !== 'object') return false;
  const library = value as MemoryLibrary;
  return library.version === 2 && typeof library.epoch === 'string' &&
    Array.isArray(library.folders) && Array.isArray(library.entries) &&
    (!library.aspects || (Array.isArray(library.aspects) && library.aspects.every(aspect => typeof aspect.id === 'string' && typeof aspect.title === 'string' && typeof aspect.updatedAt === 'string'))) &&
    library.folders.every(folder => typeof folder.id === 'string' && typeof folder.name === 'string' && typeof folder.updatedAt === 'string') &&
    library.entries.every(entry => typeof entry.id === 'string' && typeof entry.folderId === 'string' &&
      typeof entry.content === 'string' && typeof entry.updatedAt === 'string' &&
      Number.isInteger(entry.revision) && entry.revision > 0 && Array.isArray(entry.sourceRefs) &&
      entry.sourceRefs.every(ref => typeof ref.id === 'string' && typeof ref.version === 'string' && typeof ref.occurredAt === 'string'));
};
const emptyLibrary = (): MemoryLibrary => ({ version: 2, epoch: crypto.randomUUID(), updatedAt: now(),
  folders: MEMORY_FOLDER_DEFAULTS.map(folder => ({ ...folder, builtIn: true, updatedAt: '1970-01-01T00:00:00.000Z' })),
  entries: [], importedKeys: [], appliedOperationIds: [] });
const publish = () => {
  notifyAIBackupDataChanged();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MEMORY_LIBRARY_CHANGED));
};
function save(library: MemoryLibrary, notify = true): MemoryLibrary {
  try { localStorage.setItem(MEMORY_LIBRARY_KEY, JSON.stringify(library)); }
  catch { throw new Error('本地存储空间不足或不可用，记忆未保存。请先导出备份后释放空间。'); }
  if (notify) publish();
  return library;
}
const migrateInto = (library: MemoryLibrary, memory: unknown, dream: unknown): boolean => {
  let changed = false;
  for (const entry of migrateLegacyMemory(memory, dream)) {
    if (library.purgedEntries?.some(marker => marker.id === entry.id || marker.contentHash === memoryFingerprint(entry.content.trim()))) continue;
    if (library.importedKeys.includes(entry.legacyKey!) || library.entries.some(item => item.id === entry.id)) continue;
    library.entries.push(entry);
    library.importedKeys.push(entry.legacyKey!);
    changed = true;
  }
  const oldDream = dream as { topics?: Array<{ id?: string; title?: string; note?: string; enabled?: boolean; createdAt?: string; updatedAt?: string }>;
    entries?: Array<{ id?: string; topicId?: string }> } | undefined;
  for (const topic of oldDream?.topics || []) {
    if (!topic?.title?.trim()) continue;
    const key = `dream-topic:${topic.id || topic.title}`;
    const historicId = `legacy-aspect-${memoryFingerprint(key)}`;
    const id = library.entries.some(entry => entry.id === historicId) || library.aspects?.some(aspect => aspect.id === historicId)
      ? historicId : DREAM_TOPIC_PRESETS.some(preset => preset.id === topic.id) ? topic.id! : historicId;
    if (library.aspects?.some(aspect => aspect.id === id) || library.entries.some(entry => entry.id === id)) continue;
    const time = topic.createdAt || topic.updatedAt || now();
    library.aspects = [...(library.aspects || []), { id, title: topic.title.trim(), note: topic.note?.trim(),
      enabled: topic.enabled !== false, createdAt: time, updatedAt: topic.updatedAt || time }];
    library.importedKeys.push(key); changed = true;
  }
  for (const oldEntry of oldDream?.entries || []) {
    if (!oldEntry.id || !oldEntry.topicId) continue;
    const topic = oldDream?.topics?.find(item => item.id === oldEntry.topicId);
    if (!topic) continue;
    const historicId = `legacy-aspect-${memoryFingerprint(`dream-topic:${topic.id || topic.title}`)}`;
    const aspectId = library.aspects?.some(item => item.id === historicId) ? historicId
      : DREAM_TOPIC_PRESETS.some(preset => preset.id === topic.id) ? topic.id! : historicId;
    const entry = library.entries.find(item => item.legacyKey === `dream:${oldEntry.id}` && !item.deletedAt);
    if (entry && (!entry.aspectId || entry.aspectId === UNFILED_ASPECT_ID) && library.aspects?.some(item => item.id === aspectId && !item.deletedAt)) {
      entry.aspectId = aspectId; changed = true;
    }
  }
  return changed;
};

export const assistantMemoryLibraryService = {
  getStorageKey: () => MEMORY_LIBRARY_KEY,
  getMigrationSnapshot(): unknown { return parse(localStorage.getItem(`${MEMORY_LIBRARY_KEY}:legacy-snapshot`)); },
  restoreMigrationSnapshot(snapshot: unknown): void {
    if (snapshot && !localStorage.getItem(`${MEMORY_LIBRARY_KEY}:legacy-snapshot`)) localStorage.setItem(`${MEMORY_LIBRARY_KEY}:legacy-snapshot`, JSON.stringify(snapshot));
  },
  getLibrary(): MemoryLibrary {
    const raw = localStorage.getItem(MEMORY_LIBRARY_KEY);
    if (raw) {
      const library = parse(raw) as MemoryLibrary;
      if (!isValidLibrary(library)) throw new Error('无法读取记忆库，原始数据已保留。');
      if (library.schemaVersion !== 5 || !Array.isArray(library.aspects) || library.folders.length !== 4 || library.folders.some(folder => !MEMORY_FOLDER_DEFAULTS.some(item => item.id === folder.id))
        || library.entries.some(entry => !entry.title || !Array.isArray(entry.keywords) || !entry.writtenAt || !MEMORY_FOLDER_DEFAULTS.some(folder => folder.id === entry.folderId))) {
        const snapshotKey = `${MEMORY_LIBRARY_KEY}:v${library.schemaVersion || 2}-snapshot`;
        if (!localStorage.getItem(snapshotKey)) localStorage.setItem(snapshotKey, raw);
        if (library.schemaVersion === 3) {
          let original: MemoryLibrary | undefined;
          try { original = parse(localStorage.getItem(`${MEMORY_LIBRARY_KEY}:v2-snapshot`)); } catch { /* Keep the original snapshot untouched. */ }
          const before = new Map((original?.entries || []).map(entry => [entry.id, entry]));
          library.entries = library.entries.map(entry => {
            const source = before.get(entry.id);
            const missingBefore = source && !Array.isArray(source.keywords) && source.revision === entry.revision;
            const untouchedLegacy = entry.origin === 'legacy' && entry.revision === 1;
            return missingBefore || untouchedLegacy ? { ...entry, keywords: [] } : entry;
          });
        }
        const dream = parse(localStorage.getItem(LEGACY_DREAM_KEY));
        migrateInto(library, undefined, dream);
        return save(normalizeMemoryLibrary({ ...library, appliedOperationIds: library.appliedOperationIds || [] }, dream));
      }
      if (library.entries.some(entry => Object.prototype.hasOwnProperty.call(entry, 'userProtected'))) {
        return save({ ...library, entries: library.entries.map(normalizeMemoryEntry), appliedOperationIds: library.appliedOperationIds || [] });
      }
      return { ...library, appliedOperationIds: library.appliedOperationIds || [] };
    }
    const library = emptyLibrary();
    const memoryRaw = localStorage.getItem(LEGACY_MEMORY_KEY);
    const dreamRaw = localStorage.getItem(LEGACY_DREAM_KEY);
    // The snapshot is written before the canonical store. A failure leaves both sources intact.
    if ((memoryRaw || dreamRaw) && !localStorage.getItem(`${MEMORY_LIBRARY_KEY}:legacy-snapshot`)) {
      localStorage.setItem(`${MEMORY_LIBRARY_KEY}:legacy-snapshot`, JSON.stringify({ version: 1, at: now(), memoryRaw, dreamRaw }));
    }
    const memory = parse(memoryRaw);
    const dream = parse(dreamRaw);
    migrateInto(library, memory, dream);
    return save(normalizeMemoryLibrary(library, dream), false);
  },
  importLegacy(memory?: unknown, dream?: unknown): MemoryLibrary {
    const library = this.getLibrary();
    return migrateInto(library, memory, dream) ? save(normalizeMemoryLibrary({ ...library, updatedAt: now() }, dream as any)) : library;
  },
  subscribe(listener: () => void): () => void {
    const storageListener = (event: StorageEvent) => { if (!event.key || event.key === MEMORY_LIBRARY_KEY) listener(); };
    window.addEventListener(MEMORY_LIBRARY_CHANGED, listener);
    window.addEventListener('storage', storageListener);
    return () => { window.removeEventListener(MEMORY_LIBRARY_CHANGED, listener); window.removeEventListener('storage', storageListener); };
  },
  applyOperations(operations: MemoryOperation[], options: { actor: 'user' | 'assistant' | 'dream'; epoch: string; operationId?: string }): MemoryApplyResult {
    const library = this.getLibrary();
    const result: MemoryApplyResult = { changes: [], conflicts: [], epoch: library.epoch };
    if (options.epoch !== library.epoch) return { ...result, conflicts: ['记忆库已重置，请重新读取后再操作。'] };
    if (options.operationId && library.appliedOperationIds.includes(options.operationId)) return result;
    if (!Array.isArray(operations)) return { ...result, conflicts: ['记忆操作格式无效'] };
    for (const operation of operations) {
      if (!operation || typeof operation !== 'object') { result.conflicts.push('记忆操作格式无效'); continue; }
      const current = 'id' in operation ? library.entries.find(entry => entry.id === operation.id) : undefined;
      const content = 'content' in operation ? operation.content : undefined;
      const requestedFolder = 'folderId' in operation ? operation.folderId : undefined;
      const folder = requestedFolder && ['about-me', 'events', 'entities', 'aspects', 'ongoing', 'past', 'patterns'].includes(requestedFolder)
        ? memorySection(requestedFolder) : requestedFolder;
      const aspectId = 'aspectId' in operation ? operation.aspectId : current?.aspectId;
      if (content !== undefined && (typeof content !== 'string' || !content.trim() || (content.length > MEMORY_CONTENT_LIMIT && content !== current?.content))) {
        result.conflicts.push('记忆不能为空，新增内容不能超过 8000 字符'); continue;
      }
      if ('writtenAt' in operation && operation.writtenAt !== undefined && memoryDate(operation.writtenAt) !== operation.writtenAt) {
        result.conflicts.push('撰写日期无效'); continue;
      }
      if (folder !== undefined && !library.folders.some(item => item.id === folder)) { result.conflicts.push('文件夹不存在'); continue; }
      if (operation.type !== 'restore' && (folder || current?.folderId) === 'aspects' && aspectId && !library.aspects?.some(item => item.id === aspectId && !item.deletedAt)) {
        result.conflicts.push('方面分类不存在'); continue;
      }
      if ((folder || current?.folderId) === 'about-me' && content && content.split(/[。！？\n]/).filter(part => part.trim()).length > 1) {
        result.conflicts.push('关于我的每条记忆只能写一句话'); continue;
      }
      if (operation.type === 'create') {
        if (!content || !folder) { result.conflicts.push('缺少记忆内容或文件夹'); continue; }
        if (options.actor !== 'user' && library.purgedEntries?.some(marker => marker.contentHash === memoryFingerprint(content.trim())
          || operation.sourceRefs?.some(ref => marker.sourceHashes.includes(memoryFingerprint(JSON.stringify([ref.id, ref.version])))))) continue;
        if (operation.legacyKey && library.importedKeys.includes(operation.legacyKey)) continue;
        // Deleted text and its evidence remain excluded from automatic recreation and old retries.
        const duplicate = library.entries.find(entry => entry.content.trim() === content.trim());
        const sameFile = folder && ['events', 'entities', 'aspects'].includes(folder) && operation.title?.trim()
          ? library.entries.find(entry => entry.folderId === folder && (folder !== 'aspects' || entry.aspectId === (aspectId || UNFILED_ASPECT_ID))
            && entry.title?.trim().toLocaleLowerCase() === operation.title!.trim().toLocaleLowerCase())
          : undefined;
        if (duplicate || sameFile || (operation.id && current)) {
          if (options.actor === 'user') result.conflicts.push(duplicate?.deletedAt ? '该内容已删除，请从删除记录恢复' : '已存在相同记忆');
          else if (sameFile) result.conflicts.push(`${sameFile.id}: 已有同名文件，请更新现有条目`);
          continue;
        }
        if (options.actor !== 'user' && library.entries.some(entry => entry.deletedAt && operation.sourceRefs?.some(ref => entry.sourceRefs.some(old => old.id === ref.id && old.version === ref.version)))) continue;
        const time = now();
        if (folder === 'aspects' && !aspectId && !library.aspects?.some(item => item.id === UNFILED_ASPECT_ID)) {
          library.aspects = [...(library.aspects || []), { id: UNFILED_ASPECT_ID, title: '未分类', enabled: false, createdAt: time, updatedAt: time }];
        }
        const entry: MemoryEntry = normalizeMemoryEntry({ id: operation.id || crypto.randomUUID(), folderId: folder, content,
          aspectId: folder === 'aspects' ? (aspectId || UNFILED_ASPECT_ID) : undefined,
          title: operation.title?.trim() || memoryTitle(content), keywords: normalizeMemoryKeywords(operation.keywords),
          writtenAt: memoryDate(operation.writtenAt || time), eventStatus: operation.eventStatus,
          timeline: normalizeMemoryTimeline(operation.timeline), attentionEnabled: operation.attentionEnabled,
          revision: 1, createdAt: time, updatedAt: time,
          lastEvidenceAt: operation.sourceRefs?.map(ref => ref.occurredAt).sort().at(-1) || time,
          pinned: options.actor === 'user' && Boolean(operation.pinned), origin: options.actor,
          sourceRefs: operation.sourceRefs || [], legacyKey: operation.legacyKey, legacyGroup: operation.legacyGroup });
        library.entries.push(entry);
        if (operation.legacyKey) library.importedKeys.push(operation.legacyKey);
        result.changes.push({ after: entry });
        continue;
      }
      if (!current || current.revision !== operation.expectedRevision || (current.deletedAt && operation.type !== 'restore')) {
        result.conflicts.push(`${'id' in operation ? operation.id : ''}: 记忆已修改或删除`); continue;
      }
      if (options.actor !== 'user' && operation.type === 'restore') {
        result.conflicts.push(`${current.id}: 已删除的记忆只能由用户恢复`); continue;
      }
      const before = { ...current };
      const next = { ...current, revision: current.revision + 1, updatedAt: now() };
      if (operation.type === 'delete') { next.deletedAt = now(); next.deletionId = crypto.randomUUID(); }
      else if (operation.type === 'restore') {
        next.restoredDeletionId = current.deletionId; delete next.deletedAt;
        if (next.folderId === 'aspects' && !library.aspects?.some(item => item.id === next.aspectId && !item.deletedAt)) {
          next.aspectId = UNFILED_ASPECT_ID;
          if (!library.aspects?.some(item => item.id === UNFILED_ASPECT_ID && !item.deletedAt)) {
            const time = now();
            library.aspects = [...(library.aspects || []).filter(item => item.id !== UNFILED_ASPECT_ID),
              { id: UNFILED_ASPECT_ID, title: '未分类', enabled: false, createdAt: time, updatedAt: time }];
          }
        }
      }
      else if (operation.type === 'update') {
        if (content !== undefined) next.content = content;
        if (folder !== undefined) next.folderId = folder;
        if (operation.aspectId !== undefined) next.aspectId = operation.aspectId;
        else if (next.folderId === 'aspects' && !next.aspectId) next.aspectId = UNFILED_ASPECT_ID;
        if (next.folderId === 'aspects' && next.aspectId === UNFILED_ASPECT_ID && !library.aspects?.some(item => item.id === UNFILED_ASPECT_ID)) {
          const time = now();
          library.aspects = [...(library.aspects || []), { id: UNFILED_ASPECT_ID, title: '未分类', enabled: false, createdAt: time, updatedAt: time }];
        }
        if (operation.title !== undefined) next.title = operation.title.trim() || memoryTitle(next.content);
        if (operation.keywords !== undefined) next.keywords = normalizeMemoryKeywords(operation.keywords);
        if (operation.writtenAt !== undefined) next.writtenAt = memoryDate(operation.writtenAt);
        if (operation.eventStatus !== undefined) next.eventStatus = operation.eventStatus;
        if (operation.timeline !== undefined) next.timeline = options.actor === 'user'
          ? normalizeMemoryTimeline(operation.timeline)
          : mergeMemoryTimeline(current.timeline, normalizeMemoryTimeline(operation.timeline));
        if (operation.attentionEnabled !== undefined) next.attentionEnabled = operation.attentionEnabled;
        if (operation.pinned !== undefined && options.actor === 'user') next.pinned = Boolean(operation.pinned);
        if (operation.sourceRefs?.length) {
          next.sourceRefs = [...current.sourceRefs, ...operation.sourceRefs].filter((ref, index, all) => all.findIndex(item => item.id === ref.id && item.version === ref.version) === index);
          next.lastEvidenceAt = next.sourceRefs.map(ref => ref.occurredAt).sort().at(-1) || current.lastEvidenceAt;
        }
      } else { result.conflicts.push('未知记忆操作'); continue; }
      const normalized = normalizeMemoryEntry(next);
      library.entries[library.entries.indexOf(current)] = normalized;
      result.changes.push({ before, after: normalized });
    }
    if (result.changes.length) {
      library.updatedAt = now();
      if (options.operationId) library.appliedOperationIds.push(options.operationId);
      save(library);
    }
    return result;
  },
  createAspect(input: { title: string; note?: string }): MemoryLibrary {
    const library = this.getLibrary();
    const title = input.title.trim();
    if (!title) throw new Error('请输入方面名称');
    if (library.aspects?.some(item => !item.deletedAt && item.title.toLocaleLowerCase() === title.toLocaleLowerCase())) throw new Error('已有同名方面');
    const time = now();
    library.aspects = [...(library.aspects || []), { id: crypto.randomUUID(), title, note: input.note?.trim(), enabled: true, createdAt: time, updatedAt: time }];
    return save({ ...library, updatedAt: time });
  },
  updateAspect(id: string, patch: { title?: string; note?: string; enabled?: boolean }): MemoryLibrary {
    const library = this.getLibrary();
    const aspect = library.aspects?.find(item => item.id === id && !item.deletedAt);
    if (!aspect) throw new Error('方面不存在');
    const title = patch.title === undefined ? aspect.title : patch.title.trim();
    if (!title) throw new Error('请输入方面名称');
    if (library.aspects?.some(item => item.id !== id && !item.deletedAt && item.title.toLocaleLowerCase() === title.toLocaleLowerCase())) throw new Error('已有同名方面');
    const time = now();
    library.aspects = library.aspects!.map(item => item.id === id ? { ...item, title,
      note: patch.note === undefined ? item.note : patch.note.trim(), enabled: patch.enabled ?? item.enabled, updatedAt: time } : item);
    return save({ ...library, updatedAt: time });
  },
  deleteAspect(id: string): MemoryLibrary {
    const library = this.getLibrary();
    if (!library.aspects?.some(item => item.id === id && !item.deletedAt)) throw new Error('方面不存在');
    if (library.entries.some(item => item.folderId === 'aspects' && item.aspectId === id && !item.deletedAt)) throw new Error('请先移动或删除此方面内的记忆');
    const time = now();
    library.aspects = library.aspects!.map(item => item.id === id ? { ...item, deletedAt: time, updatedAt: time } : item);
    return save({ ...library, updatedAt: time });
  },
  createFolder(name: string): MemoryLibrary {
    throw new Error(`只能使用四个固定文件夹；请在「方面」中新增条目：${name}`);
  },
  renameFolder(id: string, name: string): MemoryLibrary {
    throw new Error(`固定文件夹不可重命名：${id} ${name}`);
  },
  moveAndDeleteFolder(id: string, destinationId: string): MemoryLibrary {
    throw new Error(`固定文件夹不可删除：${id} ${destinationId}`);
  },
  clearLibrary(): void {
    const library = this.getLibrary();
    save({ ...library, epoch: crypto.randomUUID(), updatedAt: now(),
      aspects: (library.aspects || []).map(aspect => ({ ...aspect, deletedAt: aspect.deletedAt || now(), updatedAt: now() })),
      entries: library.entries.map(entry => ({ ...entry, revision: entry.revision + 1, updatedAt: now(), deletedAt: entry.deletedAt || now(), deletionId: entry.deletionId || crypto.randomUUID() })) });
    assistantRuntimeStateService.clear();
  },
  emptyTrash(): void {
    const library = this.getLibrary();
    const removed = library.entries.filter(entry => entry.deletedAt);
    if (!removed.length) return;
    const markers = new Map((library.purgedEntries || []).map(marker => [marker.id, marker]));
    for (const entry of removed) markers.set(entry.id, { id: entry.id, contentHash: memoryFingerprint(entry.content.trim()),
      sourceHashes: entry.sourceRefs.map(ref => memoryFingerprint(JSON.stringify([ref.id, ref.version]))) });
    save({ ...library, updatedAt: now(), entries: library.entries.filter(entry => !entry.deletedAt), purgedEntries: [...markers.values()] });
  },
  revertChanges(changeSet: MemoryApplyResult): MemoryApplyResult {
    const library = this.getLibrary();
    if (changeSet.epoch !== library.epoch) return { changes: [], conflicts: ['记忆库已重置'], epoch: library.epoch };
    const changes = new Map<string, (typeof changeSet.changes)[number]>();
    for (const change of changeSet.changes) {
      const first = changes.get(change.after.id);
      changes.set(change.after.id, { before: first ? first.before : change.before, after: change.after });
    }
    const operations: MemoryOperation[] = [];
    const conflicts: string[] = [];
    for (const change of changes.values()) {
      const current = library.entries.find(entry => entry.id === change.after.id);
      if (!current || current.revision !== change.after.revision || (current.deletedAt && !change.after.deletedAt)) { conflicts.push(`${change.after.id}: 后续已修改，未撤回`); continue; }
      if (!change.before) operations.push({ type: 'delete', id: current.id, expectedRevision: current.revision });
      else if (change.after.deletedAt) operations.push({ type: 'restore', id: current.id, expectedRevision: current.revision });
      else operations.push({ type: 'update', id: current.id, expectedRevision: current.revision, content: change.before.content, folderId: change.before.folderId,
        aspectId: change.before.aspectId,
        title: change.before.title, keywords: change.before.keywords, writtenAt: change.before.writtenAt, eventStatus: change.before.eventStatus,
        timeline: change.before.timeline, attentionEnabled: change.before.attentionEnabled });
    }
    const result = this.applyOperations(operations, { actor: 'user', epoch: library.epoch });
    return { ...result, conflicts: [...result.conflicts, ...conflicts] };
  },
  mergeLibrary(incoming: MemoryLibrary): MemoryLibrary {
    if (!isValidLibrary(incoming)) throw new Error('记忆备份格式无效');
    incoming = normalizeMemoryLibrary(incoming, parse(localStorage.getItem(LEGACY_DREAM_KEY)));
    const library = this.getLibrary();
    const before = JSON.stringify(library);
    const purged = new Map([...(library.purgedEntries || []), ...(incoming.purgedEntries || [])].map(marker => [marker.id, marker]));
    library.purgedEntries = [...purged.values()];
    library.entries = library.entries.filter(entry => !purged.has(entry.id));
    for (const folder of incoming.folders) {
      const current = library.folders.find(item => item.id === folder.id);
      if (!current) library.folders.push(folder);
      else if (folder.updatedAt > current.updatedAt) { current.name = folder.name; current.updatedAt = folder.updatedAt; }
    }
    for (const aspect of incoming.aspects || []) {
      const index = (library.aspects || []).findIndex(item => item.id === aspect.id);
      if (index < 0) library.aspects = [...(library.aspects || []), aspect];
      else if ((!library.aspects![index].deletedAt || aspect.deletedAt) && (aspect.deletedAt || aspect.updatedAt > library.aspects![index].updatedAt)) {
        library.aspects![index] = aspect;
      }
    }
    for (const entry of incoming.entries) {
      if (purged.has(entry.id) || library.purgedEntries.some(marker => marker.contentHash === memoryFingerprint(entry.content.trim()))) continue;
      if (!entry.id || typeof entry.content !== 'string' || !library.folders.some(folder => folder.id === entry.folderId)) continue;
      const index = library.entries.findIndex(item => item.id === entry.id);
      if (index === -1) {
        const excluded = !entry.deletedAt && library.entries.some(old => old.deletedAt && (
          old.content.trim() === entry.content.trim() || (entry.legacyKey && old.legacyKey === entry.legacyKey)
        ));
        if (!excluded) library.entries.push(entry);
      }
      else {
        const current = library.entries[index];
        // A tombstone wins across devices, irrespective of a later ordinary edit.
        const explicitRestore = current.deletedAt && current.deletionId && entry.restoredDeletionId === current.deletionId;
        const obsoleteDeletion = entry.deletedAt && entry.deletionId && current.restoredDeletionId === entry.deletionId;
        if (explicitRestore || (!current.deletedAt && !obsoleteDeletion && (entry.deletedAt || entry.updatedAt > current.updatedAt))) library.entries[index] = { ...entry, revision: Math.max(current.revision, entry.revision) + 1 };
      }
    }
    library.importedKeys = [...new Set([...library.importedKeys, ...(incoming.importedKeys || [])])];
    library.appliedOperationIds = [...new Set([...library.appliedOperationIds, ...(incoming.appliedOperationIds || [])])];
    return JSON.stringify(library) === before ? library : save({ ...library, updatedAt: now() });
  },
  replaceLibrary(incoming: MemoryLibrary): MemoryLibrary {
    if (!isValidLibrary(incoming)) throw new Error('记忆备份格式无效');
    return save({ ...normalizeMemoryLibrary(incoming, parse(localStorage.getItem(LEGACY_DREAM_KEY))), epoch: crypto.randomUUID(), updatedAt: now(), appliedOperationIds: incoming.appliedOperationIds || [] });
  }
};

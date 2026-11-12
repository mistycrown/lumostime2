/**
 * @file aiChatStorageService.test.ts
 * @updated 2026-11-12: Covers one-shot recovery from transient IndexedDB transaction timeouts.
 * @updated 2026-11-09: Covers migrated-cache loss after backend failures and unread startup databases.
 * @updated 2026-11-08: Covers emergency-copy budgets and compaction with zero localStorage headroom.
 * @updated 2026-11-04: Covers failed-backend recovery, latest dirty writes and awaited persistence failures.
 * @input Legacy storage and asynchronous IndexedDB transactions
 * @output Migration, concurrent-write and quota notification regression coverage
 * @pos Service test
 * @updated 2026-11-04: Reproduces empty-store migration fallback and failed localStorage notifications.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createDatabase = () => {
  const stores = new Map<string, unknown>([['chat_sessions', []], ['background_history', []]]);
  let failWrites = false;
  let timeoutFailures = 0;
  let openFailures = 0;
  let beforeCommit: (() => void) | undefined;
  let beforeOpen: (() => void) | undefined;
  const readFailures = new Set<string>();
  const database = {
    transaction: (names: string | string[], mode: string) => {
      const writes = new Map<string, unknown>();
      const transaction = {
        error: Object.assign(new Error('transaction failed'), { name: timeoutFailures > 0 ? 'TimeoutError' : 'Error' }),
        oncomplete: undefined as (() => void) | undefined,
        onerror: undefined as (() => void) | undefined,
        onabort: undefined as (() => void) | undefined,
        objectStore: (name: string) => ({
          get: () => {
            const request = { result: undefined as unknown, error: new Error('read failed'),
              onsuccess: undefined as (() => void) | undefined, onerror: undefined as (() => void) | undefined };
            queueMicrotask(() => {
              if (readFailures.delete(name)) request.onerror?.();
              else { request.result = stores.get(name); request.onsuccess?.(); }
            });
            return request;
          },
          put: (value: unknown) => { writes.set(name, structuredClone(value)); }
        })
      };
      if (mode === 'readwrite') queueMicrotask(() => {
        const callback = beforeCommit;
        beforeCommit = undefined;
        callback?.();
        if (timeoutFailures > 0) {
          timeoutFailures -= 1;
          transaction.onabort?.();
        } else if (failWrites) transaction.onabort?.();
        else {
          writes.forEach((value, name) => stores.set(name, value));
          transaction.oncomplete?.();
        }
      });
      return transaction;
    }
  };
  return {
    stores,
    failWrites: () => { failWrites = true; },
    allowWrites: () => { failWrites = false; },
    failNextTimeout: () => { timeoutFailures += 1; },
    failNextOpen: () => { openFailures += 1; },
    failNextRead: (name: string) => { readFailures.add(name); },
    beforeCommit: (callback: () => void) => { beforeCommit = callback; },
    beforeOpen: (callback: () => void) => { beforeOpen = callback; },
    indexedDB: { open: () => {
      const request = { result: database, error: new Error('open failed'),
        onsuccess: undefined as (() => void) | undefined, onerror: undefined as (() => void) | undefined };
      queueMicrotask(() => {
        if (openFailures > 0) { openFailures -= 1; request.onerror?.(); }
        else { beforeOpen?.(); request.onsuccess?.(); }
      });
      return request;
    } }
  };
};

describe('AI chat storage recovery', () => {
  let values: Map<string, string>;
  const legacySessions = [{ id: 'old-session', messages: [{ id: 'old-message' }] }];
  const legacyHistory = [{ id: 'old-history' }];

  beforeEach(() => {
    vi.resetModules();
    values = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
      removeItem: (key: string) => values.delete(key)
    });
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
    vi.stubGlobal('indexedDB', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const restartWithLegacy = async () => {
    const { aiChatStorageService: legacy } = await import('./aiChatStorageService');
    legacy.setSessions(legacySessions);
    legacy.setBackgroundHistory(legacyHistory);
    await legacy.initialize();
    vi.resetModules();
    const database = createDatabase();
    vi.stubGlobal('indexedDB', database.indexedDB);
    const { aiChatStorageService: service, AI_CHAT_STORAGE_SIGNAL_KEY: signalKey } = await import('./aiChatStorageService');
    return { database, service, signalKey };
  };

  it('refuses an oversized emergency copy without deleting text, then persists the full cache when IndexedDB recovers', async () => {
    const { aiChatStorageService: service, AI_CHAT_FALLBACK_BUDGET_BYTES } = await import('./aiChatStorageService');
    service.setSessions([{ id: 'saved' }]);
    await service.initialize();
    const saved = new Map(values);
    const content = 'user text'.repeat(AI_CHAT_FALLBACK_BUDGET_BYTES);
    const sessions = [{ id: 'latest', messages: [{ content }] }];
    service.setSessions(sessions);
    await expect(service.flush()).rejects.toThrow('聊天记录尚未保存');
    expect(values).toEqual(saved);
    expect(service.getSessions()).toEqual(sessions);
    const database = createDatabase();
    vi.stubGlobal('indexedDB', database.indexedDB);
    await service.flush();
    expect(database.stores.get('chat_sessions')).toEqual(sessions);
    expect(values.size).toBe(0);
  });

  it('compacts existing legacy diagnostics without allocating a marker in a completely full localStorage', async () => {
    const { aiChatStorageService: seed, AI_CHAT_FALLBACK_BUDGET_BYTES } = await import('./aiChatStorageService');
    seed.setSessions([{ id: 'seed' }]);
    await seed.initialize();
    const key = [...values.keys()].find((key) => values.get(key)?.includes('seed'))!;
    const original = [{ messages: [{ content: 'keep all user text', debugSections: [{ body: 'x'.repeat(AI_CHAT_FALLBACK_BUDGET_BYTES) }] }] }];
    values.clear();
    values.set(key, JSON.stringify(original));
    vi.mocked(localStorage.setItem).mockImplementation((storageKey, value) => {
      if (!values.has(storageKey) || value.length > values.get(storageKey)!.length) throw new DOMException('full', 'QuotaExceededError');
      values.set(storageKey, value);
    });
    vi.resetModules();
    const { aiChatStorageService: service } = await import('./aiChatStorageService');
    await service.initialize();
    expect(service.getSessions()).toEqual([{ messages: [{ content: 'keep all user text' }] }]);
    expect(JSON.parse(values.get(key)!)).toEqual(service.getSessions());
    expect(values.size).toBe(1);
  });

  it('migrates non-empty legacy records over empty stores and frees their localStorage copies', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    expect(service.isIndexedDbReady()).toBe(true);
    expect(service.getSessions()).toEqual(legacySessions);
    expect(service.getBackgroundHistory()).toEqual(legacyHistory);
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    expect(database.stores.get('background_history')).toEqual(legacyHistory);
    expect(values.size).toBe(0);
  });

  it('retains legacy data if the migration transaction fails', async () => {
    const { service, database } = await restartWithLegacy();
    database.failWrites();
    await service.initialize();
    expect(service.isIndexedDbReady()).toBe(false);
    expect(values.size).toBe(3);
    expect(service.getSessions()).toEqual(legacySessions);
    expect(service.getBackgroundHistory()).toEqual(legacyHistory);
    expect(database.stores.get('chat_sessions')).toEqual([]);
  });

  it('commits edits made while migration is writing before deleting legacy records', async () => {
    const { service, database } = await restartWithLegacy();
    const latest = [...legacySessions, { id: 'new-session', messages: [] }];
    database.beforeCommit(() => service.setSessions(latest));
    await service.initialize();
    expect(database.stores.get('chat_sessions')).toEqual(latest);
    expect(service.getSessions()).toEqual(latest);
    expect(values.size).toBe(0);
  });

  it('preserves explicit writes made while opening a database with older records', async () => {
    const { service, database } = await restartWithLegacy();
    database.stores.set('chat_sessions', [{ id: 'stale-session' }]);
    const latest = [{ id: 'latest-session', messages: [] }];
    database.beforeOpen(() => service.setSessions(latest));
    await service.initialize();
    expect(database.stores.get('chat_sessions')).toEqual(latest);
    expect(service.getSessions()).toEqual(latest);
  });

  it('keeps IndexedDB active when only the localStorage change notification exceeds quota', async () => {
    const { service, database, signalKey } = await restartWithLegacy();
    await service.initialize();
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => {
      if (key === signalKey) throw new DOMException('full', 'QuotaExceededError');
      values.set(key, value);
    });
    const latest = [{ id: 'saved-session' }];
    service.setSessions(latest);
    await vi.waitFor(() => expect(database.stores.get('chat_sessions')).toEqual(latest));
    await Promise.resolve();
    expect(service.isIndexedDbReady()).toBe(true);
    expect(values.size).toBe(0);
  });

  it('retries a transient IndexedDB transaction timeout before using the fallback', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failNextTimeout();
    service.setSessions([{ id: 'timeout-recovered' }]);
    await vi.waitFor(() => expect(database.stores.get('chat_sessions')).toEqual([{ id: 'timeout-recovered' }]));
    expect(service.isIndexedDbReady()).toBe(true);
  });

  it('retries a transient open failure and frees legacy storage before continuing', async () => {
    const { service, database } = await restartWithLegacy();
    database.failNextOpen();
    await service.initialize();
    expect(service.isIndexedDbReady()).toBe(false);
    await service.flush();
    expect(service.isIndexedDbReady()).toBe(true);
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    expect(values.size).toBe(0);
  });

  it('recovers the newest cached replacement instead of stale IndexedDB data after failed writes', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failWrites();
    service.setSessions([{ id: 'first-replacement' }]);
    service.setSessions([]);
    await vi.waitFor(() => expect(service.isIndexedDbReady()).toBe(false));
    database.allowWrites();
    await service.flush();
    expect(service.isIndexedDbReady()).toBe(true);
    expect(service.getSessions()).toEqual([]);
    expect(database.stores.get('chat_sessions')).toEqual([]);
  });

  it('rejects flush when neither backend can retain edits, then recovers without losing the cached text', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failWrites();
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    const latest = [{ id: 'unsaved', messages: [{ content: '完整对话仍保留' }] }];
    service.setSessions(latest);
    await expect(service.flush()).rejects.toThrow('聊天记录尚未保存');
    expect(service.getSessions()).toEqual(latest);
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    database.allowWrites();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    await service.flush();
    expect(database.stores.get('chat_sessions')).toEqual(latest);
  });

  it('keeps fallback replacements authoritative after restart, including explicit deletion', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failWrites();
    service.setSessions([]);
    service.setBackgroundHistory([{ id: 'newest-background' }]);
    await vi.waitFor(() => expect(values.size).toBe(3));
    database.allowWrites();
    vi.resetModules();
    const { aiChatStorageService: restarted } = await import('./aiChatStorageService');
    await restarted.initialize();
    expect(restarted.getSessions()).toEqual([]);
    expect(restarted.getBackgroundHistory()).toEqual([{ id: 'newest-background' }]);
    expect(database.stores.get('chat_sessions')).toEqual([]);
    expect(values.size).toBe(0);
  });

  it('does not mistake its own migrated-copy cleanup for deletion when the other store fails', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failWrites();
    service.setBackgroundHistory([{ id: 'latest-history' }]);
    await vi.waitFor(() => expect(service.isIndexedDbReady()).toBe(false));
    expect(service.getSessions()).toEqual(legacySessions);
    database.allowWrites();
    await service.flush();
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    expect(database.stores.get('background_history')).toEqual([{ id: 'latest-history' }]);
  });

  it('does not mistake migrated history cleanup for deletion after a session write failure', async () => {
    const { service, database } = await restartWithLegacy();
    await service.initialize();
    database.failWrites();
    service.setSessions([{ id: 'latest-session' }]);
    await vi.waitFor(() => expect(service.isIndexedDbReady()).toBe(false));
    expect(service.getBackgroundHistory()).toEqual(legacyHistory);
    database.allowWrites();
    await service.flush();
    expect(database.stores.get('background_history')).toEqual(legacyHistory);
  });

  it('does not announce empty startup caches as ready when the existing database could not be read', async () => {
    const database = createDatabase();
    database.stores.set('chat_sessions', legacySessions);
    database.stores.set('background_history', legacyHistory);
    database.failNextOpen();
    vi.stubGlobal('indexedDB', database.indexedDB);
    const { aiChatStorageService: service } = await import('./aiChatStorageService');
    await service.initialize();
    expect(service.isReady()).toBe(false);
    expect(window.dispatchEvent).not.toHaveBeenCalled();
    await service.flush();
    expect(service.isReady()).toBe(true);
    expect(service.getSessions()).toEqual(legacySessions);
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
  });

  it('blocks AI and backup flushes while an unread database remains unavailable', async () => {
    const database = createDatabase();
    database.stores.set('chat_sessions', legacySessions);
    database.failNextOpen();
    database.failNextOpen();
    vi.stubGlobal('indexedDB', database.indexedDB);
    const { aiChatStorageService: service } = await import('./aiChatStorageService');
    await expect(service.flush()).rejects.toThrow('聊天记录尚未读取');
    expect(service.isReady()).toBe(false);
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    expect(service.getDiagnostics()).toMatchObject({ hydrated: false, indexed_db_ready: false });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    await service.flush();
    expect(service.getSessions()).toEqual(legacySessions);
  });

  it('does not announce partial hydration or overwrite chats when the history read fails', async () => {
    const database = createDatabase();
    database.stores.set('chat_sessions', legacySessions);
    database.stores.set('background_history', legacyHistory);
    database.failNextRead('background_history');
    vi.stubGlobal('indexedDB', database.indexedDB);
    const { aiChatStorageService: service } = await import('./aiChatStorageService');
    await service.initialize();
    expect(service.isReady()).toBe(false);
    expect(window.dispatchEvent).not.toHaveBeenCalled();
    expect(database.stores.get('chat_sessions')).toEqual(legacySessions);
    await service.flush();
    expect(service.getSessions()).toEqual(legacySessions);
    expect(service.getBackgroundHistory()).toEqual(legacyHistory);
  });
});

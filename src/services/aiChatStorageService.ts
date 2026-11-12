/**
 * @file aiChatStorageService.ts
 * @updated 2026-11-12: Retries transient IndexedDB transaction timeouts once before falling back, reducing lost writes when a renderer is briefly throttled.
 * @updated 2026-11-09: Keeps migrated-cache provenance current and distinguishes failed initialization from successful hydration.
 * @updated 2026-11-08: Bounds emergency localStorage growth, compacts existing debug copies without extra keys and retries failed initialization on later writes.
 * @updated 2026-11-04: Bounds optional debug data, retries failed persistence and exposes a durable flush before AI/sync.
 * @updated 2026-11-04: Recovers legacy records from empty stores and preserves writes during migration and notification failures.
 * @input AI chat sessions and assistant background history JSON snapshots
 * @output Synchronous cached storage with IndexedDB persistence and localStorage fallback
 * @pos Service (AI Chat Storage)
 * @description Migrates large AI chat records out of localStorage without changing the backup payload shape or blocking first render.
 * @updated 2026-09-20: Exposes completion state so consumers can avoid persisting pre-hydration fallback sessions during startup.
 * @updated 2026-09-14: Added IndexedDB-backed chat/history persistence with idempotent legacy migration and fallback handling.
 */

import { boundAIStorageDebugData } from '../utils/aiStorageDebugBudget';
import { reportAIStorageFailure } from './aiErrorReporting';

export const AI_CHAT_STORAGE_READY_EVENT = 'lumostime:ai-chat-storage-ready';
export const AI_CHAT_STORAGE_SIGNAL_KEY = 'lumostime_ai_chat_storage_signal_v1';
// Emergency copies must not consume the settings quota with entire chat archives.
export const AI_CHAT_FALLBACK_BUDGET_BYTES = 512 * 1024;

const DATABASE_NAME = 'lumostime_ai_storage_v1';
const DATABASE_VERSION = 1;
const SESSIONS_STORE = 'chat_sessions';
const HISTORY_STORE = 'background_history';
const FALLBACK_STORES_KEY = 'lumostime_ai_storage_fallback_v1';
const SESSIONS_KEY = 'lumostime_ai_chat_sessions_v1';
const HISTORY_KEY = 'lumostime_assistant_background_call_history_v1';

type StorageRecord = unknown[];

let sessionsCache: StorageRecord | undefined;
let historyCache: StorageRecord | undefined;
let indexedDbReady = false;
let initializationStarted = false;
let initializationCompleted = false;
let storageHydrated = false;
let initializationPromise: Promise<void> | undefined;
let databasePromise: Promise<IDBDatabase> | undefined;
let fallbackWarningShown = false;
let cacheStorageRef: unknown;
let pendingWrites: Promise<void> = Promise.resolve();
let recoveryPromise: Promise<void> | undefined;
let lastRecoveryAt = -Infinity;
const dirtyStores = new Set<string>();
const unsavedStores = new Set<string>();
const legacySnapshots = new Map<string, string | null>();

const refreshCacheStorageReference = (): void => {
  const currentStorage = typeof localStorage === 'undefined' ? undefined : localStorage;
  if (cacheStorageRef === currentStorage) {
    return;
  }

  cacheStorageRef = currentStorage;
  sessionsCache = undefined;
  historyCache = undefined;
  indexedDbReady = false;
  initializationStarted = false;
  initializationCompleted = !canUseIndexedDb();
  storageHydrated = !canUseIndexedDb();
  initializationPromise = undefined;
  databasePromise = undefined;
  pendingWrites = Promise.resolve();
  recoveryPromise = undefined;
  lastRecoveryAt = -Infinity;
  dirtyStores.clear();
  unsavedStores.clear();
  legacySnapshots.clear();
};

const parseLegacy = (key: string): StorageRecord => {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  legacySnapshots.set(key, raw);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const notifyReady = (): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_CHAT_STORAGE_READY_EVENT));
  }
};

const canUseIndexedDb = (): boolean => (
  typeof indexedDB !== 'undefined'
  && typeof window !== 'undefined'
);

const openDatabase = (): Promise<IDBDatabase> => {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SESSIONS_STORE)) {
        database.createObjectStore(SESSIONS_STORE);
      }
      if (!database.objectStoreNames.contains(HISTORY_STORE)) {
        database.createObjectStore(HISTORY_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      databasePromise = undefined;
      reject(request.error || new Error('Failed to open AI chat database'));
    };
  });

  return databasePromise;
};

const readStore = (database: IDBDatabase, storeName: string): Promise<StorageRecord | undefined> => new Promise((resolve, reject) => {
  const transaction = database.transaction(storeName, 'readonly');
  const request = transaction.objectStore(storeName).get('current');
  request.onsuccess = () => {
    const value = request.result;
    resolve(Array.isArray(value) ? value : undefined);
  };
  request.onerror = () => reject(request.error || new Error(`Failed to read ${storeName}`));
});

const writeStores = (
  database: IDBDatabase,
  sessions: StorageRecord,
  history: StorageRecord
): Promise<void> => new Promise((resolve, reject) => {
  const transaction = database.transaction([SESSIONS_STORE, HISTORY_STORE], 'readwrite');
  transaction.objectStore(SESSIONS_STORE).put(sessions, 'current');
  transaction.objectStore(HISTORY_STORE).put(history, 'current');
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error || new Error('Failed to write AI chat database'));
  transaction.onabort = () => reject(transaction.error || new Error('AI chat database transaction aborted'));
});

const getFallbackStores = (): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FALLBACK_STORES_KEY) || '[]');
    return Array.isArray(value) ? value.filter((store) => store === SESSIONS_STORE || store === HISTORY_STORE) : [];
  } catch {
    return [];
  }
};

const clearFallbackStore = (storeName: string): void => {
  const stores = getFallbackStores().filter((store) => store !== storeName);
  if (stores.length === 0) localStorage.removeItem(FALLBACK_STORES_KEY);
  else localStorage.setItem(FALLBACK_STORES_KEY, JSON.stringify(stores));
};

const removeLegacyCopy = (key: string): void => {
  localStorage.removeItem(key);
  // A later backend failure must not interpret our own cleanup as an external
  // deletion and replace the hydrated cache with an empty legacy snapshot.
  legacySnapshots.set(key, null);
};

const persistLegacy = (storeName: string, value: StorageRecord): void => {
  const key = storeName === SESSIONS_STORE ? SESSIONS_KEY : HISTORY_KEY;
  try {
    const serialized = JSON.stringify(value);
    const previous = localStorage.getItem(key);
    // Preserve oversized legacy data until IDB commits, but never grow it further.
    if ((key.length + serialized.length) * 2 > AI_CHAT_FALLBACK_BUDGET_BYTES
      && (previous === null || serialized.length > previous.length)) {
      throw new DOMException('AI chat emergency storage budget exceeded', 'QuotaExceededError');
    }
    const stores = getFallbackStores();
    if (!stores.includes(storeName)) localStorage.setItem(FALLBACK_STORES_KEY, JSON.stringify([...stores, storeName]));
    localStorage.setItem(key, serialized);
    legacySnapshots.set(key, serialized);
    unsavedStores.delete(storeName);
  } catch (error) {
    unsavedStores.add(storeName);
    reportAIStorageFailure(error, 'persist_chat_history');
    if (!fallbackWarningShown) {
      fallbackWarningShown = true;
      console.warn('[aiChatStorageService] localStorage fallback is full', error);
    }
  }
};

const persistIndexedDb = (storeName: string, value: StorageRecord): void => {
  if (!indexedDbReady || !initializationPromise) {
    return;
  }

  pendingWrites = pendingWrites.then(async () => {
    const persistOnce = async (): Promise<void> => {
      const database = await openDatabase();
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(value, 'current');
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error(`Failed to persist ${storeName}`));
        transaction.onabort = () => reject(transaction.error || new Error(`Aborted ${storeName} persistence`));
      });
    };

    try {
      await persistOnce();
    } catch (firstError) {
      const errorName = firstError instanceof Error ? firstError.name : '';
      if (!['AbortError', 'InvalidStateError', 'TimeoutError', 'UnknownError'].includes(errorName)) {
        throw firstError;
      }

      // A backgrounded renderer can abort an otherwise valid transaction. Reopen
      // the database and retry once before switching to the emergency copy.
      databasePromise = undefined;
      await persistOnce();
    }

    if (value === (storeName === SESSIONS_STORE ? sessionsCache : historyCache)) {
      dirtyStores.delete(storeName);
      unsavedStores.delete(storeName);
      try {
        removeLegacyCopy(storeName === SESSIONS_STORE ? SESSIONS_KEY : HISTORY_KEY);
        clearFallbackStore(storeName);
      } catch (error) {
        reportAIStorageFailure(error, 'cleanup_chat_legacy');
      }
    }
    try {
      localStorage.setItem(AI_CHAT_STORAGE_SIGNAL_KEY, String(Date.now()));
    } catch (error) {
      console.warn('[aiChatStorageService] Saved to IndexedDB but could not notify other windows', error);
    }
  }).catch((error) => {
    indexedDbReady = false;
    const latest = storeName === SESSIONS_STORE ? sessionsCache : historyCache;
    persistLegacy(storeName, latest || value);
    reportAIStorageFailure(error, 'persist_chat_database');
    console.warn('[aiChatStorageService] IndexedDB write failed; retaining local fallback', error);
  });
};

const initialize = async (): Promise<void> => {
  if (initializationStarted) {
    return initializationPromise;
  }

  refreshCacheStorageReference();
  initializationStarted = true;
  sessionsCache = sessionsCache || parseLegacy(SESSIONS_KEY);
  historyCache = historyCache || parseLegacy(HISTORY_KEY);

  if (!canUseIndexedDb()) {
    compactLegacyDebugData();
    initializationCompleted = true;
    storageHydrated = true;
    notifyReady();
    return;
  }

  try {
    const initialSessions = sessionsCache;
    const initialHistory = historyCache;
    const database = await openDatabase();
    const storedSessions = await readStore(database, SESSIONS_STORE);
    const storedHistory = await readStore(database, HISTORY_STORE);
    const fallbackStores = getFallbackStores();
    const hasFallbackSessions = fallbackStores.includes(SESSIONS_STORE) && localStorage.getItem(SESSIONS_KEY) !== null;
    const hasFallbackHistory = fallbackStores.includes(HISTORY_STORE) && localStorage.getItem(HISTORY_KEY) !== null;
    if (sessionsCache === initialSessions && !dirtyStores.has(SESSIONS_STORE) && !hasFallbackSessions) {
      sessionsCache = storedSessions?.length ? storedSessions : sessionsCache?.length ? sessionsCache : storedSessions ?? [];
    }
    if (historyCache === initialHistory && !dirtyStores.has(HISTORY_STORE) && !hasFallbackHistory) {
      historyCache = storedHistory?.length ? storedHistory : historyCache?.length ? historyCache : storedHistory ?? [];
    }
    // Reading both stores is the readiness boundary. A failed open/read cannot
    // prove that the archive is empty; consumers must not save placeholder chats.
    storageHydrated = true;

    let persistedSessions: StorageRecord;
    let persistedHistory: StorageRecord;
    do {
      sessionsCache = boundAIStorageDebugData(sessionsCache ?? [], 'sessions');
      historyCache = boundAIStorageDebugData(historyCache ?? [], 'history');
      persistedSessions = sessionsCache;
      persistedHistory = historyCache;
      await writeStores(database, persistedSessions, persistedHistory);
    } while (persistedSessions !== sessionsCache || persistedHistory !== historyCache);
    indexedDbReady = true;
    dirtyStores.clear();
    unsavedStores.clear();
    try {
      removeLegacyCopy(SESSIONS_KEY);
      removeLegacyCopy(HISTORY_KEY);
      localStorage.removeItem(FALLBACK_STORES_KEY);
    } catch (error) {
      reportAIStorageFailure(error, 'cleanup_chat_legacy');
    }
  } catch (error) {
    compactLegacyDebugData();
    reportAIStorageFailure(error, 'initialize_chat_database');
    if (!fallbackWarningShown) {
      fallbackWarningShown = true;
      console.warn('[aiChatStorageService] IndexedDB unavailable; using localStorage fallback', error);
    }
    indexedDbReady = false;
  }

  initializationCompleted = true;
  if (storageHydrated) notifyReady();
};

const compactLegacyDebugData = (): void => {
  const compactExisting = (key: string, value: StorageRecord): void => {
    const original = localStorage.getItem(key);
    if (original === null) return;
    const serialized = JSON.stringify(value);
    if (serialized.length >= original.length) return;
    try {
      // This only removes optional diagnostics from an existing copy. Do not
      // allocate a fallback marker before freeing space in an already full store.
      localStorage.setItem(key, serialized);
      legacySnapshots.set(key, serialized);
    } catch (error) {
      reportAIStorageFailure(error, 'compact_chat_legacy');
    }
  };
  const sessions = boundAIStorageDebugData(sessionsCache ?? [], 'sessions');
  const history = boundAIStorageDebugData(historyCache ?? [], 'history');
  if (sessions !== sessionsCache) {
    sessionsCache = sessions;
    compactExisting(SESSIONS_KEY, sessions);
  }
  if (history !== historyCache) {
    historyCache = history;
    compactExisting(HISTORY_KEY, history);
  }
};

export const aiChatStorageService = {
  initialize(): Promise<void> {
    refreshCacheStorageReference();
    if (initializationPromise && initializationCompleted && !indexedDbReady && canUseIndexedDb()
      && Date.now() - lastRecoveryAt >= 30_000) {
      lastRecoveryAt = Date.now();
      initializationStarted = false;
      initializationPromise = undefined;
      databasePromise = undefined;
    }
    if (!initializationPromise) {
      initializationPromise = initialize();
    }
    return initializationPromise;
  },

  async flush(): Promise<void> {
    await this.initialize();
    await pendingWrites;
    if (!indexedDbReady && canUseIndexedDb() && !recoveryPromise && Date.now() - lastRecoveryAt >= 30_000) {
      lastRecoveryAt = Date.now();
      initializationStarted = false;
      initializationPromise = undefined;
      databasePromise = undefined;
      recoveryPromise = this.initialize().finally(() => { recoveryPromise = undefined; });
    }
    await recoveryPromise;
    await pendingWrites;
    if (!storageHydrated || unsavedStores.size > 0) {
      const error = new Error(!storageHydrated
        ? '聊天记录尚未读取，本地数据库暂时不可用。请稍后重试。'
        : '聊天记录尚未保存，本地存储空间不足或暂时不可用。请先备份并释放空间后重试。');
      error.name = 'AIChatStorageError';
      throw error;
    }
  },

  getSessions(): StorageRecord {
    refreshCacheStorageReference();
    if (!indexedDbReady && initializationCompleted && !unsavedStores.has(SESSIONS_STORE)
      && localStorage.getItem(SESSIONS_KEY) !== legacySnapshots.get(SESSIONS_KEY)) {
      sessionsCache = parseLegacy(SESSIONS_KEY);
      dirtyStores.add(SESSIONS_STORE);
    }
    if (!sessionsCache) {
      sessionsCache = parseLegacy(SESSIONS_KEY);
    }
    return sessionsCache;
  },

  setSessions(value: StorageRecord): void {
    refreshCacheStorageReference();
    sessionsCache = boundAIStorageDebugData(value, 'sessions');
    dirtyStores.add(SESSIONS_STORE);
    if (indexedDbReady) {
      persistIndexedDb(SESSIONS_STORE, sessionsCache);
    } else {
      persistLegacy(SESSIONS_STORE, sessionsCache);
    }
    void this.initialize();
  },

  getBackgroundHistory(): StorageRecord {
    refreshCacheStorageReference();
    if (!indexedDbReady && initializationCompleted && !unsavedStores.has(HISTORY_STORE)
      && localStorage.getItem(HISTORY_KEY) !== legacySnapshots.get(HISTORY_KEY)) {
      historyCache = parseLegacy(HISTORY_KEY);
      dirtyStores.add(HISTORY_STORE);
    }
    if (!historyCache) {
      historyCache = parseLegacy(HISTORY_KEY);
    }
    return historyCache;
  },

  setBackgroundHistory(value: StorageRecord): void {
    refreshCacheStorageReference();
    historyCache = boundAIStorageDebugData(value, 'history');
    dirtyStores.add(HISTORY_STORE);
    if (indexedDbReady) {
      persistIndexedDb(HISTORY_STORE, historyCache);
    } else {
      persistLegacy(HISTORY_STORE, historyCache);
    }
    void this.initialize();
  },

  isIndexedDbReady(): boolean {
    return indexedDbReady;
  },

  isReady(): boolean {
    return storageHydrated;
  },

  getDiagnostics(): Record<string, unknown> {
    return {
      initialization_completed: initializationCompleted,
      hydrated: storageHydrated,
      indexed_db_ready: indexedDbReady,
      dirty_store_count: dirtyStores.size,
      unsaved_store_count: unsavedStores.size,
      cached_session_count: sessionsCache?.length ?? 0,
      cached_background_history_count: historyCache?.length ?? 0
    };
  }
};

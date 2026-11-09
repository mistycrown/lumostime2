/**
 * @file storageRepository.ts
 * @updated 2026-11-08: Adds conditional atomic batches for confirmed assistant changes and idempotency records.
 * @updated 2026-11-08: Retries IndexedDB failures without spilling core data, atomically recovers legacy fallback copies and serializes recovery with edits.
 * @input IndexedDB availability, localStorage fallback
 * @output Unified async storage repository for structured application data
 * @pos Repository (Persistence Infrastructure)
 * @description Provides a single async key-value storage abstraction backed by IndexedDB, with localStorage fallback for unsupported environments.
 * @updated 2026-10-03: Atomically saves data with synchronization metadata; fallback batches recover from a write-ahead journal.
 */
export type StorageNamespace = 'data' | 'meta';
export interface StorageWrite { namespace: StorageNamespace; key: string; value: unknown }
export const LOCAL_STORAGE_RECOVERY_META_KEY = 'localStorageFallbackRecoveryV1';

export interface AsyncStorageRepository {
  get<T>(namespace: StorageNamespace, key: string): Promise<T | null>;
  set<T>(namespace: StorageNamespace, key: string, value: T): Promise<void>;
  remove(namespace: StorageNamespace, key: string): Promise<void>;
  setBatch(writes: StorageWrite[]): Promise<void>;
  compareAndSetBatch?(expected: StorageWrite[], writes: StorageWrite[]): Promise<boolean>;
}

const DB_NAME = 'lumostime_app_storage';
const DB_VERSION = 1;
const DATA_STORE = 'app_data';
const META_STORE = 'app_meta';
const LOCAL_FALLBACK_PREFIX = 'lumostime_repo';
const BATCH_JOURNAL_KEY = `${LOCAL_FALLBACK_PREFIX}:batch-journal`;

const buildFallbackKey = (namespace: StorageNamespace, key: string): string =>
  `${LOCAL_FALLBACK_PREFIX}:${namespace}:${key}`;

export class IndexedDbStorageRepository implements AsyncStorageRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getStoreName(namespace: StorageNamespace): string {
    return namespace === 'data' ? DATA_STORE : META_STORE;
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(DATA_STORE)) {
          db.createObjectStore(DATA_STORE, { keyPath: 'key' });
        }

        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); this.dbPromise = null; };
        request.result.onclose = () => { this.dbPromise = null; };
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to open IndexedDB'));
      };
    }).catch((error) => {
      this.dbPromise = null;
      throw error;
    });

    return this.dbPromise;
  }

  private async withStore<T>(
    namespace: StorageNamespace,
    mode: IDBTransactionMode,
    executor: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void
  ): Promise<T> {
    const db = await this.openDatabase();

    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(this.getStoreName(namespace), mode);
      const store = transaction.objectStore(this.getStoreName(namespace));
      let settled = false;
      let result: T;

      const rejectOnce = (reason?: unknown) => {
        if (settled) {
          return;
        }

        settled = true;
        reject(reason);
      };

      transaction.oncomplete = () => {
        if (settled) {
          return;
        }

        settled = true;
        resolve(result);
      };

      transaction.onerror = () => {
        rejectOnce(transaction.error || new Error(`IndexedDB transaction failed for "${namespace}"`));
      };

      transaction.onabort = () => {
        rejectOnce(transaction.error || new Error(`IndexedDB transaction aborted for "${namespace}"`));
      };

      executor(store, (value) => {
        result = value;
      }, rejectOnce);
    });
  }

  async get<T>(namespace: StorageNamespace, key: string): Promise<T | null> {
    return this.withStore<T | null>(namespace, 'readonly', (store, resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => {
        resolve((request.result?.value as T | undefined) ?? null);
      };
      request.onerror = () => {
        reject(request.error || new Error(`Failed to read "${key}" from IndexedDB`));
      };
    });
  }

  async set<T>(namespace: StorageNamespace, key: string, value: T): Promise<void> {
    await this.withStore<void>(namespace, 'readwrite', (store, resolve, reject) => {
      const request = store.put({ key, value });
      request.onsuccess = () => resolve();
      request.onerror = () => {
        reject(request.error || new Error(`Failed to write "${key}" to IndexedDB`));
      };
    });
  }

  async remove(namespace: StorageNamespace, key: string): Promise<void> {
    await this.withStore<void>(namespace, 'readwrite', (store, resolve, reject) => {
      const request = store.delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => {
        reject(request.error || new Error(`Failed to delete "${key}" from IndexedDB`));
      };
    });
  }

  async setBatch(writes: StorageWrite[]): Promise<void> {
    if (!writes.length) return;
    const db = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([...new Set(writes.map((write) => this.getStoreName(write.namespace)))], 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('Batch persistence failed'));
      try {
        for (const write of writes) transaction.objectStore(this.getStoreName(write.namespace)).put({ key: write.key, value: write.value });
      } catch (error) {
        // Synchronous structured-clone errors do not automatically abort earlier queued puts.
        transaction.abort();
        reject(error);
      }
    });
  }
  async compareAndSetBatch(expected: StorageWrite[], writes: StorageWrite[]): Promise<boolean> {
    const db = await this.openDatabase();
    const entries = [...expected, ...writes];
    if (!entries.length) return true;
    return new Promise<boolean>((resolve, reject) => {
      const transaction = db.transaction([...new Set(entries.map((item) => this.getStoreName(item.namespace)))], 'readwrite');
      let conflict = false;
      transaction.oncomplete = () => resolve(true);
      transaction.onabort = transaction.onerror = () => conflict ? resolve(false) : reject(transaction.error || new Error('Conditional batch failed'));
      const persist = () => {
        try {
          writes.forEach((item) => transaction.objectStore(this.getStoreName(item.namespace)).put({ key: item.key, value: item.value }));
        } catch (error) { transaction.abort(); reject(error); }
      };
      if (!expected.length) { persist(); return; }
      let remaining = expected.length;
      for (const item of expected) {
        const request = transaction.objectStore(this.getStoreName(item.namespace)).get(item.key);
        request.onsuccess = () => {
          if (conflict) return;
          if (JSON.stringify(request.result?.value ?? null) !== JSON.stringify(item.value)) {
            conflict = true;
            transaction.abort();
            return;
          }
          remaining -= 1;
          if (remaining === 0) persist();
        };
      }
    });
  }
}

export class LocalStorageFallbackRepository implements AsyncStorageRepository {
  private recoverBatch(): void {
    const raw = localStorage.getItem(BATCH_JOURNAL_KEY);
    if (!raw) return;
    const writes = JSON.parse(raw) as StorageWrite[];
    if (!Array.isArray(writes) || writes.some((write) => !write || !['data', 'meta'].includes(write.namespace) || typeof write.key !== 'string')) {
      throw new Error('Invalid persistence journal');
    }
    for (const write of writes) localStorage.setItem(this.buildKey(write.namespace, write.key), JSON.stringify(write.value));
    localStorage.removeItem(BATCH_JOURNAL_KEY);
  }
  private buildKey(namespace: StorageNamespace, key: string): string {
    return buildFallbackKey(namespace, key);
  }

  async get<T>(namespace: StorageNamespace, key: string): Promise<T | null> {
    this.recoverBatch();
    const raw = localStorage.getItem(this.buildKey(namespace, key));
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as T;
    } catch (error) {
      console.error(`[storageRepository] Failed to parse fallback storage key "${key}"`, error);
      return null;
    }
  }

  async set<T>(namespace: StorageNamespace, key: string, value: T): Promise<void> {
    this.recoverBatch();
    localStorage.setItem(this.buildKey(namespace, key), JSON.stringify(value));
  }

  async remove(namespace: StorageNamespace, key: string): Promise<void> {
    this.recoverBatch();
    localStorage.removeItem(this.buildKey(namespace, key));
  }

  async setBatch(writes: StorageWrite[]): Promise<void> {
    this.recoverBatch();
    // Persist the whole intent before touching either dataset. Readers finish interrupted batches.
    localStorage.setItem(BATCH_JOURNAL_KEY, JSON.stringify(writes));
    this.recoverBatch();
  }

  async compareAndSetBatch(expected: StorageWrite[], writes: StorageWrite[]): Promise<boolean> {
    this.recoverBatch();
    for (const item of expected) {
      const raw = localStorage.getItem(this.buildKey(item.namespace, item.key));
      if (JSON.stringify(raw === null ? null : JSON.parse(raw)) !== JSON.stringify(item.value)) return false;
    }
    await this.setBatch(writes);
    return true;
  }
}

export class StorageRepository {
  private backend: AsyncStorageRepository | null = null;
  private operations: Promise<unknown> = Promise.resolve();

  private getBackend(): AsyncStorageRepository {
    if (this.backend && !(this.backend instanceof LocalStorageFallbackRepository && typeof indexedDB !== 'undefined')) {
      return this.backend;
    }

    if (typeof indexedDB !== 'undefined') {
      this.backend = new IndexedDbStorageRepository();
      return this.backend;
    }

    console.warn('[storageRepository] IndexedDB unavailable, falling back to localStorage');
    this.backend = new LocalStorageFallbackRepository();
    return this.backend;
  }

  private async recoverFallback(backend: IndexedDbStorageRepository): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    while (true) {
      const originals = new Map<string, string>();
      const writes = new Map<string, StorageWrite>();
      for (let index = 0; index < localStorage.length; index += 1) {
        const storageKey = localStorage.key(index);
        const match = storageKey?.match(/^lumostime_repo:(data|meta):(.+)$/);
        if (!storageKey || !match) continue;
        const raw = localStorage.getItem(storageKey);
        if (raw === null) continue;
        // Old fallback records have no revision. Retain conflicting copies in
        // IDB instead of guessing which value is newer or leaving quota occupied.
        const write: StorageWrite = { namespace: match[1] as StorageNamespace, key: match[2], value: JSON.parse(raw) };
        originals.set(storageKey, raw);
        writes.set(`${write.namespace}:${write.key}`, write);
      }
      const journal = localStorage.getItem(BATCH_JOURNAL_KEY);
      let pending: StorageWrite[] = [];
      if (journal !== null) {
        pending = JSON.parse(journal);
        if (!Array.isArray(pending) || pending.some((write) => !write || !['data', 'meta'].includes(write.namespace) || typeof write.key !== 'string')) {
          throw new Error('Invalid persistence journal');
        }
        // Complete the journal in IDB directly; a full localStorage cannot replay it.
        pending.forEach((write) => writes.set(`${write.namespace}:${write.key}`, write));
      }
      if (writes.size === 0 && journal === null) return;
      const candidates = [...writes.values()];
      const existing = await Promise.all(candidates.map((write) => backend.get(write.namespace, write.key)));
      const conflicts = new Set(candidates.filter((write, index) => existing[index] !== null
        && JSON.stringify(existing[index]) !== JSON.stringify(write.value)).map((write) => `${write.namespace}:${write.key}`));
      // Preserve an interrupted transaction as a whole if its intent conflicts
      // with current data; do not split logs from their outbox/checkpoint.
      if (pending.some((write) => conflicts.has(`${write.namespace}:${write.key}`))) {
        pending.forEach((write) => conflicts.add(`${write.namespace}:${write.key}`));
      }
      const commit = candidates.filter((write) => !conflicts.has(`${write.namespace}:${write.key}`));
      if (conflicts.size > 0) {
        const archived = await backend.get<StorageWrite[]>('meta', LOCAL_STORAGE_RECOVERY_META_KEY) ?? [];
        if (!Array.isArray(archived)) throw new Error('Invalid local storage recovery archive');
        const fingerprints = new Set(archived.map((write) => JSON.stringify(write)));
        const additions = candidates.filter((write) => conflicts.has(`${write.namespace}:${write.key}`)
          && !fingerprints.has(JSON.stringify(write)));
        commit.push({ namespace: 'meta', key: LOCAL_STORAGE_RECOVERY_META_KEY, value: [...archived, ...additions] });
      }
      await backend.setBatch(commit);
      // Keep copies changed by another window during the commit for the next pass.
      if (localStorage.getItem(BATCH_JOURNAL_KEY) !== journal) continue;
      originals.forEach((raw, storageKey) => {
        if (localStorage.getItem(storageKey) === raw) localStorage.removeItem(storageKey);
      });
      if (journal !== null) localStorage.removeItem(BATCH_JOURNAL_KEY);
    }
  }

  private run<T>(operation: (backend: AsyncStorageRepository) => Promise<T>): Promise<T> {
    const result = this.operations.then(async () => {
      const backend = this.getBackend();
      if (backend instanceof IndexedDbStorageRepository) await this.recoverFallback(backend);
      // An available but temporarily failing IDB must not redirect entire user
      // datasets into the small settings quota. Propagate failure and retry IDB.
      return operation(backend);
    });
    this.operations = result.catch(() => {});
    return result;
  }

  async getData<T>(key: string): Promise<T | null> {
    return this.run((backend) => backend.get<T>('data', key));
  }

  async setData<T>(key: string, value: T): Promise<void> {
    await this.run((backend) => backend.set('data', key, value));
  }

  async removeData(key: string): Promise<void> {
    await this.run((backend) => backend.remove('data', key));
  }

  async getMeta<T>(key: string): Promise<T | null> {
    return this.run((backend) => backend.get<T>('meta', key));
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    await this.run((backend) => backend.set('meta', key, value));
  }

  async removeMeta(key: string): Promise<void> {
    await this.run((backend) => backend.remove('meta', key));
  }

  async setBatch(writes: StorageWrite[]): Promise<void> {
    // Never split an existing IndexedDB dataset across backends after a failed transaction.
    await this.run((backend) => backend.setBatch(writes));
  }

  async compareAndSetBatch(expected: StorageWrite[], writes: StorageWrite[]): Promise<boolean> {
    return this.run((backend) => {
      if (!backend.compareAndSetBatch) throw new Error('Conditional persistence is unavailable');
      return backend.compareAndSetBatch(expected, writes);
    });
  }
}

export const storageRepository = new StorageRepository();

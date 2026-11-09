/**
 * @file storageRepository.test.ts
 * @updated 2026-11-09: Covers conditional fallback batches without overwriting stale expectations.
 * @input IndexedDB failures, legacy fallback copies and interrupted batch journals
 * @output Coverage for durable recovery without persistent localStorage duplication
 * @updated 2026-11-08: Verifies retries, latest fallback recovery and serialized migration/write ordering.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IndexedDbStorageRepository, LOCAL_STORAGE_RECOVERY_META_KEY, StorageRepository, type StorageWrite } from './storageRepository';

type LocalStorageMock = {
  readonly length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    get length() { return store.size; },
    key: (index) => [...store.keys()][index] ?? null,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

describe('StorageRepository', () => {
  let localStorageMock: LocalStorageMock;

  beforeEach(() => {
    localStorageMock = createLocalStorageMock();
    vi.stubGlobal('localStorage', localStorageMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('conditionally commits a fallback batch only when every expected value matches', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const repository = new StorageRepository();
    await repository.setData('todos', [{ id: 'old' }]);
    expect(await repository.compareAndSetBatch([
      { namespace: 'data', key: 'todos', value: [{ id: 'old' }] }, { namespace: 'meta', key: 'plan', value: null }
    ], [{ namespace: 'data', key: 'todos', value: [{ id: 'new' }] }, { namespace: 'meta', key: 'plan', value: 'applied' }])).toBe(true);
    expect(await repository.compareAndSetBatch([{ namespace: 'data', key: 'todos', value: [{ id: 'old' }] }], [
      { namespace: 'data', key: 'todos', value: [] }, { namespace: 'meta', key: 'plan', value: 'overwritten' }
    ])).toBe(false);
    expect(await repository.getData('todos')).toEqual([{ id: 'new' }]);
    expect(await repository.getMeta('plan')).toBe('applied');
  });

  it('uses localStorage fallback when IndexedDB is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const repository = new StorageRepository();

    await repository.setData('logs', [{ id: 'log-1' }]);
    await repository.setMeta('migration', { done: true });

    await expect(repository.getData('logs')).resolves.toEqual([{ id: 'log-1' }]);
    await expect(repository.getMeta('migration')).resolves.toEqual({ done: true });
    expect(localStorageMock.getItem('lumostime_repo:data:logs')).toBe(JSON.stringify([{ id: 'log-1' }]));
    expect(localStorageMock.getItem('lumostime_repo:meta:migration')).toBe(JSON.stringify({ done: true }));
  });

  it('rejects transient IndexedDB failures without spilling core data into localStorage and retries next time', async () => {
    const open = vi.fn(() => {
      const request: {
        error?: Error;
        onerror?: () => void;
        onsuccess?: () => void;
        onupgradeneeded?: () => void;
      } = {};

      setTimeout(() => {
        request.error = new Error('IndexedDB open failed');
        request.onerror?.();
      }, 0);

      return request;
    });

    vi.stubGlobal('indexedDB', { open });
    const repository = new StorageRepository();

    await expect(repository.setData('todos', [{ id: 'todo-1' }])).rejects.toThrow('IndexedDB open failed');
    await expect(repository.setData('todos', [{ id: 'todo-2' }])).rejects.toThrow('IndexedDB open failed');
    expect(open).toHaveBeenCalledTimes(2);
    expect(localStorageMock.length).toBe(0);
  });

  const mockIndexedDb = () => {
    vi.stubGlobal('indexedDB', {});
    const records = new Map<string, unknown>();
    vi.spyOn(IndexedDbStorageRepository.prototype, 'get').mockImplementation(async (namespace, key) => records.get(`${namespace}:${key}`) as any ?? null);
    vi.spyOn(IndexedDbStorageRepository.prototype, 'set').mockImplementation(async (namespace, key, value) => { records.set(`${namespace}:${key}`, value); });
    const batch = vi.spyOn(IndexedDbStorageRepository.prototype, 'setBatch').mockImplementation(async (writes) => {
      writes.forEach(({ namespace, key, value }) => records.set(`${namespace}:${key}`, value));
    });
    return { records, batch };
  };

  it('archives conflicting unversioned fallback data without replacing current IndexedDB data and releases duplicate keys', async () => {
    const { records } = mockIndexedDb();
    records.set('data:todos', [{ id: 'current' }]);
    localStorageMock.setItem('lumostime_repo:data:todos', JSON.stringify([{ id: 'unversioned-copy' }]));
    localStorageMock.setItem('lumostime_repo:data:logs', '[]');
    localStorageMock.setItem('unrelated', 'keep');
    const repository = new StorageRepository();
    await expect(repository.getData('todos')).resolves.toEqual([{ id: 'current' }]);
    expect(records.get(`meta:${LOCAL_STORAGE_RECOVERY_META_KEY}`)).toEqual([
      { namespace: 'data', key: 'todos', value: [{ id: 'unversioned-copy' }] }
    ]);
    expect(records.get('data:logs')).toEqual([]);
    expect(localStorageMock.getItem('lumostime_repo:data:todos')).toBeNull();
    expect(localStorageMock.getItem('lumostime_repo:data:logs')).toBeNull();
    expect(localStorageMock.getItem('unrelated')).toBe('keep');
  });

  it('preserves a conflicting journal together instead of importing only one side of the transaction', async () => {
    const { records } = mockIndexedDb();
    records.set('data:logs', [{ id: 'current' }]);
    const writes: StorageWrite[] = [
      { namespace: 'data', key: 'logs', value: [{ id: 'unversioned-copy' }] },
      { namespace: 'meta', key: 'outbox', value: { revision: 2 } }
    ];
    localStorageMock.setItem('lumostime_repo:batch-journal', JSON.stringify(writes));
    await expect(new StorageRepository().getData('logs')).resolves.toEqual([{ id: 'current' }]);
    expect(records.has('meta:outbox')).toBe(false);
    expect(records.get(`meta:${LOCAL_STORAGE_RECOVERY_META_KEY}`)).toEqual(writes);
    expect(localStorageMock.length).toBe(0);
  });

  it('recovers an interrupted journal directly to IndexedDB without requiring localStorage headroom', async () => {
    const { records } = mockIndexedDb();
    localStorageMock.setItem('lumostime_repo:data:logs', JSON.stringify([{ id: 'old' }]));
    const writes: StorageWrite[] = [
      { namespace: 'data', key: 'logs', value: [{ id: 'new' }] },
      { namespace: 'meta', key: 'outbox', value: { revision: 2 } }
    ];
    localStorageMock.setItem('lumostime_repo:batch-journal', JSON.stringify(writes));
    vi.spyOn(localStorageMock, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    await expect(new StorageRepository().getData('logs')).resolves.toEqual([{ id: 'new' }]);
    expect(records.get('meta:outbox')).toEqual({ revision: 2 });
    expect(localStorageMock.length).toBe(0);
  });

  it('keeps fallback copies and rejects reads until their recovery transaction commits', async () => {
    const { batch } = mockIndexedDb();
    localStorageMock.setItem('lumostime_repo:data:todos', '[]');
    batch.mockRejectedValue(new Error('transaction aborted'));
    const repository = new StorageRepository();
    await expect(repository.getData('todos')).rejects.toThrow('transaction aborted');
    expect(localStorageMock.getItem('lumostime_repo:data:todos')).toBe('[]');
  });

  it('serializes a new edit behind fallback migration so stale recovery cannot replace it', async () => {
    const { records, batch } = mockIndexedDb();
    localStorageMock.setItem('lumostime_repo:data:todos', JSON.stringify([{ id: 'fallback' }]));
    let finish!: () => void;
    batch.mockImplementationOnce(async (writes) => {
      await new Promise<void>(resolve => { finish = resolve; });
      writes.forEach(({ namespace, key, value }) => records.set(`${namespace}:${key}`, value));
    });
    const repository = new StorageRepository();
    const read = repository.getData('todos');
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    const write = repository.setData('todos', [{ id: 'newest' }]);
    finish();
    await read;
    await write;
    expect(records.get('data:todos')).toEqual([{ id: 'newest' }]);
    expect(localStorageMock.length).toBe(0);
  });

  it('recovers both logs and the outbox after a fallback batch is interrupted', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const repository = new StorageRepository();
    const setItem = localStorageMock.setItem;
    let interrupted = false;
    localStorageMock.setItem = (key, value) => {
      if (key === 'lumostime_repo:meta:outbox' && !interrupted) { interrupted = true; throw new Error('power loss'); }
      setItem(key, value);
    };
    await expect(repository.setBatch([
      { namespace: 'data', key: 'logs', value: [{ id: 'new-log' }] },
      { namespace: 'meta', key: 'outbox', value: { revision: 2 } }
    ])).rejects.toThrow('power loss');
    expect(localStorageMock.getItem('lumostime_repo:batch-journal')).not.toBeNull();
    const restarted = new StorageRepository();
    await expect(restarted.getData('logs')).resolves.toEqual([{ id: 'new-log' }]);
    await expect(restarted.getMeta('outbox')).resolves.toEqual({ revision: 2 });
    expect(localStorageMock.getItem('lumostime_repo:batch-journal')).toBeNull();
  });

  it('does not move an atomic IndexedDB commit into a different backend after failure', async () => {
    const open = vi.fn(() => {
      const request: { error?: Error; onerror?: () => void } = {};
      setTimeout(() => { request.error = new Error('database unavailable'); request.onerror?.(); }, 0);
      return request;
    });
    vi.stubGlobal('indexedDB', { open });
    const repository = new StorageRepository();
    await expect(repository.setBatch([{ namespace: 'data', key: 'logs', value: [] }])).rejects.toThrow('database unavailable');
    expect(localStorageMock.getItem('lumostime_repo:data:logs')).toBeNull();
  });
});

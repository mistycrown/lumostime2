/**
 * @file dataRepository.test.ts
 * @updated 2026-11-27: Covers removing retired milestone notes without changing stage completion.
 * @updated 2026-11-23: Covers concurrent goal migration readers and genuine source conflicts.
 * @updated 2026-11-08: Covers retrying initialization after a transient storage failure.
 * @updated 2026-10-07: Tests legacy category defaults and classification round-trips.
 * @input In-memory core repository snapshots
 * @output Persistence and hydration regressions
 * @updated 2026-10-06: Verifies node metadata round-trips and atomic log/node writes.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACHIEVEMENT_COLLECTION_COST,
  getDefaultAchievementCollectionPreset
} from '../constants/achievementCollections';
import { REVIEW_KEYS, USER_DATA_KEYS } from '../constants/storageKeys';
import { DataRepository, REPOSITORY_KEYS } from './dataRepository';
import { LOCAL_STORAGE_RECOVERY_META_KEY } from './storageRepository';
import type { StorageWrite } from './storageRepository';
import type { GoalV2 } from '../types';

type DataMap = Map<string, unknown>;

class InMemoryStorageRepository {
  data: DataMap = new Map();
  meta: DataMap = new Map();

  async getData<T>(key: string): Promise<T | null> {
    return (this.data.get(key) as T | undefined) ?? null;
  }

  async setData<T>(key: string, value: T): Promise<void> {
    this.data.set(key, value);
  }

  async getMeta<T>(key: string): Promise<T | null> {
    return (this.meta.get(key) as T | undefined) ?? null;
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    this.meta.set(key, value);
  }
}

class ConditionalInMemoryStorageRepository extends InMemoryStorageRepository {
  async compareAndSetBatch(expected: StorageWrite[], writes: StorageWrite[]): Promise<boolean> {
    for (const entry of expected) {
      const values = entry.namespace === 'data' ? this.data : this.meta;
      if (JSON.stringify(values.get(entry.key) ?? null) !== JSON.stringify(entry.value)) return false;
    }
    for (const entry of writes) {
      (entry.namespace === 'data' ? this.data : this.meta).set(entry.key, entry.value);
    }
    return true;
  }
}

const createLegacyStorageAdapter = (initialValues: Map<string, unknown>) => {
  const values = new Map(initialValues);

  return {
    values,
    adapter: {
      getJSON: <T,>(key: string): T | null => (values.get(key) as T | undefined) ?? null,
      remove: vi.fn((key: string) => {
        values.delete(key);
        return true;
      })
    }
  };
};

describe('DataRepository', () => {
  it('releases leftover legacy copies even after the migration marker was committed, archiving conflicting content first', async () => {
    const storage = new InMemoryStorageRepository();
    storage.meta.set('core-data-migration-v2', true);
    storage.data.set(REPOSITORY_KEYS.TODOS, [{ id: 'current' }]);
    const legacy = createLegacyStorageAdapter(new Map([[USER_DATA_KEYS.TODOS, [{ id: 'alternate' }]]]));
    await new DataRepository(storage, legacy.adapter).initialize();
    expect(storage.data.get(REPOSITORY_KEYS.TODOS)).toEqual([{ id: 'current' }]);
    expect(storage.meta.get(LOCAL_STORAGE_RECOVERY_META_KEY)).toEqual([
      { namespace: 'data', key: 'todos', value: [{ id: 'alternate' }] }
    ]);
    expect(legacy.values.has(USER_DATA_KEYS.TODOS)).toBe(false);
  });

  it('retries initialization without removing legacy data after a transient storage failure', async () => {
    const storage = new InMemoryStorageRepository();
    vi.spyOn(storage, 'getMeta').mockRejectedValueOnce(new Error('temporary failure'));
    const legacy = createLegacyStorageAdapter(new Map([[USER_DATA_KEYS.TODOS, []]]));
    const repository = new DataRepository(storage, legacy.adapter);
    await expect(repository.initialize()).rejects.toThrow('temporary failure');
    expect(legacy.values.has(USER_DATA_KEYS.TODOS)).toBe(true);
    await repository.initialize();
    expect(storage.data.get(REPOSITORY_KEYS.TODOS)).toEqual([]);
    expect(legacy.values.has(USER_DATA_KEYS.TODOS)).toBe(false);
  });

  it('round-trips node aliases and descriptions, with an empty default for old snapshots', async () => {
    const storage = new InMemoryStorageRepository();
    const legacy = createLegacyStorageAdapter(new Map());
    const repository = new DataRepository(storage, legacy.adapter);
    expect((await repository.loadDataContextSnapshot()).nodes).toEqual([]);
    expect((await repository.loadDataContextSnapshot()).nodeCategories).toEqual([]);
    const categories = [{ id: 'people', name: '人物', createdAt: 1, updatedAt: 2 }];
    const nodes = [{ id: 'n', name: '小林', aliases: ['林林'], description: '一起讨论项目', categoryId: 'people', createdAt: 1, updatedAt: 2 }];
    await repository.saveNodes(nodes, categories);
    expect((await repository.loadDataContextSnapshot()).nodes).toEqual(nodes);
    expect((await repository.loadDataContextSnapshot()).nodeCategories).toEqual(categories);
  });

  it('persists renamed log text and metadata in the same outbox transaction', async () => {
    const storage = new InMemoryStorageRepository();
    storage.meta.set('core-data-migration-v2', true);
    const setBatch = vi.fn(async (writes: { namespace: string; key: string; value: unknown }[]) => {
      for (const write of writes) (write.namespace === 'data' ? storage.data : storage.meta).set(write.key, write.value);
    });
    const repository = new DataRepository(Object.assign(storage, { setBatch }), createLegacyStorageAdapter(new Map()).adapter);
    const logs = [{ id: 'l', note: '[[林老师]]', categoryId: 'c', activityId: 'a', startTime: 1, endTime: 2, duration: 1 }];
    const nodes = [{ id: 'n', name: '林老师', aliases: ['小林'], description: '', createdAt: 1, updatedAt: 2 }];
    const categories = [{ id: 'people', name: '人物', createdAt: 1, updatedAt: 2 }];
    await repository.saveLogs(logs, nodes, categories);
    expect(setBatch).toHaveBeenCalledTimes(1);
    const writes = setBatch.mock.calls[0][0];
    expect(writes).toEqual(expect.arrayContaining([
      { namespace: 'data', key: REPOSITORY_KEYS.LOGS, value: logs },
      { namespace: 'data', key: REPOSITORY_KEYS.NODES, value: nodes },
      { namespace: 'data', key: REPOSITORY_KEYS.NODE_CATEGORIES, value: categories }
    ]));
    expect(writes.some((write) => write.namespace === 'meta')).toBe(true);
  });

  const preset02 = getDefaultAchievementCollectionPreset('default-bottle-02');
  const preset03 = getDefaultAchievementCollectionPreset('default-bottle-03');
  const preset08 = getDefaultAchievementCollectionPreset('default-bottle-08');

  it('migrates legacy heavy data once into the repository and clears old keys', async () => {
    const repository = new InMemoryStorageRepository();
    const logs = [
      {
        id: 'log-1',
        activityId: 'activity-1',
        categoryId: 'category-1',
        startTime: 0,
        endTime: 600,
        duration: 600
      }
    ];
    const todos = [
      {
        id: 'todo-1',
        categoryId: 'todo-category-1',
        title: 'Write tests',
        isCompleted: false
      }
    ];
    const todoCategories = [
      {
        id: 'todo-category-1',
        name: 'Inbox',
        icon: '📥'
      }
    ];

    const { values, adapter } = createLegacyStorageAdapter(new Map<string, unknown>([
      [USER_DATA_KEYS.LOGS, logs],
      [USER_DATA_KEYS.TODOS, todos],
      [USER_DATA_KEYS.TODO_CATEGORIES, todoCategories],
      [REVIEW_KEYS.DAILY_REVIEWS, []]
    ]));

    const dataRepository = new DataRepository(repository, adapter);
    const snapshot = await dataRepository.loadDataContextSnapshot();

    expect(snapshot.logs).toEqual(logs);
    expect(snapshot.hasStoredLogs).toBe(true);
    expect(snapshot.todos).toEqual(todos);
    expect(snapshot.todoCategories).toEqual(todoCategories);
    expect(snapshot.usesFallbackSeedData).toBe(false);
    expect(await repository.getData(REPOSITORY_KEYS.LOGS)).toEqual(logs);
    expect(await repository.getData(REPOSITORY_KEYS.TODOS)).toEqual(todos);
    expect(await repository.getData(REPOSITORY_KEYS.TODO_CATEGORIES)).toEqual(todoCategories);
    expect(await repository.getMeta('core-data-migration-v2')).toBe(true);
    expect(values.has(USER_DATA_KEYS.LOGS)).toBe(false);
    expect(values.has(USER_DATA_KEYS.TODOS)).toBe(false);
    expect(values.has(USER_DATA_KEYS.TODO_CATEGORIES)).toBe(false);
  });

  it('prefers existing repository data over legacy localStorage copies during migration', async () => {
    const repository = new InMemoryStorageRepository();
    const existingLogs = [
      {
        id: 'log-repo',
        activityId: 'activity-1',
        categoryId: 'category-1',
        startTime: 100,
        endTime: 700,
        duration: 600
      }
    ];
    const legacyLogs = [
      {
        id: 'log-legacy',
        activityId: 'activity-legacy',
        categoryId: 'category-legacy',
        startTime: 0,
        endTime: 60,
        duration: 60
      }
    ];

    repository.data.set(REPOSITORY_KEYS.LOGS, existingLogs);

    const { adapter } = createLegacyStorageAdapter(new Map([
      [USER_DATA_KEYS.LOGS, legacyLogs]
    ]));

    const dataRepository = new DataRepository(repository, adapter);
    const snapshot = await dataRepository.loadDataContextSnapshot();

    expect(snapshot.logs).toEqual(existingLogs);
    expect(snapshot.hasStoredLogs).toBe(true);
    expect(snapshot.usesFallbackSeedData).toBe(true);
    expect(await repository.getData(REPOSITORY_KEYS.LOGS)).toEqual(existingLogs);
  });

  it('marks a core snapshot as fallback-seeded when heavy user data is missing', async () => {
    const repository = new InMemoryStorageRepository();
    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);

    const snapshot = await dataRepository.loadDataContextSnapshot();

    expect(snapshot.usesFallbackSeedData).toBe(true);
    expect(snapshot.logs.length).toBeGreaterThan(0);
    expect(snapshot.hasStoredLogs).toBe(false);
    expect(snapshot.todos.length).toBeGreaterThan(0);
    expect(snapshot.collections).toEqual([]);
    expect(snapshot.collectionEntries).toEqual([]);
  });

  it('hydrates persisted data collections alongside the core log/todo snapshot', async () => {
    const repository = new InMemoryStorageRepository();
    repository.data.set(REPOSITORY_KEYS.LOGS, []);
    repository.data.set(REPOSITORY_KEYS.TODOS, []);
    repository.data.set(REPOSITORY_KEYS.TODO_CATEGORIES, []);
    repository.data.set(REPOSITORY_KEYS.DATA_COLLECTIONS, [
      {
        id: 'collection-social',
        name: '绀句氦澶嶇洏',
        description: '鑱氬悎楂樹环鍊肩殑绀句氦浜嬩欢',
        createdAt: 1,
        updatedAt: 2
      }
    ]);
    repository.data.set(REPOSITORY_KEYS.DATA_COLLECTION_ENTRIES, [
      {
        id: 'entry-1',
        collectionId: 'collection-social',
        itemType: 'log',
        itemId: 'log-1',
        addedAt: 3
      }
    ]);

    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await dataRepository.loadDataContextSnapshot();

    expect(snapshot.collections).toEqual([
      {
        id: 'collection-social',
        name: '绀句氦澶嶇洏',
        description: '鑱氬悎楂樹环鍊肩殑绀句氦浜嬩欢',
        createdAt: 1,
        updatedAt: 2
      }
    ]);
    expect(snapshot.collectionEntries).toEqual([
      {
        id: 'entry-1',
        collectionId: 'collection-social',
        itemType: 'log',
        itemId: 'log-1',
        addedAt: 3
      }
    ]);
  });

  it('reruns migration for newer repository keys even if an older migration flag exists', async () => {
    const repository = new InMemoryStorageRepository();
    const majorGoals = [
      {
        id: 'major-goal-1',
        scopeId: 'scope-1',
        title: 'Ship repository migration',
        metric: 'count',
        targetValue: 1,
        startDate: '20260324',
        endDate: '20260331',
        description: '',
        motivation: ''
      }
    ];

    repository.meta.set('core-data-migration-v1', true);

    const { values, adapter } = createLegacyStorageAdapter(new Map([
      [USER_DATA_KEYS.MAJOR_GOALS, majorGoals]
    ]));

    const dataRepository = new DataRepository(repository, adapter);
    const snapshot = await dataRepository.loadCategoryScopeSnapshot();

    expect(snapshot.majorGoals).toEqual(majorGoals);
    expect(await repository.getData(REPOSITORY_KEYS.MAJOR_GOALS)).toEqual(majorGoals);
    expect(await repository.getMeta('core-data-migration-v2')).toBe(true);
    expect(values.has(USER_DATA_KEYS.MAJOR_GOALS)).toBe(false);
  });

  it('backs up legacy goals and writes one deterministic v2 container per legacy source', async () => {
    const repository = new InMemoryStorageRepository();
    const legacy = createLegacyStorageAdapter(new Map([
      [USER_DATA_KEYS.GOALS, [{ id: 'phase', title: 'Phase', scopeId: 'scope', metric: 'duration_raw', targetValue: 1, startDate: '2026-01-01', endDate: '2026-01-02', status: 'active', majorGoalId: 'major' }]],
      [USER_DATA_KEYS.MAJOR_GOALS, [{ id: 'major', title: 'Major', scopeId: 'scope', metric: 'duration_raw', targetValue: 1, startDate: '2026-01-01', endDate: '2026-01-02', status: 'active', createdAt: '2026-01-01', updatedAt: '2026-01-01' }]]
    ]));
    const dataRepository = new DataRepository(repository, legacy.adapter);
    const first = await dataRepository.loadCategoryScopeSnapshot();
    const second = await dataRepository.loadCategoryScopeSnapshot();
    expect(first.goalsV2).toEqual(second.goalsV2);
    expect(first.goalsV2).toHaveLength(1);
    expect(first.goalsV2[0].items).toHaveLength(1);
    expect(first.goalsV2[0].items[0].kind).toBe('log_metric');
    expect(await repository.getMeta('goal-v2-migration-backup')).toMatchObject({ schemaVersion: 1, goals: expect.any(Array), majorGoals: expect.any(Array) });
  });

  it.each([false, true])('hydrates concurrent goal migration readers (separate repository instances: %s)', async (separateInstances) => {
    const storage = new ConditionalInMemoryStorageRepository();
    const legacyGoals = [{ id: 'goal', title: 'Goal', scopeId: 'scope', metric: 'duration_raw', targetValue: 1, startDate: '2026-01-01', endDate: '2026-01-02', status: 'active' }];
    storage.data.set(REPOSITORY_KEYS.GOALS, legacyGoals);
    const adapter = createLegacyStorageAdapter(new Map()).adapter;
    const firstReader = new DataRepository(storage, adapter);
    const secondReader = separateInstances ? new DataRepository(storage, adapter) : firstReader;
    await Promise.all([firstReader.initialize(), secondReader.initialize()]);
    const snapshots = await Promise.all([firstReader.loadCategoryScopeSnapshot(), secondReader.loadCategoryScopeSnapshot()]);
    expect(snapshots[0].goalsV2).toHaveLength(1);
    expect(snapshots[1].goalsV2).toEqual(snapshots[0].goalsV2);
    expect(storage.data.get(REPOSITORY_KEYS.GOALS_V2)).toEqual(snapshots[0].goalsV2);
    expect(storage.meta.get('goal-v2-migration-backup')).toMatchObject({ goals: legacyGoals });
  });

  it('accepts an empty v2 collection committed by another migration reader', async () => {
    const storage = new ConditionalInMemoryStorageRepository();
    storage.data.set(REPOSITORY_KEYS.GOALS, []);
    storage.data.set(REPOSITORY_KEYS.MAJOR_GOALS, []);
    const repository = new DataRepository(storage, createLegacyStorageAdapter(new Map()).adapter);
    const snapshots = await Promise.all([repository.loadCategoryScopeSnapshot(), repository.loadCategoryScopeSnapshot()]);
    expect(snapshots.map((snapshot) => snapshot.goalsV2)).toEqual([[], []]);
  });

  it('retries migration with the latest legacy source when an edit races its first conditional write', async () => {
    const storage = new ConditionalInMemoryStorageRepository();
    const originalGoals = [{ id: 'original', title: 'Original', scopeId: 'scope', metric: 'duration_raw', targetValue: 1, startDate: '2026-01-01', endDate: '2026-01-02', status: 'active' }];
    const changedGoals = [{ id: 'new-edit', title: 'Edited', scopeId: 'scope', metric: 'duration_raw', targetValue: 2, startDate: '2026-01-01', endDate: '2026-01-02', status: 'active' }];
    storage.data.set(REPOSITORY_KEYS.GOALS, originalGoals);
    const compareAndSetBatch = storage.compareAndSetBatch.bind(storage);
    vi.spyOn(storage, 'compareAndSetBatch').mockImplementationOnce(async (expected, writes) => {
      storage.data.set(REPOSITORY_KEYS.GOALS, changedGoals);
      return compareAndSetBatch(expected, writes);
    });
    const repository = new DataRepository(storage, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await repository.loadCategoryScopeSnapshot();
    expect(snapshot.goalsV2[0].title).toBe('Edited');
    expect(storage.data.get(REPOSITORY_KEYS.GOALS)).toEqual(changedGoals);
    expect(storage.data.get(REPOSITORY_KEYS.GOALS_V2)).toEqual(snapshot.goalsV2);
    expect(storage.meta.get('goal-v2-migration-backup')).toMatchObject({ goals: changedGoals });
  });

  it('keeps migrated legacy collections read-only even when v2 is empty', async () => {
    const storage = new ConditionalInMemoryStorageRepository();
    storage.data.set(REPOSITORY_KEYS.GOALS_V2, []);
    const oldGoals = [{ id: 'rollback' }];
    storage.data.set(REPOSITORY_KEYS.GOALS, oldGoals);
    const repository = new DataRepository(storage, createLegacyStorageAdapter(new Map()).adapter);
    await expect(repository.saveGoals([])).rejects.toThrow('仅作回滚');
    await expect(repository.saveMajorGoals([])).rejects.toThrow('仅作回滚');
    expect(storage.data.get(REPOSITORY_KEYS.GOALS)).toEqual(oldGoals);
    expect((await repository.loadCategoryScopeSnapshot()).goalsV2).toEqual([]);
  });

  it('drops retired histories and stage notes when loading and saving v2 goals', async () => {
    const storage = new InMemoryStorageRepository();
    const stage = { id: 'draft', title: 'Draft', weight: 2, isCompleted: true, completedAt: '2026-01-01T00:00:00Z' };
    const legacyHistory = {
      id: 'goal', title: 'Goal', scopeId: 'scope', startDate: '2026-01-01', endDate: '2026-01-02', status: 'active',
      items: [{ id: 'milestone', title: 'Milestone', kind: 'manual_milestone' as const, inputType: 'stages' as const, weight: 1, order: 0,
        logs: [{ id: 'history', updatedAt: '2026-01-01T00:00:00Z', value: true }], stages: [{ ...stage, note: 'Retired' }] }],
      adjustments: [{ id: 'adjustment', type: 'change_target', summary: 'retired' }], order: 0,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', schemaVersion: 2
    } satisfies Omit<GoalV2, 'items'> & { items: unknown[]; adjustments: unknown[] };
    storage.data.set(REPOSITORY_KEYS.GOALS_V2, [legacyHistory]);

    const repository = new DataRepository(storage, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await repository.loadCategoryScopeSnapshot();

    expect(snapshot.goalsV2[0]).not.toHaveProperty('adjustments');
    expect(snapshot.goalsV2[0].items[0]).not.toHaveProperty('logs');
    expect(snapshot.goalsV2[0].items[0]).toHaveProperty('stages', [stage]);
    await repository.saveGoalsV2([legacyHistory]);
    expect(storage.data.get(REPOSITORY_KEYS.GOALS_V2)).toEqual(snapshot.goalsV2);
  });

  it('hydrates archived achievement bottles and carryover meta for the seal-and-shatter flow', async () => {
    const repository = new InMemoryStorageRepository();

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_META, {
      achievementStartDate: '2026-04-01',
      activeBottleCarryoverStars: 3
    });
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES, [
      {
        id: 'archive-1',
        collectionId: 'default-bottle-02',
        collectionName: '花瓶',
        imagePath: '/bottle/02.png',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'sealed',
        sealedAt: 1,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_BOTTLE_ACTION_RECORDS, [
      {
        id: 'action-1',
        bottleId: 'archive-1',
        actionType: 'seal',
        amount: 8,
        occurredAt: 1
      }
    ]);

    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await dataRepository.loadAchievementSnapshot();

    expect(snapshot.meta).toEqual({
      achievementStartDate: '2026-04-01',
      activeBottleCarryoverStars: 3
    });
    expect(snapshot.archivedBottles).toEqual([
      {
        id: 'archive-1',
        collectionId: 'default-bottle-02',
        collectionName: preset02?.name,
        imagePath: '/bottle/02.png',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'sealed',
        sealedAt: 1,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);
    expect(snapshot.bottleActionRecords).toEqual([
      {
        id: 'action-1',
        bottleId: 'archive-1',
        actionType: 'seal',
        amount: 8,
        occurredAt: 1
      }
    ]);
  });

  it('rebuilds missing achievement carryover meta from shattered archived bottles', async () => {
    const repository = new InMemoryStorageRepository();

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_META, {
      achievementStartDate: '2026-04-01'
    });
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES, [
      {
        id: 'archive-1',
        collectionId: 'default-bottle-02',
        collectionName: '鑺辩摱',
        imagePath: '/bottle/02.png',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'shattered',
        sealedAt: 1,
        shatteredAt: 2,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_REDEMPTION_RECORDS, [
      {
        id: 'redeem-1',
        rewardId: 'reward-1',
        rewardName: 'Tea',
        cost: 3,
        redeemedAt: 3,
        paidFromCarryover: 3,
        paidFromLiveStars: 0
      }
    ]);

    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await dataRepository.loadAchievementSnapshot();

    expect(snapshot.meta.activeBottleCarryoverStars).toBe(5);
  });

  it('syncs default achievement bottle metadata from presets across collections, records, and archived bottles', async () => {
    const repository = new InMemoryStorageRepository();

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTIONS, [
      {
        id: 'default-bottle-03',
        name: '收藏瓶 03',
        cost: 999,
        imagePath: '/bottle/03.png',
        description: '',
        enabled: true,
        createdAt: 1,
        updatedAt: 1
      },
      {
        id: 'default-bottle-08',
        name: '纸月旧藏瓶',
        cost: 333,
        imagePath: '/bottle/08.png',
        description: '一段已经过时的旧描述',
        enabled: true,
        createdAt: 2,
        updatedAt: 2
      }
    ]);

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTION_RECORDS, [
      {
        id: 'record-1',
        collectionId: 'default-bottle-03',
        collectionName: '玻璃瓶 03',
        cost: 200,
        imagePath: '',
        redeemedAt: 10
      },
      {
        id: 'record-2',
        collectionId: 'default-bottle-08',
        collectionName: '纸月旧藏瓶',
        cost: 200,
        imagePath: '',
        redeemedAt: 20
      }
    ]);

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES, [
      {
        id: 'archive-1',
        collectionId: 'default-bottle-08',
        collectionName: '纸月旧藏瓶',
        imagePath: '',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'sealed',
        sealedAt: 30,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);

    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await dataRepository.loadAchievementSnapshot();

    expect(snapshot.collections).toEqual([
      {
        id: 'default-bottle-03',
        name: preset03?.name,
        cost: DEFAULT_ACHIEVEMENT_COLLECTION_COST,
        imagePath: '/bottle/03.png',
        description: preset03?.description,
        enabled: true,
        createdAt: 1,
        updatedAt: 1
      },
      {
        id: 'default-bottle-08',
        name: preset08?.name,
        cost: DEFAULT_ACHIEVEMENT_COLLECTION_COST,
        imagePath: '/bottle/08.png',
        description: preset08?.description,
        enabled: true,
        createdAt: 2,
        updatedAt: 2
      }
    ]);

    expect(snapshot.collectionRecords).toEqual([
      {
        id: 'record-1',
        collectionId: 'default-bottle-03',
        collectionName: preset03?.name,
        cost: 200,
        imagePath: '/bottle/03.png',
        redeemedAt: 10
      },
      {
        id: 'record-2',
        collectionId: 'default-bottle-08',
        collectionName: preset08?.name,
        cost: 200,
        imagePath: '/bottle/08.png',
        redeemedAt: 20
      }
    ]);

    expect(snapshot.archivedBottles).toEqual([
      {
        id: 'archive-1',
        collectionId: 'default-bottle-08',
        collectionName: preset08?.name,
        imagePath: '/bottle/08.png',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'sealed',
        sealedAt: 30,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);
  });

  it('repairs stale desktop default bottle file URLs even when legacy ids no longer match the current preset ids', async () => {
    const repository = new InMemoryStorageRepository();

    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTIONS, [
      {
        id: 'legacy-bottle-choice-08',
        name: preset08?.name,
        cost: 200,
        imagePath: 'file:///C:/Program Files/LumosTime/resources/app.asar/dist/bottle/08.png',
        description: preset08?.description,
        enabled: true,
        createdAt: 1,
        updatedAt: 1
      }
    ]);
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTION_RECORDS, [
      {
        id: 'record-legacy-08',
        collectionId: 'legacy-bottle-choice-08',
        collectionName: preset08?.name,
        cost: 200,
        imagePath: 'file:///C:/Program Files/LumosTime/resources/app.asar/dist/bottle/08.png',
        redeemedAt: 10
      }
    ]);
    repository.data.set(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES, [
      {
        id: 'archive-legacy-08',
        collectionId: 'legacy-bottle-choice-08',
        collectionName: preset08?.name,
        imagePath: 'file:///C:/Program Files/LumosTime/resources/app.asar/dist/bottle/08.png',
        periodStartDate: '2026-04-01',
        periodEndDate: '2026-04-05',
        earnedStars: 10,
        spentStars: 2,
        sealedAmount: 8,
        status: 'sealed',
        sealedAt: 30,
        dailySnapshots: [],
        redemptionRecords: []
      }
    ]);

    const dataRepository = new DataRepository(repository, createLegacyStorageAdapter(new Map()).adapter);
    const snapshot = await dataRepository.loadAchievementSnapshot();

    expect(snapshot.collections[0]?.imagePath).toBe('/bottle/08.png');
    expect(snapshot.collectionRecords[0]?.imagePath).toBe('/bottle/08.png');
    expect(snapshot.archivedBottles[0]?.imagePath).toBe('/bottle/08.png');
  });
});

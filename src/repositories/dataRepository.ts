/**
 * @file dataRepository.ts
 * @updated 2026-11-27: Clears retired milestone stage notes on load and save.
 * @updated 2026-11-24: Retries legacy goal migration after a source edit races the conditional write and strips retired history data.
 * @updated 2026-11-11: Exposes persisted-source flags so Dream excludes first-install samples.
 * @updated 2026-11-23: Backs up and conditionally migrates legacy goals to the v2 collection.
 * @updated 2026-11-08: Retries failed initialization and releases legacy copies after migration, retaining conflicting versions in IndexedDB.
 * @updated 2026-10-07: Persists node categories alongside node metadata and log transactions.
 * @updated 2026-10-06: Hydrates and persists lightweight wiki-link node metadata.
 * @updated 2026-10-03: Commits logs with the Feishu outbox, distinguishes first-install snapshots, and notifies after dependent datasets persist.
 * @input Legacy localStorage keys, IndexedDB-backed storage repository, application defaults
 * @output Unified domain repository for heavy core data and one-time localStorage migration
 * @pos Repository (Application Data)
 * @description Loads and persists large core datasets through a single async repository and migrates legacy localStorage payloads into IndexedDB on first run.
 *
 * @updated 2026-06-07: Normalized weekly and monthly review payloads during repository hydration so periodic AI newspaper fields survive reloads with the same guarantees as daily reviews.
 * @updated 2026-07-07: Reconstructs missing achievement carryover meta from shattered archived bottles for older achievement ledgers.
 * @updated 2026-08-09: Added persistence for character attributes and independent growth snapshots.
 * @updated 2026-05-18: Parallelized snapshot hydration reads and added startup timing logs so Electron boot can diagnose slow IndexedDB-backed loads faster.
 * @updated 2026-05-18: Repaired default achievement bottle image paths by id, preset name, and stale bottle asset URLs so desktop updates keep bottle artwork visible.
 * @updated 2026-05-12: Added repository-backed `DataCollection` and `DataCollectionEntry` persistence to the core data snapshot.
 * @updated 2026-05-10: Flagged fallback-seeded core snapshots so background assistant flows can refuse demo logs/todos when real user data is unavailable.
 * @updated 2026-04-07: Keeps default achievement bottle metadata synced with the latest preset names, descriptions, and archive labels.
 * @updated 2026-09-27: Exposes a review-entry refresh event for service-side data migrations.
 */
import {
  DEFAULT_ACHIEVEMENT_COLLECTION_COST,
  DEFAULT_ACHIEVEMENT_COLLECTIONS,
  getDefaultAchievementCollectionPresetFromReference,
  repairAchievementCollectionImagePath
} from '../constants/achievementCollections';
import { CATEGORIES, INITIAL_DAILY_REVIEWS, INITIAL_GOALS, INITIAL_LOGS, INITIAL_TODOS, MOCK_TODO_CATEGORIES, SCOPES } from '../constants';
import { REVIEW_KEYS, StorageKey, USER_DATA_KEYS, storage } from '../constants/storageKeys';
import {
  AchievementArchivedBottle,
  AchievementAttribute,
  AchievementBottleActionRecord,
  AchievementCollection,
  AchievementCollectionRecord,
  AchievementDailySnapshot,
  AchievementGrowthDailySnapshot,
  AchievementMeta,
  AchievementRedemptionRecord,
  AchievementReward,
  AchievementRule,
  Category,
  DataCollection,
  DataCollectionEntry,
  DailyReview,
  Goal,
  GoalV2,
  GoalV2MigrationBackup,
  Log,
  NoteNode,
  NodeCategory,
  MajorGoal,
  MonthlyReview,
  OnThisDayEntry,
  Scope,
  TodoCategory,
  TodoItem,
  WeeklyReview
} from '../types';
import { normalizeDailyReviews, normalizeMonthlyReviews, normalizeWeeklyReviews } from '../utils/checkItemNormalizer';
import { migrateLegacyGoals } from '../utils/goalMigration';
import { createGoalExamples } from '../constants/goalExamples';
import { validateGoalV2 } from '../utils/goalValidation';

const normalizeGoalV2 = (goal: GoalV2): GoalV2 => {
  const { adjustments: _retired, ...normalized } = goal as GoalV2 & { adjustments?: unknown };
  return {
    ...normalized,
    items: normalized.items.map((item) => {
      if (item.kind !== 'manual_milestone') return item;
      const { logs: _retiredLogs, ...milestone } = item as typeof item & { logs?: unknown };
      if (!Array.isArray(milestone.stages)) return milestone;
      return { ...milestone, stages: milestone.stages.map((stage) => {
        if (!stage || typeof stage !== 'object' || !('note' in stage)) return stage;
        const { note: _retiredNote, ...normalizedStage } = stage;
        return normalizedStage;
      }) };
    })
  };
};
import { normalizeAchievementRedemptionRecordFunding, normalizeAchievementStarValue } from '../utils/achievementUtils';
import { LOCAL_STORAGE_RECOVERY_META_KEY, storageRepository, StorageRepository, type StorageWrite } from './storageRepository';
import { FeishuAutoSyncStore, publishFeishuEvent, FEISHU_DATA_SAVED_EVENT } from '../services/feishuAutoSyncStore';

const CORE_DATA_MIGRATION_META_KEY = 'core-data-migration-v2';
const GOAL_V2_MIGRATION_META_KEY = 'goal-v2-migration-backup';

export const REVIEW_ENTRIES_UPDATED_EVENT = 'lumostime:review-entries-updated';

const getTimingNow = (): number => (
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
);

export const REPOSITORY_KEYS = {
  LOGS: 'logs',
  NODES: 'nodes',
  NODE_CATEGORIES: 'nodeCategories',
  TODOS: 'todos',
  TODO_CATEGORIES: 'todoCategories',
  DATA_COLLECTIONS: 'dataCollections',
  DATA_COLLECTION_ENTRIES: 'dataCollectionEntries',
  CATEGORIES: 'categories',
  SCOPES: 'scopes',
  GOALS: 'goals',
  GOALS_V2: 'goals_v2',
  MAJOR_GOALS: 'majorGoals',
  DAILY_REVIEWS: 'dailyReviews',
  WEEKLY_REVIEWS: 'weeklyReviews',
  MONTHLY_REVIEWS: 'monthlyReviews',
  ON_THIS_DAY_ENTRIES: 'onThisDayEntries',
  ACHIEVEMENT_META: 'achievementMeta',
  ACHIEVEMENT_RULES: 'achievementRules',
  ACHIEVEMENT_REWARDS: 'achievementRewards',
  ACHIEVEMENT_COLLECTIONS: 'achievementCollections',
  ACHIEVEMENT_DAILY_SNAPSHOTS: 'achievementDailySnapshots',
  ACHIEVEMENT_ATTRIBUTES: 'achievementAttributes',
  ACHIEVEMENT_GROWTH_DAILY_SNAPSHOTS: 'achievementGrowthDailySnapshots',
  ACHIEVEMENT_REDEMPTION_RECORDS: 'achievementRedemptionRecords',
  ACHIEVEMENT_COLLECTION_RECORDS: 'achievementCollectionRecords',
  ACHIEVEMENT_ARCHIVED_BOTTLES: 'achievementArchivedBottles',
  ACHIEVEMENT_BOTTLE_ACTION_RECORDS: 'achievementBottleActionRecords'
} as const;

type CoreRepositoryKey = typeof REPOSITORY_KEYS[keyof typeof REPOSITORY_KEYS];

interface MigrationDefinition {
  repositoryKey: CoreRepositoryKey;
  legacyStorageKey: StorageKey;
}

interface LegacyStorageAdapter {
  getJSON<T>(key: StorageKey, defaultValue?: T): T | null;
  remove(key: StorageKey): boolean;
}

const MIGRATION_DEFINITIONS: MigrationDefinition[] = [
  { repositoryKey: REPOSITORY_KEYS.LOGS, legacyStorageKey: USER_DATA_KEYS.LOGS },
  { repositoryKey: REPOSITORY_KEYS.TODOS, legacyStorageKey: USER_DATA_KEYS.TODOS },
  { repositoryKey: REPOSITORY_KEYS.TODO_CATEGORIES, legacyStorageKey: USER_DATA_KEYS.TODO_CATEGORIES },
  { repositoryKey: REPOSITORY_KEYS.CATEGORIES, legacyStorageKey: USER_DATA_KEYS.CATEGORIES },
  { repositoryKey: REPOSITORY_KEYS.SCOPES, legacyStorageKey: USER_DATA_KEYS.SCOPES },
  { repositoryKey: REPOSITORY_KEYS.GOALS, legacyStorageKey: USER_DATA_KEYS.GOALS },
  { repositoryKey: REPOSITORY_KEYS.MAJOR_GOALS, legacyStorageKey: USER_DATA_KEYS.MAJOR_GOALS },
  { repositoryKey: REPOSITORY_KEYS.DAILY_REVIEWS, legacyStorageKey: REVIEW_KEYS.DAILY_REVIEWS },
  { repositoryKey: REPOSITORY_KEYS.WEEKLY_REVIEWS, legacyStorageKey: REVIEW_KEYS.WEEKLY_REVIEWS },
  { repositoryKey: REPOSITORY_KEYS.MONTHLY_REVIEWS, legacyStorageKey: REVIEW_KEYS.MONTHLY_REVIEWS }
] as const;

export interface DataContextSnapshot {
  logs: Log[];
  nodes: NoteNode[];
  nodeCategories: NodeCategory[];
  hasStoredLogs: boolean;
  hasStoredTodos: boolean;
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  collections: DataCollection[];
  collectionEntries: DataCollectionEntry[];
  usesFallbackSeedData: boolean;
}

export interface ReviewEntriesSnapshot {
  dailyReviews: DailyReview[];
  hasStoredDailyReviews: boolean;
  weeklyReviews: WeeklyReview[];
  monthlyReviews: MonthlyReview[];
  onThisDayEntries: OnThisDayEntry[];
}

export interface CategoryScopeSnapshot {
  categories: Category[];
  scopes: Scope[];
  goals: Goal[];
  majorGoals: MajorGoal[];
  goalsV2: GoalV2[];
}

export interface AchievementSnapshot {
  meta: AchievementMeta;
  rules: AchievementRule[];
  rewards: AchievementReward[];
  collections: AchievementCollection[];
  dailySnapshots: AchievementDailySnapshot[];
  attributes?: AchievementAttribute[];
  growthDailySnapshots?: AchievementGrowthDailySnapshot[];
  redemptionRecords: AchievementRedemptionRecord[];
  collectionRecords: AchievementCollectionRecord[];
  archivedBottles: AchievementArchivedBottle[];
  bottleActionRecords: AchievementBottleActionRecord[];
}

const migrateDefaultAchievementCollection = (collection: AchievementCollection): AchievementCollection => {
  const preset = getDefaultAchievementCollectionPresetFromReference({
    collectionId: collection.id,
    imagePath: collection.imagePath,
    name: collection.name
  });
  if (!preset) {
    return {
      ...collection,
      imagePath: repairAchievementCollectionImagePath({
        imagePath: collection.imagePath
      })
    };
  }

  return {
    ...collection,
    name: preset.name,
    cost: DEFAULT_ACHIEVEMENT_COLLECTION_COST,
    imagePath: preset.imagePath,
    description: preset.description
  };
};

const migrateDefaultAchievementCollectionRecord = (
  record: AchievementCollectionRecord
): AchievementCollectionRecord => {
  const preset = getDefaultAchievementCollectionPresetFromReference({
    collectionId: record.collectionId,
    imagePath: record.imagePath,
    name: record.collectionName
  });
  if (!preset) {
    return {
      ...record,
      imagePath: repairAchievementCollectionImagePath({
        imagePath: record.imagePath
      })
    };
  }

  return {
    ...record,
    collectionName: preset.name,
    imagePath: preset.imagePath
  };
};

const migrateDefaultAchievementArchivedBottle = (
  bottle: AchievementArchivedBottle
): AchievementArchivedBottle => {
  const preset = getDefaultAchievementCollectionPresetFromReference({
    collectionId: bottle.collectionId,
    imagePath: bottle.imagePath,
    name: bottle.collectionName
  });
  if (!preset) {
    return {
      ...bottle,
      imagePath: repairAchievementCollectionImagePath({
        imagePath: bottle.imagePath
      })
    };
  }

  return {
    ...bottle,
    collectionName: preset.name,
    imagePath: preset.imagePath
  };
};

const hasOwnProperty = (value: object, key: string): boolean => (
  Object.prototype.hasOwnProperty.call(value, key)
);

const deriveLegacyAchievementCarryoverStars = ({
  archivedBottles,
  redemptionRecords,
  collectionRecords
}: {
  archivedBottles: AchievementArchivedBottle[];
  redemptionRecords: AchievementRedemptionRecord[];
  collectionRecords: AchievementCollectionRecord[];
}): number => {
  const shatteredStars = archivedBottles.reduce((sum, bottle) => (
    bottle.status === 'shattered' ? sum + Math.max(0, bottle.sealedAmount || 0) : sum
  ), 0);
  const spentFromCarryover = [...redemptionRecords, ...collectionRecords].reduce((sum, record) => {
    const normalized = normalizeAchievementRedemptionRecordFunding(record);
    return sum + normalized.paidFromCarryover;
  }, 0);

  return Math.max(0, normalizeAchievementStarValue(shatteredStars - spentFromCarryover));
};

export class DataRepository {
  private initPromise: Promise<void> | null = null;

  constructor(
    private readonly repository: Pick<StorageRepository, 'getData' | 'setData' | 'getMeta' | 'setMeta'> & Partial<Pick<StorageRepository, 'setBatch' | 'compareAndSetBatch'>> = storageRepository,
    private readonly legacyStorage: LegacyStorageAdapter = storage
  ) {}

  async initialize(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.initializeInternal().catch((error) => {
      this.initPromise = null;
      throw error;
    });
    return this.initPromise;
  }

  private async initializeInternal(): Promise<void> {
    const alreadyMigrated = await this.repository.getMeta<boolean>(CORE_DATA_MIGRATION_META_KEY);
    const conflicts: StorageWrite[] = [];

    for (const definition of MIGRATION_DEFINITIONS) {
      const legacyValue = this.legacyStorage.getJSON(definition.legacyStorageKey);
      if (legacyValue === null) continue;
      const existingValue = await this.repository.getData(definition.repositoryKey);
      if (existingValue === null) {
        await this.repository.setData(definition.repositoryKey, legacyValue);
      } else if (JSON.stringify(existingValue) !== JSON.stringify(legacyValue)) {
        conflicts.push({ namespace: 'data', key: definition.repositoryKey, value: legacyValue });
      }
    }

    if (conflicts.length > 0) {
      const archived = await this.repository.getMeta<StorageWrite[]>(LOCAL_STORAGE_RECOVERY_META_KEY) ?? [];
      if (!Array.isArray(archived)) throw new Error('Invalid local storage recovery archive');
      const fingerprints = new Set(archived.map((write) => JSON.stringify(write)));
      await this.repository.setMeta(LOCAL_STORAGE_RECOVERY_META_KEY, [
        ...archived, ...conflicts.filter((write) => !fingerprints.has(JSON.stringify(write)))
      ]);
    }
    if (!alreadyMigrated) await this.repository.setMeta(CORE_DATA_MIGRATION_META_KEY, true);

    // A previous run may have committed the migration marker and stopped before
    // cleanup. Recheck originals even when migration is already marked complete.
    for (const definition of MIGRATION_DEFINITIONS) {
      this.legacyStorage.remove(definition.legacyStorageKey);
    }
  }

  async loadDataContextSnapshot(): Promise<DataContextSnapshot> {
    const startedAt = getTimingNow();
    await this.initialize();

    const [
      storedLogs,
      storedTodos,
      storedTodoCategories,
      storedCollections,
      storedCollectionEntries,
      storedNodes,
      storedNodeCategories
    ] = await Promise.all([
      this.repository.getData<Log[]>(REPOSITORY_KEYS.LOGS),
      this.repository.getData<TodoItem[]>(REPOSITORY_KEYS.TODOS),
      this.repository.getData<TodoCategory[]>(REPOSITORY_KEYS.TODO_CATEGORIES),
      this.repository.getData<DataCollection[]>(REPOSITORY_KEYS.DATA_COLLECTIONS),
      this.repository.getData<DataCollectionEntry[]>(REPOSITORY_KEYS.DATA_COLLECTION_ENTRIES),
      this.repository.getData<NoteNode[]>(REPOSITORY_KEYS.NODES),
      this.repository.getData<NodeCategory[]>(REPOSITORY_KEYS.NODE_CATEGORIES)
    ]);
    const logs = storedLogs ?? INITIAL_LOGS;
    const todos = storedTodos ?? this.buildDefaultTodos(logs);
    const todoCategories = storedTodoCategories ?? MOCK_TODO_CATEGORIES;
    const collections = storedCollections ?? [];
    const collectionEntries = storedCollectionEntries ?? [];

    console.info(
      `[DataRepository] loadDataContextSnapshot resolved in ${(getTimingNow() - startedAt).toFixed(1)}ms`
    );

    return {
      logs,
      nodes: storedNodes ?? [],
      nodeCategories: storedNodeCategories ?? [],
      hasStoredLogs: storedLogs !== null,
      hasStoredTodos: storedTodos !== null,
      todos,
      todoCategories,
      collections,
      collectionEntries,
      usesFallbackSeedData: storedLogs === null || storedTodos === null
    };
  }

  async loadReviewEntriesSnapshot(): Promise<ReviewEntriesSnapshot> {
    const startedAt = getTimingNow();
    await this.initialize();

    const [
      storedDailyReviews,
      weeklyReviews,
      monthlyReviews,
      onThisDayEntries
    ] = await Promise.all([
      this.repository.getData<DailyReview[]>(REPOSITORY_KEYS.DAILY_REVIEWS),
      this.repository.getData<WeeklyReview[]>(REPOSITORY_KEYS.WEEKLY_REVIEWS),
      this.repository.getData<MonthlyReview[]>(REPOSITORY_KEYS.MONTHLY_REVIEWS),
      this.repository.getData<OnThisDayEntry[]>(REPOSITORY_KEYS.ON_THIS_DAY_ENTRIES)
    ]);
    const dailyReviews = storedDailyReviews
      ? normalizeDailyReviews(storedDailyReviews)
      : normalizeDailyReviews(INITIAL_DAILY_REVIEWS);
    const normalizedWeeklyReviews = normalizeWeeklyReviews(weeklyReviews ?? []);
    const normalizedMonthlyReviews = normalizeMonthlyReviews(monthlyReviews ?? []);

    console.info(
      `[DataRepository] loadReviewEntriesSnapshot resolved in ${(getTimingNow() - startedAt).toFixed(1)}ms`
    );

    return {
      dailyReviews,
      hasStoredDailyReviews: storedDailyReviews !== null,
      weeklyReviews: normalizedWeeklyReviews,
      monthlyReviews: normalizedMonthlyReviews,
      onThisDayEntries: onThisDayEntries ?? []
    };
  }

  async loadCategoryScopeSnapshot(): Promise<CategoryScopeSnapshot> {
    const startedAt = getTimingNow();
    await this.initialize();

    const [
      categories,
      scopes,
      goals,
      majorGoals,
      goalsV2,
      logs,
      todos,
      todoCategories,
      storedDailyReviews
    ] = await Promise.all([
      this.repository.getData<Category[]>(REPOSITORY_KEYS.CATEGORIES),
      this.repository.getData<Scope[]>(REPOSITORY_KEYS.SCOPES),
      this.repository.getData<Goal[]>(REPOSITORY_KEYS.GOALS),
      this.repository.getData<MajorGoal[]>(REPOSITORY_KEYS.MAJOR_GOALS),
      this.repository.getData<GoalV2[]>(REPOSITORY_KEYS.GOALS_V2),
      this.repository.getData<Log[]>(REPOSITORY_KEYS.LOGS),
      this.repository.getData<TodoItem[]>(REPOSITORY_KEYS.TODOS),
      this.repository.getData<TodoCategory[]>(REPOSITORY_KEYS.TODO_CATEGORIES),
      this.repository.getData<DailyReview[]>(REPOSITORY_KEYS.DAILY_REVIEWS)
    ]);

    let resolvedGoalsV2 = goalsV2;
    if (resolvedGoalsV2 === null) {
      const migrationContext = {
        logs: logs ?? INITIAL_LOGS,
        todos: todos ?? INITIAL_TODOS,
        categories: categories ?? CATEGORIES,
        scopes: scopes ?? SCOPES,
        todoCategories: todoCategories ?? MOCK_TODO_CATEGORIES,
        dailyReviews: normalizeDailyReviews(storedDailyReviews ?? INITIAL_DAILY_REVIEWS)
      };
      // A source edit can arrive between the initial parallel read and the
      // conditional migration write. Re-read and retry so startup converges
      // on the latest legacy snapshot instead of failing hydration.
      for (let attempt = 0; attempt < 3 && resolvedGoalsV2 === null; attempt += 1) {
        const storedLegacyGoals = attempt === 0 ? goals : await this.repository.getData<Goal[]>(REPOSITORY_KEYS.GOALS);
        const storedLegacyMajorGoals = attempt === 0 ? majorGoals : await this.repository.getData<MajorGoal[]>(REPOSITORY_KEYS.MAJOR_GOALS);
        const legacyGoals = storedLegacyGoals ?? INITIAL_GOALS;
        const legacyMajorGoals = storedLegacyMajorGoals ?? [];
        const backup: GoalV2MigrationBackup = {
          schemaVersion: 1,
          createdAt: new Date().toISOString(),
          goals: legacyGoals,
          majorGoals: legacyMajorGoals
        };
        const isNewInstall = storedLegacyGoals === null && storedLegacyMajorGoals === null && categories === null && scopes === null;
        const migratedGoals = isNewInstall ? createGoalExamples() : migrateLegacyGoals({ goals: legacyGoals, majorGoals: legacyMajorGoals, context: migrationContext });
        const expected: StorageWrite[] = [
          { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: null },
          { namespace: 'data', key: REPOSITORY_KEYS.GOALS, value: storedLegacyGoals },
          { namespace: 'data', key: REPOSITORY_KEYS.MAJOR_GOALS, value: storedLegacyMajorGoals },
          { namespace: 'meta', key: GOAL_V2_MIGRATION_META_KEY, value: null }
        ];
        const writes: StorageWrite[] = [
          { namespace: 'data', key: REPOSITORY_KEYS.GOALS_V2, value: migratedGoals },
          { namespace: 'meta', key: GOAL_V2_MIGRATION_META_KEY, value: backup }
        ];
        if (!this.repository.compareAndSetBatch) {
          await this.repository.setMeta(GOAL_V2_MIGRATION_META_KEY, backup);
          await this.repository.setData(REPOSITORY_KEYS.GOALS_V2, migratedGoals);
          resolvedGoalsV2 = migratedGoals;
          break;
        }
        if (await this.repository.compareAndSetBatch(expected, writes)) {
          resolvedGoalsV2 = migratedGoals;
          break;
        }
        // Another reader may have completed the migration while this reader
        // was writing. Reuse its committed value when available.
        resolvedGoalsV2 = await this.repository.getData<GoalV2[]>(REPOSITORY_KEYS.GOALS_V2);
      }
      if (resolvedGoalsV2 === null) {
        throw new Error('目标数据在迁移期间持续变化，未写入 goals_v2；请稍后重试。');
      }
    }

    console.info(
      `[DataRepository] loadCategoryScopeSnapshot resolved in ${(getTimingNow() - startedAt).toFixed(1)}ms`
    );

    return {
      categories: categories ?? CATEGORIES,
      scopes: scopes ?? SCOPES,
      goals: goals ?? INITIAL_GOALS,
      majorGoals: majorGoals ?? [],
      goalsV2: resolvedGoalsV2.map(normalizeGoalV2)
    };
  }

  async loadAchievementSnapshot(): Promise<AchievementSnapshot> {
    const startedAt = getTimingNow();
    await this.initialize();

    const [
      storedMeta,
      rules,
      rewards,
      collections,
      dailySnapshots,
      attributes,
      growthDailySnapshots,
      redemptionRecords,
      collectionRecords,
      archivedBottles,
      bottleActionRecords
    ] = await Promise.all([
      this.repository.getData<AchievementMeta>(REPOSITORY_KEYS.ACHIEVEMENT_META),
      this.repository.getData<AchievementRule[]>(REPOSITORY_KEYS.ACHIEVEMENT_RULES),
      this.repository.getData<AchievementReward[]>(REPOSITORY_KEYS.ACHIEVEMENT_REWARDS),
      this.repository.getData<AchievementCollection[]>(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTIONS),
      this.repository.getData<AchievementDailySnapshot[]>(REPOSITORY_KEYS.ACHIEVEMENT_DAILY_SNAPSHOTS),
      this.repository.getData<AchievementAttribute[]>(REPOSITORY_KEYS.ACHIEVEMENT_ATTRIBUTES),
      this.repository.getData<AchievementGrowthDailySnapshot[]>(
        REPOSITORY_KEYS.ACHIEVEMENT_GROWTH_DAILY_SNAPSHOTS
      ),
      this.repository.getData<AchievementRedemptionRecord[]>(REPOSITORY_KEYS.ACHIEVEMENT_REDEMPTION_RECORDS),
      this.repository.getData<AchievementCollectionRecord[]>(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTION_RECORDS),
      this.repository.getData<AchievementArchivedBottle[]>(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES),
      this.repository.getData<AchievementBottleActionRecord[]>(REPOSITORY_KEYS.ACHIEVEMENT_BOTTLE_ACTION_RECORDS)
    ]);
    const meta = storedMeta ?? {
      achievementStartDate: null,
      activeBottleCarryoverStars: 0
    };
    const safeRules = rules ?? [];
    const safeRewards = rewards ?? [];
    const safeCollections = collections ?? DEFAULT_ACHIEVEMENT_COLLECTIONS;
    const migratedCollections = safeCollections.map(migrateDefaultAchievementCollection);
    const safeDailySnapshots = dailySnapshots ?? [];
    const safeRedemptionRecords = redemptionRecords ?? [];
    const safeCollectionRecords = (collectionRecords ?? []).map(migrateDefaultAchievementCollectionRecord);
    const safeArchivedBottles = (archivedBottles ?? []).map(migrateDefaultAchievementArchivedBottle);
    const safeBottleActionRecords = bottleActionRecords ?? [];
    const hasStoredCarryoverStars = storedMeta ? hasOwnProperty(storedMeta, 'activeBottleCarryoverStars') : false;
    const activeBottleCarryoverStars = hasStoredCarryoverStars
      ? meta.activeBottleCarryoverStars ?? 0
      : deriveLegacyAchievementCarryoverStars({
        archivedBottles: safeArchivedBottles,
        redemptionRecords: safeRedemptionRecords,
        collectionRecords: safeCollectionRecords
      });

    console.info(
      `[DataRepository] loadAchievementSnapshot resolved in ${(getTimingNow() - startedAt).toFixed(1)}ms`
    );

    const normalizedMeta: AchievementMeta = {
      achievementStartDate: meta.achievementStartDate ?? null,
      activeBottleCarryoverStars,
      ...(meta.growthStartDate !== undefined
        ? { growthStartDate: meta.growthStartDate ?? null }
        : {})
    };

    return {
      meta: normalizedMeta,
      rules: safeRules,
      rewards: safeRewards,
      collections: migratedCollections,
      dailySnapshots: safeDailySnapshots,
      attributes: attributes === null ? undefined : (attributes ?? []),
      growthDailySnapshots: growthDailySnapshots ?? [],
      redemptionRecords: safeRedemptionRecords,
      collectionRecords: safeCollectionRecords,
      archivedBottles: safeArchivedBottles,
      bottleActionRecords: safeBottleActionRecords
    };
  }

  async getLogs(): Promise<Log[]> {
    const snapshot = await this.loadDataContextSnapshot();
    return snapshot.logs;
  }

  async saveLogs(logs: Log[], nodes?: NoteNode[], nodeCategories?: NodeCategory[]): Promise<void> {
    await this.initialize();
    if (this.repository.setBatch) {
      await new FeishuAutoSyncStore({ getMeta: this.repository.getMeta.bind(this.repository), setBatch: this.repository.setBatch.bind(this.repository) }).saveLogs(logs, undefined,
        [
          ...(nodes ? [{ namespace: 'data' as const, key: REPOSITORY_KEYS.NODES, value: nodes }] : []),
          ...(nodeCategories ? [{ namespace: 'data' as const, key: REPOSITORY_KEYS.NODE_CATEGORIES, value: nodeCategories }] : [])
        ]);
    } else {
      await this.repository.setData(REPOSITORY_KEYS.LOGS, logs);
      if (nodes) await this.repository.setData(REPOSITORY_KEYS.NODES, nodes);
      if (nodeCategories) await this.repository.setData(REPOSITORY_KEYS.NODE_CATEGORIES, nodeCategories);
    }
    publishFeishuEvent(FEISHU_DATA_SAVED_EVENT);
  }

  async saveTodos(todos: TodoItem[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.TODOS, todos);
    publishFeishuEvent(FEISHU_DATA_SAVED_EVENT);
  }

  async saveNodes(nodes: NoteNode[], nodeCategories?: NodeCategory[]): Promise<void> {
    await this.initialize();
    if (nodeCategories && this.repository.setBatch) {
      await this.repository.setBatch([
        { namespace: 'data', key: REPOSITORY_KEYS.NODES, value: nodes },
        { namespace: 'data', key: REPOSITORY_KEYS.NODE_CATEGORIES, value: nodeCategories }
      ]);
    } else {
      await this.repository.setData(REPOSITORY_KEYS.NODES, nodes);
      if (nodeCategories) await this.repository.setData(REPOSITORY_KEYS.NODE_CATEGORIES, nodeCategories);
    }
  }

  async saveTodoCategories(todoCategories: TodoCategory[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.TODO_CATEGORIES, todoCategories);
  }

  async saveDataCollections(collections: DataCollection[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.DATA_COLLECTIONS, collections);
  }

  async saveDataCollectionEntries(collectionEntries: DataCollectionEntry[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.DATA_COLLECTION_ENTRIES, collectionEntries);
  }

  async getCategories(): Promise<Category[]> {
    const snapshot = await this.loadCategoryScopeSnapshot();
    return snapshot.categories;
  }

  async saveCategories(categories: Category[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.CATEGORIES, categories);
    publishFeishuEvent(FEISHU_DATA_SAVED_EVENT);
  }

  async getScopes(): Promise<Scope[]> {
    const snapshot = await this.loadCategoryScopeSnapshot();
    return snapshot.scopes;
  }

  async saveScopes(scopes: Scope[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.SCOPES, scopes);
    publishFeishuEvent(FEISHU_DATA_SAVED_EVENT);
  }

  async saveGoals(goals: Goal[]): Promise<void> {
    await this.initialize();
    if (await this.repository.getData(REPOSITORY_KEYS.GOALS_V2) !== null) {
      throw new Error('旧目标已迁移，仅作回滚保留，请使用目标容器。');
    }
    await this.repository.setData(REPOSITORY_KEYS.GOALS, goals);
  }

  async saveGoalsV2(goals: GoalV2[]): Promise<void> {
    await this.initialize();
    const normalized = goals.map(normalizeGoalV2);
    const invalid = normalized.find((goal) => validateGoalV2(goal, true));
    if (invalid) throw new Error(`无法保存无效目标：${invalid.title || invalid.id}`);
    await this.repository.setData(REPOSITORY_KEYS.GOALS_V2, normalized);
  }

  async saveMajorGoals(majorGoals: MajorGoal[]): Promise<void> {
    await this.initialize();
    if (await this.repository.getData(REPOSITORY_KEYS.GOALS_V2) !== null) {
      throw new Error('旧目标系列已迁移，仅作回滚保留，请使用目标容器。');
    }
    await this.repository.setData(REPOSITORY_KEYS.MAJOR_GOALS, majorGoals);
  }

  async saveDailyReviews(dailyReviews: DailyReview[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.DAILY_REVIEWS, dailyReviews);
  }

  async saveWeeklyReviews(weeklyReviews: WeeklyReview[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.WEEKLY_REVIEWS, weeklyReviews);
  }

  async saveMonthlyReviews(monthlyReviews: MonthlyReview[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.MONTHLY_REVIEWS, monthlyReviews);
  }

  async saveOnThisDayEntries(onThisDayEntries: OnThisDayEntry[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ON_THIS_DAY_ENTRIES, onThisDayEntries);
  }

  async saveAchievementMeta(meta: AchievementMeta): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_META, meta);
  }

  async saveAchievementRules(rules: AchievementRule[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_RULES, rules);
  }

  async saveAchievementRewards(rewards: AchievementReward[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_REWARDS, rewards);
  }

  async saveAchievementCollections(collections: AchievementCollection[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTIONS, collections);
  }

  async saveAchievementDailySnapshots(dailySnapshots: AchievementDailySnapshot[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_DAILY_SNAPSHOTS, dailySnapshots);
  }

  async saveAchievementAttributes(attributes: AchievementAttribute[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_ATTRIBUTES, attributes);
  }

  async saveAchievementGrowthDailySnapshots(
    growthDailySnapshots: AchievementGrowthDailySnapshot[]
  ): Promise<void> {
    await this.initialize();
    await this.repository.setData(
      REPOSITORY_KEYS.ACHIEVEMENT_GROWTH_DAILY_SNAPSHOTS,
      growthDailySnapshots
    );
  }

  async saveAchievementRedemptionRecords(redemptionRecords: AchievementRedemptionRecord[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_REDEMPTION_RECORDS, redemptionRecords);
  }

  async saveAchievementCollectionRecords(collectionRecords: AchievementCollectionRecord[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_COLLECTION_RECORDS, collectionRecords);
  }

  async saveAchievementArchivedBottles(archivedBottles: AchievementArchivedBottle[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_ARCHIVED_BOTTLES, archivedBottles);
  }

  async saveAchievementBottleActionRecords(bottleActionRecords: AchievementBottleActionRecord[]): Promise<void> {
    await this.initialize();
    await this.repository.setData(REPOSITORY_KEYS.ACHIEVEMENT_BOTTLE_ACTION_RECORDS, bottleActionRecords);
  }

  private buildDefaultTodos(logs: Log[]): TodoItem[] {
    return INITIAL_TODOS.map((todo) => {
      if (!todo.isProgress) {
        return todo;
      }

      const completedUnits = logs
        .filter((log) => log.linkedTodoId === todo.id)
        .reduce((sum, log) => sum + (log.progressIncrement || 0), 0);

      return {
        ...todo,
        completedUnits
      };
    });
  }
}

export const dataRepository = new DataRepository();

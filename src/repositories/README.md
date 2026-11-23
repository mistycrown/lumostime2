# Data repositories

Update 2026-11-23: Concurrent category/scope hydration reads the committed `goals_v2` collection when another reader wins the migration transaction. Empty committed collections are valid; source conflicts without a committed v2 collection still reject, preserving legacy data and the atomic backup.

Update 2026-11-23: `dataRepository.ts` creates a `goals_v2` collection on first category/scope hydration, writes a rollback snapshot of legacy goals, and uses a conditional batch when the storage backend supports it.

Update 2026-11-09: `compareAndSetBatch(expected, writes)` compares data/meta values and commits writes in a single IndexedDB readwrite transaction, returning false on stale expectations. Storage operations retain serialization and backend recovery. Unsupported environments use the existing localStorage journal; its synchronous comparison is not a cross-window database transaction. The settings-assistant renderer verifies real IndexedDB success, stale rejection and rollback after a structured-clone failure.

Update 2026-11-08: Runtime IndexedDB failures reject the operation and retry IndexedDB on the next call; they no longer redirect core datasets into localStorage for the rest of the session. Unsupported environments retain the localStorage backend. Serialized operations recover legacy `lumostime_repo:*` copies and interrupted journals directly into IndexedDB before cleanup, without needing spare localStorage quota. Matching/missing primary values migrate normally; conflicting unversioned copies are retained as `StorageWrite[]` in metadata under `LOCAL_STORAGE_RECOVERY_META_KEY`, preserving current primary data and keeping interrupted transactions together. Cleanup only follows a successful transaction and rechecks copies changed by another window. `DataRepository` retries failed initialization and rechecks legacy originals even after its migration flag was committed; conflicting originals are archived before removal.

Update 2026-10-07: Core snapshots include optional `nodeCategories` with an empty legacy default. Log saves and node metadata saves can include categories in their batch transaction, preserving empty categories and assignments across reloads.

Update 2026-10-06: `dataRepository.ts` hydrates optional `nodes` with an empty default for existing installations. `saveLogs(logs, nodes)` persists linked metadata atomically with logs and the Feishu outbox; metadata-only edits use `saveNodes`.

- `storageRepository.ts` provides IndexedDB data/meta persistence and a localStorage fallback. `setBatch` uses one transaction across stores; fallback batches recover through a write-ahead journal.
- `dataRepository.ts` migrates and saves product datasets. Log writes atomically include Feishu automatic-sync metadata; completed logs, todos, categories and scopes writes wake the foreground scheduler.
- Repository tests cover migration, fallback recovery and atomic-write failure behavior.
- Core snapshots distinguish missing logs from persisted hydration so first installs can initialize without rewriting existing datasets.

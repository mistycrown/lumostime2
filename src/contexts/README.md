# Application contexts

Update 2026-11-23: `CategoryScopeContext` hydrates and persists `goalsV2` alongside the legacy goal collections.

Update 2026-11-20: `PrivacyProvider` supplies a separate presentation context for equal-length todo, daily-check, group and note examples. Example numbering stays stable while toggling privacy. Source objects and editable drafts remain unchanged; masked text inputs are read-only until privacy mode is disabled.

Update 2026-11-09: `CategoryScopeContext.handleUpdateCategories` also refreshes a running session when only its activity UI icon changes. Confirmed setup writes reuse these existing category/timer and todo state paths after durable core persistence.

Update 2026-11-04: `AIChatWindowContext.openAIChat({ focusInput: true })` issues an independent focus request on every shortcut open, including when the shared chat is already visible. Normal AI-home and notification navigation retain their existing behavior; closing cancels the request.

Update 2026-11-03: `NodeContext` reuses weakly cached link parsing for unchanged log/review objects and lazily constructs the relationship index on first use. `AchievementContext` keeps its backup callback stable until achievement data changes, avoiding unrelated full sync checks.

Update 2026-11-01: `SettingsContext` persists and restores the default-enabled simultaneous timing preference. `SessionContext` applies exclusive starts across app/NFC/todo/desktop entries through the registered log saver, preserves pending photos at the switch timestamp, and shares stable completion log IDs with native widget replay.

Update 2026-11-01: `SessionContext` persists timer updates synchronously, waits for in-flight photo saves before stopping, carries attachments into split logs, and publishes their image references only on completion.

Update 2026-10-25: `ToastContext` queues errors with report references in persistent feedback dialogs, suppressing duplicate open receipts for the same event ID.

Update 2026-10-18: `DataContext.setTodos` normalizes completion/abandonment exclusivity on hydration and updates before snapshots are persisted or passed to reminder reconciliation. Missing `abandonedAt` preserves compatibility with existing data.

Update 2026-10-17: `DataContext` serializes todo saves and only submits local-reminder snapshots after persistence succeeds. Sync reads wait for local writes and reject stale state so rapid edits/cancellations cannot be overwritten by self-broadcasts. Scheduling failures are reported separately from storage errors.

Update 2026-10-16: `DataContext` validates sparse occurrence completion maps during initial hydration and desktop snapshot refresh, retaining valid dates even after recurrence rule edits.

Update 2026-10-11: `NodeContext.associateAll` batches potential associations across logs and daily/weekly/monthly review answers, rechecking the latest text, preserving alias labels and leaving unrelated/already-linked records unchanged.

Update 2026-10-11: `NodeContext.addNode` creates a validated node directly in a selected category (or 未分类), retaining metadata without requiring a linked record. The existing DataContext persistence, export and sync paths store these nodes.

Update 2026-10-11: `NodeContext` supports category renaming/removal and node deletion. Removing a category retains its nodes under 未分类; deleting a node unlinks its logs and all daily/weekly/monthly review answers, preserving display text and clearing deleted navigation entries.

Update 2026-10-09: `NavigationContext.tsx` adds the `personal_dictionary` settings submenu; the existing main-list and hardware-back behavior applies.

Update 2026-10-07: NodeContext optionally consumes ReviewContext, indexes daily answers beside logs, discovers bracketed nodes from answers, and retargets answer links during rename/merge without breaking lightweight NodeProvider hosts.

Update 2026-10-07: DataContext stores logs/node metadata in one React state and exposes `updateNodeRecords` for coupled transforms. NodeContext rename/merge use the latest queued snapshot, update every linked log and metadata together, and retain the existing atomic repository/outbox persistence. Merge redirects source navigation IDs to the primary without adjacent duplicate history entries.

Update 2026-10-07: NodeContext exposes `moveNode` and `reorderCategory`. Node/category array order is the persisted manual order, carried by existing atomic writes, exports and sync without separate sorting metadata.

Update 2026-10-07: DataContext persists node categories atomically with node/log snapshots. NodeContext exposes category creation and assignment, including assigning a newly created detail-page category within the same event. Nodes without valid assignments are displayed as 未分类.

Update 2026-10-06: DataContext discovers nodes from saved notes and serializes log/node persistence without rewriting existing hydrated logs. NodeContext derives backlinks/co-occurrence and manages metadata and detail history. Renames persist notes, metadata and the Feishu outbox in one transaction.

Contexts hydrate product state from repositories before enabling persistence. `DataContext.tsx` owns logs and todos; `CategoryScopeContext.tsx` owns categories and associated definitions.

2026-10-03: Persisted log hydration is not written back as a user edit. Missing logs are initialized once on a fresh install. Subsequent changes use the repository's atomic log/outbox persistence path, avoiding automatic-calendar deletion intentions from a stale window's bootstrap snapshot.

2026-10-04: `SettingsContext` initializes and rehydrates sticker state through the shared resource reader, including missing sets from every imported theme package. Cloud restore writes sticker metadata before triggering appearance rehydration, so incoming sets survive the refresh.

- Update 2026-11-12: SettingsContext migrates an existing Chronicle multi-day preference into the Todo schedule selection and exposes todo:multi-day secondary navigation.

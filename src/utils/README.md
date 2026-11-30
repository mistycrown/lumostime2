# Utils Architecture

Update 2026-11-30: Timeline plan visibility follows task abandonment and parent state, and ignores stale links to deleted tasks. Unlinking deleted tasks drops their plan blocks and preserves actual records.

Update 2026-11-27: Legacy goal migration clamps impossible eight-digit calendar days, orders reversed ranges, and preserves ID-based activity/todo filters so missing catalog entries cannot broaden progress.

Update 2026-11-25: `todoScheduleUtils.isTodoScheduleEntryCompleted` resolves completion against each schedule entry's own occurrence date, so completing one recurring occurrence no longer marks other days complete in week, bento, month and desktop calendar views.

Update 2026-11-24: Goal validation rejects the retired numeric milestone form. `evaluateGoal` calculates manual progress only from boolean completion or weighted stages. Record attribute sums remain supported.

Update 2026-11-23: `goalValidation.ts` validates v2 goal boundaries, positive weights, calendar dates, item variants and non-overlapping new limit checkpoints.

Update 2026-11-23: `goalAlertStorage.ts` validates and persists dismissed v2 goal alerts by goal, alert type and trigger key.

Update 2026-11-24: The optional goal merge tool has been removed; automatic legacy migration retains each progress item's explicit statistics window.

Update 2026-11-23: `goalEvaluation.ts` uses optional daily-check repeat rules for habit expected counts, keep rates and calendars; absent cadence remains daily.

Update 2026-11-23: `goalEvaluation.ts` is the v2 pure goal engine for weighted log, todo, daily-check and milestone items; `goalMigration.ts` maps legacy series and phases into deterministic v2 containers without double-counting checkpoints.

Update 2026-11-23: `journalExport.ts` carries v2 goals into journal models and evaluates each container through `evaluateGoal` for annual export output.

Update 2026-11-23: `goalSyncMerge.ts` resolves cloud goal versions by container ID and `updatedAt`, retaining newer local tombstones.

Update 2026-11-23: `goalEvaluation.ts` exposes white-box records, limit-stage water levels, todo investment/abandonment details and habit day calendars for the v2 detail view.

Update 2026-11-20: `privacyPlaceholder` generates numbered example text with the original Unicode character count and whitespace positions, including short names and multiline notes. It never changes business data or persistent storage.

Update 2026-11-18: `aiTodoExecutionTagUtils` validates assistant tag arrays before task writes, accepts explicit clearing, and uses the existing deduplication and single-energy selection rules. Malformed replacements fail instead of silently clearing task labels.

Update 2026-11-18: `timelineShare.ts` shares daily record selection between text/image timeline exports and resolves category/activity labels, linked todo progress and ratio labels, scopes, notes, duration and average focus for all four templates.

Update 2026-11-12: `timelineMultiDayUtils` provides desktop presets from 5 through 10 and normalizes legacy preferences into that range without changing the shared date-range and paging helpers.

Update 2026-11-12: `timelineMultiDayLayout.ts` now resolves an agenda/time split and applicable review rows (daily, Sunday weekly, month-end monthly). `timelineMultiDayUtils.ts` supplies a complete Monday-first month grid for the explicitly requested calendar navigation panel, including leap days and year boundaries.

Update 2026-11-12: `timelineMultiDayLayout.ts` gives time blocks about 68% of the default band workspace. Its preference normalizer migrates the original 30%/18% upper-band defaults to 20%/12%, while preserving user-adjusted proportions.

Update 2026-11-12: `timelineMultiDayLayout.ts` bounds the three panel heights, resizes adjacent bands, removes the daily-check band's space when collapsed and calculates local daily/weekly/monthly review periods. Regression tests cover short viewports, extreme drags, collapsed resizing and calendar boundaries.

Update 2026-11-09: `loadSceneGroupStateFromStorage(storage?)` accepts an isolated read-only source while retaining non-mutating legacy/default normalization. Scene setup confirmation reuses the authoritative save helper and its optional legacy mirror; model context readers never trigger migration writes.

Update 2026-11-08: `desktopTodayUtils` derives the desktop daily ledger from actual records, excludes planned blocks, clips recorded duration proportionally across local midnight, and orders recent entries without mutating source logs. Covered by `desktopTodayUtils.test.ts`.

Update 2026-11-08: `sceneGroupStorage` reads never persist defaults, normalized data or legacy migrations, so quota/parse errors cannot replace full scene groups. Explicit saves commit complete groups first; the optional `sceneTimeSlots` mirror may fail independently. `principleGroupUtils` expires earlier daily random-choice cache keys and treats cache-write failures as nonfatal. Capacity diagnostics distinguish scenes, repository fallback copies and disposable caches, including largest-entry sizes within fixed categories without keys or values.

Update 2026-11-06: `groupTodosByExecutionCategories` hides the reserved `custom` fallback when it has neither library labels nor task groups, while retaining user-created categories and custom task associations.

Update 2026-11-04: `aiStorageDebugBudget` caps optional chat/background diagnostic copies at 256 KiB per store while preserving all user text, reply content and rollback snapshots. `localStorageCapacity` reports only estimated UTF-16 totals/counts by fixed category, so quota diagnostics identify storage pressure without exposing keys or values.

Update 2026-11-04: `aiComposerFocus.scheduleAIComposerFocus` waits for the actual textarea and active document after explicit AI navigation, preserves the draft/cursor end, cancels on chat close and bounds retries. It does not change regular AI-home entry behavior.

Update 2026-11-04: `todoParentLinkUtils.buildTodoParentUnlink` clears parent/order metadata while preserving task data and freezing the live parent's category/activity/scope inheritance. Orphaned subtasks retain their saved metadata.

Update 2026-11-03: `timelinePlanTimeUtils` strictly parses local numeric dates/times, validates same-day ranges, shifts complete plan ranges without truncating duration, and preserves the latest plan metadata while enforcing recurring-auto-plan locks on save.

Update 2026-11-03: `syncContentTracking` supplies raw-storage change detection and bounded content-check coalescing. `nodeUtils.createCachedNodeNameReader` weakly caches parsed links by source identity and text, shared by discovery and index construction without retaining deleted source objects.

Update 2026-11-01: `sessionPersistence` validates/restores timer image filenames and exposes originals/thumbnails for local cleanup protection. `sessionImageOperations` shares pending photo state across remounts and waits for saves before session completion.

Update 2026-10-30: `syncProgress.ts` shares stage messages and optional settled/total image counts. `syncUtils` reports data transfer, cloud verification, image inventory and manifest stages; callbacks are connected by the coordinator and do not expose backup paths in status feedback.

Update 2026-10-30: `compatibleS3Transport.ts` shares the typed desktop S3 request contract, validates bounded single-line client identifiers, and recognizes exact Data Capsule endpoint hosts for the optional settings placeholder.

Update 2026-10-29: `groupTodosByExecutionCategories` builds library-category sections containing individual label groups, preserving current category names/moves and distinct task counts across multiple labels.

Update 2026-10-29: `todoExecutionLibrary` discovers legacy task labels, resolves current names/categories, preserves label IDs when moving categories and safely removes task associations. `todoExecutionGrouping` follows library category ordering while retaining untagged tasks.

Update 2026-10-24: `journalMarkdown.ts` parses narrative CommonMark/GFM through the same remark stack as the reading view. It keeps heading/list/quote structure and inline styles, resolves reference links, and wraps styled Chinese/emoji graphemes without dropping content.

Update 2026-10-23: Journal projection includes direct Collection memberships and review templates, preserves user-saved colors and inherits activity colors for uncolored legacy keywords. Template-only colors remain Radix. No synthetic color palette is generated during export.

Update 2026-10-24: `journalStatistics.ts` aggregates actual time into nested category/activity and todo-category/task groups plus scopes, preserving source IDs and deduplicating multi-scope attribution. Keyword statistics are excluded. `todoScheduleLabels.ts` shares the application's month-detail badge definitions with PDF agendas. `journalLogContent.ts` resolves all stored attributes, scores, progress and workflow answers and parses inline note-node aliases. `journalTitles.ts` handles year, month and date-prefixed English headings. Template rules remain half-pixel; compact weekly block labels use 7.5pt.

Update 2026-10-23: Journal sections distinguish `timeline` (weekly time-block calendar) and `logs` (full text). `journalTimelineLayout.ts` maps clipped records to local clock minutes and stable overlap-cluster lanes, preserving adjacent intervals at full width and midnight at 24:00.

Update 2026-10-23: Journal export accepts strict eight-digit input and complete current/previous calendar periods (Monday–Sunday, first–last day of month, January–December). Invalid edits never fall back to a stale range. `getJournalDayPlans` merges linked time plans with task occurrences for calendar cells and agenda details.

Update 2026-10-23: `journalExport.ts` projects an inclusive local-date range into journal days and calendar groups. It clips overnight logs proportionally, excludes planned blocks from actual totals, reuses todo occurrence rules, refreshes stored automatic checks (including previous-night checks), preserves missing check snapshots and selects intersecting week/month reviews with their original period dates. It snapshots application calendar colors and computes parent/child goal progress as of the export end date. Date validation and all-data shortcuts share these helpers.

Update 2026-10-22: `cloudJsonCache.ts` retains one main-backup JSON/ETag pair per provider instance and reuses it only after server confirmation. `syncUtils.readCloudSnapshot` opts into conditional GET; verification stays unconditional. Native WebDAV upload inventory falls back to its manifest instead of an unsupported empty listing. Details are in `cloud-sync.md`.

Update 2026-10-18: Closed category-list tasks interleave completed and abandoned records by descending completion/abandonment timestamp, with stable ties and undated legacy records last. Active tasks retain incoming order. Abandonment date formatting returns date-only text for an accompanying UI icon; child display uses the same ordering.

Update 2026-10-18: `todoStatusUtils` derives active/completed/abandoned states from compatible completion fields plus optional `abandonedAt`. State transitions and normalization keep abandonment and completion dates mutually exclusive. Abandonment stops active schedule matches, recurring auto plans, reminder snapshots and new association suggestions; duplication clears abandonment. Historical logs and occurrence completions remain intact, and abandoned subtasks do not count as completed progress. Native completion replay ignores actions older than abandonment.

Update 2026-10-18: `filterUtils` accepts case-insensitive explicit `AND` as well as whitespace conjunctions. Automatic daily checks reuse this parser and matcher; regression tests compare their duration/count metrics against custom-filter results across AND/OR groups and exclusions.

Update 2026-10-18: Reminder normalization retains `calendarSync` only for literal `true`; defaults and malformed imported flags remain disabled. Calendar opt-in follows each date source through the existing persisted snapshot and cancellation projection.

Update 2026-10-17: `todoReminderUtils` validates arranged/deadline settings, calculates local calendar-day offsets without DST drift and projects incomplete dated todos into native snapshots. Clearing dates/recurrence mode removes obsolete settings; `todoDuplicateUtils` never copies reminders.

Update 2026-10-16: `todoOccurrenceUtils.ts` owns sparse dated completion normalization, display projections, idempotent completion/undo and chronological native action replay. Schedule badges retain historical occurrence dates; recurring Plan replenishment skips completed dates; duplication clears completion history. Display projections must never be saved as whole-task completion.

Update 2026-11-25: `referenceDeleteTargets.ts` groups todo migration targets under their todo category in category order, appends missing-category targets under `未分类`, and keeps the category on filtered search groups.
Update 2026-10-16: `referenceDeleteTargets.ts` builds eligible todo migration targets in hierarchy order, retains unavailable parents as nonselectable context, and filters target groups by child or parent names. Reference migration and hierarchy regressions are included in `vitest.todo.config.ts`.

Update 2026-10-14: `widgetScopeUtils.ts` builds native timer scope rules from the auto-link preference and active scopes, then merges matching rules with explicit widget selections without duplicates.

Update 2026-10-11: `nodeUtils.createNode` creates empty metadata for manually added nodes, trims names, enforces link syntax and global name uniqueness, and validates the destination category. It uses the same node fields as automatic discovery.

Update 2026-10-11: `syncUtils.ts` propagates WebDAV HTTP 429/503 when reading cloud image manifests or inventories, stopping uploads before more image requests are sent to unavailable storage.

Update 2026-10-11: `checkStatsUtils.ts` aggregates daily-check reviews in one pass using constant-time date membership and preserves template metadata/count semantics. Its per-view cache retains six recent ranges and invalidates on review/template identity changes.

Update 2026-10-10: `getEffectiveDictionaryWords` combines manual entries with node names/aliases, deduplicating case-insensitively while preserving manual spelling and keeping source arrays unchanged.

Update 2026-10-09: `personalDictionary.ts` normalizes words while preserving spelling. `noteAutocomplete.ts` caches personal candidates separately from history and prioritizes them without a usage threshold. `textSegmentation.ts` protects global personal words alongside card phrases, preferring the longest literal match and applying card stop words afterward.

Update 2026-10-09: `noteAutocomplete.ts` caches historical note terms and adjacent phrases, counts each word once per actual record, excludes planned records and infrequent terms, and returns one caret-safe suffix ranked by prefix length, activity, frequency and recency.

Update 2026-10-09: `textSegmentation.ts` protects each word cloud's literal merge phrases with longest-match priority, filters its custom stop words, and ranks actual occurrences. `activityStatisticCardUtils.ts` sanitizes and preserves these lists across persistence.

Update 2026-10-07: `exportSerialization.ts` keeps custom activity attribute values readable in exports while preserving their original ID-based JSON representation.

Update 2026-10-07: Node indexing and mutations cover daily, weekly and monthly review answers; detail timeline grouping remains scoped to Log records while typed review entries are filtered independently by overlapping month periods.

Update 2026-10-07: Node indexing includes deduplicated daily-review answers; answer links support canonical rename/merge transforms. Node description formatting keeps existing prose and emits structured basic-info and dated interaction sections.

Update 2026-10-07: `mergeNodes` preserves the chosen primary's ID/category/order, unions aliases including the source name, and appends distinct biographies. It redirects source references throughout logs while preserving original display labels and bracket width. Renaming thereafter retargets every historical/alias reference; unchanged logs retain identity.

Update 2026-10-07: Node parsing accepts full-width `［［名称］］` and mixed-width delimiters while retaining canonical indexing and original offsets. Suggestions protect either delimiter form; renames preserve delimiters. `insertNodeBrackets` wraps a selection or completes an unmatched opener at the caret, including manually typed single brackets.

Update 2026-10-07: `moveNodeToCategory` reclassifies nodes with exact before/after insertion while retaining aliases, biographies and identities. `reorderNodeItems` preserves object identity and ignores invalid/self targets; both use persisted array order.

Update 2026-10-07: Node links support `[[alias丨canonical name]]`. Parsing/indexing use the canonical name; conversion and rename preserve the alias label. Old metadata that treated an alias token as a whole name is normalized without discarding biographies. Category helpers validate creation and route missing/stale assignments to 未分类; backup validation accepts optional categories and legacy alias-token metadata.

Update 2026-10-06: `nodeUtils.ts` parses wiki links, discovers metadata, indexes backlinks/co-occurrence, matches ordinary-text names/aliases and updates explicit links on rename. `dataValidation.ts` accepts older backups without nodes and rejects invalid/duplicate metadata.

> Update 2026-10-06: `aiLogAttributeUtils.ts` normalizes unknown AI attribute payloads and validates ownership, types, active options, and one-level display conditions. `aiBackfillUtils.ts` clones attribute arrays, includes their content in deduplication, and stores whole-event numeric measurements only on the first segment of a cross-midnight split to conserve numeric totals.

> Update 2026-10-06: `hourlyDurationUtils.ts` splits effective record duration across actual local hours with period clipping and pause scaling, shared by weekday/hour heatmaps and rhythm charts. `activityStatisticCardUtils.ts` adds record-duration sources and chart-specific all-time capability rules.

> Update 2026-10-05: `imageAssetStorage.ts` removes runtime image URLs from file-backed settings and appearance snapshots while preserving legacy assets that have no file reference.

> Update 2026-10-04: `todoParentLinkUtils.ts` validates one-level main-task associations, filters searchable candidates and upgrades quick reminders to project subtasks while preserving task data.

> Update 2026-10-03: `feishuLogDescription.ts` formats calendar notes into note/attribute/rating/link/source sections, resolves saved options and linked entity names, preserves deleted references by ID, and rejects descriptions over 12000 characters without truncation. `feishuLogImport.ts` includes this metadata for new calendar events while excluding images/comments.

> Update 2026-10-02: `feishuImportRange.ts` accepts eight-digit dates, resolves Monday-based week/full-month presets and validates inclusive local dates as half-open timestamp bounds. `feishuLogImport.ts` filters actual records and prepares minimal category descriptors and event data for explicit import.

> Update 2026-10-02: `lazyViews.ts` adds the Feishu calendar test settings subpage without preloading or triggering any calendar requests.

> Update 2026-09-20: `detailTimelineKeywordUtils.ts` accepts a caller-provided generator when keyword-source attribute options need a shared color sequence.

Contains pure utility functions for data processing and business logic calculations.

> Update 2026-09-05: `todoProgressUtils.ts` now resolves the progress baseline shown while editing an existing record by excluding that record's previously saved manual increment.

> Update 2026-09-05: `filterUtils.ts` now matches free-text note conditions against saved Activity attribute values as well as notes, without matching attribute names.

> Update 2026-09-09: `activityAttributeUtils.ts` now auto-selects every matching option for multi-choice attributes when parsing record notes, while single-choice attributes continue to select the longest matching label.

> Update 2026-09-09: `todoMonthFilterUtils.ts` normalizes Todo month-view filter modes and display presets, keeping hidden and visible filtering mutually exclusive across persisted local settings.

> Update 2026-08-26: `logSplitUtils.ts` builds two replacement records from a selected split time while preserving source fields and proportional manual todo progress.

> Update 2026-08-27: `logSplitUtils.ts` also resolves adjacent actual records and merges into a target while retaining target fields, including any gap and transferring collection memberships.

## Files
- Update 2026-08-24: `activityAttributeUtils.ts` centralizes stable ordering, lookup, and Activity-switch cleanup for ID-based custom attribute values.
- Update 2026-08-24: `logUtils.ts` now exposes the start-day end boundary and a clamp helper so new manual logs cannot use next-day `00:00` as their end time.
- Update 2026-08-10: `dataValidation.ts` now accepts optional `widgetTemplates` arrays in backup and cloud sync payloads, while older backups that omit the field remain valid.
- Update 2026-08-10: `autoCheckUtils.ts` evaluates split overnight sleep from the first night segment through `nightEarliestStart` and caches matching logs by date for daily-check views; `checkItemNormalizer.ts` migrates legacy `nightLatestStart` template and Daily Review snapshots during hydration.
- Update 2026-11-25: `autoCheckUtils.ts` sums matching sleep-record durations from 18:00 through 14:00 the following day, inclusive, by night-start date; `dailyCheckStatsUtils.ts` displays that metric in minutes anchored to the following day's review.
- Update 2026-08-11: `autoCheckUtils.ts` formats cross-midnight times as `HH:MM 次日`, keeping the clock value visible on narrow screens.
- Update 2026-08-10: `dailyCheckStatsUtils.ts` resolves a selected template item once per history range, avoiding repeated template traversal while the daily-check overview prepares its rows.
- Update 2026-08-10: `statLogUtils.ts` now exposes actual-log filters and latest-end-time inference so backfill defaults and the previous-record shortcut ignore timeline Plan blocks.
- Update 2026-08-09: `dailyCheckStatsUtils.ts` now derives daily-check aggregates from all dated review snapshots that contain the selected check; `dailyCheckUtils.ts` adds the detail-page count-cycle action used only by temporary backfill mode.
- Update 2026-08-09: `reviewOverviewUtils.ts` now carries choice/rating display metadata and sorts review overview groups plus questions by their latest answers.
- Update 2026-08-06: `archiveUtils.ts` centralizes active/archive predicates for labels and domains so indexes and selectors apply the same visibility rules while legacy activities without `isArchived` remain active.
- Update 2026-08-26: `archiveUtils.ts` exposes the todo-category archive predicate while preserving legacy categories without an archive field as active.
- Update 2026-08-26: `todoQuickCategoryUtils.ts` excludes archived todo categories from normal, association, and scheduling selectors.
- Update 2026-07-31: `todoRecurringPlanUtils.ts` now exposes the shared manual timeline Plan log builder and virtual Plan ids used by both drag-created and AI-created Plan blocks.
- Update 2026-07-30: `autoCheckUtils.ts` now exposes a shared id-keyed change detector for auto-check completion refreshes, so views can ignore harmless array reordering before persisting review data.
- Update 2026-07-30: `todoRecurringPlanUtils.ts` centralizes finite Repeat auto-Plan occurrence windows, generated Plan log metadata, same-day time normalization, and delete-lock checks.
- Update 2026-08-24: `todoRecurringPlanUtils.ts` removes current-day and future recurrence-auto Plan logs when a recurring todo's auto scheduling is cancelled or the todo is deleted, while preserving past and manual Plan logs.
- Update 2026-07-11: `achievementUtils.ts` now rebuilds achievement redemption records for full recomputation, merging archived fragments and refreshing costs for rewards or collection bottles that still exist.
- Update 2026-07-11: `hardwareBackHandlerStack.test.ts` now covers topmost-handler priority and fallthrough, guarding the shared Android back stack used by nested collection, todo, and record overlays.
- Update 2026-07-06: `dataValidation.ts` now accepts `selfBeliefs` arrays in backup and cloud sync payloads so the self-belief library restores alongside principles.
- Update 2026-06-21: `syncUtils.ts` now verifies the canonical `lumostime_backup.json` after upload by reading it back, and `syncPayloadMetadata.ts` centralizes payload timestamp/equality checks so stale cloud reads are rejected instead of treated as successful syncs.
- Update 2026-06-15: `syncTimestampDirection.ts` now combines timestamp tolerance with full JSON-size comparison, letting cloud sync break timestamp ties by payload size and surface explicit conflicts whenever a smaller backup would overwrite a larger one.
- Update 2026-06-13: `dataValidation.ts` now accepts data collections and collection entries in user backup payloads while preserving old backup files that omit those fields.
- Update 2026-06-13: `todoRowInteraction.ts` now relaxes vertical drift verification once swipe intent is confirmed, ensuring left-swipe completion triggers reliably without getting canceled by post-release diagonal drifts.
- Update 2026-09-05: `filterUtils.ts` now matches free-text note conditions against saved Activity attribute values as well as notes, without matching attribute names.
- Update 2026-06-06: `filterUtils.ts` now treats `@` expressions in log-side custom filters the same way as todo-side hidden filters, matching both linked todo titles and todo category names.
- Update 2026-06-06: `todoScheduleUtils.ts` now exposes the shared primary schedule-kind priority directly to view components, keeping bento-week marker colors aligned with month-view ordering when one todo matches multiple same-day badges.
- Update 2026-05-21: `dataCollectionUtils.ts` now exposes the shared collection-timeline todo timestamp resolver, which prefers a todo's latest linked log time, then `createdAt`, then collection `addedAt`.
- Update 2026-06-06: `logInsertionUtils.ts` now centralizes hard-field duplicate detection for brand-new logs, treating identical `startTime + endTime + note` payloads as the same timeline record even when duplicate stop flows generate a fresh id.
- Update 2026-05-18: `assetPath.ts` now normalizes raw Windows absolute asset paths into `file:///` URLs so desktop renderer image sources remain loadable even when persisted data contains filesystem-style paths.
- Update 2026-05-18: `todoScheduleUtils.ts` now canonicalizes persisted recurrence rules, trimming invalid monthly payloads, deduping/aging out skip dates, and only keeping the `31 -> 月末` fallback flag when the rule still truly targets day 31.
- Update 2026-05-18: `dataValidation.ts` now accepts the nested `achievementData` backup block so achievement bottle exports and cloud restores can pass import validation without flattening those fields into the root payload.
- Update 2026-05-17: `aiBackupChange.ts` now centralizes the AI-only backup change signal, bumping the shared local-data timestamp and dispatching a dedicated event so local AI storage writes can participate in cloud sync.
- Update 2026-05-17: `todoScheduleUtils.ts` now treats shared month-view entries as `Done > Due > Arrange > Repeat > Maybe > Trace` for non-trace ordering, so one todo with multiple day badges renders and sorts by its highest-priority state while the continuous trace-lane layout stays unchanged.
- Update 2026-05-17: `desktopTodoQuickEditorAnchorUtils.ts` now converts widget click and keyboard events into screen-space anchor coordinates so the external desktop quick-editor window can open near the source row.
- Update 2026-05-17: `desktopTodoQuickEditorUtils.ts` now builds the shared desktop-widget quick-editor model, including compact arrange/due/maybe summary text plus child-list or note-only fallback content for the external quick editor.
- Update 2026-05-17: `desktopMonthWidgetSidebarUtils.ts` now keeps unfinished todos visible across the desktop month widget's `Arrange` / `Maybe` / `Due` tabs, sorts undated rows before dated rows inside each category, and exposes compact trailing date text for rescheduling.
- Update 2026-05-17: `desktopMonthWidgetSidebarUtils.ts` now builds grouped desktop month-widget sidebar sections so Arrange/Maybe/Due rows render by todo category, keep one-level subtasks attached to visible parents, and fall back to plain-text `@parent` labels when a parent row is filtered out.
- Update 2026-05-16: `assistantLogSubmissionTrigger.ts` now centralizes the new-log assistant trigger event, selected-tag matching, temporary log upsert, and fixed submitted-log system-text assembly so manual log saves and focus-generated logs can share one post-save AI path without coupling log CRUD to assistant orchestration.
- Update 2026-05-16: `todoAssociationUtils.ts` now filters the reserved `小事` quick bucket out of association pickers while still preserving the currently linked legacy quick todo so old records can be edited safely.
- Update 2026-05-14: `assistantDebugFormat.ts` now summarizes malformed AI responses (especially HTML gateway pages) and builds explicit raw-response debug blocks, so chat failures can surface both a short diagnosis and the full upstream payload.
- Update 2026-05-14: `todoScheduleUtils.ts` now derives a sixth `Maybe` schedule type from today-or-future `maybeDates`, respects recurrence `skipDates`, and also exposes hydration cleanup so stale past `Maybe Date` values are dropped automatically when todos load.
- Update 2026-05-14: `todoScheduleAssignUtils.ts` now keeps `Maybe` / `Arrange` / `Due` on one shared picker order: undated root todos first, dated roots after that in date order, saved root-todo order preserved within each bucket, and subtasks still attached under parents via `childOrder`.
- `assistantDebugFormat.ts`: [Active] - Extracts readable summaries and debug-view blocks from malformed AI responses, including raw HTML error pages, parse failures, and full response-body fallbacks.
- `aiBackupChange.ts`: [Active] - Marks AI-only local persistence updates as sync-relevant by updating the shared local timestamp and dispatching a dedicated AI backup change event.
- `assistantLogSubmissionTrigger.ts`: [Active] - Emits the shared submitted-log event, matches newly created logs against the assistant's selected activity ids, builds the fixed `System: 用户刚才完成了一条时间记录` trigger text, and provides a temporary log-upsert helper so background turns can see a just-saved record immediately.
- `syncTimestampDirection.ts`: [Active] - Resolves local/cloud sync direction from timestamp tolerance, pending-auto-sync state, and full JSON byte size so larger payloads can block contradictory overwrite decisions before data is lost.
- `todoRecurringPlanUtils.ts`: [Active] - Builds finite auto-generated timeline Plan windows for recurring todos, normalizes stored plan settings, skips already-planned occurrence dates without extending the horizon, and locks deletion while the source todo remains enabled.
- `todoScheduleUtils.ts`: [Active] - Shared todo planning helpers for Arrange / Due / Repeat / Done / Trace surfaces, including compact recurrence summaries like `每天`, `每周一三五`, and `每月 1,15,31` for lightweight UI metadata.
- `todoScheduleAssignUtils.ts`: [Active] - Filters, sorts, and builds hierarchy rows for arrange/due picker todos, including the rules that unfinished subtasks disappear when their parent todo is already completed, recurring todos and the reserved `鏈潵` category stay out of quick scheduling, and title search keeps matched subtasks attached to their parent rows.
- `todoQuickCategoryUtils.ts`: [Active] - Synthesizes the reserved `未来` and `小事` buckets, separates project-available categories from quick-schedule-available ones, and keeps quick reminders normalized onto the `小事` category id.
- `dataCollectionUtils.ts`: [Active] - Centralizes themed-collection membership updates, item resolution, mixed log/todo count summaries, and the shared collection-detail todo timeline timestamp priority rules.
- `assistantNativeDebug.ts`: [Active] - Rebuilds foreground-style debug exchanges from native Android assistant diagnostics so background history and hydrated messages can reveal the actual assembled prompts and raw payloads.
- `assistantQuietHours.ts`: [Active] - Normalizes assistant quiet-hours values entered as `HHMM` or legacy `HH:MM`, so background random-check-in protection windows stay valid across UI drafts, persisted config, and native sync.
- `assistantBackgroundSessionUtils.ts`: [Active] - Resolves the one background-eligible AI chat session by excluding template conversations and ranking ordinary chats only by their latest user-authored message timestamp.
- `sceneGroupStorage.ts`: [Active] - Loads, migrates, saves, auto-matches, and now reorders scene groups so one persisted group sequence can drive both settings management and the SceneView quick-switch list.
- `sceneCardFlipUtils.ts`: [Active] - Resolves persisted vs. forced scene-card back-side state so timer/todo cards can lock swipe-back only when a current-slot timeline record is forcing the flip.
- `sceneCardStoredFlipUtils.ts`: [Active] - Separates manual timer/todo flip persistence from legacy auto-flip booleans so stale cached backs no longer override current-slot timeline matching.
- `sceneTimelineMatchUtils.ts`: [Active] - Computes the active scene-slot time window, including overnight slots, and checks whether timer/todo cards have matching logs in the current timeline interval.
- `assistantMessageParts.ts`: [Active] - Normalizes structured assistant reply parts and applies conservative fallback splitting so one assistant turn can render as grouped multi-bubble chat bursts without fragmenting persistence.
- `goalUtils.ts`: [Active] - Calculates progress for Goals (duration, count, frequency), preserves legacy ID-based filters, and converts legacy selections / tag-picker choices to OR groups. Todo expressions retain completion-date boundaries.
- `logUtils.ts`: [Active] - Handles time log manipulation, specifically splitting cross-day logs.
- `logInsertionUtils.ts`: [Active] - Detects hard-duplicate new logs by `startTime`, `endTime`, and normalized `note`, then prepends only the unique candidates while reporting which inserts were skipped.
- `achievementUtils.ts`: [Active] - Computes achievement daily snapshots, date ranges, and current star balances.
- `dailyCheckUtils.ts`: [Active] - Builds daily check items from templates, normalizes review check data, applies NFC/widget/manual punch actions, and tolerates legacy templates with missing `items` arrays.
- `checkStreakUtils.ts`: [Active] - Resolves per-item daily check streaks, global multiplier tiers, and weighted check-category completion values for achievement rules.
- `colorAdapterUtils.ts`: [Active] - Unifies chart/card/schedule/tag color rendering across Tailwind palette classes and custom HEX colors.
- `filterUtils.ts`: [Active] - Parses custom filter expressions, computes stats, normalizes saved custom filter order, and matches note conditions against log notes plus saved Activity attribute values while excluding attribute names; month-view todo hidden-filter expressions also match todo title/category, linked activity/category, default scopes, and note text.
- `filterUtils.ts`: Custom expressions also support standalone `-keyword` exclusions. Negative terms are independent AND conditions and are never joined through `OR`.
- `noteTemplateUtils.ts`: [Active] - Sorts note templates, builds context-aware note template recommendations, and appends template text into notes consistently.
- `scopeStatsUtils.ts`: [Active] - Centralizes scope duration aggregation and counts full duration for every linked scope on a log.
- `scopeSortUtils.ts`: [Active] - Centralizes scope selection ordering so batch tools, pickers, and scope-related filter chips all follow the saved scope-management order.
- `floatingWindowStartup.ts`: [Active] - Guards Android floating-window startup, keeps the overlay launchable when notifications are disabled, and reports whether permission-return recovery is needed.
- `floatingWindowSyncDecision.ts`: [Active] - Resolves Android floating-window sync actions so the disabled global switch stops the native service instead of issuing idle updates that can restart the overlay.
- `floatingWindowStopUtils.ts`: [Active] - Normalizes live/persisted floating-window stop payloads and resolves which sessions should stop or cancel during Android resume reconciliation.
- `todoScheduleUtils.ts`: [Active] - Derives week-view todo badges, shared per-day schedule entries for the rolling month view, week-scoped sparse row layouts plus overlay-ready `Trace` segments so month cells can keep continuous in-progress bars across one calendar row, and today/tomorrow/this-week virtual-category matches; it also provides shared today-category helpers for `today + pin` views that include arrange-today, due-today, recurring-today, completed-today, and in-progress-today visibility without storing standalone occurrences, but now suppresses a pinned recurring todo when today's generated occurrence is explicitly skipped via `skipDates`, resolves subtask parent titles for inline `@parent` labels in week rows, and now supports optional monthly `31 -> 月末` fallback matching.
- `todoScheduleAssignUtils.ts`: [Active] - Filters, sorts, and builds hierarchy rows for arrange/due picker todos, including the rule that unfinished subtasks disappear when their parent todo is already completed, the reserved `未来` category stays out of quick scheduling, saved root order is preserved inside each date bucket, and title search keeps matched subtasks attached to their parent rows.
- `todoListDisplayUtils.ts`: [Active] - Formats compact inline symbol-based date suffixes like `(05.06)[05.09]` and applies the shared category-list grouping rule that keeps incomplete todos ahead of completed ones while preserving incoming order inside each group.
- `todoRowInteraction.ts`: [Active] - Classifies todo-row taps, scrolls, and swipe releases, including a touch-safe long-left-swipe fallback. Now relaxes vertical drift verification on confirmed swipe releases to ensure smooth touch complete gestures.
- `todoHierarchyUtils.ts`: [Active] - Centralizes one-level parent/subtask helpers for inheritance syncing, cascade deletion, sibling ordering, collapsed tree rendering, expanded-subtask display ordering with unfinished items first, visibility rules that hide unfinished subtasks beneath completed parents in todo-list views, preserves incoming root order so upstream pin-first schedule/picker sorting survives hierarchy rendering, and plain-text completed-subtask labels like `子任务 @主任务` for timeline done lists.
- `aiBackfillUtils.ts`: [Active] - Normalizes AI backfill tool-call dates, splits cross-midnight records into per-day segments, dedupes repeated tool calls, and provides shared date/time parsing helpers for the AI backfill flow.
- `todoAssociationUtils.ts`: [Active] - Builds collapsed parent/subtask row models for todo pickers, auto-expands the selected child's parent when hierarchy mode is enabled, hides finished todos by default while preserving the current linked completed todo, filters reserved `小事` quick todos unless they are the currently linked legacy item, hides unfinished subtasks whose parent todo is already completed, and tags standalone subtasks with hidden-parent context when the parent row is outside the current picker pool.
- `todoCompletionModeUtils.ts`: [Active] - Gates one-shot completion mode for unfinished linked todos and sequences save-first, complete-second follow-up actions for focus-log submission flows.
- `lumosTimeUrlParser.ts`: [Active] - Normalizes LumosTime NFC/deep-link URIs across custom-scheme parsing differences, old action aliases, legacy parameter names, and shared execution keys used for cross-entry dedupe.
- `nfcActivityRestartGuard.ts`: [Active] - Builds per-activity NFC keys, suppresses same-tag timer restarts only inside the short duplicate-delivery window right after an NFC stop, and blocks delayed cross-source `start` replays from reopening a timer that the NFC scan just stopped.
- `nfcStartActionDecision.ts`: [Active] - Decides whether an NFC activity-tag scan should stop only its own matching sessions or start a new concurrent activity when the scanned tag is different from the currently running ones.

> Once the folder I belong to changes, please update me.
Update 2026-07-30: `timelineSidebarRatioUtils.ts` centralizes Chronicle todo-sidebar ratio bounds, defaults, and migration from the former pixel-width preference.
Update 2026-08-09: `detailTimelineGrouping.ts` centralizes detail timeline date grouping so month views exclude cross-month and planned-only headings while all-record views retain existing timeline records.
- Update 2026-08-26: `archiveUtils.ts` now treats category archive state as a first-class, backward-compatible flag, hides child activities from active selectors for archived categories, and provides the shared category-to-activity cascade helper.
- Update 2026-10-02: `tagStickerUtils.ts` resolves active groups associated with a tag and valid keyword sticker assignments, providing color fallback after sticker removal or group reassignment. `tagStickerUtils.test.ts` covers tag isolation, legacy mood groups, asset protection, and attribute option renaming.

2026-10-03：`feishuAutoSyncState.ts` 提供账号隔离的基线、最终意图合并、明确删除、整批替换保护和按版本确认的纯状态转换；上传内容指纹让图片等非日历字段的修改无需写入飞书。

- Update 2026-10-14: `todoScheduleUtils.ts` separates planned blocks from actual logs, derives Plan dates for list/week/month schedules, and tests Plan precedence and Trace lanes.

- Update 2026-10-24: `journalExport.ts` defines nineteen independently selectable parts in four period groups, including annual and weekly statistics, maps them to compatible book chapters and carries per-export accent/font/cover options.
- Update 2026-10-25: `crossDayStatsUtils.ts` groups complete tag history by configurable local overnight windows, unions overlaps and midnight splits, excludes wake gaps/planned/unfinished records and exposes extended clock coordinates for trends and means. It validates HHMM digit input and builds all-time local dates from the earliest assigned record. `activityStatisticCardUtils.ts` persists the cross-day source, three chart types, all-time ranges, independent metric and boundary settings. Tests cover month/year boundaries, missing days, DST, invalid time input and legacy card compatibility.
- Update 2026-10-25: `getCrossDayTimelineAxis` derives shared occupied-clock bounds and readable ticks without removing internal gaps or actual daytime records. `activityStatisticCardUtils.ts` also supports the independent `crossDayOverview` table card with all standard cross-day ranges.
- Update 2026-10-25: `calendarHeatmap.ts` maps recorded values to five equal-width levels over the complete selected range. Hue-preserving white/black mixes improve contrast for pale palettes; identical values use the middle level. Missing dates remain neutral and do not lower duration-calendar bounds.

Update 2026-11-10: `timelineMultiDayUtils.ts` validates 1–14 day counts and builds calendar-safe multi-day ranges and paging dates, including Monday-aligned seven-day views.

- Update 2026-11-12: timelineMultiDayDragUtils validates independent schedule-date mutations against live open tasks and provides local date buffers/scroll offsets. timelineMultiDayUtils supports rolling mobile seven-day ranges while keeping desktop weeks Monday-aligned. Regression tests cover preserved fields, invalid/closed tasks and calendar boundaries.

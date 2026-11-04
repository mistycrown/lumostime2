# Services Architecture

Update 2026-11-04: Native negative HTTP-plugin statuses now remain transport exceptions, so Android `unexpected end of stream` failures are categorized/displayed as network interruption rather than non-JSON server content. Reminder queue quota failures preserve the saved queue and produce explicit storage notices; successful durable queue writes still reach native reminders if the optional memory mirror cannot be saved. Identical queues avoid unnecessary localStorage rewrites. Sync checkpoint quota errors remain a local-storage-capacity symptom; checkpoint guards are retained to prevent unsafe cloud acknowledgements.

Update 2026-11-04: `aiErrorReporting` automatically reports failed AI calls with searchable provider/model/origin/operation/transport/status/category metadata, excluding prompts, provider bodies, credentials and breadcrumbs. Explicit cancellation is ignored, unexpected native aborts remain visible and service/UI reports share one event. `errorReporting` uses structured bounded console summaries plus a complete sanitized UTF-8 JSON buffer attachment instead of slicing serialized JSON. `aiChatStorageService` recovers non-empty legacy chat/history over empty IndexedDB stores, preserves edits made during migration and deletes legacy copies only after commit; failed cross-window notifications do not disable successful IndexedDB persistence. `assistantMemoryService` keeps reads usable under quota pressure and preserves existing saved memory on failed edits. Verify with `npx vitest run --config vitest.error-reporting.config.ts` and the assistant regression suite.

Update 2026-11-04: `floatingQuickMenuConfig` validates four local slots with configurable actions/icons, order and hidden entries. `floatingQuickMenuIcons` exports active UIIcon assets as bounded transparent PNGs, preserving aspect ratio and falling back to native Lucide vectors on failure. `floatingQuickMenuSync` persists snapshots after native success, rolls back failed local saves and prevents stale asynchronous theme results from overwriting newer state.

Update 2026-11-03: `floatingWindowPreferences` mirrors explicit quick-menu opt-in into native storage without starting the overlay service, persists only after native success and rolls back native mode on local save failure. This experimental Android setting remains device-local. `widgetShortcutService` also supports `open_timer` navigation without starting or stopping a session.

Update 2026-11-03: `feishuAutoSyncService` reuses unchanged record projections across retries, invalidating on export-context changes and dropping removed records. `todoReminderService` skips identical successfully applied native snapshots, invalidates its acknowledgement after failures, and forces reconciliation on foreground refresh.

Update 2026-11-03: Deleting a custom TimePal removes the same id from saved-theme catalogs and resets current/saved selections, including legacy preset `timePal` fields. Stage images are classified before catalog removal so flat manifests cannot misclassify deleted theme assets as content. Theme references are released before reference-aware file deletion; images genuinely shared by logs, other TimePals, backgrounds, imported packages or timer drafts remain protected. Failed metadata persistence rolls back before any file is deleted, and successful edits notify saved-theme/TimePal views and the sync revision tracker.

Update 2026-11-03: COS and compatible S3 image inventories now follow every `Marker`/`ContinuationToken` page instead of stopping at the first 1000 objects. Failed later pages and missing/repeated continuation markers reject the inventory, preserving the normal backup manifest fallback and blocking local-authoritative repair from writing against partial results. The 1000-object API page size is not an application image quota; originals and thumbnails each occupy one object. Regression checks also export 1001 logical images / 2002 files without truncation.

Update 2026-11-03: `imageMissingReferenceService` restores actual cloud objects before offering selective invalid-reference removal. It probes originals and thumbnails without trusting cloud manifests, excludes bundled assets, counterpart files and timer drafts, and blocks removal on disconnected storage, permission/network errors, changed destinations or changed references. Confirmation rechecks cloud recovery before unlinking real content/settings/saved-theme fields through the normal persistence path. No file deletion or sync deletion markers are created. Native WebDAV empty-buffer placeholders are accepted only after checking the directly saved file.

Update 2026-11-03: Managed image manifests now accept user filenames only, excluding bundled paths such as `/sticker/water1/04` and `/aipic/default.webp`, remote URLs and temporary data/blob URLs. This rule is shared by current settings, saved snapshots, review mood stickers, content references and cloud manifest normalization. Rebuild reports each missing user's file with its referring log/todo, current catalog, imported package or named saved-theme resource, distinguishing historical catalog references from current visible-theme failures without deleting data.

Update 2026-11-03: Removing a custom TimePal invokes shared reference-aware deletion after releasing its catalog records; other image uses remain protected. Rebuild also regenerates missing content thumbnails from available originals and records generation failures without dropping their references.

Update 2026-11-03: `imageReferenceService` is the shared source of content/theme references for rebuild and cleanup. `settingsImageReferenceService` scans current settings, imported packages, AI avatars and every saved-theme snapshot; appearance backup and snapshot removal reuse it. Content images retain thumbnail references; theme resources use originals only. Shared originals belong to both usage groups and count once in totals. `imageManifest` distinguishes logical images, original files, thumbnail files, missing references and thumbnail-only images. Rebuild preserves missing references for recovery, and cloud repair refuses destructive writes until those files are restored. Content attachment removal defers physical deletion to reference-aware cleanup, protecting split/shared logs and saved presets. ZIP export backs up all local files, reports actual successful entries and per-file failures, and keeps pairs in the same part; image-only imports normalize nested filenames and notify summaries. Sync restore requests every backup reference, including AI avatars, rather than filtering through stale cloud manifests; empty downloads and unavailable uploads are reported as failures. Verify with `npx vitest run --config vitest.images.config.ts`, `npx vitest run --config vitest.sync.config.ts` and `node scripts/test-image-management-renderer.mjs`.

Update 2026-11-01: `preferencesBackupService` includes simultaneous timing preferences. `widgetService` preserves local timer fields during native replacement and shares deterministic completion/day-split IDs with app-side stops so replay can update the original record.

Update 2026-11-01: `imageService` accepts local-only gallery/camera saves that generate thumbnails without adding sync references. Both image cleanup paths retain persisted active-session photos until submission or explicit removal/cancellation.

Update 2026-10-30: Image upload/download progress reports completed attempts after network and local writes settle, including failures, rather than counting requests when scheduled. Structured counts flow through the shared sync coordinator to the persistent application status strip.

Update 2026-10-30: Data Capsule S3 requests run serially with at least one second between starts and one SDK attempt. `compatibleS3RequestQueue.ts` honors HTTP 429 Retry-After (seconds or date), defaults to a 60-second cooldown with bounded exponential backoff, and shares/persists the deadline in localStorage so queued requests, other windows and reloads cannot bypass it. Other endpoints keep the existing SDK retry behavior. Failed downloads log status/operation as text and recover bounded JSON gateway error fields without logging credentials or backup bodies.

Update 2026-10-30: Compatible-S3 connection checks log safe operation/status/error/transport diagnostics without request credentials. HTTP 401 retains the original service message alongside the configuration hint.

Update 2026-10-30: Compatible S3 persists an optional per-connection `userAgent`. Android applies it through native HTTP; Electron uses `compatibleS3DesktopTransport.ts` and the trusted preload bridge only when a custom value is present. Empty settings retain the existing SDK transport. Unsupported browsers report the limitation; HTTP 401 keeps its status and adds an actionable configuration hint.

Update 2026-10-29: `todoExecutionLibraryService` stores reusable labels, organizational categories and deletion markers with stable reactive snapshots. The library participates in preference export/cloud backup and restore.

Update 2026-10-29: `updateService.ts` reports app version 1.6.7, matching package metadata, Android versionCode 167 and the release manifest.

Update 2026-10-27: WebDAV native downloads check and create parent directories before transferring backups, image manifests and images. Existing directories are reused, concurrent creation is accepted only after verification, and real filesystem failures stop the download.

Update 2026-10-26: AI todo tools and quick-add support per-date application reminders, partial edits, explicit cancellation and opt-in system calendar sync. `assistantTodoReminderService.ts` reads native permissions without prompting and reports blocked sync/notifications. Todo dictionaries preserve existing settings; foreground routing converts an unambiguous legacy AI reminder into a todo write while retaining independent assistant reminders. Invalid/past settings fail atomically; undo restores the original reminders. Native scheduling still runs only after the existing todo persistence path succeeds.

Update 2026-10-26: Cloud image consistency repairs use the rebuilt local reference list as the source of truth: upload missing files, delete cloud extras, and rewrite content/theme manifests. False upload or manifest-write results remain failures; reports retain transfer counts, errors, and unresolved local files for retry.

Update 2026-10-25: Weekly PDF timelines label planned blocks with their explicit plan title or linked todo title. Untitled plans use their activity name when available, otherwise `计划`; actual logs continue to use activity labels.

Update 2026-10-24: Native journal saves encode at most 96 KiB of PDF bytes per call (128 KiB Base64), append sequentially to a unique partial file, then publish the completed file. Bridge calls have a 30-second timeout and partial-file cleanup; selected fonts are retained. The UI distinguishes PDF serialization from native saving and displays byte-based save progress. Regressions cover a 96-page uploaded-font PDF and late bridge responses.

Update 2026-10-24: Daily AI narrative Markdown uses the application's remark/GFM parser and a measured PDF renderer. Six heading levels, bold/italic/strikethrough, nested ordered/unordered/task lists, quotes, code and links retain their structure across columns/pages. Wide tables become readable labeled field rows. Selected fonts remain in use and text stays searchable.

Update 2026-10-24: Journal content and A5 alignment pages no longer have an arbitrary 1000-page cutoff. Regression tests save and reopen a complete 1100-day book and verify month/week facing-page alignment beyond page 1000.

Update 2026-10-24: Daily PDF pages render template groups, questions and user answers under `引导`, and AI narrative/newspaper content under a separate peer `叙事` heading. Empty headings are omitted; narrative-only dates remain included. Manual one-line summaries stay under `总结`.

Update 2026-10-24: Covers include the LumosTime wordmark. Agendas reuse the application's text-only Due/Arrange/Repeat/Maybe/Plan/Done/Trace badges. Year/month/week distributions share three groups: categories with their activities, scopes, and todo categories with their tasks; keyword statistics are removed. A5 weekly spreads share a single left-side hour axis, pale grids, compact 7.5pt activity/short-note labels and no legend. Review blocks have explicit spacing. Each Log's emoji reactions follow its own title, sticker reactions are excluded, and rails follow every column/page of rich content. Daily checks omit redundant completion text and guidance uses a smaller heading.

Update 2026-10-23: Journal covers contain only title, dates and statistics. Template colors use Radix; data colors retain the user's saved category/activity/scope/task/keyword or schedule colors without hue remapping. Checks use aligned circles, dashes and counts with horizontal rules. Six complete bar distributions integrate names, durations and shares on one A4/A5 sample page; larger lists continue without a separate Statistics chapter. Agendas use vector checkboxes and inline type badges. Log associations use # tags, % scopes, @ todos and ◬ Collections, avoiding a repeated activity name or keyword list. Daily sections use 日课, 总结 and 引导; guidance preserves snapshot/current-template groups at 24/12/9pt levels. Complete photos, attributes, scores, reactions, comments and inline nodes remain attached to their original Log.

Update 2026-10-23: A4 journal books are landscape on every page, including covers, contents, annual moods, agendas, day details and continuations. A5 stays portrait with facing overviews. Contents capacity follows the actual printable height.

Update 2026-10-23: `journalPdfMood.ts` uses twelve 4-by-3 mini calendars on A4, replacing each populated date with its original sticker; A5 retains the compact annual matrix. Summary collections and daily summaries use 12pt stickers within one line. Mood-only days do not generate empty summary rows.

Update 2026-10-23: `journalPdfBook.ts` interleaves annual front matter, months, weeks and days. `journalPdfOverview.ts` reuses application month sorting, trace lanes and schedule/category colors; A5 overviews occupy even/odd facing portrait pages, while A4 uses one landscape page. Eighth-column reviews continue without truncation. Agendas flow through three A4 columns or two A5 columns, monthly checks/time distribution precede weeks, and daily detail uses actual Log timelines without empty check/summary headings. `journalPdfStickers.ts` embeds original bundled/managed mood images once. The writer reserves contents before layout and skips headers/footers on alignment blanks.

Update 2026-10-23: `journalPdfTimeline.ts` now draws the reference-style weekly timeline as seven date columns and a full 24-hour clock with activity-colored blocks, weekend tints and overlapping lanes. Detailed text is exported under a separate selectable `logs` chapter. Month agendas also use full filled blocks. `journalTimelineLayout.ts` handles clock positions and overlap clusters without changing source records.

Update 2026-10-23: Journal PDF now distinguishes Noto Sans SC printed labels from WenKai handwriting with role-specific measurements. Month grids show scheduled titles, deadline/completion ribbons and overflow counts with a separate complete agenda. Linked todo/Plan entries merge; full notes print once in the most detailed selected chapter, preserving blank paragraphs and avoiding cross-midnight repeats. Printed font contextual digit alternates are disabled to keep PDF search/copy Unicode correct. The font preparation script also creates `NotoSansSC-Journal.ttf` from local `NotoSansSC-500.woff`; its OFL and notices stay with the local font assets.

Update 2026-10-23: `journalPdfService.ts` generates offline, searchable Chinese journals with optional annual/month/week/day, timeline, check matrix and review chapters. `journalPdfLayout.ts` measures and paginates full text with contents, continued headers and page numbers. Font bytes and PDF dependencies load on demand. WenKai and Noto Sans embed once per book (about 10 MB together) because current fontkit WenKai subsets drop glyph outlines. Browser/Electron download the PDF; Capacitor writes to the same export directory as Excel. Exports support cancellation and explicit date/page limits.

The existing `public/` asset policy also applies to the generated PDF font. Prepare it once after restoring the local font assets with `python scripts/prepare-journal-font.py` (`fontTools` with Brotli support required). This creates `public/fonts/LXGWWenKaiLite-Journal.ttf` from the existing WOFF2 without changing the app's selected font. Runtime exports remain fully offline. Run `node scripts/test-journal-pdf-renderer.mjs` after a production build, then `python scripts/check-journal-pdf.py <a4.pdf> <a5.pdf>` to inspect the generated PDFs, visible Chinese glyphs and contact sheets.

Update 2026-10-22: WebDAV, COS and compatible S3 support conditional main-backup GETs using strong ETags. Upload verification stays unconditional; cache entries are invalidated before writes and connection changes. Native WebDAV reads main JSON through native HTTP for response metadata and reuses image manifests when listing is unsupported. Details are in `cloud-sync.md`.

Update 2026-10-18: Desktop and Android widget source projections omit abandoned tasks from active/overdue lists. Excel todo exports retain separate status and abandonment timestamp fields alongside completion fields.
Assistant context also excludes abandoned tasks from active summaries and includes their timestamps in JSON and compact todo dictionaries.

Update 2026-10-18: `todoReminderService` carries optional per-reminder calendar sync, requests native calendar permission only on user action, and refreshes separate calendar error state without rejecting a successful local notification reconciliation. Older packages keep their existing notification behavior.

Update 2026-10-17: `todoReminderService` serializes committed reminder snapshots, retries the latest state on resume, exposes permission status, and provides application-runtime browser notifications outside Android. Native reminders are separate from assistant reminders and Feishu sync.

Update 2026-10-16: Android and Electron today-widget snapshots expose per-date completion while mirrored source tasks retain series state and completion history. Completed recurring occurrences sort after pending tasks and appear pending again on the next scheduled date.

Update 2026-10-11: Audited all 17 theme image save call sites and the direct original-only TimePal writer. Real ZIP import verifies one stored file per theme image. The mood-calendar integration test now checks the unified sync event list without relying on its historical variable name.

Update 2026-10-11: The settings cleanup checker lists obsolete theme thumbnails even when their originals remain referenced. Cleanup removes those thumbnails individually on every platform, preserves referenced counterpart files, and reports original-only theme assets without missing-thumbnail warnings.

Update 2026-10-11: Theme images are saved, referenced, and synchronized as originals only. Legacy theme thumbnails are excluded from manifests; sticker metadata and saved snapshots use original files. Content photos and todo covers retain thumbnail support.

Update 2026-10-11: WebDAV requests share a serialized queue; Nutstore requests start at least 3.1 seconds apart. HTTP 429/503 triggers a shared cooldown (respecting Retry-After), and unavailable image inventories stop the upload rather than triggering more transfers. Native HTTP/filesystem and Web/Electron clients use the same queue.

Update 2026-10-11: `syncService.ts` deletes only known cloud images absent from the current backup references, skips old deletion records for absent or restored images, and retains failed deletions for retries. `webdavService.ts` treats DELETE 404 as an already completed deletion.

Update 2026-10-10: `webdavService.ts` uses canonical paths for uploads, downloads, and file metadata, fixing Nutstore HTTP 400 failures caused by timestamp query strings. Native and Web/Electron reads retain cache-control headers without changing filenames.

Update 2026-10-09: `personalDictionaryService.ts` stores normalized words and emits preference-change events. `preferencesBackupService.ts` includes the dictionary in export/cloud backup, preserving existing words when older backups omit this key.

Update 2026-10-08: Obsidian daily exports refresh automatic checks for the report date, normalize manual count completion, and render Markdown task lists with count progress. Full history supports previous-night rules without adding other dates to daily statistics or changing saved review data.

Update 2026-10-08: `obsidianExportService.ts` excludes the node directory, categories, aliases and biographies from daily, weekly and monthly Markdown exports while retaining wiki links in logs and review text.

Update 2026-10-07: `excelExportService.ts` now exports complete log metadata, dynamic activity-attribute columns, and related data sheets for todos, nodes, collections, and reviews. `obsidianExportService.ts` preserves current log/review metadata, uses filtered report ranges, exports review-only periods, and overwrites the target file to avoid duplicate sections.

Update 2026-10-06: `nodeDescriptionService.ts` reuses the configured AI provider to summarize all backlinks and timestamps into editable text, with constraints against unsupported personal inference. `FeishuAutoSyncStore.saveLogs` accepts related writes for atomic node renames.

Update 2026-10-06: AI `create_log` supports optional custom activity attributes in ordinary chat and quick-add backfills. `assistantContextBuilder.ts` exposes active attribute schemas in JSON and compact dictionaries; both parsers preserve ID-based values, and `assistantActionExecutor.ts` validates values against the resolved activity before saving logs and action snapshots. Missing attributes remain optional for existing calls.

Update 2026-10-06: `themePackageImageStorage.ts` prepares navigation and Memoir calendar image storage before both ZIP import and application. Calendar lists participate in legacy Base64 compaction before imported image manifests and package records are persisted; unresolved legacy calendar images retain their original bytes until their files load successfully.

Update 2026-10-05: `themePackageApplicationService.ts` waits for navigation image hydration and legacy Base64 compaction before writing any package settings, preventing nearly full storage from interrupting application before card backgrounds are selected.

Update 2026-10-05: `diagnosticIdentityService.ts` reuses sponsorship numbers as `lumos001` IDs or persists random numeric IDs. `errorReporting.ts` attaches searchable `user_id` / `user_type` tags to events, retains only the pseudonymous user ID, and waits for manual report transport flushing.

Update 2026-10-05: `uiIconService.ts` hydrates custom themes from persisted filenames into a separate URL cache, discards stale reads, and notifies subscribed icon consumers after same-theme asset changes.

Update 2026-10-05: `cardBackgroundService.ts` defaults unset opacity to 40%, retains unrelated group edits during uploads, and selects the next group after deleting the active one. Saved-theme validation keeps card groups usable when only part of their image list is missing.

Update 2026-10-05: `imageAssetListStorage.ts` keeps navigation icon/background/decoration URLs in memory, compacts legacy file-backed records, and merges hydration results with concurrent edits. Appearance backup/restore strips duplicate image URLs, including saved theme snapshots; mood-calendar hydration tolerates storage quota failures.

Update 2026-10-03: Android now uses `feishuNativeConnection.ts` and the same `feishu/` execution core as Electron, with native HTTP, Keystore-encrypted snapshots and external-browser consent. No remote service URL is required on Android. Credentials remain private to execution memory and encrypted storage, never UI responses or browser persistence. Web continues to use the personal connection service.

Update 2026-10-02: `feishuCalendarClient.ts` starts per-user OAuth, reads cookie-bound category-calendar metadata and submits explicit test/Log imports. Web uses credentialed fetch, Electron uses the main-process bridge, and Android uses Capacitor native HTTP. Feishu tokens remain on the server; test retries preserve their identity, and formal batches validate per-record results.

Update 2026-10-02: Empty/HTML API responses now report an unavailable connection service instead of a generic network error. Native and browser imports still preserve unknown-result retry handling; ordinary users receive no service configuration forms.

Update 2026-09-20: `backgroundService.ts` now keeps custom background image bytes out of `localStorage`, hydrates native file-backed URLs at runtime, and cleans legacy Base64 records during migration.

Update 2026-09-22: `preferencesBackupService.ts` now snapshots user-facing preferences and Memoir filters for export/cloud restore while excluding sync-provider credentials; custom background and TimePal files continue to use the protected canonical image manifest.

Update 2026-09-26: `cardBackgroundService.ts` stores selectable multi-image card-background groups, alignment, and opacity; appearance snapshots and protected theme image references keep the settings and files synchronized.

Update 2026-09-21: `aiService.ts` now supplies the full user dictionary to dedicated quick-add todo/backfill requests, which select real todo-category, activity-category, activity, and scope ids instead of routing quick adds into the reserved 小事 bucket.

Update 2026-09-21: `quickAddService.ts` now owns the independent quick-add todo, backfill, and append-only note request contracts/prompts; `aiService.ts` remains focused on shared AI configuration and general structured turns.

Update 2026-07-31: `aiService.ts` and `assistantActionExecutor.ts` now support foreground `create_planned_log` tool calls, letting AI create todo-linked timeline Plan blocks without treating them as completed activity logs.

Update 2026-07-29: `timelineLayoutService.ts` centralizes supported Chronicle layout modes while the schedule canvas now positions itself from the current time instead of a saved start hour.

Update 2026-09-09: `updateService.ts` now reports shipped app version `1.6.5` for the 1.6.5 release line.
Update 2026-08-10: `appearanceBackupService.ts` centralizes export/cloud restore for theme, TimePal, and visual-style preferences; custom TimePal, background, and navigation assets now participate in the canonical image manifest and cleanup protection.
Update 2026-08-26: `errorReporting.ts` now keeps a bounded, sanitized renderer error/warning buffer and exposes an explicit user-triggered Sentry report action for recent console diagnostics.

Update 2026-10-25: `errorReporting.ts` shares user identity, sanitized console context and delivery-checked receipts across automatic and manual reports. User-visible reports bypass SDK Dedupe, repeated catches of the same exception reuse a reference, and HTTP failures can be retried without displaying an undelivered ID.
Update 2026-08-10: `aiService.ts` now preserves Android native HTTP error response bodies through a Fetch-compatible `text()` adapter and records whether each AI debug exchange used Android Native HTTP or Web Fetch, preventing `text is not a function` from hiding the provider's actual failure.
Update 2026-07-05: `assistantLocalSearchService.ts`, `assistantTurnService.ts`, and the foreground AI chat runner now support model-requested local retrieval rounds, reusing shared search/filter logic, surfacing pending progress text, and feeding accumulated local-query digests back into follow-up unified turns.
Update 2026-06-21: `webdavService.ts`, `s3Service.ts`, and `compatibleS3Service.ts` now harden canonical JSON backup reads with cache-busting / no-cache behavior so sync verification reads the current `lumostime_backup.json` instead of stale responses.

Update 2026-06-13: `dailyNewspaperService.ts` now supports local per-annotation daily newspaper comment threads, including strict AI reply prompts, response parsing, append helpers, and overwrite-safe preservation of existing comment history.

Update 2026-06-07: `weeklyNewspaperService.ts` and `monthlyNewspaperService.ts` now power ordinary-chat `周小报` / `月小报` writeback flows, packaging periodic review context into strict structured AI contracts and persisting editorial newspaper payloads onto `WeeklyReview.aiNewspaper` and `MonthlyReview.aiNewspaper`.

Update 2026-05-23: `desktopWidgetService.ts` now exports shared Electron todo sync-channel helpers used after persisted todo writes, so desktop quick/today/editor windows can refresh immediately without waiting for focus or polling.
Update 2026-05-21: `imageDownloadService.ts` now centralizes preview-image saving for shared full-screen viewers, reusing native `Pictures/LumosTime` writes on mobile and browser downloads on web/desktop so image previews do not duplicate save logic.
Update 2026-05-21: `widgetService.ts` now mirrors `maybeDates` and recurrence `skipDates` inside TODAY + PIN native source snapshots, so Android widget refreshes and date-rollover rebuilds stay aligned with the app's current-day schedule visibility.
Update 2026-05-18: `aiService.ts` and `assistantActionExecutor.ts` now let one foreground `create_todo` tool call carry direct `subtasks`, so the assistant can create a parent todo and its immediate children in one structured action while still preserving clean undo support through the applied snapshot.
Update 2026-05-18: `desktopWidgetService.ts` now includes the `desktop-ai` route plus a dedicated desktop AI startup-toggle key, so Electron can restore the compact quick-chat window alongside the other desktop surfaces without routing it through the lightweight widget boot path.
Update 2026-05-18: `assistantPromptService.ts` now imports the shared assistant markdown prompts from `src/prompts/assistant/*.md` at build time, so packaged Electron builds no longer fail trying to fetch `file:///assistant/*.md`.
Update 2026-05-18: `achievementBackupService.ts` now centralizes the achievement-bottle backup block for export/import/cloud sync, bundling bottle meta, rules, rewards, collections, daily snapshots, redemption ledgers, archived bottles, and bottle action history.
Update 2026-05-17: `desktopWidgetService.ts` now also exposes the `desktop-editor` route and shared quick-editor payload type used by the transparent external widget todo editor window.
Update 2026-05-17: `desktopWidgetService.ts` now supports the compact desktop-timer widget snapshot creation (`buildDesktopTimerWidgetSnapshot`) and storage loading (`loadDesktopTimerWidgetSnapshotFromStorage`), and parses the timer widget startup toggle to auto-restore it at launch alongside today/month/quick windows.
Update 2026-05-17: `desktopWidgetService.ts` now also centralizes the Electron desktop-widget startup preference keys plus an enabled-widget reader, so the main app can auto-restore whichever PC widgets the user left enabled at launch. It continues to build the compact desktop-widget snapshots and route helpers for today/month/quick widget windows.

Contains business logic and external integrations.

Update 2026-05-17: `assistantBackupService.ts` now centralizes the AI-specific backup block for export/import/cloud sync, bundling chat sessions, persona settings, assistant memory/reminders/tasks/history, Dream state, and sanitized AI presets while preserving any compatible local API keys during restore.
Update 2026-05-17: `assistantAgentConfigService.ts`, `assistantMemoryService.ts`, `assistantReminderQueueService.ts`, `assistantScheduledTaskService.ts`, `assistantOrchestratorService.ts`, `dreamService.ts`, and `aiService.ts` now all mark AI-only persistence changes as sync-relevant so background/foreground AI edits can update the unified backup timestamp even when no main timeline/todo data changed.

Update 2026-05-17: `aiService.ts` now forwards provider-native reasoning summaries through the generic structured-JSON request path too, so ordinary-chat writeback flows like `日报` and `小报` can render the same collapsible `推理过程` block as regular assistant replies.

Update 2026-05-16: `assistantAgentConfigService.ts` now persists the new submitted-log assistant trigger toggle plus selected activity ids, while `assistantOrchestratorService.ts` and the surrounding UI helpers can label `log_submitted` background turns consistently in history/debug views.

Update 2026-05-15: `assistantActionExecutor.ts`, `aiService.ts`, and `src/prompts/assistant/foreground-tools.md` now make the reserved foreground todo buckets explicit end to end, so assistant-created `小事` items can use the quick-reminder path while `未来` items stay in the reserved future category instead of falling back to a normal project bucket.
Update 2026-05-14: `aiService.ts` now ensures non-JSON AI responses (e.g. HTML error pages) are preserved as raw text in debug exchanges by reading responses as text before parsing, allowing the chat debug viewer to surface full server-side error output.
Update 2026-05-14: `aiService.ts` now persists named AI API presets plus the current preset id, migrates the older single-config/profile storage into the new shape, and keeps a mirrored current config so the app can quick-switch between saved providers without changing existing request call sites.

Update 2026-05-14: `dailyReviewTemplateService.ts` now powers the ordinary-chat `日报` command by packaging one day's local logs/todos/review state, composing a strict AI narrative writeback prompt, and parsing a `write_daily_review_narrative` JSON tool call back into Daily Review narrative persistence.

Update 2026-05-14: `todoScheduleColorService.ts` now includes a sixth persisted `Maybe` marker color so tentative future schedule dates can share the same palette editor as Arrange / Due / Repeat / Done / Trace.
Update 2026-05-14: `dreamService.ts` now exposes a full reset helper that restores the built-in Dream topic titles/notes and clears all Dream observation entries, so the Dream manager can perform one guarded global reset without duplicating default-state logic in the UI.
Update 2026-05-13: Foreground/background assistant turns, weekly-review template chat, and Dream refreshes now treat one complete `assistantReply` string as the only visible-message payload, encouraging the model to insert blank lines or line breaks at natural boundaries so the UI can split that single reply into multiple chat bubbles without duplicating content in a separate field.
Update 2026-05-13: `assistantScheduledTaskService.ts`, `aiService.ts`, and `widgetService.ts` now preserve an explicit monthly month-end fallback flag, so `31`-based recurring schedules can optionally trigger on shorter months' final day across editing, reminder seeding, AI tool normalization, and mirrored widget snapshots.
Update 2026-05-13: `weeklyReviewTemplateService.ts` now supports staged weekly-review template setup for chat-native collection, exposing local prompts and strict method parsing so the UI can gather `本周 / 上周 / YYYYMMDD` plus one of four analysis methods before switching the session into the real review flow.
Update 2026-05-12: `assistantScheduledTaskService.ts` now consumes a triggered scheduled-task reminder atomically by removing the old pending reminder first, purging same-task duplicates, and only then materializing the next occurrence, so one task cannot keep multiple pending reminders in the queue.
Update 2026-05-15: `assistantTurnService.ts` now serializes the optional chat persona prompt before the base system prompt so unified foreground/background turns give persona guidance the first slot in the assembled system prompt.
Update 2026-05-13: `assistantOrchestratorService.ts` now rebuilds a foreground-style debug exchange from native Android request diagnostics, while `assistantNativeDebug.ts` restores the exact assembled background prompt/request payload so native-run turns expose the same prompt-level debug view as Web-run turns.
Update 2026-05-13: `dreamService.ts` now automatically migrates the older built-in Dream preset groups into the newer four-domain default set (`内在特征 / 生活节律 / 身心状态 / 执行模式与压力`) whenever a local state still contains only the legacy preset ids, so existing users do not stay stuck on the first monitoring-heavy default layout.
Update 2026-05-13: `dreamService.ts` now continues to power Dream refreshes over explicit date windows, while the chat-side Dream entry flow has been narrowed to one selected month at a time through a conversational `YYYYMM` step instead of the older multi-range picker.
Update 2026-05-12: `dreamService.ts` now stores explicit Dream topics and AI-maintained Dream entries separately from assistant memory, reads its Dream-mode prompt from `src/constants/dreamModePrompt.ts`, runs the manual `dream` refresh workflow against a user-selected time window, and builds a read-only Dream-context digest that foreground/background assistant turns can reference without mutating.
Update 2026-05-12: `assistantOrchestratorService.ts` now falls back only to the latest ordinary AI conversation with a real user-authored turn when surfacing background replies, so template chats and assistant-only threads no longer receive check-in/reminder messages by accident.
Update 2026-05-13: `weeklyReviewTemplateService.ts` now owns strict weekly-template range parsing (`本周` / `上周` / `YYYYMMDD`), analysis-method selection metadata, Weekly Review lookup/creation helpers, compact per-week data packaging, and dedicated weekly-review chat plus AI-narrative writeback prompt builders that now read from `src/constants/weeklyReviewTemplatePrompts.ts` instead of a runtime markdown asset.
Update 2026-05-11: `todoScheduleColorService.ts` now persists one shared default/custom five-color palette for Todo schedule-type markers, so both the bento week and month display popups can edit and reuse the same Arrange / Due / Repeat / Done / Trace colors with built-in or custom-group swatches.
Update 2026-05-10: `assistantTurnService.ts` now orders dictionary and stable state summaries ahead of volatile anchors like current time and reminder/session snapshots, while `aiService.ts` adds provider-aware prompt-cache routing hints, explicit `cache_control` support for DashScope plus supported OpenRouter models, and normalized cache-hit metrics in debug payloads so repeated unified assistant turns can reuse longer provider-side prefixes more reliably.
Update 2026-05-10: `assistantTurnService.ts` now forwards request options into `aiService`, and `aiService.ts` now bridges AbortSignal onto native `cordova-plugin-advanced-http` request ids so the shared AI chat stop button can actually cancel in-flight Android model requests instead of only flipping local UI state.
Update 2026-05-06: `assistantPromptService.ts` now structures the foreground assistant fallback prompts around explicit intent recognition and intent-to-action routing, so front-chat turns classify the request before deciding whether to reply, clarify, create reminders, or emit tool calls.
Update 2026-05-09: `assistantScheduledTaskService.ts` now stores recurring AI scheduled-task templates, keeps one next native reminder seeded per enabled task using shared todo recurrence rules, and advances each template after the linked reminder is consumed.
Update 2026-05-06: Foreground assistant contracts are now tighter end-to-end: `assistantTurnService.ts` no longer advertises foreground `silent`, `aiService.ts` now rejects `create_todo` tool calls that omit `linkedActivityId`, and the foreground prompt guidance now explicitly states the real `edit_log` and `create_subtask` execution boundaries.
Update 2026-05-06: `assistantContextBuilder.ts` now exposes concrete `todayTimelineSummary` plus `yesterdayTimelineSummary`, keeps the broader today/yesterday digest in `timelineReviewSummary`, and `assistantTurnService.ts` now injects cached conversation context only once through the structured conversation block instead of duplicating it at the provider message layer.
Update 2026-09-25: Image manifests now keep separate `content` (logs/todos) and `theme` (sponsorship and appearance settings) groups, with versioned cloud serialization and legacy flat-list migration. Cleanup checks each group against its matching data source.
Update 2026-05-05: `settingsImageReferenceService.ts` now includes persisted AI assistant persona/user avatar images, and `imageService.ts` reuses that shared reference set during manifest rebuild, so image cleanup and cloud sync keep AI chat avatars.
Update 2026-05-03: `statusBarService.ts` now imports the Android EdgeToEdge plugin through its ESM entry rather than `require()`, so Capacitor Android WebView bundles can initialize the status-bar bridge without throwing `require is not defined`.
Update 2026-05-03: `statusBarService.ts` now restores the configured light Android edge-to-edge background outside immersive mode, so the regular status bar no longer falls through to the activity's black window background while immersive timer still forces a black bar on entry.
Update 2026-05-05: `widgetService.ts` now includes mirrored todo/category source snapshots inside the TODAY + PIN sync payload, so Android can rebuild the widget list on demand and across date rollover without waiting for a fresh React-side todo mutation.
Update 2026-04-27: `widgetService.ts` now feeds the TODAY + PIN widget from the same shared today-category helper used by todo pickers, so due-today and recurring-today todos no longer disappear from the widget payload.
Update 2026-05-01: `assistantOrchestratorService.ts` now treats native diagnostic `assistantReply/decisionSummary` values such as literal `null` as empty, so malformed Android background results no longer create bogus `null` chat bubbles when rehydrated into the main conversation.
Update 2026-05-01: `assistantOrchestratorService.ts` now hydrates completed native-background replies back into persisted AI chat sessions by trigger id, so Android-direct check-ins no longer appear only in diagnostics/history while missing from the main conversation.
Update 2026-04-27: `assistantOrchestratorService.ts` now persists background reply `memoryUpdates` and `reminderUpdates` alongside surfaced assistant messages, so automatic replies render the same subtle expand controls as foreground chat turns.
Update 2026-04-27: `assistantOrchestratorService.ts` now records the shared native trigger id plus request/response debug exchanges inside background call history, so web AI runs can be correlated with Android poll diagnostics.
Update 2026-04-27: `aiService.ts` now normalizes malformed unified-turn `memoryPatch` payloads such as single-string `recentDecisions`, while `assistantMemoryService.ts` accepts the same drifted shapes as a final persistence guard so durable memory updates from foreground/background turns are not silently lost.
Update 2026-04-27: `assistantOrchestratorService.ts` now records readable background decision summaries, silent reasons, and post-silent side effects in both assistant memory and background call history, while background replies can persist grouped multi-bubble display parts for later chat rendering.
Update 2026-04-27: `assistantTurnService.ts` now skips memory rules and memory snapshots when long-term memory is disabled, while foreground chat omits reminder-summary context when background polling is off so unified assistant turns stop paying unnecessary prompt cost for disabled features.
Update 2026-04-26: `assistantPromptService.ts` now biases the shared assistant baseline toward companionship and continuity-awareness, so background turns prefer short state-preserving check-ins over reflexive silence when the user's thread has gone stale.
Update 2026-04-26: `assistantMemoryService.ts` now exposes narrow append/remove helpers for manually maintained profile and preference memory entries, so the AI panel can manage those lists without duplicating persistence logic in the UI.
Update 2026-04-26: Background AI replies can now surface Android system notifications with exact session/message navigation, while `assistantOrchestratorService.ts` persists replies into the resolved background chat target instead of leaving notification taps without a destination.
Update 2026-04-26: Assistant reminder timestamps are now normalized before persistence, background turns receive explicit local/UTC current-time anchors, and `assistantOrchestratorService.ts` can attach per-message debug sections to surfaced background replies when debug mode is enabled.
Update 2026-04-26: `assistantMemoryService.ts` now truly replaces `activeReminders` instead of merging stale entries back in, so completed reminders disappear from memory after background dispatch.
Update 2026-04-26: Reorganized assistant prompts into a shared `assistant-base` layer plus separate foreground/background mode assets, and tightened the unified turn schema so memory updates are now returned explicitly as part of the main foreground/background turn result.
Update 2026-04-26: `assistantOrchestratorService.ts` now preserves reminder arrays, explicit memory decisions, persona prompts, and dictionary context from the shared background turn instead of collapsing them back into the older single-action shape.
Update 2026-04-26: Added the first Android-agent service layer: `assistantAgentConfigService.ts`, `assistantMemoryService.ts`, `assistantReminderQueueService.ts`, `assistantPromptService.ts`, and `assistantOrchestratorService.ts`, all wired through the shared unified-turn pipeline for foreground and background assistant runs.
Update 2026-04-25: `aiService.ts` now also exposes dedicated edit-log, update-todo, and create-subtask planning flows that return id-plus-patch payloads, letting the unified AI dialog keep create/edit intents separate and apply edits locally through existing save logic. Subtask planning now treats schedule fields as opt-in only and suppresses them unless the user explicitly asked for dates.
Update 2026-04-22: `aiService.ts` now exposes lightweight AI intent classification plus debug-aware chat reply, add-log planning, and add-todo planning so the unified AI dialog can route each turn with only the needed context.
Update 2026-04-22: `aiService.ts` now also exposes single-turn backfill tool planning, debug-oriented request/response capture, abort-signal plumbing, and per-tool-call date planning with latest-log/todo-hierarchy context for the AI backfill dialog.
Update 2026-04-22: `aiService.ts` now accepts persona guidance and optional cached conversation history for unified AI sessions, and aligns OpenAI/Gemini request construction so quick-context and persona settings affect chat, add-log, and add-todo flows consistently.

Update 2026-09-28: `backgroundService.ts` now accepts and persists main-background opacity through 100%.

Update 2026-04-20: `backgroundService.ts` now emits background snapshot events, preloads image switches, and avoids the old 500ms fallback polling loop; `statusBarService.ts` now caches per-image brightness analysis results.

Update 2026-09-28: `navigationBackgroundService.ts` persists independent vertical-stretch settings for modern navigation background images.

Update 2026-04-09: `obsidianExportService.ts` now supports copying referenced log images into a user-defined Obsidian attachment folder during desktop exports.

Update 2026-03-12: timeline styling for normal timeline records is managed by `timelineStyleService.ts`.

## Files
- `aiService.ts`: [Active] - Handles AI integration (OpenAI/Gemini) for text parsing, unified foreground/background assistant-turn requests, persona-aware chat replies, dated AI-planned backfill tool calls, root-todo creation, todo updates, subtask creation, log editing, abort-aware chat requests, narrative generation, named local AI preset persistence/migration, robust non-JSON error capture for debug transparency, and sync-relevant AI preset/config change signaling.
- `assistantBackupService.ts`: [Active] - Builds and restores the unified AI backup block used by JSON export/import and cloud sync, including sanitized AI preset metadata plus chat, assistant-agent, Dream, and background-history state.
- `appearanceBackupService.ts`: [Active] - Builds and restores the unified appearance block for theme presets, custom palettes, backgrounds, navigation decorations, TimePal settings, built-in font choices, and visual style selections. Custom appearance image references are included in cloud manifests.
- `preferencesBackupService.ts`: [Active] - Builds and restores the versioned persisted-preferences block, including Memoir filters and review preference settings, and emits restore/change events for mounted contexts.
- `achievementBackupService.ts`: [Active] - Builds and parses the unified achievement backup block used by JSON export/import and cloud sync, covering bottle meta, rules, rewards, collections, snapshots, redemption history, archived bottles, and bottle action records.
- `assistantAgentConfigService.ts`: [Active] - Persists background assistant runtime settings such as polling enablement, long-term-memory enablement, user-editable random check-in ranges, and the new post-log trigger toggle plus selected activity ids so the AI chat settings panel and native Android service can stay aligned.
- `assistantActionExecutor.ts`: [Active] - Executes assistant-planned create/edit tool calls for logs, todos, and subtasks against local app data, including the reserved `小事` quick-reminder bucket and the reserved `未来` future bucket, returning applied-action snapshots plus the next logs/todos state for UI reuse.
- `assistantLocalSearchService.ts`: [Active] - Runs foreground-only assistant local queries over shared filter-expression and search-all logic, returning bounded structured hits plus compact digests that can be fed back into the next unified assistant turn.
- `assistantMemoryService.ts`: [Active] - Stores structured assistant memory for the Android-first background AI agent, including profile facts, open loops, working summaries, the latest readable decision summary, and active reminders, with explicit replacement semantics for the active reminder list plus narrow helpers for manually appending and removing profile/preference memory notes.
- `assistantReminderQueueService.ts`: [Active] - Persists and queries the assistant's follow-up reminder queue, canonicalizes reminder timestamps, computes due reminders against parsed datetimes, and keeps assistant memory in sync.
- `assistantScheduledTaskService.ts`: [Active] - Stores recurring assistant task templates, reuses shared todo recurrence rules to compute their next trigger time, continuously seeds exactly one linked pending reminder per enabled task for native reminder_due execution, atomically removes the previously triggered reminder before reconciling and creating the next occurrence, and now honors optional monthly `无则月末` fallback behavior for 31st-style schedules.
- `assistantPromptService.ts`: [Active] - Loads shared assistant-base, foreground-mode, background-mode, foreground tool-schema, and memory-rule prompt templates from bundled markdown imports so the unified assistant flow works in both web and packaged Electron builds without runtime asset fetches.
- `assistantOrchestratorService.ts`: [Active] - Runs structured assistant system turns by combining memory, trigger context, reminder summaries, persona/dictionary context, `aiService` inference, reminder writes, readable silent-decision summaries, persisted assistant-message surfacing with optional grouped reply parts, optional Android system-notification emission with exact chat navigation metadata, optional debug-section persistence for background replies, correlated background call history entries that retain the trigger id plus request/response debug exchanges, consistent labels for `log_submitted` turns, and a strict ordinary-conversation fallback that excludes template or assistant-only sessions from background reply persistence.
- `dailyReviewTemplateService.ts`: [Active] - Packages one selected day of logs/todos/daily-review state into a compact writeback data block, ensures or updates the local Daily Review record, and prepares dedicated AI narrative writeback prompts for the ordinary-chat `日报` command outside the generic assistant prompt stack.
- `dreamService.ts`: [Active] - Stores explicit Dream topics and Dream observation entries outside the normal assistant-memory channel, supports topic CRUD, full reset-to-default state restoration, and Dream patch application, migrates the original built-in preset ids forward into the newer four-domain Dream defaults when needed, builds read-only Dream context for ordinary assistant turns, and runs the manual `dream` workflow that alone is allowed to rewrite Dream entries for one explicitly selected month at a time.
- `excelExportService.ts`: [Active] - Exports time logs to Excel format.
- `geminiService.ts`: [Placeholder] - Simple Gemini test service (likely deprecated/experimental).
- `imageCleanupService.ts`: [Active] - Checks unreferenced images with separate log/todo and theme-setting strategies, protects grouped references, and executes cleanup/report generation.
- `imageDownloadService.ts`: [Active] - Saves currently previewed images from shared full-screen viewers, using native `Pictures/LumosTime` writes on mobile and browser download handoff on web/desktop.
- `imageService.ts`: [Active] - Manages local image storage using Capacitor Filesystem (native) or IndexedDB (web). Handles thumbnail generation, native camera file-path saves, explicit content/theme registration, and grouped manifest rebuilds.
- `narrativeService.ts`: [Active] - Generates Daily/Weekly/Monthly narratives using AI.
- `NfcService.ts`: [Active] - Wrapper for Capacitor NFC plugin to read/write tags and receive retained scan/error payloads.
- `obsidianExportService.ts`: [Active] - Exports data to Obsidian markdown files.
- `settingsImageReferenceService.ts`: [Active] - Collects settings-level image references, including custom TimePal assets plus persisted AI assistant/user avatar images, for cleanup protection and sync manifests.
- `syncService.ts`: [Active] - Orchestrates image synchronization between local storage and WebDAV server. Handles deletions and bidirectional sync.
- `weeklyReviewTemplateService.ts`: [Active] - Parses weekly-review template range commands, strictly resolves one of the four supported analysis methods, exposes staged setup prompts for the chat-native `select_range / select_method / ready` flow, locates or creates Weekly Review records for a chosen week, builds compact weekly data-package text from logs/todos/daily reviews, and prepares dedicated weekly-review chat plus AI-narrative writeback prompts from shared TS constants outside the generic assistant prompt stack.
- `todoScheduleColorService.ts`: [Active] - Persists the shared `默认 / 自定义` schedule-type marker palette for Todo schedule views, normalizes per-type HEX overrides, and resolves the five Arrange / Due / Repeat / Done / Trace colors consumed by week and month displays.
- `widgetService.ts`: [Active] - Centralizes widget payload and template helpers, including the TODAY + PIN list payload that stays aligned with shared today-category matching for pinned, due-today, arranged-today, recurring-today, and same-day maybe todos while also mirroring source todo/category snapshots plus recurrence `skipDates`/month-end fallback metadata for native refresh rebuilding.
- `desktopWidgetService.ts`: [Active] - Builds the lightweight Electron desktop-widget route detection, today-task snapshot, and active focus timer snapshot used by the today, month, quick, and timer widget windows, tracks the dedicated `desktop-ai` route plus startup-toggle storage key for the compact AI window, exposes shared enabled-widget parsing for launch-time auto-restore, and stays separate from the Android native widget bridge.
- `achievementBottleStyleService.ts`: [Active] - Defines achievement bottle skin options, including lighter glass palettes and the extended neutral bottle set.
- `timelineStyleService.ts`: [Active] - Manages timeline style themes, defaults, Memoir-specific offset values, and config normalization for shared timeline nodes.
- `themePresetService.ts`: [Active] - 主题预设应用服务，拆分复杂的主题切换逻辑为独立方法
- `customColorGroupService.ts`: [Active] - 自定义色组存储服务，负责 HEX 归一化、去重清洗、增删改查与排序持久化
- `updateService.ts`: [Active] - Checks for app updates from Gitee (primary) or GitHub (fallback).
- `webdavService.ts`: [Active] - WebDAV client implementation supporting Web (Proxy) and Native (Cordova HTTP) environments. Automatically converts Base64 images to ArrayBuffer for proper upload.

- `achievementBottleIconPackService.ts`: [Active] - Stores achievement bottle icon-pack options, dynamic discovery, and stable WebP preview paths for sponsorship settings, preset persistence, and bottle rendering.
- `customStickerZipService.ts`: Parses folder-based and root-level sticker ZIP archives, filters image files, sorts entries deterministically, and caps each imported group at 16 images.
- `uiIconZipService.ts`: Parses UI icon ZIP archives and requires exactly one numbered PNG or WebP image for every icon from `01` through `96`.

## Recently Added (2026-02)
- `themePresetService.ts`: 新增 - 主题预设应用服务，将复杂的主题切换逻辑拆分为多个独立方法

## Recently Added (2026-03)
- `navigationDecorationService.ts`: 支持自定义导航栏装饰上传和存储
- `navigationIconService.ts`: 管理新版导航栏文字、粉色内置方案、多套自定义方案、图片引用及图标下文字显示偏好

> ⚠️ Once the folder I belong to changes, please update me.
> ⚠️ 本文档最后更新：2026-09-25
- Update 2026-10-02: `customStickerAssetService.ts` separates tag sticker groups from general mood sticker pickers while preserving shared storage, synchronization, and image reference protection.
2026-10-03：飞书客户端通过现有 import 入口分页读取账号同步清单，提交明确的删除 ID 和更新记录，校验各操作结果及全部 ID；不在网络失败后自动重发写请求。

2026-10-03：同步清单必须包含来源分类 ID，分类过滤提交给执行端再次校验；不以“被忽略”推断已删除。

2026-10-03：`feishuAutoSyncStore.ts` 原子保存 Log 与按账号隔离的自动同步队列；`feishuAutoSyncService.ts` 从落盘数据构建最终内容，按版本确认结果、核查删除及未知创建、处理分类保护和退避重试。`feishuSyncLock.ts` 协调手动/自动操作及多窗口写入。队列不进入云同步或导出；使用说明见 `docs/feishu-auto-sync.md`。

Update 2026-10-13: `desktopWidgetService.ts` mirrors Electron's authoritative enabled widget types into localStorage. Native restore migrates old preferences once and broadcasts changes so settings reflect widget close actions.

- Update 2026-10-14: `todoScheduleColorService.ts` adds the shared Plan color with backward-compatible defaults.

- Update 2026-10-24: Journal export supports three randomly selected vector covers derived from the supplied HTML, per-export accents and separate layout/content fonts. `journalPdfCoverArt.ts` preserves source SVG geometry. `journalPdfFonts.ts` reads built-in/uploaded fonts and re-encodes transformed WOFF2 glyph outlines before PDF subsetting; rendered Chinese checks cover all six built-ins and an uploaded font.

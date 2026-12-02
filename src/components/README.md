# Components Directory

Update 2026-11-30: The two-column Todo week grid grows to fit each row's tasks in all-items mode and scrolls as a whole.

Update 2026-11-30: Full-screen display settings for the Todo list, Bento week, and month views hide the mobile bottom navigation until the settings close.

Update 2026-11-30: The Chronicle todo sidebar hides abandoned tasks and pending children of abandoned parents. The schedule canvas hides their plan blocks and stale blocks from deleted tasks while preserving actual records.

Update 2026-11-30: The shared header uses the standard background on goal details and respects the transparent title bar setting on the goal overview.

Update 2026-11-27: The legacy goal editor rejects invalid or reversed calendar ranges. The timeline routes retained legacy goal links into their migrated v2 containers.

Update 2026-12-02: TodoView keeps the weekly FOCUS row visible when the selected week has no focus items and offers a direct create entry.

Update 2026-11-27: Goal detail uses a selectable phase chart for habit adherence, displays explicit time-limit balances, and lets the whole milestone row toggle completion.

Update 2026-11-26: GoalV2Editor labels each progress-item field and separates checkpoint names, date ranges, and automatically allocated quotas into a compact responsive layout.

Update 2026-11-26: Goal metric trend charts keep a fixed-size endpoint dot outside the stretched SVG and omit the explanatory dashed-line caption.

Update 2026-11-25: TodoBentoWeekView keeps an icon switch beside the month or FOCUS label, including for empty weeks; TodoView matches single-column focus rows to normal todo entry styling.

Update 2026-11-25: `DesktopTodoMonthView` keeps the month rail on the grouped planning list; clicking a date no longer opens a day-detail panel.

Update 2026-11-24: `GoalV2Editor` supports only boolean and staged manual milestones. Duration targets use decimal hours. Goal usage guidance appears only on the overview through `FeatureHint`. The frontend demo handoff is in `docs/design/goal-frontend-demo-brief.md`.

Update 2026-11-24: `MainLayout` reads and clears `goalV2DetailId` from `NavigationContext`, so the shared return button and the goal-detail route use the same owner state.

Update 2026-11-24: `ScopeGoalList` is shared by the scope index and detail screens so both render only evaluator-backed v2 goal containers.

Update 2026-11-23: `GoalV2Editor` adds date presets, parent-todo search/category filtering, leaf-task previews, optional milestone due dates and weekly/monthly checkpoint generation.

Update 2026-11-23: Weekly/monthly goal review snapshots report period habit keep rates and behind-schedule checkpoints.

Update 2026-11-23: `GoalV2Editor` provides validated three-layer goal creation and editing for weighted log, todo, habit and milestone items.


Update 2026-11-23: `GoalV2Editor` previews matching log records and accepts duration targets in decimal hours or minutes while persisting seconds.

Update 2026-11-23: Goal habit calendars distinguish expected days from days without a scheduled check-in.

Update 2026-11-23: `SearchView` includes v2 goals, progress-item names and milestone-stage names in global search.

Update 2026-11-23: `GoalV2Editor` edits checkpoint windows with digit-only dates and validates positive targets plus non-overlapping limit phases before saving.

Update 2026-11-24: Goals reuse the original domain navigation slot. Tags and domains share the Index page, with icon-only batch-management controls; the Goals submenu opens the grouped overview and standalone tabbed details.

Update 2026-11-22: `TodoScheduleAssignModal` hides the bottom navigation while open. Its `New` tab creates an unlinked `quick` todo in the reserved `小事` category, so category and activity-tag selection are omitted.

Update 2026-11-20: Todo schedule titles in Bento, month cells, day details, and multi-day agendas use current task completion for strikethrough. Trace bars and linked time-block task names show the same status.

Update 2026-11-20: Android system long screenshots prioritize the standalone Bento time axis over the adjacent Todo and quick-color panels when both can scroll.

Update 2026-11-20: `PrivacyText` renders equal-length examples for todo titles, notes, daily checks and their groups. `PrivacyInput` and `PrivacyTextarea` mask editor values and stay read-only in privacy mode, leaving source drafts intact. Todo/daily-check lists, associated rows, calendars, drag previews, scene cards and daily-check SVG sharing use this presentation layer.

Update 2026-11-19: `DetailTimelineCard` saves the selected calendar mode locally for each tag, scope, category, and filter. Image counts no longer drive the calendar mode.

Update 2026-11-18: `AddLogModal` keeps its scrim unblurred and disables record-opening entrance animations on desktop, preventing a sharpness snap or panel motion over gallery and multi-day views; the mobile bottom sheet animation remains enabled.

Update 2026-11-15: The global stylesheet hides the entire `BottomNavigation`, including custom backgrounds and decorations, while a Memoir input has focus. It restores automatically on blur or when the comment form is removed.

Update 2026-11-12: `TodoScheduleDateNavigation` offers six day-count presets from 5 through 10 when enabled; Todo multi-day only enables this footer on wide screens.

Update 2026-11-12: The multi-day hour gutter is a fixed-width sibling outside all horizontal scrolling. Date headings, agendas and time blocks use linked native horizontal scrollers, replacing scroll-event counter-transforms and dynamic clipping. Vertical scrolling keeps hour labels and time blocks in the same container.

Update 2026-11-12: Multi-day horizontal, time, agenda and planning-rail scrollers disable native elastic overscroll so edge swipes keep date columns and hour labels rigid. Nested vertical scrollers disable only vertical overscroll, allowing horizontal gestures to reach the shared date scroller.

Update 2026-11-12: `TimelineMultiDayView` clips date, agenda and time bands at the pinned 32px gutter without covering custom backgrounds. Its view-only mode disables task/review activation, time-block editing and drops, and both resize dividers while preserving scrolling and rail browsing controls. `TimelineScheduleCanvas` cancels active edits and rejects imperative drops when read-only.

Update 2026-11-12: `MainLayout` restores standard title backgrounds for review, newspaper, On This Day and achievement subpages from every primary entry point. Todo planner header suppression no longer hides subpage headers, and the achievement header remains visible from the archive. Render regressions cover entry points, scrolling, appearance settings and returning to the primary surface.

Update 2026-11-12: `HeatmapCalendar` exposes named header, grid and day elements so daily-check detail can bound desktop cell height and keep month navigation clear of manual backfill controls.

Update 2026-11-12: `MainLayout` hides the shared header quick-sync button while the achievement bottle is open, leaving its back button separate from the persistent desktop cloud-sync entry.

Update 2026-11-12: All four Todo planners share `TodoScheduleToolbar` (44px, 28px controls) and `TodoScheduleDateNavigation`. Clicking the original period label opens the existing `TodoDatePickerModal`, preserving its date/month quick-jump appearance. Multi-day count presets use its optional footer. Desktop month navigation spans the full workspace above its sidebar. Multi-day still reuses compact agenda/review rows and the Bento canvas.

Update 2026-11-12: Multi-day controls and weekday/date headings now use compact 32px/36px rows, with a compact page action bar and smaller review/check spacing. `BottomNavigation` exposes an explicit Timeline reselection callback and three mode dots; native mobile taps are verified through two full timeline/Bento/multi-day cycles.

Update 2026-11-12: `TimelineMultiDayView` uses aligned agenda/review, collapsible daily-check and time-block bands. `TimelineMultiDayPanels` pins distinct daily/weekly/monthly review folios beneath task lists. `TimelineBandDivider` supports guarded long-press and keyboard resizing; the time band still reuses Bento's `TimelineScheduleCanvas` gestures and editors.

Update 2026-11-11: The settings assistant renders complete goal hierarchy and achievement rule previews, with explicit confirmation, cancellation and conditional undo. The isolated settings renderer exercises both flows and captures desktop/mobile views.

Update 2026-11-10: `TimelineMultiDayView` combines dated todo columns with embedded `TimelineScheduleCanvas` instances under one vertical scroller and shared zoom. `CalendarWidget` supports a toolbar-only header for this layout. Custom day counts keep dates, todos and time columns horizontally aligned.

Update 2026-11-10: Wide-screen navigation keeps its configurable shortcut group anchored above the footer, so changes to page-specific secondary menus do not move shortcut controls. The desktop month calendar fills the available grid beside a translucent schedule rail, while nested todo cards keep their parent column width.

Update 2026-11-10: `DesktopTodoMonthView` places the schedule rail in a full-height right grid column spanning the month toolbar and calendar rows; collapsing the rail restores the single-column calendar layout.

Update 2026-11-10: The main-app AI chat shell is inset beside the persistent desktop navigation and tracks the expanded/collapsed rail width; phone chat and the separate desktop AI widget retain their existing viewport bounds.

Update 2026-11-10: Desktop primary and shortcut navigation closes the main-app AI overlay before switching views, so the newly selected page is immediately visible and clickable.

Update 2026-11-10: Wide-screen floating-button background options use the same compact tile scale as achievement bottle icon packs; narrow-screen sizing is unchanged.

Update 2026-11-10: Gallery cards keep their chronological DOM order in CSS masonry columns, using three columns on wide screens and the original two-column flow on narrow screens.

Update 2026-11-10: The desktop rail stays clickable above settings and custom-filter surfaces, uses a single-column shortcut list with hidden scrollbars, and defaults to AI, statistics, achievements, daily checks and review overview. Favorites, search, filters, gallery, principles and nodes can be enabled in Preferences.

Update 2026-11-09: Desktop root title bars yield to the workspace rail. Desktop global tools include statistics, search, filters, gallery, review overview, principles, nodes and AI. Shortcut settings routes open their requested subpage directly. The rail hides scrollbars and keeps its brand on one line. `DesktopTodoMonthView` uses the original week-paged desktop calendar, advances one week per wheel gesture, and retains month jumps, color/filter controls and planning/day-detail sidebars. Offscreen calendar and full-app smoke runners verify wide/narrow layouts in disposable profiles.

Update 2026-11-09: Activity setup previews now show complete systems through four section tabs and visible category/task hierarchy. The isolated renderer checks unchanged activities/scopes/tasks, exact change markers, optional adjacent emoji/uiicon, subtask depth, associations, keyboard switching and legacy full-preview hydration before conditional confirm/undo. Desktop/mobile screenshots cover each section.

Update 2026-11-09: `ImmersiveTimer` marks its desktop lifetime on the document root. `DesktopTitleBar` observes this state alongside the resolved app theme, keeping both the drag strip and native caption controls black during immersive timing and restoring the current theme on exit or submission.

Update 2026-11-09: `AppIcon` replaces the letter placeholder in desktop navigation and the native caption with the existing selected application icon. It refreshes after icon selection, appearance restore and cross-window storage events, with the packaged icon as a fallback. Background-enabled Memoir review cards expose a desktop sizing marker while preserving timeline flow.

Update 2026-11-09: The isolated settings renderer also seeds actual shipped default categories, scopes and tasks. The real preview/confirm/undo buttons handle shared `study`/`dev` IDs across entity types, preserve task/activity associations and leave historical logs and original IDs unchanged.

Update 2026-11-09: `DesktopTitleBar`, mounted at the renderer entry independently of provider hydration, portals a draggable paper wordmark above the main Electron app. It follows resolved light/dark theme changes and dims on window blur. `desktopWindow.css` reserves a separate content viewport so settings, focus and immersive overlays cannot cover native caption buttons. Browser and widget renderers remain unchanged.

Update 2026-11-09: The isolated settings renderer exercises a malformed clarification after successful skill/structure/icon reads, verifies automatic format correction in the same user turn, and checks that diagnostics retain all three model calls plus the validation failure without modifying setup data.

Update 2026-11-09: `TimerFloating` anchors bounded desktop timers inside the workspace and keeps actions visible across views; icon/detail/cancel/finish controls have keyboard-accessible labels. Tag-duration and cross-day year calendars use the same month columns in color and value modes, preserving day widths while allowing extra label height. The detail renderer checks actual cell widths before and after both toggles.

Update 2026-11-09: `AIBackfillChatModal` waits for review/achievement hydration before activity setup and supplies local filter, goal, achievement, app-rule and review dependencies. The isolated renderer verifies that a name rule added after setup blocks the actual undo button and leaves data and plan status unchanged; removing the dependency allows ordinary undo.

Update 2026-11-09: `ResponsiveTodoMonthView` selects `DesktopTodoMonthView` at 1200px and keeps `TodoMonthView` on narrow screens. The desktop workspace reuses the native month-widget calendar and sidebar models with main-app save and quick-action callbacks. It supports one-week wheel paging, month jumps, shared color settings, full hidden/display filter and preset management, type-specific drag moves, schedule locking, category coloring and complete day details including overflow entries.

Update 2026-11-09: The isolated settings renderer now checks a synthetic system with 6 categories, 70 activities, 4 scopes and later task records. One requested context read reaches all 85 records over 3 pages before the mocked model replies; normal proposal/confirmation/scene regressions remain in the same smoke flow.

Update 2026-11-09: The settings assistant now offers `规划时间块场景`. Main-app conversations render persisted scene proposals with explicit confirmation, cancel, retry and conflict-aware undo. Existing activity-system proposals retain their route. The isolated renderer verifies actual plan controls, overnight persistence, scene events, session remount and native widget payload references using synthetic data and a mocked model.

Update 2026-11-09: `MainLayout` persists desktop navigation collapse state; `DesktopNavigation` supports a 72px icon-only rail with accessible names and native hover titles. `DesktopViewMenu` portals the active page's existing view-switch callbacks into that rail. `CalendarWidget` exposes desktop toolbar/week-strip markers so the timeline header fills both split panes. Desktop timeline actions are inline, and mobile floating controls retain their narrow-screen behavior.

Update 2026-11-09: The settings template offers guided activity-system onboarding. It shows dual-icon and relationship previews, requires a confirm button, restores local operation results, and offers cancel/retry/undo. `TodoDetailModal` displays and retains an existing todo's own emoji/UI icon when saving edits. Isolated renderer checks use real confirmation UI and IndexedDB with a mocked model gateway.

Update 2026-11-08: New chat offers the read-only `设置助手` template. It restores its template identity, routes before ordinary write commands, uses a dedicated cancellable turn adapter, and renders allowlisted help-page links. Its composer offers settings/goal/scene queries. `node scripts/test-settings-assistant-renderer.mjs` verifies the actual dialog/composer/Markdown/turn components in isolated desktop/mobile renderers with synthetic data and a mocked model gateway.

Update 2026-11-08: `DesktopNavigation` provides the persistent wide-screen rail, honors module visibility/default index preferences and protects existing editor save/back flows. `MainLayout` switches to the desktop workspace at 1200px; `BottomNavigation` remains the narrow-screen navigation. `DesktopTodayPanel` displays actual daily records and provides existing add-record/timeline actions on screens from 1440px.

Update 2026-11-04: `AddLogModal` and the active timer use icon-only completion actions beside a quick-create plus button. `TodoAssociation` opens `TodoQuickCreateModal`, reuses `AssociationOptionGrid` and `TagAssociation`, persists through the existing todo manager, and immediately selects the new task. Cancel/Escape/Android back dismiss only the creation dialog. Run `node scripts/test-todo-quick-create.mjs` after building for isolated desktop/mobile/narrow-screen creation and submission checks.

Update 2026-11-04: AI chat application results offer separate `全部撤回` and `撤回计划` controls. Full undo reverses all still-applied local tool actions in that reply, including todos and Plans; Plan-only undo retains todos and appears only for applied actions whose Plan blocks still exist, excluding deleted/converted actual records. Foreground candidate assembly includes nearby cross-date Plans; Plan keyword/date queries survive foreground routing; rescheduled cards retain their task titles.

Update 2026-11-04: AI chat error formatting reports sanitized failures not already captured by the request service and recognizes Android end-of-stream interruptions as network failures. Manual long-term-memory saves wait for chat-storage migration and retain the draft/composer after persistence failure. Ordinary foreground turns keep generated replies and successful actions when memory/reminder updates cannot be saved, showing a storage notice and retaining pre-change reminder snapshots for retry rollback.

Update 2026-11-04: `FloatingMenuButtonEditor` customizes each of four slots' action, visibility, order and icon, with shared CustomSelect controls and UIIcon/Lucide previews. `AIBackfillChatModal` handles explicit composer-focus requests by entering the conversation, closing tool overlays and waiting for input mounting/window activation while preserving the draft.

Update 2026-11-04: `TodoQuickActionsModal` and the persistent `TodoDetailModal` header offer `独立为主任务` for subtasks. `AppRoutes` also wires the action in timeline quick menus. Promotion preserves live inherited metadata and local detail edits, clears hierarchy state, and unlocks main-task controls without autosave relinking. Run `node scripts/test-todo-parent-unlink.mjs` after a production build for isolated desktop/mobile interaction checks and Chinese-font screenshots.

Update 2026-11-03: `FloatingWindowPreferences` exposes the Android floating quick menu as a device-local, default-off switch marked 开发中. Enabling requires explicit confirmation; disabling restores classic mode immediately, and neither action enables the bubble itself.

Update 2026-11-03: `AppRoutes` applies tag batches with no migrations by saving categories directly, preserving reference data and avoiding unrelated native migration refreshes.

Update 2026-11-03: Timeline Plan actions show their current date/time and open `TimelinePlanTimeEditor` in the same sheet. The editor previews non-cumulative 15/30/60-minute delays, accepts YYYYMMDD/HHMM entry, retains duration when changing start time, and supports keyboard avoidance, focus containment, Escape and Android back. Saving revalidates the live plan and recurring lock before updating only its time range.

Update 2026-11-03: `TodoQuickActionsModal` offers subtask creation for active ordinary root tasks. `TodoSubtaskQuickPanel` replaces the sheet with existing children and continuous append-only title entry, collapses completed/abandoned children, retains drafts on return, and supports IME input, visual-viewport keyboard avoidance, focus containment and Android back.

Update 2026-11-01: `DetailTimelineCard` uses white date numbers on keyword-colored calendar cells, retaining gray dates for uncolored cells and sticker cells.

Update 2026-11-01: `FocusImageAttachments` saves gallery/camera photos locally for running sessions, shares preview/deletion controls, retains failed-to-load references, and tracks saves across view remounts. Its renderer harness checks restoration, cleanup protection and completion before publication.

Update 2026-11-01: `DetailTimelineCard` applies a shared 35% white overlay to keyword calendar color segments and legend swatches, keeping date text and sticker rendering unchanged.

Update 2026-10-30: `SyncProgress` follows the existing rounded toast surface, with a single-row stage/count layout, subtle stone colors and a thin image progress track. Its live progress and cross-view visibility remain unchanged.

Update 2026-10-30: `SyncProgress` keeps cloud-sync stages visible across views in a non-blocking status strip. Image transfers expose settled/total counts; data transfers and verification show their current stage without estimated percentages. Existing completion/error toasts remain authoritative.

Update 2026-10-29: Todo quick actions place an execution-label shortcut beside Pin, using the shared label picker and showing its selection count. Both todo and timeline shortcut hosts persist changes immediately and keep the sheet open when dismissing the nested picker.

Update 2026-10-29: `TodoExecutionTagPicker` opens a portaled `TodoExecutionTagModal` for reusable label selection and management. Labels and categories can be renamed; labels can move between categories. Deleting a used label shows the affected task count before unlinking; deleting a category moves its labels to the custom folder. The modal contains focus and handles Escape/Android back.

Update 2026-10-29: `TodoExecutionTagPicker` adds optional execution tags to todo details and drafts. Presets cover energy, scene, and time, while custom tags remain free-form; tags are stored separately from linked activity tags and are included in assistant context.

Update 2026-10-27: Selecting an arrange or deadline date in todo details, list/week/month quick actions, or timeline-launched quick actions opens a shared panel for adding a same-day plan block and/or a source-date reminder. Plan times use four numeric HHMM digits and save a plan linked to the current persisted todo; reminders reuse `TodoReminderModal` and retain its permission and calendar-sync behavior. Saving either editor returns to the panel so both can be configured. Portaled dialogs support focus containment, Escape and Android back without dismissing the underlying todo.

Update 2026-10-26: The detail-statistics renderer harness now exercises real tag and category pages, rather than only chart persistence callbacks. It checks switching either cross-day/tag-duration display mode and unmounting before the 300 ms tag edit delay, serialized reentry, independent cards and both category-calendar modes.

Update 2026-10-25: Cross-day and ordinary tag/category/record duration calendars share five stronger heat shades while retaining palette sequences. Recorded-value bounds use the complete selected range, missing dates remain neutral and date markers are no longer dimmed with the cell background. Browser checks verify rendered shade separation as well as existing numeric label fitting and title-row toggles.

Update 2026-10-25: `ErrorReportModal` connects automatic errors to `FeedbackReportModal`, retaining the error message and copyable user/event IDs, with delivery status and retry support.

Update 2026-10-24: `ColorPalettePicker` shares the existing circular built-in colors and reactive custom color group between schedule color settings and journal PDF export.

Update 2026-10-24: `TodoMonthView.tsx` reads its unchanged detail badge order, labels and tones from `todoScheduleLabels.ts`, shared with journal PDF agendas.

Update 2026-10-23: Duration calendar cards offer a top-right color/duration mode switch persisted per card. Duration mode keeps the color grid and adds small, undimmed h:mm/minute labels below each date; empty dates use a dash. Shared category, tag and scope/filter duration calendars use the same control.

Update 2026-10-23: Custom trend charts suppress the browser focus outline while keeping the selected-point marker, date readout and keyboard navigation. The renderer harness captures the mobile chart while focused.

Update 2026-10-23: `stats/InteractiveTrendChart.tsx` gives custom detail-statistics trends a persistent date/value readout, full-width click/tap selection, previous/next controls and keyboard navigation. `ActivityAttributeStatistics.tsx` shares it across category, tag, scope/filter record-duration and numeric cards, includes all selected dates instead of truncating at 14 records, and displays zero-duration days without inventing missing numeric measurements.

Update 2026-10-18: Abandonment markers use a Ban icon and date without a text status label. Quick actions place abandonment/restoration and deletion in one two-column row; detail controls use `放弃` / `恢复`.

Update 2026-10-18: Todo details and shared quick actions offer `放弃任务` / `恢复待办`. Details autosave an editable abandonment date; quick actions display its timestamp and suppress completion/reminder actions while abandoned. List and associated-task rows distinguish abandonment from completion. The closed-task display switch covers both states; `test-todo-occurrence.mjs` verifies mutual exclusion, dated autosave and restore interactions.

Update 2026-10-18: `FilterExpressionInput` provides the shared expression field and syntax hint for `AutoCheckItemEditor` and `FiltersSettingsView`; spaces/AND, same-field OR and standalone exclusions use the common filter parser.

Update 2026-10-18: `TodoReminderModal` offers per-source opt-in system calendar sync on supported Android packages, requests calendar permission only on explicit enable, preserves local reminders when disabled, and allows calendar-only saving when application notifications are denied. The renderer harness covers permission recovery, persistent toggles and light/dark layouts.

Update 2026-10-18: `TodoQuickActionsModal` mounts its sheet and title/note/date/category editors through a body portal. This escapes isolated todo-page stacking contexts so the backdrop covers bottom navigation, matching the global AddLog overlay behavior; the reminder portal remains above the sheet.

Update 2026-10-18: Arrange/due quick-action card headers expose an icon-only reminder bell when the source date exists. Configured bells change icon color only, with a transparent background and a compact hit area contained in the header in light/dark modes; tapping reuses `TodoReminderModal` without activating the date header or closing the sheet. Todo list and timeline launchers share the latest-state save handler.

Update 2026-10-18: Reminder times use AddLog-style numeric hour/minute segments, select on focus and advance to minutes after two hour digits. The renderer harness types all four digits through Chromium's text insertion and checks focus, replacement and valid ranges; no native time picker is used.

Update 2026-10-17: `TodoReminderButton` appears beside arranged/deadline dates for incomplete named todos. `TodoReminderModal` reuses date-picker paper surfaces, custom date/time selection, permission status, nested hardware-back handling and dark-mode actions. `TodoDetailModal` autosaves source-relative settings and clears settings when dates are removed. Run `node scripts/test-todo-reminders.mjs` after a production build for dialog/persistence interactions and Chinese-font responsive screenshots.

Update 2026-10-16: Todo quick actions complete or undo a dated occurrence, with a date picker when the entry has no valid date. Week/month callbacks retain the selected date. Todo detail autosave preserves occurrence history and exposes series end/restore. `node scripts/test-todo-occurrence.mjs` checks actual interactions and Chinese-font mobile/desktop captures.

Update 2026-11-25: `ReferenceDeleteModal` shows todo migration targets under their todo category headings while keeping flat scope targets unchanged; search retains only categories with matching results.
Update 2026-10-16: `ReferenceDeleteModal` uses an in-dialog migration picker with fixed search, parent-child rows collapsed by default, contextual search results that automatically expand matching groups, and selected paths. `node scripts/test-reference-delete.mjs` verifies default collapse, explicit expansion, selection, back navigation, empty/stale targets and mobile/desktop layouts.

Update 2026-10-16: `AppRoutes.tsx` assigns stable period-based identities to fallback weekly/monthly reviews so unrelated route renders keep the same editor draft until it is saved.

Update 2026-10-14: `WidgetSlotEditorModal` applies preferred activity-to-scope rules to timer drafts and offers clickable scope suggestions when automatic association is disabled. Verify configuration, saved scopes and preference changes with `node scripts/test-widget-scope-renderer.mjs`.

Update 2026-10-11: `AddLogModal` uses `useNoteFocus` for instant note jumps and short-lived correction after keyboard viewport movement, resizing and native container scrolling; manual navigation or typing cancels correction. The note renderer harness covers first-tap positioning and cancellation in the actual modal.

Update 2026-10-11: `DetailTimelineCard` uses Lucide `Orbit` in place of the bracket glyph in node history metadata.

Update 2026-10-11: `__tests__/nodeRendererHarness.tsx` verifies category-local manual node creation, empty/uncategorized groups, name validation, cancellation/back keys, search reset, unchanged records and reload persistence, with mobile/desktop form screenshots.

Update 2026-10-11: `DetailTimelineCard` lets users collapse linked reviews beside the section title, initially renders up to ten cards and adds up to ten per “查看更多” click. Reopening reviews or switching entity/period resets the batch; record history stays visible below. `__tests__/nodeRendererHarness.tsx` covers batching, collapse, period filtering and mobile/desktop layouts.

Update 2026-10-11: `CardBackgroundSelector` and managed images in `IconRenderer` load original theme assets directly, without thumbnail file dependencies.

Update 2026-10-11: `NodeTextEditor` reuses `NoteAutocompleteTextarea` for guide answers, preserving node shortcuts, inline ghost suggestions, Tab/touch acceptance and IME protection. `ReviewGuideTab` forwards full log history from daily, weekly and monthly views.

Update 2026-10-11: `stats/CheckView.tsx` memoizes rendering, shares one annual week layout across habits and defers offscreen card layout. `__tests__/checkStatsRendererHarness.tsx` covers native mobile scrolling, year arrows, fresh cached totals and week/month/desktop layouts.

Update 2026-10-10: `NoteAutocompleteTextarea` calibrates WebView system text zoom with a hidden 100px probe before copying computed font size and line height. This prevents 110% Android text zoom from being applied twice to the ghost layer while preserving user font settings. Regression checks emulate zoomed computed metrics and compare placement to the native caret.

Update 2026-10-10: Note autocomplete, all text clouds and the high-frequency word picker use `useTextDictionary`, including live node names/aliases. The personal dictionary editor continues to display only manually entered words.

Update 2026-10-09: `NoteAutocompleteTextarea` reacts to personal dictionary changes. `ActivityAttributeStatistics` protects personal terms in note, attribute and conditional clouds, and `WordCloudSettingsEditor` uses the same terms for its high-frequency picker. Browser coverage lives in `__tests__/personalDictionaryRendererHarness.tsx`.

Update 2026-10-09: `NoteAutocompleteTextarea` suppresses mobile text inflation for both the native input and ghost layer, preserves fractional widths and text-shaping properties, and refreshes after font loading. The completion action is a borderless `Tab` label on desktop and mobile; the browser regression compares ghost placement to actual native caret pixels.

Update 2026-10-10: `AddLogModal` places the note input near the visible scroll area's top for Total Time shortcuts and automatic focus, and realigns it after keyboard viewport resizing.

Update 2026-10-09: `NoteAutocompleteTextarea` adds one history-based inline ghost suggestion to record notes. Tab or the touch button accepts it, Esc dismisses it, and IME composition suppresses it. Text, caret/ref, scrolling and buffered blur commits stay native; `AddLogModal` and `ModalManager` supply history and activity context.

Update 2026-10-09: `ActivityAttributeStatistics` exposes settings on each attribute/note word cloud and inside the card editor. `WordCloudSettingsEditor` supports manual phrase/stop-word entry, ordered high-frequency selection, removal, and immediate per-card persistence; conditional text slices share their parent card's rules.

Update 2026-10-07: `DetailTimelineCard` renders linked daily/weekly/monthly review answers as independent filtered cards above the Log history, keeps Log date grouping Log-only, and uses accessible non-button row containers so inline node links do not create nested buttons; `NodeTextEditor` remains shared by all review and Log text input.

Update 2026-10-07: `NodeTextEditor` is shared by review answers and note editors for bracket insertion, caret restoration and live node suggestions. Review text answers render wiki links as clickable nodes.

Update 2026-10-07: `NodeMergePanel` lets users search/select another node and explicitly choose either primary, preview the unique record count, cancel or confirm. It supports Escape/hardware back and keyboard primary selection. Node details commit pending edits and invalidate stale AI output before merging.

Update 2026-10-07: AddLogModal places a node bracket shortcut beside Note. It wraps selected text or inserts/completes brackets at the caret, preserves selection on mouse interaction, and restores input focus/caret after React updates.

Update 2026-10-07: AddLogModal places a FeatureHint beside the node bracket shortcut. It explains node entry points, link syntax, node details, aliases, categories and common tracking scenarios.

Update 2026-10-07: `NodeCategorySelect` replaces native node classification selects with a compact searchable popover, selected checkmarks, keyboard navigation, Escape/outside close and focus return. Directory, details and capsule management share it.

Update 2026-10-07: `NodeText` displays the left-hand alias in `[[alias丨node name]]` and resolves navigation by the canonical name. `NodeCategoryCreator` provides inline category creation in both node directory and details. Draft/saved-note suggestions preserve the matched alias in link text.

Update 2026-10-06: `NodeText.tsx` renders wiki links in ordinary and checklist notes. `NodeSuggestions.tsx` offers saved-log association; `NodeNoteSuggestions.tsx` matches names/aliases below backfill drafts and converts text only on click. `NodeDetailOverlay.tsx` uses the tag-detail title bar and unwinds node history before the underlying view. Run `node scripts/test-nodes-renderer.mjs` after building for mobile/desktop checks.

Update 2026-10-06: AI quick-add backfills forward custom attribute values into the shared executor. `AIBackfillChatAppliedActionRenderer.tsx` reuses `ActivityAttributeSummary` to display live saved attributes and original snapshots after undo; clearing live attributes does not restore stale snapshot values. The isolated `aiLogAttributesRendererHarness.tsx` checks desktop/mobile rendering, editing, clearing, undo, and old actions.

Update 2026-10-06: `RecordStatistics.tsx` reuses statistic cards for filter/scope details with only record duration and notes. `ActivityAttributeStatistics.tsx` shares chart-specific range validation, supports all-time summary/rhythm cards, preserves explicitly empty card lists, and allocates weekday/hour heatmaps across elapsed hours.

Update 2026-10-05: `FeedbackReportModal.tsx` keeps feedback and user IDs visible until closed, supports individual/combined copying, and handles keyboard focus plus Android hardware back.

Update 2026-10-05: UI icon renderers, selectors, and theme previews subscribe to asset hydration as well as theme switches. Failed image state resets when the theme or resolved source changes.

Update 2026-10-05: `CardBackgroundSelector.tsx` contains individual preview-loading failures and rejects stale group/editor requests after refresh, close, or unmount.

> Update 2026-10-04: `TodoQuickActionsModal.tsx` pairs duplicate with main-task association. `TodoParentPickerModal.tsx` provides category filters, title/note search and back dismissal for eligible leaf tasks, using the same mobile bottom alignment, safe-area spacing and rounded corners as the quick-actions sheet. Its height is captured from the outer sheet on opening and stays fixed across filtering, with a scrollable results area. Run `node scripts/test-todo-parent-link.mjs` after a production build to verify actual renderer interactions and narrow-screen layout.

> Update 2026-10-04: `BufferedTextarea.tsx` buffers long text locally and commits on blur, exit, or backgrounding. TimePal quotes and AI persona prompts use it; `ReviewView/ReviewNarrativeTab.tsx` delegates saving to review drafts and no longer allocates empty debounce timers.


- Update 2026-10-03: `FeishuConnectionPanel.tsx` shows personal-app creation and calendar authorization as separate pending stages, with buttons to reopen the official confirmation page. It requests no application credentials.

- Update 2026-10-02: `FeishuConnectionPanel.tsx` keeps the OAuth connection button visible while status loads, the service is unavailable, or the account is disconnected; pending and connected states expose cancellation/disconnection.

- Update 2026-09-30: `MainLayout.tsx` includes Scene in the shared transparent-title background path, allowing its header and content to use one continuous navigation image.

- Update 2026-09-28: `NavigationDecorationDebugger.tsx` and `BottomNavigation.tsx` provide a persisted 10–300% vertical-stretch control for new navigation background images, while legacy navigation decorations remain unchanged.

- Update 2026-09-28: `BackgroundSelector.tsx` lets main-background opacity span 0–100% and presents the corresponding slider endpoint.

- Update 2026-09-27: `LazyViewRecoveryBoundary.tsx` refreshes the current tab once when a lazily loaded view hits Vite's stale optimized-dependency error, then renders its supplied fallback to prevent reload loops.

- Update 2026-09-26: `CardBackgroundSelector.tsx` adds multi-image card-background groups, alignment, deletion, and opacity controls to the sponsorship style tab; `useCardBackground.ts` resolves stable carousel backgrounds for supported card views.

- Update 2026-09-26: `BottomNavigation.tsx` no longer follows the title-bar transparency setting; legacy navigation retains its surface while new-mode background images continue to render independently.

- Update 2026-09-26: `NavigationBackgroundSelector.tsx` keeps both navigation setting switches visible in dark mode with an outlined track, distinct enabled state, and light thumb.

- Update 2026-09-20: `ActivityAttributeStatistics.tsx` presents tag-wide statistic cards, including tag duration, notes, and custom attribute sources.

- Update 2026-09-21: `ActivityAttributeStatistics.tsx` accepts restricted sources so category details can reuse the same cards for category duration, notes, and second-level activity choices.

- Update 2026-09-20: `KeywordColorSequenceModal.tsx` provides the shared centered modal for enabling and selecting keyword color sequences.

- Update 2026-09-20: `ActivityAttributeStatistics.tsx` keeps numeric trend area fills subdued so the trend line remains legible; `ChartPaletteSelector.tsx` provides UTF-8 Chinese labels across chart and keyword palette settings.

This directory contains the reusable React components for the application. They are categorized by their primary function.

- Update 2026-10-01: `ImagePreviewModal.tsx` now accepts ordered attachments and their selected index, using native swipe/desktop navigation for sibling images and width-fit vertical scrolling for long images; `AddLogModal.tsx`, `TimelineItem.tsx`, and `GalleryView.tsx` pass only the active record's attachments.
- Update 2026-09-17: `AddLogModal.tsx` now uses equal flexible side columns and a centered fixed-width separator with title-height compensation, keeping the time range aligned as the modal width changes.

- Update 2026-09-12: `FeatureHint.tsx` provides reusable contextual help triggers with consistent modal styling and per-hint localStorage dismissal; the first integration is beside Activity attribute keyword-source settings.

- Update 2026-09-12: `TodoBentoWeekView.tsx` and `TodoMonthView.tsx` constrain nested flex scroll containers and contain touch overscroll to prevent Android WebView viewport-edge clipping on Huawei P70-class devices; schedule surfaces no longer add a backdrop-filter layer over scrolling content.

- Update 2026-09-09: `CustomSelect.tsx` supports optional portal-rendered dropdowns with viewport-aware positioning for selectors inside clipped overlays; existing selectors retain their inline behavior.

- Update 2026-09-09: `TodoMonthView.tsx` now supports mutually exclusive no-filter, hidden-filter, and display-filter modes. Display-filter presets can be created, edited, deleted, quickly selected, and persisted locally without affecting week/list views or global filters.
- Update 2026-09-12: `TodoMonthView.tsx` places the month filter section above cell-height settings in the month-view settings popup while preserving existing filter and preset interactions.

## Core UI
- Update 2026-08-26: `TimerFloating.tsx` now receives Routine-linked scopes and renders `%领域` alongside `@待办` in active timer previews.
- Update 2026-08-26: `ModalManager.tsx` keeps the floating timer's Routine association context when rendered above modals.
- Update 2026-08-26: `AppRoutes.tsx` coordinates atomic activity-reference migration for tag deletion, including active sessions, achievement rules, local filters, native app rules, scenes, and widget templates.
- Update 2026-08-25: Activity attribute fields now use compact association-style controls with collapse, horizontal option rails, usage ordering, and quick option creation; the manager uses custom type selection, move buttons, and destructive deletion cleanup.
- Update 2026-08-31: Activity attributes support optional numeric units and one-level single-choice display conditions. Conditional field values stay ID-based in logs; record forms clear no-longer-applicable values after confirmation, and statistics split them by their triggering option.
- Update 2026-08-24: `ActivityAttributeFields.tsx` provides shared optional text, number, single-select, and multi-select controls for records and active sessions; `ActivityAttributeManager.tsx` configures Activity definitions; `ActivityAttributeStatistics.tsx` calculates numeric summaries and choice coverage from actual logs.
- Update 2026-08-24: `TimelineScheduleCanvas.tsx` now ends historical-day idle gaps and 24:00-boundary record creation at `23:59:59.999`, preventing new Chronicle records from being saved at next-day midnight.
- Update 2026-08-10: `AppRoutes.tsx` now gives daily-check overview and detail a stable current-day value whenever the route changes, independent of the selected date in other workspaces.
- Update 2026-08-10: `HeatmapCalendar.tsx` continues to render missing daily-check dates without a question-mark placeholder; no visual change was needed for the compact slash used by overview and detail value surfaces.
- Update 2026-08-09: `HeatmapCalendar.tsx` now follows the detail timeline's compact `YYYY.MM` month navigator, leaves dates without a Daily Review snapshot transparent while retaining their numerals, renders recorded check values below dates, and exposes a temporary manual-check backfill control.
- Update 2026-08-09: `AppRoutes.tsx` now lets reviews opened from Settings > 回顾总览 render above the settings overlay with a compact `详情` back layer, so software back returns to answer detail first.
- Update 2026-08-13: `TimelineScheduleCanvas.tsx` hides time-block notes during boundary editing so long notes cannot overflow the block.
- Update 2026-08-06: `TimelineScheduleCanvas.tsx` now expands note text inside sufficiently tall time blocks while keeping shorter blocks to one truncated line.
- Update 2026-08-02: `AssociationOptionGrid.tsx`, `TagAssociation.tsx`, `ScopeAssociation.tsx`, `TodoAssociation.tsx`, and `TodoDetailModal.tsx` now share an adaptive option grid that keeps todo category, associated-todo filter, tag category, and scope chips readable by switching narrow panels to three columns without changing the original chip text size.
- Update 2026-08-02: `TimelineTodoSidebar.tsx` now shows recurring todos with a read-only repeat marker instead of a completable checkbox in the Chronicle split sidebar.
- Update 2026-07-31: `AIBackfillChatModal.tsx` now clears the active request id by pending message id when a foreground turn completes, so the composer returns from Stop to Send after AI tool-call replies finish.
- Update 2026-07-31: `AppRoutes.tsx` now passes the app-shell active Chronicle layout into `TimelineView.tsx`, allowing the bottom Timeline nav item to toggle layouts without changing the settings default.
- Update 2026-07-31: `AIBackfillChatModal.tsx` and `ai-chat/AIBackfillChatAppliedActionRenderer.tsx` now render and undo AI-created timeline Plan blocks through a dedicated `create_planned_log` action path.
- Update 2026-07-31: `TimelineScheduleCanvas.tsx` now treats locked recurring auto-Plan blocks as read-only for long-press editing, drag moves, and resize handles while leaving the existing delete lock intact.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` and `TimelineQuickColorSidebar.tsx` now share a common pointer-drag hook, trimming the duplicate document listener and drag ghost code from both row renderers.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` removes the dead schedule-label export and keeps only the row/grouping helpers that the sidebar and tests actually use.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` suppresses the synthetic click following real-record taps so the detail modal stays open on still mobile taps.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` tightens its hour-label gutter and right edge while hiding the internal scrollbar in split mode.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` reduces the list-side gutter and shares 26%-70% split ratio bounds with `TimelineQuickColorSidebar.tsx`.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` now receives a responsive split ratio instead of a fixed pixel width.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` adds a deduplicated click fallback so still taps on schedule blocks open details without weakening edit-mode or pinch suppression.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` now keeps edit-mode taps limited to the active block, clears focus on outside clicks, and suppresses pinch-zoom release taps from reopening record detail.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` relaxes the activity drag gesture so a clearer leftward horizontal move starts timeline record creation more reliably.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` replaces the quick-color count badge with a `批量` checkbox label, flattens the control to one square, and shares compact split bounds with `TimelineTodoSidebar.tsx`.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` adds a top-right continuous-create checkbox, removes the selected-row fill, and keeps selection feedback to the trailing checkmark.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` now keeps quick-color-created records out of boundary edit mode; newly created blocks flash briefly, and later resizing still starts from long press.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` removes per-label UI icons and uses only color swatches for category and activity rows in the quick-color panel.
- Update 2026-07-30: `TimelineQuickColorSidebar.tsx` adds the Chronicle quick-color activity panel, allowing click selection for range dragging and direct activity dragging into `TimelineScheduleCanvas.tsx` to create formal records.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` now supports quick-color range previews, direct 30-minute activity drops, and formal record creation callbacks alongside the existing todo plan-drop flow.
- Update 2026-07-30: `TodoDetailModal.tsx` shows an editable `完成日期` only for completed todos, reusing the shared date picker and preserving the original completion time when its date changes.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` renders the 00:00-24:00 Chronicle schedule with compact two-digit hour-only grid labels, overlap-aware columns, a today-only current-time marker, bounded two-finger zoom, a thin scrollbar, end-of-canvas zoom controls, and time/link/note block content.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` reads the selected day's shared scheduling entries, retains same-day completed entries while excluding Trace, uses completion circles plus `DUE/ARR/REP/MAY/DONE` labels, hides daily checks for future dates, and renders manual/auto/count checks as compact single-line markers.
- Update 2026-07-30: `TimelineReviewStack.tsx` aligns its compact review entries to the todo sidebar's list rhythm instead of presenting a separate card-like strip.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` leaves breathing space above 00:00, accepts todo drops as 30-minute virtual `计划` blocks, and supports long-press boundary editing with five-minute snapping; `AppRoutes.tsx` persists those blocks as `isPlanned` logs outside user activity categories.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` now renders short records at near-true height, progressively hides overflow content, and uses full-width touch resize rails; `useReviewManager.ts` upserts first-time sidebar check-ins into Daily Review data.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` follows an active todo drag with document-level pointer events, so a horizontal leftward mobile or desktop gesture can cross the panel boundary and create a plan at the timeline drop point while vertical gestures keep scrolling the sidebar.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` gives count-based daily checks a circular number marker and splits each todo's leading completion circle from its body quick-edit and drag target; `AppRoutes.tsx` persists the resulting direct completion toggle through the shared todo save flow.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` keeps an unfinished count check's `1` through target value visible inside its circle, instead of applying the empty binary-marker text treatment.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` resolves a planned block's live linked todo activity and scopes for its border color and metadata, opens a compact start-timer/delete action sheet on tap, and renders gray with no `#` activity text when no activity is linked; `TimelineTodoSidebar.tsx` includes unfinished pinned todos with a `PIN` tag and uses a lower, leftward-only drag threshold.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` now renders a pointer-following drag ghost, while `TimelineScheduleCanvas.tsx` reflects eligible drop points with a 30-minute dashed preview and briefly outlines the created plan; block fills and resize rails use lighter visual weights.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` activates direct cross-panel dragging after two pixels and captures the pointer; `TimelineScheduleCanvas.tsx` now portals its plan actions into a full-viewport quick-action sheet with vertical rounded rows and visibly lighter fills.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` defers normal time-block detail opening until after the source pointer sequence, preventing the newly mounted log modal from consuming that same click as a backdrop dismissal.
- Update 2026-07-30: `TimelineScheduleCanvas.tsx` also falls back to a deduplicated click path for mobile detail opening; `TimelineTodoSidebar.tsx` keeps parent rows collapsed by default, expands only direct children, and leaves child-only schedules independent.
- Update 2026-07-30: `TimelineTodoSidebar.tsx` restores shared parent/child tree rendering for visible parent rows, keeps its fixed expand control inside narrow sidebars, hides completed items in selected concrete task lists while retaining date-matched completions in Today, and suppresses all schedule and PIN badges to preserve title space.
- Update 2026-07-11: `achievement/AchievementRecordsTab.tsx` now adds a low-key full recomputation action at the bottom of the records tab with a confirmation dialog for clearing archived bottles and rebuilding the achievement ledger.
- Update 2026-07-11: `AddLogModal.tsx` now renders above todo detail overlays, so opening a timeline record from a collection-launched todo detail shows the record editor as the topmost layer.
- Update 2026-06-16: `GoalEditor.tsx` now includes a `本周` quick date-range shortcut in the goal time-window toolbar, filling the current Monday-through-Sunday span alongside the existing `本月 / 本季度 / 本年` chips.
- Update 2026-06-16: `TodoMonthView.tsx` now darkens unfinished `Arrange` / `Due` / `Repeat` / `Maybe` entry titles in both month-grid cells and expanded day details, improving contrast against the translucent calendar surface while keeping completed and trace rows muted.
- Update 2026-09-02: `TodoMonthView.tsx` now renders every visible lunar label in a fixed two-line vertical block beside the date number, keeping labels such as `初四` and `廿三` aligned consistently across month cells.
- Update 2026-06-13: `AssociatedTodoList.tsx` now provides a shared parent/subtask-aware associated-todo card for tag, category, and scope detail pages, keeping child todos visually nested beneath their parent rows.
- Update 2026-06-13: `TodoMonthView.tsx` and `TodoBentoWeekView.tsx` now replace the selection highlight background in display-settings popups with a subtle underline indicator (`border-b-2`) and text color changes, removing the background shading for a cleaner layout.
- Update 2026-06-13: `TodoMonthView.tsx` now updates todo item colors so that Trace (inProgress) and Done (completed) items appear in muted gray tone, while other schedule types like Maybe, Arrange, Due, and Repeat appear in a darker tone for better visual differentiation.
- Update 2026-06-07: `AIBackfillChatModal.tsx`, `ai-chat/AIBackfillChatConversationPane.tsx`, `ai-chat/AIBackfillChatReviewCommands.ts`, and `ai-chat/AIBackfillChatReviewWriteback.ts` now support ordinary-chat `周小报` / `月小报` generation, overwrite confirmation, periodic writeback result cards, and direct opening of weekly/monthly newspaper pages from chat.
- Update 2026-06-07: `ReviewNarrativeTab.tsx` now acts as a shared `AI 小报` entry for daily, weekly, and monthly review narratives, with configurable empty-state copy while preserving the same one-line editorial entry treatment.
- Update 2026-06-07: `TodoMonthView.tsx` now lets collapsed month-grid `Trace` overlays ignore taps, so clicking any unexpanded calendar cell always opens that day's detail rail first instead of jumping straight into quick actions.
- Update 2026-08-26: `TodoDisplaySettingsModal.tsx` now keeps the mobile display-settings sheet above the fixed bottom navigation by adding a larger bottom inset, while desktop spacing remains unchanged.
- Update 2026-06-07: `TodoMonthView.tsx` now renders `Arrange` / `Due` / `Repeat` entry titles with the same muted gray tone as `Trace` in both month-grid cells and expanded day details, so these unfinished schedule rows stay visually consistent and easier to scan.
- Update 2026-06-06: `achievement/AchievementRulesTab.tsx` now explains `@待办/分类` in filter-duration rule help text, keeping achievement filter syntax aligned with the shared custom-filter matcher.
- Update 2026-06-06: `TodoBentoWeekView.tsx` now reuses the shared schedule primary-kind priority for marker colors, so overlapping badges in the two-column week planner follow the same `Done > Due > Arrange > Repeat > Maybe > Trace` precedence as `TodoMonthView.tsx`.
- Update 2026-06-06: `TodoMonthView.tsx` now shows a compact `6月6日 周六 · 3 items` style summary line above each expanded month-day detail list, giving the open rail a lighter editorial header without adding extra framing.
- Update 2026-05-21: `ImagePreviewModal.tsx` and `ImagePreviewControls.tsx` now expose a shared preview-toolbar download action, so logs, timeline items, gallery entries, and collection previews can save the current full-size image to the device gallery or browser downloads from the same full-screen viewer.
- Update 2026-05-23: `TodoBentoWeekView.tsx` now swaps visible-month mini-calendar date numerals for a small `Flag` icon whenever that day contains at least one `Due` deadline, replacing the brief dot treatment with a cleaner, more even emphasis pattern.
- Update 2026-05-21: `TodoBentoWeekView.tsx` now gives today's 2x4 week cell the same gray inset ring used by `TodoMonthView.tsx`, making the current day easier to spot without changing the surrounding palette.
- Update 2026-05-19: `TodoDetailModal.tsx` now renders the monthly `31 -> 月末` fallback control as a pure button and blocks the default mouse-down focus jump, fixing the desktop detail-page white screen triggered by tapping that toggle.
- Update 2026-05-18: `TodoDatePickerModal.tsx` now strictly validates incoming `yyyy-MM-dd` / `yyyy-MM` values and only mounts its calendar body while open, so malformed short-month schedule strings no longer white-screen the shared picker tree.
- Update 2026-05-18: `achievement/AchievementCollectionsTab.tsx` now retries broken default bottle images against the current bundled bottle asset path before falling back to the placeholder, fixing Electron desktop bottle pickers when old file URLs go stale.
- Update 2026-05-18: `AIBackfillChatModal.tsx` now passes the source text into foreground `create_todo` execution so nested child tasks can be created inside the same parent action, and undoing that AI-created parent now removes the whole bundled parent-plus-subtasks set together.
- Update 2026-05-18: `TodoMonthView.tsx` now clips month-grid titles directly without rendering `...`, both for in-cell rows and continuous trace strips, so each entry keeps a little more usable text width on mobile.
- Update 2026-05-18: `TodoDisplaySettingsModal.tsx` 在最外层 `div` 上添加了 `bg-[rgba(15,23,42,0.12)] backdrop-blur-sm` 的全屏蒙层和背景虚化，解决显示设置弹出时背景没有虚化的问题，并保持与快捷操作弹窗一致的视觉体验。
- Update 2026-05-18: `TodoMonthView.tsx` 与 `TodoBentoWeekView.tsx` 支持点击循环排期（Repeat）标签以唤起快捷编辑栏（快捷操作弹窗），保持与其他类型标签一致的交互体验。
- Update 2026-05-18: `TodoMonthView.tsx` 支持在月视图格子中为如果是 recurring（循环）类型的任务靠右渲染 `Repeat2` 循环图标，模仿截止 (due) 条目的 Flag 样式，保持 UI 一致。
- Update 2026-05-18: `TodoMonthView.tsx` now keeps all unfinished month-view entry titles in black across in-cell rows, expanded details, and continuous trace strips, so recurring and arrange/due items no longer render as faded gray while completed rows still stay struck through and softened.
- Update 2026-05-18: `TodoMonthView.tsx` now removes the extra right padding from clickable expanded-row status tags, so right-edge labels like `ARRANGE` align flush with `REPEAT` and the rest of the month-detail rail on mobile.
- Update 2026-05-17: `AIBackfillChatModal.tsx` now marks persisted session/persona/custom-prompt/debug/user-profile edits as sync-relevant only when their serialized localStorage payload actually changes, so foreground AI-only changes can auto-sync into the main backup JSON without causing false sync churn on modal mount.
- Update 2026-05-17: `DesktopTodoQuickEditorPopover.tsx` now serves as the shared todo quick-editor surface inside the dedicated transparent desktop editor window, with inline title save, editable empty-note fallback, clickable parent navigation, viewport-clamped scrolling so larger content no longer clips itself, tightened space offsets/line-heights between titles and schedule metadata, and a quick toggle-complete action button right of the external-link button.
- Update 2026-05-17: `TodoMonthView.tsx` now renders an elegant dashed outline border around 'maybe' schedule items matching their color scheme, applies a strike-through (line-through) text decoration with slight opacity fading for 'completed' tasks in both month grid cells and detail lists, and wires up click handlers on monthly trace segments to trigger the quick actions sheet.
- Update 2026-05-17: `TodoMonthView.tsx` now supports displaying Lucide flag icons on 'due' schedule items with single-line flex clipping (keeping flag visible when task names truncate) and turns all 'trace' and continuous week-row trace segment titles to a light stone gray (`text-stone-400 dark:text-stone-500/90`).
- Update 2026-05-17: `TodoMonthView.tsx` now supports an optional `isDark` prop to dynamically adapt all date numbers, task titles, border dividers, expanded panels, and setting modals for seamless light/dark mode presentation inside transparent widgets.
- Update 2026-05-17: `TodoMonthView.tsx` now also supports an embedded desktop mode with an optional hidden toolbar, external month-navigation signal, active-month reporting callback, and rows-per-screen override so the desktop month widget can reuse the same continuous scroll engine as the in-app month view.
- Update 2026-05-17: `ai-chat/AIBackfillChatReviewWriteback.ts` now carries provider-native reasoning summaries through the ordinary-chat `日报` and `小报` writeback flows, so the final generated result message shows the same collapsible `推理过程` block as standard chat replies.
- Update 2026-05-16: `ReviewNarrativeTab.tsx` now renders the daily `小报` row directly under the `AI 叙事` section, keeps existing newspapers tappable into the newspaper page, exposes an empty-state `点击生成` entry, and supports a guarded delete action supplied by the parent review view.
- Update 2026-05-16: `AIBackfillChatModal.tsx` and `ai-chat/AIBackfillChatAssistantSettingsSection.tsx` now add a `日志提交触发` block under assistant call settings, let users select multiple trigger tags, listen for new-log submission events from shared log save flows, and run background assistant turns with fixed submitted-log summaries that include linked todo and scope context.
- Update 2026-05-16: `TodoAssociation.tsx` now hides the reserved `小事` bucket from shared `Associated Todo` pickers so non-timable quick reminders cannot be linked to logs or focus sessions, while still preserving an already-linked legacy quick todo during edit flows.
- Update 2026-05-15: `AIBackfillChatModal.tsx` now continues moving stable support code into `src/components/ai-chat/`, extracting the conversation pane, Dream command flow, review command/writeback helpers, weekly/monthly template session flow helpers, shared chat types and validators, the Dream/memory/debug/background/session/settings overlays, the persona/call/background-assistant settings sections, the session/template state helpers, and pure formatter/debug helper functions so the main modal reads more like orchestration code.
- Update 2026-05-14: `AIBackfillChatModal.tsx` now summarizes HTML/non-JSON AI failures directly in the error bubble and exposes `原始响应摘要 / 解析失败原因 / 原始响应文本 / 完整响应体` inside `查看调试`, so upstream gateway pages and malformed responses are diagnosable without guessing from a bare JSON parse error.
- Update 2026-05-14: `TodoBentoWeekView.tsx` and `TodoMonthView.tsx` now expose a shared schedule-lock toggle beside `本周/本月`, so Arrange / Due / Maybe rows can temporarily disable drag-to-move without losing quick-action access.
- Update 2026-05-14: `AIBackfillChatModal.tsx` now exposes complete raw server output (including HTML error pages) in the "查看调试" (View Debug) modal when requests fail, providing full transparency for troubleshooting AI communication issues.
- Update 2026-05-14: `AIBackfillChatModal.tsx` now lets Android reminder alarms wake natively but routes `reminder_due` execution back through the shared Web listener only, preserving the local-offset `+08:00` request path and removing the duplicate UTC-flavored native reminder run.
- Update 2026-05-16: `AIBackfillChatModal.tsx` now also supports the ordinary-chat command `小报`, confirms overwrite when today's Daily Review already has an AI newspaper, writes lightweight structured newspaper data back onto `DailyReview.aiNewspaper` through `dailyNewspaperService.ts`, preserves optional ordinary tool calls in the same response, and renders a dedicated in-chat result card that opens the new full-screen newspaper page.
- Update 2026-05-14: `AIBackfillChatModal.tsx` now intercepts the ordinary-chat command `日报`, confirms overwrite when today's Daily Review already has an AI narrative, writes back the new daily narrative through `dailyReviewTemplateService.ts`, and renders the same inline result-card style used by weekly/monthly review writebacks.
- Update 2026-05-14: `TodoDetailModal.tsx` now removes the extra nested recurrence-rule frame inside `时间安排`, so recurring fields render directly within the outer planning card instead of inside a second dashed box.
- Update 2026-05-14: `TodoQuickActionsModal.tsx` now keeps the main `Maybe` picker button but splits out adjacent `今天 / 明天 / +7` shortcut chips for faster tentative-date assignment, while the arrange/due shortcut label also shortens from `下周` to `+7`.
- Update 2026-05-14: `TodoBentoWeekView.tsx` now routes `Maybe` badge clicks into the same quick-actions sheet as Arrange/Due, completing the bento-week quick-edit path for tentative schedule entries.
- Update 2026-05-14: `TodoBentoWeekView.tsx` now lets the 2x4 day-grid switch to the previous/next week with the same conservative horizontal swipe thresholds as the standard week planner, while explicitly ignoring the mini calendar, date buttons, badge buttons, and drag handles to avoid accidental flips.
- Update 2026-05-14: `TodoQuickActionsModal.tsx` now shows `Maybe` in the title summary too, rendering every future candidate date in order instead of collapsing multiple `maybeDates` into a `+n` count.
- Update 2026-05-14: `TodoBentoWeekView.tsx`, `TodoMonthView.tsx`, and `TodoScheduleTypeColorSettings.tsx` now recognize the new `Maybe` schedule badge and color key, so tentative future dates render with their own marker styling alongside Arrange / Due / Repeat / Done / Trace in both week and month planners.
- Update 2026-05-14: `TodoDetailModal.tsx` now exposes a multi-select `Maybe Date` field under `时间安排`, and `TodoDatePickerModal.tsx` now supports a future-only `multi-date` mode so users can add or remove several tentative dates in one pass.
- Update 2026-05-14: `TodoScheduleAssignModal.tsx` now shows its quick `Maybe` tab for today as well as future dates, while still hiding that tab for past days; it also disables rows that already contain the selected date in `maybeDates`, allows recurring todos back into that `Maybe` picker only, and keeps `New` focused on creating an arranged task for the chosen day instead of inheriting the active quick-assign mode.
- Update 2026-05-14: `TodoQuickActionsModal.tsx` now adds a `Maybe` action that opens the shared future-only multi-date picker with the current task's existing `maybeDates`, so task-level quick actions can edit tentative dates for all task types, including recurring ones.
- Update 2026-05-13: `TodoQuickActionsModal.tsx` now routes quick-todo `升级为项目` through the same centered category picker as `移动分类`, so quick reminders must choose their destination standard category instead of silently falling into a default project bucket.
- Update 2026-05-13: `TodoQuickActionsModal.tsx` now matches the centered `移动分类` picker width and horizontal gutter to the parent quick-actions sheet, so the nested dialog reads as one aligned surface instead of a narrower floating card.
- Update 2026-05-13: `TodoQuickActionsModal.tsx` now adds a centered `移动分类` picker for non-subtask todos, reusing standard todo categories only and saving the new `categoryId` immediately from the shared quick-actions flow.
- Update 2026-05-13: `TodoQuickActionsModal.tsx` now shows a compact recurrence summary such as `每天` or `每周一三五` under recurring todo titles, reusing the shared formatter in `todoScheduleUtils.ts` so quick actions still communicate the repeat rule after arrange/due metadata is hidden.
- Update 2026-05-13: `TodoQuickActionsModal.tsx` now hides `安排到 / 截止到 / 清除日期` actions for recurring todos, and `TodoScheduleAssignModal.tsx` now filters recurring todos out of the arrange/due picker pool, so cycle-based tasks no longer show one-shot scheduling affordances.
- Update 2026-05-13: `TodoScheduleAssignModal.tsx` now filters out the reserved `未来` todo category from both assignable rows and quick-create category choices, so week/month day-number schedule popups only work with schedulable buckets.
- Update 2026-05-13: `TodoDetailModal.tsx` now reveals an extra monthly fallback toggle only when users enter day `31`, so recurring todos can optionally land on shorter months' last day without changing legacy skip behavior.
- Update 2026-05-12: `TodoDetailModal.tsx` now resolves subtask category, linked activity, and scope labels from the live parent todo and saves child records back with those inherited fields, so stale subtask metadata no longer shows `未关联活动` after the parent owns a tag.
- Update 2026-05-12: `TodoDetailModal.tsx` now compares auto-save edits against the latest live todo record and `useTodoManager.ts` now opens detail pages from live todo objects, preventing intermittent detail-page save loops that could spam `DataContext` updates and freeze the task screen.
- Update 2026-05-12: `DataCollectionSelector.tsx`, `AddLogModal.tsx`, and `TodoDetailModal.tsx` now render Collection membership inline on the detail page itself, so logs and todos can join one or more `Collection` containers without opening a separate picker modal.
- Update 2026-05-11: `TodoMonthView.tsx` now reuses the header `本月` jump path when the month planner first opens, so entering month view lands on the same current-month position as tapping that shortcut instead of inheriting the parent week offset.
- Update 2026-05-11: `TodoView.tsx` and `TodoMonthView.tsx` now use an explicit parent-to-child month-entry jump signal and replay the shared `本月` action after the calendar mounts, so opening `月视图` no longer occasionally sticks at the rolling month window's top.
- Update 2026-05-11: `TodoMonthView.tsx` now suppresses edge preloading while a programmatic `本月` jump is still settling, so the smooth entry scroll no longer prepends earlier months and snaps the viewport back up to March.
- Update 2026-05-11: `TodoMonthView.tsx` now dims only the cross-month date numerals instead of the whole off-month cell, so 30/31 next to 1/2 can keep their task strips readable, and the expanded-row schedule tags sit a touch lower for better vertical centering with the title line.
- Update 2026-05-11: `TodoMonthView.tsx` now leaves a hairline left/right inset around the weekday-and-grid calendar block, keeps completed month-view task titles on the same text color as the other schedule types, and shares one vertical row baseline between regular entries and `Trace` overlays so mixed rows stop looking slightly offset.
- Update 2026-05-11: `SceneCard.tsx` now restores timer/todo backs only from a dedicated manual-flip cache, so stale legacy auto-flip booleans no longer keep out-of-slot scene cards stuck on their back side while current-slot timeline forcing still locks swipe-back.
- Update 2026-05-11: `TodoMonthView.tsx` now treats each in-cell date numeral as a dedicated quick-add trigger wired to the same fast task-creation flow as the week planner, while taps on the rest of the month cell still expand that day's details.
- Update 2026-05-11: `TodoMonthView.tsx` now adds one persisted `隐藏筛选式` field inside the month-view settings popup, using the custom-filter syntax to hide matching todo entries by todo title/category, linked activity/category, scope, and note without affecting week or list views.
- Update 2026-05-11: `TodoMonthView.tsx` now squares off its week-row `Trace` overlay bars so they keep the left marker line plus a pale fill, but drop the rounded pill ends and sit flush against the covered day cells.
- Update 2026-05-11: `TodoMonthView.tsx` now runs each rendered week row through shared sparse trace-lane layout and paints adjacent `Trace` entries as one overlay bar, so repeated daily in-progress items read as a continuous strip instead of disconnected per-cell stubs while the expanded day list keeps the same final ordering.
- Update 2026-05-11: `TodoScheduleTypeColorSettings.tsx`, `TodoBentoWeekView.tsx`, and `TodoMonthView.tsx` now share one persisted `默认 / 自定义` schedule-type color editor, so choosing `按排期` coloring in either schedule popup lets users pick built-in or custom-group colors for the five Arrange / Due / Repeat / Done / Trace types and reuse the same palette in both week and month views.
- Update 2026-05-11: `TodoMonthView.tsx` now removes the fixed-width split between expanded-day todo titles and `@parent` hints, so the two text fragments stay visually adjacent instead of leaving a wide empty gap before the parent label.
- Update 2026-05-11: `TodoMonthView.tsx` now keeps expanded-day todo titles and `@parent` hints as one adjacent truncation group, and lets each in-cell month strip run flush to the tile edges so the marker line and tint fully span the available width.
- Update 2026-05-11: `TodoMonthView.tsx` now starts with only the current month plus two months on each side and appends another two-month chunk when scrolling nears either edge, so opening month view does less up-front schedule computation while keeping the same rolling calendar feel.
- Update 2026-05-11: `TodoMonthView.tsx` now gives each month-tile entry a soft same-color translucent fill behind the existing marker line, so small calendar items read as light tinted strips instead of bare text plus a single rule.
- Update 2026-05-11: `TodoMonthView.tsx` now moves the in-cell marker/title block closer to the left edge and clips overflow without ellipsis, so month-view tiles can show more task characters before cutting off on mobile.
- Update 2026-05-11: `TodoMonthView.tsx` now truncates expanded-day task titles to a single line and keeps the right-side status tags fixed, so long task names no longer spill past the month view on narrow mobile screens.
- Update 2026-05-11: `TodoBentoWeekView.tsx`, `TodoMonthView.tsx`, and `TodoDisplaySettingsModal.tsx` now keep their frost effect on a dedicated popup background layer instead of the full-screen overlay, which stops Android/WebView from giving display-settings text and buttons a fake glow while preserving the glass feel.
- Update 2026-05-11: `TodoBentoWeekView.tsx`, `TodoMonthView.tsx`, and `TodoDisplaySettingsModal.tsx` now add a separate full-screen blur scrim plus a more opaque popup fill, so display-settings modals soften the surrounding schedule background again without letting wallpaper texture bleed through the text surface.
- Update 2026-05-11: `TodoBentoWeekView.tsx` and `TodoMonthView.tsx` now restore the old content-layer blur when their display-settings popups open and drop the mistaken overlay blur scrim, so the calendar background softens without reintroducing the text-glow artifact.
- Update 2026-05-11: `TodoBentoWeekView.tsx`, `TodoMonthView.tsx`, and `TodoDisplaySettingsModal.tsx` now match the schedule shortcut menu's glass styling (`bg-[#faf9f6]/95`, `backdrop-blur-sm`, and the lighter menu shadow) and slightly enlarge display-settings typography so the popup feels visually consistent with the nearby quick menu.
- Update 2026-05-11: `TodoBentoWeekView.tsx` and `TodoMonthView.tsx` no longer animate the content-layer blur when opening display-settings popups, so the background softening and popup card now appear simultaneously instead of arriving a beat apart.
- Update 2026-05-10: `TodoBentoWeekView.tsx` now replaces its inline `单页 / 全部` toggle with a unified `显示设置` popup, and the popup controls both the bento display mode plus whether entry marker colors follow schedule type or todo category.
- Update 2026-05-10: `TodoBentoWeekView.tsx` now offers `单页 / 全部` modes, caps each day cell to the measured visible-entry count in single-page mode with a compact `+N` overflow badge, and lets the whole bento page grow into a vertically scrollable full-content layout in all-items mode.
- Update 2026-05-10: `TodoBentoWeekView.tsx` now lets its header range and previous/next/current-week controls follow the parent reference week directly, matching the standard week-view title-bar switching behavior.
- Update 2026-05-10: `TodoBentoWeekView.tsx` now reports week changes back to the parent using the visible week's Monday, keeping the bento header range, week picker, and mini-calendar on one shared week anchor.
- Update 2026-05-10: `TodoBentoWeekView.tsx` no longer shows the old `本月 / 本周 / 今天` footer shortcut buttons inside the mini-calendar cell, so that space now belongs fully to the calendar itself.
Components that form the structural or global UI elements.

- `SceneGroupOrderList.tsx`: Shared manual-mode scene-group ordering list used by Scene settings, with up/down controls that update the saved group sequence consumed by the Scene page quick-switch menu.
- `TodoScheduleTypeColorSettings.tsx`: Shared `默认 / 自定义` schedule-type color editor that reuses the built-in palette plus persisted custom color group for Arrange / Due / Repeat / Done / Trace markers across Todo schedule views.
- `TodoBentoWeekView.tsx`: One-screen-per-week `八宫格` planner that mirrors the 2x4 editorial reference layout, keeps a linked mini month navigator in the top-left cell, reads the same real Arrange / Due / Repeat / Done / Trace entries as the other schedule views, and supports desktop plus touch drag-to-move with horizontal edge auto-scroll.
- `TodoMonthView.tsx`: Reference-style rolling monthly todo schedule that mirrors the minimalist demo UI while reading real Arrange / Due / Repeat / Done / Trace day entries from shared schedule utilities, showing month-view-specific colored marker lines per schedule type, exposing inline expanded-row type tags where clickable tags reopen the shared todo quick editor, tuning density/typography dynamically so mobile cells show more readable text without wasting vertical space, supporting Arrange / Due drag-and-drop with edge auto-scroll in the expanded day list, letting users persist a `2/3/4/5 行/屏` month-row density plus font-size choice from the header controls, switching the in-cell left marker between schedule-type colors and native todo-category colors, and now rendering adjacent `Trace` entries inside one week row as continuous straight-edged overlay bars while the in-cell row slots stay aligned with the expanded-day ordering.
- `CalendarWidget.tsx`: Versatile calendar component with heatmap display, animated expand/collapse, and week/month picker modes.
- `TimerFloating.tsx`: Global floating timer for active sessions.
- `Toast.tsx`: Notification system.

## Modals
- Update 2026-06-13: `TodoQuickActionsModal.tsx` now supports inline todo title editing in the modal header with auto-saving on blur, styled with a minimalist print-inspired bottom border to eliminate visual shift and focus-ring clutter.
- Update 2026-05-18: `TodoDetailModal.tsx` now defaults the timeline metadata callback's optional `collectionNames` payload to an empty list, so detail-log chips keep rendering safely even when a caller omits that helper argument.
- Update 2026-05-18: `TodoDetailModal.tsx` now buffers task title inputs in a local draft state and only commits them to the live database on blur or enter, eliminating live-updating stutter on the header title during typing.
- Update 2026-05-14: `AIBackfillChatModal.tsx` now adds a guarded `重置` action inside the Dream manager, using the same inline danger-confirm pattern as existing delete flows to restore the built-in Dream topics/notes and clear every Dream observation entry at once.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now treats one complete `assistantReply` string as the only AI-visible message payload across ordinary chat, weekly-review template turns, and Dream results, splitting that single reply into multiple bubbles from blank lines or line breaks instead of rendering a duplicate full-text reply beside separate model-authored parts.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now starts `模板对话：周复盘` as a staged in-chat setup, immediately creating one weekly-review session that first asks for `本周 / 上周 / YYYYMMDD` and then asks for one of four analysis methods through local fake-AI turns plus composer shortcut chips, replacing the old popup-based range/method selectors before the real weekly-review AI conversation begins.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now reveals an extra monthly fallback toggle only when assistant scheduled tasks use day `31`, and the saved summary text reflects the explicit `无则月末` behavior.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now rebuilds native Android background request payloads into the shared debug viewer, so background-history entries and hydrated assistant messages expose the same prompt-level request detail as foreground AI calls.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now starts Dream through a chat-native month prompt, asking for one target `YYYYMM` reply while tolerantly parsing common inputs like `2026-01`, `2026/01`, and `2026年1月`, and no longer shows the old multi-range Dream picker.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now shows the newer longer Dream topic notes with UI-side ellipsis truncation in the Dream header, so richer prompt copy can live in topic metadata without overflowing the narrow viewer layout.
- Update 2026-05-12: `AIBackfillChatModal.tsx` now includes a separate Dream viewer with user-managed topic tabs, read-only Dream entry browsing, an explicit `dream` chat command that first opens a chat-like range picker (`昨天 / 本周 / 本月 / 本年`) before running the dedicated Dream workflow, and per-message Dream update cards, while ordinary chat and background assistant turns only read Dream context.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now keeps each debug-viewer prompt block collapsed by default and expands it per tap, so long system/context payloads remain browsable without flooding the screen on open.
- Update 2026-05-12: `TodoScheduleAssignModal.tsx` now adds a one-row instant title search above the arrange/due picker list, and matching a subtask keeps its parent row visible so the quick-add hierarchy stays intact while filtering.
- Update 2026-05-12: `AIBackfillChatModal.tsx` now exposes a user-editable four-digit night protection window for background assistant settings, and that window only suppresses random check-in requests without blocking reminder_due dispatch.
- Update 2026-05-12: `AIBackfillChatModal.tsx` now performs one cold-start reminder catch-up after native reminder hydration, immediately replaying any overdue pending reminder_due items that expired while the app was fully closed.
- Update 2026-05-12: `AIBackfillChatModal.tsx` now picks its background polling/reminder target strictly from ordinary conversations by latest user-authored message time, excludes all template sessions from background persona/context reuse, and clears the native snapshot when no eligible ordinary chat remains.
- Update 2026-05-11: `AIBackfillChatModal.tsx` now also forces Weekly Review result-card route state to commit before the AI overlay closes, and marks the card actions as explicit top-hit mobile tap targets to avoid transparent sibling layers swallowing the jump.
- Update 2026-05-11: `AIBackfillChatModal.tsx` now clamps Weekly Review result-card titles to one line with ellipsis, and its `打开` action closes the AI overlay before jumping straight into the matching Weekly Review `叙事` view.
- Update 2026-05-13: `AIBackfillChatModal.tsx` now flattens `新建对话` into two first-level choices (`普通对话` and `模板对话：周复盘`), gives weekly-review setup direct `上周 / 本周 / 输入数字` range buttons plus a second-step analysis-method picker, routes weekly-review sessions through a dedicated prompt/data package backed by `src/constants/weeklyReviewTemplatePrompts.ts` instead of the generic assistant prompt stack, and exposes a composer-side `写入 AI 叙事` quick-fill button plus strict local `是 / 否` overwrite confirmation before Weekly Review narrative writeback.
- Update 2026-05-10: `AIBackfillChatModal.tsx` now skips the extra visual-viewport keyboard inset on native Android, because the Capacitor WebView already resizes with the soft keyboard and the additional shell padding was leaving a large blank gap above the composer on real devices.
- Update 2026-05-09: `AIBackfillChatModal.tsx` now tracks the mobile visual viewport and adds a keyboard bottom inset to the shared AI shell, so the composer and latest messages rise together above the soft keyboard while typing.
- Update 2026-05-09: `AIBackfillChatModal.tsx` now retries failed assistant turns in place, reusing the original errored bubble and replacing it with the second attempt result instead of appending a duplicate assistant block.
- Update 2026-05-09: `AIBackfillChatModal.tsx` now adds a `定时任务` subsection under AI call settings, reuses shared todo recurrence rules for recurring assistant schedules, and keeps one next native reminder seeded per enabled task so reminder_due stays on the existing assistant trigger path.
- Update 2026-05-09: `WidgetTrackingCalendarEditorModal.tsx` now sorts scope-source options with the shared scope-order helper so widget scope pickers stay aligned with scope management and batch scope tools.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now imports its six built-in persona system prompts from `src/constants/aiPersonaSystemPrompts.ts`, so prompt copy no longer lives inline inside the modal component.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now sends concrete activity-log summaries for both today and yesterday in assistant state context, stops duplicating cached conversation history into the provider message list, and removes the old 30-turn cap from persona context settings.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now replaces the six built-in persona system prompts with the user-authored versions and standardizes in-prompt user references to `用户`.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now sends the assistant-facing `todayTimelineSummary` as the concrete same-day log list, passes the broader today/yesterday digest separately as `timelineReviewSummary`, includes structured same-day log candidates for `edit_log`, and blocks foreground log-edit replies from claiming success when no `edit_log` action actually applied.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now preserves foreground AI failure debug payloads on the errored assistant message whenever debug mode is on, so failed requests still render the per-message `查看调试` entry instead of losing the trace.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now hides the custom prompt editor for built-in personas while still allowing their name, addressing, and avatar fields to be edited; only custom personas can edit prompt text.
- Update 2026-05-06: `AIBackfillChatModal.tsx` now keeps user chat bubbles on the right while forcing wrapped or manually line-broken user text to stay left-aligned inside the bubble.
- Update 2026-05-05: `AIBackfillChatModal.tsx` now runs a dedicated reopen-time scroll-to-latest pass, so entering the AI chat returns to the newest turn by default while exact notification-linked message jumps still win.
- Update 2026-05-05: `AIBackfillChatModal.tsx` now keeps applied-result, memory-update, reminder-update, and retry blocks inside the main message column, so narrow mobile layouts no longer squeeze assistant bubbles into single-character vertical text.
- Update 2026-05-05: `ImmersiveTimer.tsx` now leaves Android EdgeToEdge inset tracking enabled during immersive enter/exit and only lets system-bar visibility change, because manually disabling and re-enabling the native inset listener could leave the app header stack shifted downward after returning.
- Update 2026-05-05: `ImmersiveTimer.tsx` now lets the Android immersive plugin own system-bar visibility during fullscreen entry/exit, avoiding the extra status-bar show/hide toggles that could leave app headers shifted after tapping the immersive close button.
- Update 2026-05-05: `ImmersiveTimer.tsx` now restores Android system bars before closing the fullscreen layer, so the app shell returns through one consistent immersive teardown path.
- Update 2026-05-05: `FocusDetailView.tsx` now lets the shared Android hardware-back stack exit immersive focus mode before closing the whole focus detail overlay, so system back follows the same fullscreen teardown path as the in-view exit button.
- Update 2026-05-04: `AIBackfillChatModal.tsx` now opens a brand-new empty conversation whenever the user switches to another persona, so each chat window stays bound to one persona instead of changing persona in place.
- Update 2026-05-04: `AIBackfillChatModal.tsx` now uses a WeChat-like grouped chat row layout, keeping the avatar beside the bubble, removing the per-message speaker label, and reusing the same avatar slot across consecutive turns from the same side.
- Update 2026-05-04: `ImmersiveTimer.tsx` now anchors all top controls to one shared toolbar row and skips the managed `--status-bar-height` fallback in both portrait and landscape mode, fixing the immersive top-button drift that appeared after entering fullscreen on some mobile layouts.
- Update 2026-05-03: `AIBackfillChatModal.tsx` now declares the background-notification visibility helper before native diagnostics hydration, so production bundles no longer crash on startup with `Cannot access 'Re' before initialization`.
- Update 2026-05-03: `ImmersiveTimer.tsx` now imports the Android EdgeToEdge plugin through its ESM entry, so Capacitor WebView builds no longer hit `require is not defined` during immersive timer setup.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now filters persisted null-like assistant message content during session normalization, so older malformed native-backfilled entries stop rendering standalone `null` bubbles after reload.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now uses a flatter editorial treatment across the AI workspace, tightening the composer to a two-line feel, removing extra divider framing, simplifying history delete confirmations into inline horizontal actions, and reducing nested-card radii/shadows across the AI panels.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now keeps the active persona row in AI settings neutral, removing the tinted selected background so the checkmark alone carries selection state.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now organizes AI settings into top-level tabs with smaller in-section tabs, so persona picking, persona editing, user-avatar editing, background-agent controls, and context options no longer read as one long stacked form.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now applies the same small-radius corner treatment across the remaining AI boxes, keeping history rows, the composer surface, and edit/confirmation panels visually aligned.
- Update 2026-05-01: `AIBackfillChatModal.tsx` now rehydrates completed Android-native background replies back into the persisted chat session when diagnostics refresh, so successful direct-native check-ins render in the main AI conversation and restore unread state instead of only appearing in background history.
- Update 2026-04-30: `AIBackfillChatModal.tsx` now gives grouped assistant reply bubbles a more visible sequential entrance by increasing the stagger and adding a clearer lift/scale/highlight settle animation for each newly revealed segment.
- Update 2026-04-30: `AIBackfillChatModal.tsx` now exposes a unified Android back-navigation chain, so hardware back closes nested AI panels first and only dismisses the root AI chat after returning to the main conversation.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now renders both user and assistant avatars above each message group as a light outside-the-bubble header, freeing more horizontal space for the conversation body without bringing back the old side avatar rail.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now labels each assistant message group with the active persona name instead of the generic `AI 回答` fallback whenever a persona name is available.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now keeps per-message `记忆更新` cards collapsed by default and expands their detailed section list only when the user taps the header row.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now also collapses `提醒结果` by default, and both summary rows use the same light metadata-style typography as the message timestamp/context line instead of pill-heavy controls.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now trims the AI workspace, AI settings panel, long-term-memory viewer, background-history viewer, and debug-viewer title bars down to the same compact single-line pattern used by other external pages, removing the extra subtitle copy and oversized heading treatment.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now compresses the background history drawer into a single request-chain view that focuses on wake time, request start, request result, returned content, and an optional request debugger for completed web calls.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now renders one assistant turn as grouped multi-bubble chat bursts when structured reply parts are available, and the background history drawer shows readable silent-decision summaries plus post-silent side effects instead of bare `silent` outcomes.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now skips foreground reminder-summary injection when background polling is off, omits long-term-memory prompt sections when memory is disabled, and blocks foreground memory writes while long-term memory is off.
- Update 2026-04-27: `AIBackfillChatModal.tsx` now uses plus-only icon buttons for adding long-term-memory notes and reminders, replacing the repeated `新增一条` labels in that management view.
Overlay components for complex interactions.

- Update 2026-08-10: `AutoCheckItemEditor.tsx` and `CheckTemplateItemRow.tsx` expose the cross-midnight sleep metric as `夜间最早开始时间`.
- Update 2026-11-25: `AutoCheckItemEditor.tsx` and `CheckTemplateItemRow.tsx` add `夜间时长` as a minute-based metric for nightly sleep totals, alongside `夜间最早开始时间`.

- `AIBackfillChatModal.tsx`: Shared AI workspace for generic chat plus the first weekly-review template conversation flow, now supporting one-step `普通对话 / 模板对话：周复盘` session creation, week-bound template sessions with direct range buttons and method selection, template-specific weekly data/context injection sourced from the shared TS weekly-review prompt constants, a composer-side `写入 AI 叙事` quick-fill path that still goes through local overwrite/merge gating before Weekly Review narrative writeback, and background assistant routing that only follows the latest user-active ordinary conversation instead of any template or assistant-only thread.
- `AIBackfillChatModal.tsx`: The same shared AI workspace now also exposes a separate Dream system where users manage concern topics, Dream entries live under per-topic tabs, the explicit `dream` command now enters a conversational month-selection step before refreshing one chosen month of data, and ordinary foreground/background assistant turns consume Dream as read-only continuity context.
- `AIBackfillChatModal.tsx`: The long-term-memory viewer now renders `用户画像记忆`, `偏好记忆`, and `活跃 reminders` as readable note/reminder cards with manual add/delete controls; reminder due-times stay normalized onto a single canonical timeline, cold app launch now performs one overdue-reminder catch-up after native hydration, foreground turns receive explicit local/UTC current-time anchors for reminder math, background assistant replies can persist per-message debug payloads, the check-in interval inputs keep editable draft text with inline validation so invalid intermediate states never auto-save, and the built-in persona roster ships with six richer voices while allowing AI self-address and user-address fields to stay intentionally empty.
- `AddLogModal.tsx`: Main modal for logging time, including segmented start/end time inputs that auto-advance from hour to minute after two digits, direct camera capture, and multi-image picker uploads from desktop file dialogs or mobile galleries.
- `TodoDatePickerModal.tsx`: Lightweight planning picker shared by todo scheduling and Memoir, supporting both full date selection and a centered month-only modal with the duplicate footer close action removed.
- `TodoDateQuickActionsModal.tsx`: Offers plan-block and reminder follow-up actions for a selected todo arrange/deadline date.
- `TodoPlanBlockQuickAddModal.tsx`: Creates a same-day plan block with validated four-digit start/end times.
- `TodoDetailModal.tsx`: Detailed view and editing for Todos, including planning fields for assigned date, deadline date, lightweight recurrence rules, and date-scoped plan/reminder quick actions.
- `TodoDuplicateModal.tsx`: Lightweight pre-copy modal for renaming duplicated todos and clearing dates, tags, or scopes before creation. Hides mobile navigation while open.
- `TodoQuickActionsModal.tsx`: Shared quick-actions bottom sheet for lightweight todo scheduling, completion, and detail-entry flows reused by list-row taps and week-plan badges.
- `GoalEditor.tsx`: Goal creation and editing.
- `GoalFilterEditor.tsx`: Editable goal filter expressions with tag, scope, todo, and saved-filter shortcuts. Multiple selected tags form an OR group; deselection and clearing update the expression while preserving other conditions.
- `AddActivityModal.tsx`: Creating new activities.
- `ConfirmModal.tsx`: specialized confirmation dialogs.
- `NarrativeStyleSelectionModal.tsx`: AI narrative style picker.

## Visualization
Charts and visual data representations.

- `DetailTimelineCard.tsx`: Shared detail-page timeline card with month heatmap duration captions under each active day, automatic white text on darker heatmap cells, day navigation in month view, month quick-switch navigation in all-record view, and English daily-total duration labels using `h`/`m` abbreviations.
- `FocusCharts.tsx`: Focus score analytics.
- `HeatmapCalendar.tsx`: Month-view intensity heatmap.
- `MatrixAnalysisChart.tsx`: Bar charts for activity ranking.
- `stats/CheckView.tsx`: Habit check statistics with support for manual count mode (shows completed counts).
- `TimelineStyleRail.tsx`: Styled rail and node renderer shared by TimelineView, Memoir, and detail-page history timelines, with last-node line truncation, optional page-level rail-width caps, and Memoir-side offset support.
- `TimelineItem.tsx`: Shared Memoir/timeline entry renderer with media grids that keep single-image, two-image, and multi-image cards visually aligned; custom timeline themes apply the same node icon and color to logs and review entries while the default theme preserves review-type colors.

## Input & Forms
Specialized input controls.

- `FocusScoreSelector.tsx`: 5-point focus rater.
- `DateRangeFilter.tsx`: Tabbed date range picker.
- `CustomSelect.tsx`: Styled dropdown.
- `TagAssociation.tsx`: Single tag selector with custom HEX soft-color support.
- `TagMultipleAssociation.tsx`: Multi-tag selector with custom HEX soft-color support.
- `ScopeAssociation.tsx`: Scope selection grid that follows the shared scope-order helper so scope chips match management ordering.
- `TodoAssociation.tsx`: Todo linking selector with a virtual today category for pinned and today-arranged tasks.
- `CommentSection.tsx`: Comment system for focus logs.
- `RecommendedNoteTemplates.tsx`: Inline recommendation strip that lets note fields insert context-aware templates without opening a selector modal.

## Display Items
Small, atomic display components.

- `ActivityItem.tsx`: Circular activity icon.
- `GoalCard.tsx`: Goal progress summary card.
- `NoteTemplateManager.tsx`: Capsule-based note template manager shared by category, scope, and activity detail views.
- `NoteTemplateEditorModal.tsx`: Shared add/edit modal for note template names and contents.
- `achievement/AchievementEntryCard.tsx`: Timeline 顶部的成就入口卡片，展示当前可用光点并进入成就页。
- `achievement/AchievementBottle.tsx`: 成就页光点瓶主容器，使用物理引擎驱动光点碰撞效果。
- `achievement/AchievementRecordsTab.tsx`: 每日快照记录列表，支持展开查看规则命中明细，并可打开活跃成就数据的积分趋势统计弹窗。
- `achievement/AchievementStatsLineChartModal.tsx`: 当前活跃成就数据的底部统计弹窗，首版提供每日净积分折线图。
- `achievement/AchievementRulesTab.tsx`: 成就规则编辑区，按活动标签配置获星与扣星规则。
- `achievement/AchievementRedeemTab.tsx`: 奖励兑换与兑换记录管理区。

## Theme & Customization
Components for theme and appearance customization.

- `UiThemeButton.tsx`: UI 主题选择按钮组件（用于投喂功能）
- `TimePalSettings.tsx`: 时光小友设置组件 - 可在多个页面复用
- `TimePalCard.tsx`: 时光小友卡片显示组件
- `BackgroundSelector.tsx`: 背景图片选择器
- `ColorSchemeSelector.tsx`: 配色方案选择器
- `CustomColorGroupManager.tsx`: 自定义色组（HEX 输入实时预览、回车提交、重复校验、上移下移排序、自动保存）
- `NavigationDecorationSelector.tsx`: 导航装饰选择器
- `NavigationIconSelector.tsx`: 新版导航栏图标方案选择器，支持粉色内置方案、多套自定义方案、弹窗编辑及图标下导航文字开关
- `UIIconSelector.tsx`: UI 图标主题选择器

 - `achievement/AchievementBottleIconPackSelector.tsx`: 投喂页中切换成就瓶图标资源包的下拉选择器，与瓶身样式独立保存。

- `achievement/AchievementBottleStyleSelector.tsx`: 投喂页中切换成就瓶瓶身样式的下拉选择器，当前包含更浅的暖金、海盐、藏蓝、雾粉，以及新增的灰白、奶霜、薄荷系。

## Recently Added (2026-02)
- `UiThemeButton.tsx`: 新增 - 从 SponsorshipView 中提取的可复用主题按钮组件
- `TimePalSettings.tsx`: 新增 - 从 SponsorshipView 中提取的时光小友设置组件

> ⚠️ 本文档最后更新：2026-09-29
## Recently Added (2026-03)
- `TimelineStyleSelector.tsx`: 时间线样式切换与参数调节组件。
- `TimelineStyleRail.tsx`: TimelineView、Memoir 与详情页共用的样式轨道渲染组件，支持页面级轨道宽度限制。
- `TimelineStyleAdjuster.tsx`: 时间线样式调节浮窗，使用更紧凑的半屏宽度布局，并支持档案页专用水平偏移。

- `CompactPreviewCardSelector.tsx`: 紧凑型卡片选择器，用于把样式页下拉替换成和配色区一致的小卡片预览网格。
- `ScheduleStyleSelector.tsx`: 日程图样式卡片选择器，提供默认、经典、极简、实色四种轻量预览。
- `achievement/AchievementBottleIconPackSelector.tsx`: 已改为成就瓶图标包卡片选择器，支持更紧凑的预览式切换。
- `achievement/AchievementBottleStyleSelector.tsx`: 已改为成就瓶样式卡片选择器，使用玻璃瓶身小预览区分不同气质。
> Last updated: 2026-05-06
- `AddLogModal.tsx`, `TodoAssociation.tsx`: Backfill logging now exposes a one-shot `完成模式` pill beside `Associated Todo`, letting the current save also complete the linked unfinished task while still saving the record first and only warning if the follow-up completion fails.
- `TodoAssociation.tsx`: Shared todo pickers now hide completed todos by default, but keep the currently linked completed todo visible so edit flows do not lose their existing association mid-session.
- `WidgetSlotEditorModal.tsx`: Timer widget slots now opt into the shared hierarchical todo picker so parent/subtask rows match Add Log instead of flattening child tasks.
- `TodoAssociation.tsx`: Standalone subtasks inside the virtual `今天` picker now show an `@parent` hint when the parent row is outside the current visible picker pool, while expanded child rows still avoid repeating that badge.
- `WidgetSlotEditorModal.tsx`: Timer widget slots now inherit the selected todo's linked tag and default scopes inside the editor, overwriting prior tag/scope picks when the todo carries that metadata and clearing scopes when it does not.
- `TodoDisplaySettingsModal.tsx`: Added a dedicated Todo display-settings modal that groups completed-task visibility with compact-row metadata toggles and closes cleanly on backdrop tap or Android back.
- `TodoQuickActionsModal.tsx`: The shared quick-actions sheet now ignores the same touch-generated follow-up click that opened it, so tapping a lower todo row no longer flashes the sheet and instantly fires `完成 / 取消完成 / Pin` actions under the finger.
- `TodoQuickActionsModal.tsx`: Added an inline `删除任务 -> 确认删除？` two-step action so shared todo quick actions can remove a task directly from the sheet without opening the full detail editor first.
- `TodoQuickActionsModal.tsx`: Android back now dismisses the shared quick-actions sheet before app-level navigation runs, and tapping the blurred backdrop closes the sheet without leaking the tap through to the todo row underneath.
- `TodoQuickActionsModal.tsx`: Backdrop dismissal now happens on the backdrop click itself, so tapping the blurred outside area closes the current quick-actions sheet without click-through opening the todo row underneath, while the existing open-time guard still blocks same-tap flash closes.
- `TodoAssociation.tsx`, `TodoScheduleAssignModal.tsx`: Shared todo pickers now hide unfinished subtasks whenever their parent todo is completed, so completed parents no longer leave orphan child rows in association or schedule-selection lists.
- `TodoScheduleAssignModal.tsx`: The arrange/due picker now renders direct subtasks beneath their parent row with expandable hierarchy controls instead of flattening children into standalone cards.
- `MainLayout.tsx`: The floating Tag/Scope and Chronicle/Memoir switch buttons now let fallback Lucide icons inherit the floating button color, so the default UI theme stays visible on white accent-theme buttons.
- `AIBackfillChatModal.tsx`: Applied todo result cards now separate task category as `@`, linked activity hierarchy as `#`, and scope domains as `%`, and they respect the auto-link scope toggle when merging activity-based domains into newly created todos.
- `AIBackfillChatModal.tsx`: The shared AI workspace now distinguishes create-vs-edit intents, can update existing todos, create subtasks under parent todos, and patch existing logs by returning only target ids plus changed fields for local application.
- `AIBackfillChatModal.tsx`: Changed applied-result metadata to the same `# / % / @` text-prefix convention used by context views, removing the extra category icon so association lines read more consistently.
- `AIBackfillChatModal.tsx`: Added a dedicated grayscale fallback for the `default` color scheme so the AI workspace no longer keeps the warm tinted surfaces that are used by accent themes.
- `AIBackfillChatModal.tsx`: Simplified the AI settings panel by flattening the user-avatar and current-persona layouts, removing redundant helper copy, and tightening the visuals around the existing accent-driven theme tokens.
- `AIBackfillChatModal.tsx`: The shared AI window can now stay mounted at the app level while hidden, so closing the modal does not abort requests that are already running in the background.
- `AIBackfillChatModal.tsx`, `aiService.ts`: Simplified intent routing into a lightweight message-only classification step, removed apply-success toasts because result cards already reflect tool execution, and now only pass unfinished todos into backfill planning context.
- `AIBackfillChatModal.tsx`: Replaced the old delete-style top-right action with a history drawer, keeps users in one default conversation flow, and only allows creating a new session from the history panel.
- `AIBackfillChatModal.tsx`: The todo-page magic button now opens this same shared dialog, replacing the older dedicated AI todo parse/confirm modals with one unified conversation entry.
- `AIBackfillChatModal.tsx`: History-session cards now support inline rename plus guarded delete, and deleting the last session automatically recreates a clean fallback conversation.
- `AIBackfillChatModal.tsx`: Added persona presets plus editable avatar/name/addressing/system-prompt settings, with session-level persona binding so different conversations can keep different assistant styles.
- `AIBackfillChatModal.tsx`: AI settings now keep avatar editing inside the same panel, replacing the old emoji prompt with an inline editor plus quick emoji choices and a clearer two-column settings layout.
- `AIBackfillChatModal.tsx`: The emoji-avatar editor now removes the redundant draft preview tile, and emoji avatars render more centrally inside the round chat/header avatar containers.
- `AIBackfillChatModal.tsx`: Recent dialogue rounds are now pulled through an explicit per-session conversation-history cache before formal AI requests, and persona selection uses a subtle checkmark state instead of turning the whole card black.
- `MainLayout.tsx`: Added a `min-h-0` flex guard on the main content shell so nested scene-mode card lists can scroll instead of being clipped on some mobile WebViews.
- `AIBackfillChatModal.tsx`: The empty-chat state is now reduced to concise backfill/todo examples, and the built-in personas have been refreshed into more distinctive presets with customized user call names.
- `AIBackfillChatModal.tsx`: Custom personas can now be deleted from the settings panel with inline confirmation, and any sessions using that persona automatically fall back to the default built-in preset.
- `AIBackfillChatModal.tsx`: Added a quick-context cache toggle that can send the most recent `n` conversation rounds with each AI request, where `n` is configured by the active persona.
- `AIBackfillChatModal.tsx`: The shared AI dialog now runs a lightweight intent-classification pass before formal execution, can directly create todos alongside logs, and exposes quick open-detail / undo actions for AI-created todos.
- `AIBackfillChatModal.tsx`: AI-applied logs and todos now re-check auto-link rules before saving so missing rule-based domains are merged in even when the model returns incomplete scope data.
- `AIBackfillChatModal.tsx`: AI backfill chat now defaults to today, passes latest-log and todo hierarchy context into tool planning, applies per-call dated records locally, and shows full date-aware results for cross-day or past-day backfills.
- `TodoDetailModal.tsx`: Overlay-mode todo details now mount as a fixed `z-[100]` viewport layer so they stay above the shared AI chat window instead of rendering behind it.
- `TodoDetailModal.tsx`: Styled the inherited parent-task jump target with a dashed underline so the subtask detail page makes that link state more obvious.
- `TodoDetailModal.tsx`: Parent todo timeline tabs now aggregate direct child-task logs into the same history list and duration stats while keeping manual progress recalculation scoped to the current todo's own logs.
- `TodoDetailModal.tsx`: Parent todo timeline entries now add an `@子任务标题` badge whenever a record comes from a direct child task, so merged history stays attributable.
- `TodoDetailModal.tsx`: Fixed the subtask-to-parent navigation regression so tapping a parent task from inherited info opens the parent detail page without crashing.
- `TodoDetailModal.tsx`: Renamed subtask inherited-field copy from `范围` to `领域` so the detail page matches the actual association concept.
- `TodoDetailModal.tsx`: Recurring todos now hide the `子任务` tab entirely, so only non-recurring parent todos can manage or create child tasks.
- `TodoDetailModal.tsx`: Added a dedicated `子任务` tab alongside `细节 / 时间线`, so parent todos can manage children in their own pane while child todos show inherited parent-owned fields as read-only.
- `TodoDetailModal.tsx`: Added a detail-level `Pin` toggle so todos can be marked for top placement in the `排期 -> 今` list without leaving the detail screen.
- `TodoQuickActionsModal.tsx`: Added a lightweight `Pin / 取消 Pin` row and pinned-state metadata so quick actions can toggle the today-schedule priority flag directly.
- `TimerFloating.tsx`: Matched Todo-view floating timers to the narrower Record-style avoidance width and responsive control hiding so they leave clear space for the bottom-right floating action button.
- `TodoQuickActionsModal.tsx`: Switched backdrop dismissal to pointer-down handling and stops panel pointer events from bubbling so desktop row clicks no longer open and instantly dismiss the shared quick-actions sheet.
- `TodoQuickActionsModal.tsx`: Extracted the todo quick-actions sheet from `TodoView` so list rows and week badges now share the same lightweight action panel.
- `TodoScheduleAssignModal.tsx`: Fixed the week-planning schedule modal to a stable three-quarter viewport height so the panel no longer grows or shrinks with its content.
- `TodoDuplicateModal.tsx`: Trimmed the duplicate modal helper copy so the quick-copy flow stays lightweight without extra explanatory text.
- `AddLogModal.tsx`: Added direct camera capture functionality, now preferring native camera file-path persistence before falling back to `webPath`.
- `AddLogModal.tsx`: Added batch image selection in the log/backfill modal so desktop file pickers and mobile galleries can append multiple images in one upload pass with summary feedback.
- `TodoAssociation.tsx`: Added an optional collapsed parent/subtask tree mode so Add Log and active focus todo pickers can expand child tasks beneath selectable parent rows.
- `TodoAssociation.tsx`: Added a first-position virtual `今天` category so shared todo pickers can surface pinned tasks plus todos arranged for today without switching into each source category.
- `TodoAssociation.tsx`: Updated progress display logic in associated parent modals/views (`AddLogModal`, `FocusDetailView`) to reflect active progress increments in real time with a distinct color.
- `NavigationDecorationSelector.tsx`: Added support for uploading and managing custom navigation decorations using Capacitor Filesystem.
- `DetailTimelineCard.tsx`: Month-view date headings now come only from countable logs in the selected month; planned-only dates are hidden while same-day planned records remain attached to real activity dates.
- `ActivityAttributeSummary.tsx`: Resolves ID-based custom attributes for compact timeline display beneath record notes.
- `TimelineScheduleCanvas.tsx`: Displays compact activity attributes below notes in sufficiently tall split-layout time blocks.
- `RoutineChecklistPreview.tsx`: Renders Routine Markdown checklist notes as visual checkbox rows in timeline cards and time blocks.
- `ScopeAssociation.tsx` and `TodoAssociation.tsx`: Support title-free embedding in compact settings editors such as Routine steps.
- `ActivityAttributeStatistics.tsx`: Uses the app-wide `--accent-color` theme for attribute statistics and type-specific visualizations.
- `DetailTimelineCard.test.ts`: Added regression coverage for cross-month, planned-only, same-day planned, and all-record timeline grouping.
- `FeishuAutoSyncPanel.tsx`: Displays the local account-bound auto-sync switch, pending/blocked status, last success and retry action. The root hook owns scheduling.
- Update 2026-10-02: `TagStickerGroupSection.tsx` manages tag sticker previews capped at 96px, create/ZIP import actions, and a shared contextual usage hint. `StickerSetEditModal.tsx` reuses `TagAssociation.tsx` to associate groups with tags; `KeywordColorSequenceModal.tsx` enables linked tag stickers; `DetailTimelineCard.tsx` centers the first available daily sticker with a small bottom-right gray date overlay, gray keyword calendar dates, heatmap-style empty cells, and color fallback. `TagStickerCalendar.test.tsx` covers calendar and settings rendering.

- Update 2026-10-14: Week and month schedules display a full `Plan` label, the shared color editor includes Plan, and the task detail hint describes all seven types.
- Update 2026-10-25: `ActivityAttributeStatistics.tsx` offers a tag-only cross-day activity source with independent start/duration/end metrics and a validated four-digit HHMM day boundary. `stats/CrossDayStatistics.tsx` coordinates trends and all-time year paging; `stats/CrossDayCharts.tsx` renders static compact calendars matching tag/category duration charts and annual interval small multiples. Only `stats/InteractiveTrendChart.tsx` selects daily details. `__tests__/crossDayStatisticsRendererHarness.tsx` and `scripts/check-cross-day-statistics-smoke.mjs` verify desktop/mobile editing, input validation, persistence, year/all-time layouts and Chinese rendering.
- Update 2026-10-25: `stats/CrossDayOverview.tsx` adds an independent three-metric overview table to the cross-day chart editor; other charts no longer repeat KPI summaries. Cross-day plots use the shared metric/month/date color sequence, adapt complete clock labels to cell width, and share occupied-clock timeline bounds. `stats/CrossDayCharts.css` provides scoped thin scrollbars. Renderer checks cover overview persistence, coexisting cards, palette colors, fitted annual clocks, trimmed axes and real wake gaps at mobile and desktop widths.
- Update 2026-10-25: `stats/CalendarValueLabel.tsx` replaces CSS-sized daily numbers with bounded SVG glyphs for cross-day/tag/category calendars, and value-mode month grids respect container width with a 140px minimum. `stats/CalendarDisplayToggle.tsx` replaces both mode pills with one icon on the title row. Cross-day and legacy trend renderer harnesses verify glyph boundaries, enlarged text, narrow widths, independent preferences and icon alignment.

- Update 2026-11-12: TimelineMultiDayView now routes agenda/desktop-rail task drags to dated schedules or Bento plan creation. TimelineDraggableTodo shares pointer feedback and keeps horizontal touch scrolling. TimelineMultiDayScheduleRail reuses month-view category/hierarchy models and maybe/arrange/due tabs; it can collapse and is hidden on mobile. TimelineScheduleCanvas lets these task sources dismiss inline editing in the same gesture.

- Update 2026-11-12: TimelineMultiDayView exports its workspace props for TodoMultiDayView. TimelineScheduleCanvas accepts allowBackfill (default true); disabling it removes idle-time creation targets without changing plan gestures. AppRoutes wires the multi-day workspace through Todo with the existing record, plan and review callbacks.
- Update 2026-11-12: TimelineScheduleCanvas shows linked `#tag` and `%scope` notes below the plan action title. TimelinePlanTodoEditor reuses hierarchical TodoAssociation selection with confirmation, cancellation and back/focus handling, preserving plan timing and notes while respecting recurring-plan locks. Single-day and multi-day canvases share todo categories.

- Update 2026-11-12: TimelineScheduleCanvas resolves cross-day move targets in multi-day columns while preserving block duration and links; TimelineBlockDragPreview renders one pointer-anchored floating block while the stationary source is hidden; TimelineMultiDayView highlights target dates and clips outside drops. Month/multi-day rails share useTodoScheduleRail widths, 28px heading alignment, 26px task rows and month-style 28-percent paper tint. TodoScheduleRailDivider uses 350ms captured long press plus keyboard resizing.

- Update 2026-11-12: Month sidebar collapse/reopen controls sit in the rail itself, retaining a 34px reopen strip. TodoCategoryMarker replaces grip icons in both planning rails using Todo category colors. TodoScheduleToolbar exposes view switching on desktop/mobile; the desktop button names the current view. Floating block previews update compositor transforms directly without rerendering all dates and retain privacy-mode note blurring.

- Update 2026-11-15: `AssociatedTodoList.tsx` paginates tag, category and scope associations by ten root tasks per page. Expanded subtasks stay with their parent, completion summaries cover the whole list, and page bounds adjust when tasks are removed.

- Update 2026-11-15: The settings assistant receives aggregate usage and per-tag deletion availability. Activity-system drafts show complete ordinary-language discussion before user confirmation; emoji lead each preview row and uiicons align at the end. Explicit confirmation messages execute only the latest reviewed local plan, and all cards refresh after the command result.

- Update 2026-11-15: `AIBackfillChatModal.tsx` classifies initial logs locally and supplies an aggregate new-user profile without sending log text. Personal records and the confirmation/undo workflow remain intact.

- Update 2026-11-16: `AIBackfillChatModal.tsx` connects the activity migration adapter. Referenced tag moves/merges show historical/filter impacts and require a manual checkbox before applying or undoing; chat confirmation cannot bypass approval. The isolated renderer harness covers persisted migration, reload, undo and private-snapshot exclusion on desktop/mobile.

- Update 2026-11-24: Goal Details stays in inline edit mode, the overview places its feature hint beside the first goal title with no add button or extra top spacer and always shows every progress item, source progress uses bounded visual summaries, and item editing follows the AddLogModal bottom-sheet pattern. The goal back action clears the selected detail before search-return handling; milestone completion remains current state and is not stored as edit history.

- Update 2026-11-16: The first settings-assistant request shows a local first-use keep/clear dialog for default tags plus empty/initial logs. Foreground AI waits for the choice, persistence and refreshed application state; closing or a cleanup failure does not call AI. Keeping examples sends the complete retained tags, scopes, tasks and goals as current context; clearing them leaves naturally empty collections. The isolated renderer covers both choices, dismissal, failure/retry and persisted decisions on desktop/mobile.

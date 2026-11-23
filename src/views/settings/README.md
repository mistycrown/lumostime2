# Settings Views

Update 2026-11-16: `PrincipleLibraryView` gives self-beliefs their own groups with the same filter, create, rename, delete, and edit-assignment flow as principles. `lumostime_self_belief_groups` is included in exports and cloud sync alongside `lumostime_self_beliefs`.

Update 2026-11-10: Desktop navigation preferences include Favorites, Achievement Bottle and Daily Check Overview shortcuts. Newly added shortcuts are hidden by default except for the achievement bottle and daily-check overview; users can toggle each shortcut independently.

Update 2026-11-04: The experimental floating-ball preferences expose four configurable button positions, action/visibility dropdowns, icon choices, reordering and reset. The switch remains default-off and explicitly marked 开发中.

Update 2026-11-03: `PreferencesSettingsView` includes the Android-only floating quick-menu development switch. Classic mode remains the default for both existing and new users; the separate Android floating-ball visibility switch keeps its existing role.

Update 2026-11-03: Invalid-reference previews use a checkbox-only select-all control with an accessible label and indeterminate state when only some rows are selected.

Update 2026-11-03: The standalone “清除无效引用” action first checks connected cloud storage and restores available files, then lists remaining images with their referring records/settings. Selection and confirmation are required; cancellation preserves references. Execution rechecks cloud/local state and applies content, theme catalogs and saved-theme changes through Settings' normal local persistence path.

Update 2026-11-03: Data Management displays original/thumbnail file totals, content/theme/shared image counts, unclassified local files, missing references and orphaned thumbnails. Rebuild produces a readable inventory report, export reports actual archive contents and failed filenames, and all image maintenance controls are mutually disabled during ZIP export/import and cleanup.

Update 2026-10-30: WebDAV, COS and compatible-S3 restore buttons share the app's `ConfirmModal` warning style and local-backup notice. Cancellation does not start a transfer; confirmed restores retain busy state until completion and reset it in `finally`.

Update 2026-10-26: Data Management names cloud image repair “按本地同步云端图片”, with an explicit upload-missing/delete-extra confirmation. Image maintenance and ZIP import controls are mutually disabled during active work.

Update 2026-10-24: Journal export shows native save percentage separately from the rendered page count so large/custom-font PDFs do not appear stuck at their final page while writing to Android storage.

Update 2026-10-24: Journal PDF export matches adjacent settings cards with monochrome checkboxes and unchanged shared dropdown styling. Thirteen switches select rendered page groups: month/week side reviews follow their overview pages, and daily plans, full logs, routines, summary/sticker and guidance follow one daily-page switch. Unlocked appearance defaults to the theme color and offers the shared built-in/custom color palette plus independent print/content font dropdowns.

Update 2026-10-23: Data Management passes Collections, membership entries and review templates into PDF projection; this keeps symbolic Log associations and the section/group/question guidance hierarchy complete.

Update 2026-10-23: `JournalPdfExportPanel.css` uses semantic Radix light/dark scales, flat controls, 0.5px borders and only 12/14/18px text. Decorative cards, motion, duplicate descriptions and middle-dot separators are omitted.

Update 2026-10-23: Journal export offers eight independent sections. 周计划 contains task lists, 时间轴 is the weekly colored calendar overview, and 日志 contains full chronological records and notes. The latter two are selected separately.

Update 2026-10-23: Journal PDF dates use eight-digit numeric text fields with 今天/本周/上周/本月/上月/本年/去年/全部 shortcuts. Current periods include their complete calendar interval. Handwriting stays fixed to WenKai for this version; no custom-font picker is introduced yet.

Update 2026-10-23: Data Management includes `JournalPdfExportPanel.tsx` above Excel export. It provides eight-digit inclusive dates, shortcuts, eight selectable content groups, A4 whole-book landscape/A5 portrait-spread labels, optional cover/empty dates and cancellable progress. Daily detail is selected by default. Annual plans receive current goals and major goals from Settings. Validation errors and export failures recover without changing application data.

Update 2026-11-23: Annual plans also receive `goalsV2` and check templates so the PDF includes the unified three-layer goal structure.

Update 2026-10-18: `FiltersSettingsView` and automatic daily-check configuration share `FilterExpressionInput`, keeping expression editing and AND/OR/exclusion guidance consistent.

Update 2026-10-13: `DesktopWidgetSettingsView` refreshes its toggles when native widget restore or close broadcasts updated preferences.

Update 2026-10-11: `NodeManageView` adds “新增节点” below each category, including empty categories and 未分类. Names edit inline, save into that category, and reject invalid/duplicate names. Cancel, Escape and hardware back dismiss the draft; successful creation clears search so the new capsule is visible.

Update 2026-10-11: `NodeManageView` adds category title edit/delete buttons; selected-node controls retain only classification and ordering. Category names edit inline; destructive actions require confirmation. `NodesSettingsView` resets a removed category filter to all categories. Node deletion is available in the details 细节 tab, discarding pending biography/AI edits before removal.

Update 2026-10-09: Settings → 内容 → 个人词典 opens `PersonalDictionarySettingsView.tsx`, a print-inspired word list with batch entry, case-insensitive deduplication, search and removal. Changes persist immediately and participate in preference backup/restore.

Update 2026-10-07: Node directory and management headers match SearchView's padding (top 16px, bottom 12px), 24px back icon with 4px button padding, 18px title and the shared `--app-safe-area-top` offset.

Update 2026-10-07: NodesSettingsView uses a searchable category popover, defaults to persisted manual order, and adds a top-right management entry. NodeManageView wraps draggable capsules in category sections, supports touch/mouse moves and category ordering, edge scrolling, cancellation and click/button alternatives. Unclassified stays last; search preserves hidden nodes during moves.

Update 2026-10-07: The node settings entry uses a distinct Network icon. The compact node directory groups by category, supports category filtering/creation, and places unassigned nodes in 未分类. Empty categories remain selectable without adding empty groups to the all-category list.

Update 2026-10-07: Timeline quick actions can open the node directory. The shortcut marks the settings submenu as originating from Timeline so its visible and Android hardware back actions return to Timeline; ordinary Settings entry still returns to the settings main list.

Update 2026-10-06: Settings → 内容 → 节点 opens `NodesSettingsView.tsx`, a compact two-line directory searchable by name/alias and sortable by recency, backlink count or name. Selection opens the global node-detail overlay.

2026-10-06：`FiltersSettingsView.tsx` 保存筛选器统计卡片和配色；编辑名称、表达式时保留既有配置与图标。

2026-10-03：飞书日历页增加本机、按账号保存的自动同步开关、队列状态与立即同步；历史手动同步保留，忽略分类偏好同时影响全局自动调度。

`src/views/settings/` contains full-screen settings subviews extracted from the main `SettingsView.tsx`.

## Updates

- 2026-10-03: Feishu test categories use the shared themed `CustomSelect`, category color dots and a portal dropdown. Archived/removed selections fall back to the same active category that the test uses; with no active categories, the main calendar is used.

- 2026-10-03: Feishu imports resolve linked todo/scope names from hydrated local data and include notes, attributes, focus/mood scores, progress and Log IDs in sectioned calendar descriptions. Existing imported events remain deduplicated rather than overwritten.

- 2026-10-03: Feishu now guides users to create their own app on Feishu, then authorize calendars from the second consent button. Electron uses the local main-process executor; Web/Android use the personal execution service. Existing test/import and numeric dates remain explicit user actions.

- 2026-10-02: The Feishu page always shows the connection entry, uses the unified service OAuth flow, and automatically creates/reuses one calendar per activity category with its initial category color. Users can test a selected category and explicitly import actual records; there are no service URL or credential fields.

- 2026-10-02: `FeishuCalendarSettingsView.tsx` uses eight-digit numeric text dates with 本周/本月/上周/上月 presets, validates real/reversed dates, previews eligible records/categories and imports five records per batch with progress and created/skipped/failed totals.

- 2026-10-02: `FeishuCalendarSettingsView.tsx` adds the manual calendar connectivity/test-block action; credentials stay on the server and test results are shown in the settings page.

- 2026-09-08: `ReviewOverviewQuestionVisibilityView.tsx` adds per-question display toggles grouped by review template; hidden questions are filtered from Review Overview counts and details without changing review data.

- 2026-08-09: `ReviewOverviewView.tsx` adds a `回顾总览` settings subpage that groups Daily/Weekly/Monthly review answers by template group and question, with newest-first answer detail.
- 2026-08-09: `ReviewOverviewView.tsx` now makes each answer date a low-key link into its source review while preserving the return stack: source detail, answer detail, then overview.
- 2026-08-09: `ReviewOverviewView.tsx` now matches tag-detail side spacing, hides its scrollbars, and renders choice answers as capsules plus rating answers as icon scores.
- 2026-07-29: `PreferencesSettingsView.tsx` keeps the Display-section Chronicle layout selector; the schedule canvas now starts from the current time and no longer exposes a default-hour selector.
- 2026-07-31: `PreferencesSettingsView.tsx` renames the Chronicle layout selector to `默认脉络布局`, clarifying that navigation taps can temporarily switch the active Timeline layout without changing this default.
- 2026-06-06: `FiltersSettingsView.tsx` now labels `@` syntax as `待办/分类`, aligning the settings help text with the shared custom-filter behavior for linked-log todo matches.
- 2026-05-17: 重构设置菜单布局，新增了“Windows 特性”分组，将“PC端小组件”与原在数据同步分类下的“导出到 Obsidian”归拢在此专有分组下，并确保其在安卓端不可见。
- 2026-05-17: 优化了显示条件，结合 !Capacitor.isNativePlatform() 逻辑彻底确保“PC端小组件”设置项在 Android 端隐藏。
- 2026-05-17: 进行了重命名与界面极简化修改，将设置项名称由“桌面今日小组件”更名为“PC端小组件”，并移除各小组件选项下的详细说明文字，仅保留标题。
- 2026-05-17: `DesktopWidgetSettingsView.tsx` added a toggle switch and IPC launcher for the "Desktop Month Widget" (桌面月历小组件).
- 2026-05-14: `AISettingsView.tsx` now supports named AI API presets with a built-in `默认预设`, custom preset create/rename/delete actions, provider-template switching, and per-preset `API Key / baseUrl / modelName` storage while switching the active preset immediately.
- 2026-05-10: `PreferencesSettingsView.tsx` changed the post-start timer jump behavior from a boolean toggle into a three-option selector.

## Current Subviews

### `DesktopWidgetSettingsView.tsx`
- Toggle switches for "Desktop Today Widget" and "Desktop Month Widget" (re-styled to only show titles for a cleaner look)
- Triggers open/close Electron IPC events for each desktop widget
- Validates desktop availability so it gracefully disables toggles on web/mobile clients

### `CloudSyncSettingsView.tsx`
- WebDAV connection settings
- Upload/download data with cloud sync
- Disconnect and clear sync config

### `AISettingsView.tsx`
- AI preset selection and quick switching
- Built-in `默认预设` plus custom preset create/rename/delete
- Provider template selection: Gemini, DeepSeek, 硅基流动, OpenAI 兼容, 自定义
- Independent `API Key / API 地址 / 模型名称` storage per preset
- Save and connection test

### `S3SyncSettingsView.tsx`
- S3 / COS connection settings
- Upload/download sync data
- Disconnect and clear config

### `DataManagementView.tsx`
- JSON import/export
- Excel export
- Image cleanup and consistency tools
- Cloud backup cleanup
- Reset and clear data actions

### `ReviewOverviewView.tsx`
- Browse Daily, Weekly, and Monthly review answers from Settings > Content
- Uses historical `templateSnapshot` groups before falling back to current review templates
- Opens per-question answer detail sorted newest first

## Integration Notes

- Each subview receives `onBack` so it can return to the main settings page.
- Shared state is still passed through props from `SettingsView.tsx`.
- Keep visual language consistent with the rest of settings: full-screen layout, soft stone palette, and minimal controls.
2026-10-03：飞书日历页引导用户在官方网页创建专属应用，再点击“授权飞书日历”；按阶段重新打开确认网页。创建和授权阶段都不导入日程。保留已连接后的测试、分类日历、八位数字日期和手动正式导入。

2026-10-03：手动同步增加更新、删除和分类迁移计数；删除由完整本地快照与账号账本比对，空范围仍可同步。日期变化或数据重新加载时停止后续批次，避免把尚未加载的记录判成删除。

2026-10-03：日期下方增加紧凑的“忽略分类”多选按钮，不显示分类色点，选中用深色背景和小勾表示。本机记住选择，并更新导入数量预览。忽略分类的记录不新增、更新、迁移或删除；来源分类也被忽略的迁移记录保留原日程，取消勾选后恢复同步。

2026-10-24：手账 PDF 按年度、每月、每周、每日提供 19 项独立内容选择，增加年度和周度时间分布，纸张使用共享 CustomSelect。兑换码验证后显示主题色和排版/内容两个字体选项，复用投喂小鱼干的上传字体；未解锁时使用黑色强调色及默认黑体/文楷，不显示字体自定义。
Update 2026-11-09: `PrincipleLibraryView` labels its back control as `返回设置`, so desktop shortcut entry can return cleanly from the direct subpage.

- Update 2026-11-12: PreferencesSettingsView lists multi-day under Todo secondary navigation; Chronicle defaults now offer only timeline and Bento.

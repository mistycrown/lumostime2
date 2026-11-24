# Constants Directory

Update 2026-11-24: `goalExamples.ts` ships multi-source v2 examples with boolean and staged manual milestones, backed by default logs, todo children and daily reviews. `goalHints.ts` contains the user-approved overview guide; per-item hints are removed. `scripts/export-goal-demo-data.mjs` exports synthetic design fixtures using the production evaluator.

Update 2026-11-18: Settings profile v11 accepts an optional scene proposal reply. The scene skill demonstrates an edit addressed by existing IDs that supplies only the two changed time boundaries.

Update 2026-11-18: Settings profile v10 lets activity proposals include an optional concise `reply`. The activity skill asks the model to summarize only requested changes; previews default to changes and offer a full-system toggle. Confirmation and historical migration requirements remain explicit.

Update 2026-11-18: Settings profile v9 and all four skill workflows share `SETTINGS_ASSISTANT_INSTRUCTION_POLICY`. Configuration changes require concrete user instructions; missing business parameters trigger clarification. Default-system detection does not authorize redesign. Icons, IDs and unit conversions remain automatic; schema examples do not supply business defaults.

Update 2026-11-11: The settings assistant can load goal breakdown and achievement rule skills. Guidance identifies goal duration values as seconds, achievement duration units as minutes, and warns that rule changes recalculate the current bottle's historical snapshots.

Update 2026-11-09: Settings-assistant icon guidance now requests uiicon semantics and unlocked image numbers only. The model chooses emoji independently; the catalog no longer includes emoji suggestions.

Update 2026-11-09: The activity skill distinguishes existing IDs scoped by object type from globally unique temporary refs in a single proposal. Legitimate `study`/`dev` ID reuse must not be repaired by rewriting IDs or migrating history.

Update 2026-11-09: Settings profile v5 adds a separate two-attempt output-format repair budget. Protocol guidance gives exact reply/clarify/read/proposal envelopes and keeps questions/statistics inside the reply string; correction feedback never grants additional tools or execution permission.

Update 2026-11-09: The activity-system skill explicitly preserves IDs, parent categories and historical attribute/option metadata. Deletion, merging and cross-category moves require the existing tag-management workflow. Name-rule safety failures must be explained without bypassing checks or claiming a migration happened.

Update 2026-11-09: Settings profile v4 declares bounded automatic structure paging and six allowlisted `kinds`. The activity-system skill distinguishes global counts from view coverage, reads tasks independently when needed, and never asks for separate permission to continue a read-only query.

Update 2026-11-09: The v3 settings profile enables `time_blocks` alongside `activity_system`. Its on-demand workflow discusses fixed commitments, workday/weekend differences, rest and buffer blocks, typed real card references, explicit switching changes and user confirmation. `scenes.structure` provides paginated group/slot/card ids; goal and achievement write skills remain unavailable.

Update 2026-11-09: `settingsAssistantSkills.ts` exposes the four-stage onboarding manifest and on-demand `activity_system` workflow/schema. Only the first skill can propose confirmed writes. The v2 assistant profile includes `setup.structure` and `icons.catalog`; existing help and navigation allowlists still gate other operations.

Update 2026-11-08: `settingsAssistantHelp.ts` defines the read-only settings-assistant profile, five context modules, twelve verified help topics and eight allowlisted navigation destinations. Goal guidance covers all six current metrics and explicitly identifies duration values as seconds.

Update 2026-10-11: `timelineQuickActions.ts` includes the optional `settings` shortcut for the Timeline More menu and configurable pinned header buttons.

Update 2026-10-09: `SETTINGS_KEYS.PERSONAL_DICTIONARY` names the persisted personal-word preference.

Update 2026-10-05: `storageKeys.ts` adds the anonymous diagnostics user ID key.

This directory contains application-wide constants, configuration, and static data.

Update 2026-05-18: `achievementCollections.ts` now recognizes default bottle presets by id, preset name, and stale `.../bottle/NN.png` asset URLs so Electron desktop builds can repair broken bottle artwork after updates or restored old data.

Update 2026-07-29: `storageKeys.ts` now persists the Chronicle layout, todo-column collapse state, and resized todo-column width; the obsolete default schedule-hour key was removed.

Update 2026-07-30: `storageKeys.ts` now persists the todo and quick-color split sidebars as responsive 26%-70% ratios, migrating old pixel widths where needed.

Update 2026-05-12: `timelineQuickActions.ts` now includes a `collections` quick-action key so the timeline header can deep-link into `设置 > 内容 > Collections`.
Update 2026-11-12: Dream's organizer prompt moved to `src/prompts/assistant/dream-mode.md` and is loaded through `assistantPromptService`; this directory no longer owns a Dream prompt constant.
Update 2026-05-06: `aiPersonaSystemPrompts.ts` now centralizes the six built-in AI chat persona system prompts so `AIBackfillChatModal.tsx` can reference shared long-form prompt copy instead of inlining it.
Update 2026-03-12: `storageKeys.ts` now includes timeline appearance storage keys for normal timeline record nodes.
Update 2026-03-21: `redemptionHashes.ts` now normalizes legacy `Xor` / `xor` fields so key-index-0 redemption codes validate correctly.

## Files

### Storage Management
- `storageKeys.ts`: localStorage 键名统一管理
  - 集中管理所有 localStorage 键名
  - 提供类型安全的工具函数（get/set/getJSON/setJSON/getBoolean/setBoolean）
  - 按功能分类：TIMEPAL_KEYS, THEME_KEYS, USER_DATA_KEYS, SETTINGS_KEYS, SYNC_KEYS, SPONSORSHIP_KEYS

### TimePal Configuration
- `timePalConfig.ts`: 时光小友配置
  - 小动物类型定义
  - 图片路径管理
  - Emoji 占位符
  - 形态等级配置

- `timePalQuotes.ts`: 时光小友名言库
  - 内置激励名言
  - 自定义名言支持

### AI & Dream
- `aiPersonaSystemPrompts.ts`: 内置 AI 聊天 persona 的共享 system prompt 文案
- `dreamTopicPresets.ts`: Dream 默认关注领域预设，供 Dream 首次初始化与后续统一维护

### Security
- `redemptionHashes.ts`: 兑换码哈希值（用于投喂功能验证）

### Legacy
- `constants.ts`: 旧版常量文件（可能需要迁移到其他文件）

## 使用示例

### storageKeys.ts
```typescript
import { TIMEPAL_KEYS, storage } from '../constants/storageKeys';

// 类型安全的存储操作
storage.set(TIMEPAL_KEYS.TYPE, 'cat');
const type = storage.get(TIMEPAL_KEYS.TYPE);

// JSON 存储
storage.setJSON(TIMEPAL_KEYS.CUSTOM_QUOTES, ['quote1', 'quote2']);
const quotes = storage.getJSON<string[]>(TIMEPAL_KEYS.CUSTOM_QUOTES, []);

// 布尔值存储
storage.setBoolean(TIMEPAL_KEYS.FILTER_ENABLED, true);
const enabled = storage.getBoolean(TIMEPAL_KEYS.FILTER_ENABLED, false);
```

### timePalConfig.ts
```typescript
import { getTimePalImagePath, getTimePalEmoji } from '../constants/timePalConfig';

const imagePath = getTimePalImagePath('cat', 3);
const emoji = getTimePalEmoji('cat');
```

## 设计原则
1. **集中管理**：避免硬编码字符串分散在各处
2. **类型安全**：使用 TypeScript 类型定义确保类型安全
3. **易于维护**：修改常量只需在一处进行
4. **清晰分类**：按功能模块分类组织

## Recently Added (2026-05)
- `aiPersonaSystemPrompts.ts`: 新增 - 统一维护六个内置 AI 聊天 persona 的长文 system prompt，供 `AIBackfillChatModal.tsx` 直接引用。

## Recently Added (2026-02)
- `storageKeys.ts`: 新增 - 统一管理所有 localStorage 键名，提供类型安全的工具函数

> ⚠️ 本文档最后更新：2026-02-09

- Update 2026-11-15: `settingsAssistantSkills.ts` documents required refs for new activity-system objects and optional refs for existing objects with explicit IDs; colliding refs still require explicit disambiguation.

- Update 2026-11-15: Settings assistant profile v6 teaches program-guided redesign of default tags, explicit unused-label deletion and full discussion before confirmation. Deletion availability is supplied per tag; unavailable evidence must not be presented as proof of no references.

- Update 2026-11-16: The settings assistant asks whether to keep or clear verified first-use examples only after the user sends a request. Retained defaults remain complete model context; clearing leaves naturally empty collections. Profile v8 also keeps concrete todos iconless while requiring icons for todo categories.

- Update 2026-11-16: Profile v8 teaches existing-ID cross-category moves and explicit `merges` targets. Referenced labels can enter migration review; the assistant must explain the complete draft and historical impact, then direct users to manual checkbox approval. References without replacement targets and conflicting attribute mappings still require resolution.

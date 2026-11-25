# 本周聚焦 Implementation Plan

**Goal:** 为周回顾增加按周保存的聚焦内容，并在排期页展示和支持直达编辑。

**Architecture:** 在 WeeklyReview 增加可选 focus 字段保存事项数组，并兼容旧 Markdown 字符串。周回顾以逐条输入方式维护事项。单列周视图将聚焦渲染为与普通排期条目一致的行，八宫格在月份或 FOCUS 标题旁提供始终可用的图标切换，空周可直接创建聚焦。入口通过 AppRoutes 打开周回顾并设置初始标签。

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest, Vite

**Spec:** docs/plans/2026-11-25-weekly-focus-design.md

## Global Constraints

- 所有代码使用 UTF-8 编码。
- 延续现有 React + TypeScript 风格和周回顾持久化机制。
- 不影响旧周回顾数据，聚焦字段可选。
- 排期页随选择周显示对应周聚焦。

## Review Focus

- 旧周回顾无 focus 字段时维持原八宫格月历入口。
- 切换周后不可残留上一周的聚焦文本。
- 聚焦入口必须以对应周起止日期打开回顾，并选择聚焦标签。
- 旧记录中的 Markdown 无序列表、有序列表和任务清单均应兼容读取。
- 无聚焦或只有空白文本时隐藏提醒并保持原有排期布局。

### Task 1: 周回顾数据与编辑

**Files:**
- Modify: src/types.ts
- Modify: src/views/WeeklyReviewView.tsx

**Interfaces:** WeeklyReview.focus?: string | string[]; weekly review tab key focus.

- [ ] 在 WeeklyReviewView 添加聚焦标签和逐条聚焦事项编辑区，使用 useBufferedRecord 保存。
- [ ] 运行 npx tsc --noEmit，确认类型检查通过。

### Task 2: 排期周视图展示及跳转

**Files:**
- Modify: src/components/TodoBentoWeekView.tsx
- Modify: src/views/TodoView.tsx
- Modify: src/components/AppRoutes.tsx

**Interfaces:** Bento view receives focusText?: string | string[] and onOpenWeeklyFocus?: () => void.

- [ ] 在单列周视图日期行前渲染 FOCUS 行，并让八宫格左上格可切换 FOCUS 和日历。
- [ ] 从 AppRoutes 将所选周的 WeeklyReview.focus 传给 TodoView，并提供打开对应周聚焦标签的回调。

### Task 3: Verification

**Files:**
- Verify: changed source files and docs/plans/2026-11-25-weekly-focus-design.md

- [ ] 运行相关 Vitest 测试和 npm run build。
- [ ] 检查 diff 和 git status，只暂存本次文件并提交完整功能。

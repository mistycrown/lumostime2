# 本周聚焦 Implementation Plan

**Goal:** 为周回顾增加按周保存的聚焦内容，并在排期页展示和支持直达编辑。

**Architecture:** 在 WeeklyReview 增加可选 focus 字段，由现有周回顾更新和持久化机制负责保存。周回顾增加聚焦标签，Todo 排期视图将所选周的聚焦渲染到顶部和八宫格左上位置，入口通过 AppRoutes 打开周回顾并设置初始标签。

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
- 聚焦解析需正确显示 Markdown 无序列表、有序列表和任务清单。
- 无聚焦或只有空白文本时隐藏提醒并保持原有排期布局。

### Task 1: 周回顾数据与编辑

**Files:**
- Modify: src/types.ts
- Modify: src/views/WeeklyReviewView.tsx

**Interfaces:** WeeklyReview.focus?: string; weekly review tab key focus.

- [ ] 在 WeeklyReviewView 添加聚焦标签和 Markdown 文本编辑区，变更沿用 useBufferedRecord 保存。
- [ ] 运行 npx tsc --noEmit，确认类型检查通过。

### Task 2: 排期周视图展示及跳转

**Files:**
- Modify: src/components/TodoBentoWeekView.tsx
- Modify: src/views/TodoView.tsx
- Modify: src/components/AppRoutes.tsx

**Interfaces:** Bento view receives focusText?: string and onOpenWeeklyFocus?: () => void.

- [ ] 按 Markdown 列表行渲染周聚焦，在周视图最顶端展示提醒。
- [ ] 聚焦内容存在时替换八宫格左上月历格，无内容时保留月历。
- [ ] 从 AppRoutes 将所选周的 WeeklyReview.focus 传给 TodoView，并提供打开对应周聚焦标签的回调。

### Task 3: Verification

**Files:**
- Verify: changed source files and docs/plans/2026-11-25-weekly-focus-design.md

- [ ] 运行相关 Vitest 测试和 npm run build。
- [ ] 检查 diff 和 git status，只暂存本次文件并提交完整功能。

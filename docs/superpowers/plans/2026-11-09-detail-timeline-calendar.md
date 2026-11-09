# Desktop Navigation and Detail Timeline Implementation Plan

> **For agentic workers:** Implement the tasks below in order and keep each change focused.

**Goal:** Add configurable desktop navigation and place the detail calendar left of its record timeline.

**Architecture:** Persist desktop navigation visibility independently of legacy mobile preferences and apply it to primary items, secondary view switches, and shortcut entries. Recompose `DetailTimelineCard` into calendar/summary and history columns at wide widths, preserving stacked mobile and all-record behavior.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vite.
**Spec:** `docs/superpowers/plans/2026-11-09-detail-timeline-calendar-design.md`

## Global Constraints

- Keep source files UTF-8 and preserve the existing component header comment.
- Preserve current mobile behavior and every calendar mode and interaction.
- Keep mobile navigation on the existing `navigationModuleVisibility` preference.
- Keep desktop navigation controls hidden on mobile and mobile controls hidden on desktop.
- Keep the all-record detail timeline layout unchanged.
- Do not add explanatory microcopy or new dependencies.

## Review Focus

- Narrow viewport: layout stacks and has no horizontal overflow; verify at 390px.
- Wide viewport: dates remain compact, summary sits below the calendar, and history aligns to its right; verify at 1440px.
- Calendar modes: heatmap, gallery, and keyword/sticker rendering remain available and aligned.
- Navigation: month changes and clicking a date preserve existing history behavior.
- Shared consumers: tag, scope, category, filter, and node detail pages use the same layout.

---

### Task 1: Recompose the shared detail month view

**Files:**
- Modify: `src/components/DetailTimelineCard.tsx`

**Interfaces:**
- Consumes: Existing `DetailTimelineCard` props and month-view state.
- Produces: Responsive calendar and summary composition shared by detail pages.

- [x] Place the calendar and its summary left of the history list at wide widths.
- [x] Constrain the calendar area so date cells do not grow with the full detail-page width.
- [x] Preserve the stacked narrow layout, calendar controls, display modes, and date clicks.
- [x] Keep the all-record view unchanged.
- [ ] Run build and focused tests after the final navigation changes.
- [ ] Inspect the affected detail timeline at 390px and 1440px widths; visual browser access is unavailable in this environment.

### Task 2: Review shared consumers and finalize

**Files:**
- Review: `src/views/TagDetailView.tsx`
- Review: `src/views/ScopeDetailView.tsx`
- Review: `src/views/CategoryDetailView.tsx`
- Review: `src/views/FilterDetailView.tsx`
- Review: `src/views/NodeDetailView.tsx`

- [x] Confirm every listed detail view uses the shared responsive month layout; all use the shared component.
- [ ] Verify desktop primary, secondary, and shortcut visibility settings independently persist, while mobile still uses legacy settings.
- [ ] Verify the category heading is no larger than desktop primary navigation labels.
- [ ] Inspect the final diff and commit only task files after verification.

### Task 3: Separate desktop navigation preferences

**Files:**
- Modify: `src/contexts/SettingsContext.tsx`
- Modify: `src/constants/storageKeys.ts`
- Modify: `src/components/DesktopNavigation.tsx`
- Modify: `src/components/DesktopViewMenu.tsx`
- Modify: `src/views/settings/PreferencesSettingsView.tsx`
- Modify: desktop menu callers in `src/components/MainLayout.tsx`, `src/views/RecordViewContainer.tsx`, `src/views/TimelineView.tsx`, and `src/views/TodoView.tsx`
- Test: `src/components/DesktopNavigation.test.tsx`, `src/views/settings/PreferencesSettingsView.test.tsx`

- [x] Persist independent desktop primary, secondary, and shortcut visibility while preserving mobile storage and rendering.
- [x] Expose all secondary view switches individually in desktop preferences.
- [x] Use the independent preference values in desktop navigation and all view-menu portals.
- [x] Show desktop controls only at desktop widths and mobile controls only on mobile.
- [x] Reduce the desktop category heading to 16px.
- [ ] Run focused navigation/preferences tests and production build after final edits.

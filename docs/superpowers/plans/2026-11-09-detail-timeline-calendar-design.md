# Desktop Navigation and Detail Timeline Redesign

## Goal

Improve desktop hierarchy and space use across the workspace navigation and detail timelines.

## Current Problem

The record category heading competes with the primary navigation in size. Desktop primary, secondary, and shortcut navigation do not have independent visibility controls. The detail timeline calendar and record history also occupy an awkward vertical sequence on wide screens.

## Design

Reduce the desktop record category heading to the same text scale as the primary navigation. Add independent, persisted visibility controls for desktop primary navigation, each secondary view switch, and the scope/statistics/search shortcut row. Keep the legacy navigation module settings on mobile and leave BottomNavigation reading those existing values.

On wide detail timelines, place the month calendar and its existing total/average and score summaries in the left column, with the history timeline in the right column. Keep the calendar at a restrained readable width. On narrow screens, retain the stacked calendar, summaries, and history.

The month navigation, calendar mode controls, heatmap, gallery and keyword/sticker modes, date selection, and history keep their existing behavior. The all-record view remains unchanged.

## Scope

Implement the layout in the shared `DetailTimelineCard` month view so tag, scope, category, filter, and node detail timelines receive the same responsive treatment. Implement desktop navigation visibility across the persistent rail and existing view-menu portals. Do not change non-timeline tabs, the mobile navigation behavior, or the standalone timeline page.

## Acceptance Criteria

- Wide detail pages show the calendar and summaries left of the record history, without oversized day cells.
- Narrow screens keep the existing stacked calendar, summaries, and history without horizontal overflow.
- All calendar modes, month navigation, date clicks, and record history continue to work.
- The shared layout applies consistently to every detail page that uses `DetailTimelineCard`.
- Desktop users can independently show or hide primary items, each secondary view switch, and the shortcut entries.
- Mobile users retain the legacy navigation visibility settings and behavior.
- The record category heading is no larger than the primary navigation labels on desktop.

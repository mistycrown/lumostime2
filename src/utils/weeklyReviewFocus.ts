/**
 * @file weeklyReviewFocus.ts
 * @input Markdown text stored on a weekly review
 * @output Plain-text focus items suitable for schedule list rendering
 * @pos Utility (Weekly review)
 * @updated 2026-11-25: Parses Markdown list prefixes for weekly focus previews.
 */

export const getWeeklyFocusItems = (focusText: string): string[] => focusText
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => line.replace(/^(?:[-*+]\s+|\d+[.)]\s+)(?:\[[ xX]\]\s+)?/, '').trim())
  .filter(Boolean);

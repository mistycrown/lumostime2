/**
 * @file weeklyReviewFocus.ts
 * @input Markdown text stored on a weekly review
 * @output Plain-text focus items suitable for schedule list rendering
 * @pos Utility (Weekly review)
 * @updated 2026-11-25: Parses Markdown list prefixes for weekly focus previews.
 */

export const getWeeklyFocusItems = (focus: string | string[]): string[] => {
  const items = Array.isArray(focus) ? focus : focus.split(/\r?\n/);
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => item.replace(/^(?:[-*+]\s+|\d+[.)]\s+)(?:\[[ xX]\]\s+)?/, '').trim())
    .filter(Boolean);
};

/**
 * @file timelineMultiDayLayout.ts
 * @updated 2026-11-12: Defaults to compact upper bands and migrates the original spacious defaults without changing custom splits.
 * @input Available panel height, saved proportions and separator drag deltas
 * @output Bounded agenda/check/timeline heights and date-specific review periods
 * @pos Utility (Timeline)
 * @updated 2026-11-12: Keeps the three multi-day bands usable on short screens and when checks are hidden.
 */
import { getStartOfWeek } from './todoScheduleUtils';

export type TimelineReviewKind = 'daily' | 'weekly' | 'monthly';
export interface TimelineBandRatios { agenda: number; checks: number; }
export interface TimelineBandSizes { agenda: number; checks: number; timeline: number; available: number; }
export const TIMELINE_BAND_DIVIDER_HEIGHT = 10;
export const DEFAULT_TIMELINE_BAND_RATIOS: TimelineBandRatios = { agenda: 0.2, checks: 0.12 };

export const normalizeTimelineBandRatios = (value: unknown): TimelineBandRatios => {
  const candidate = value as Partial<TimelineBandRatios> | null;
  if (!candidate || !Number.isFinite(candidate.agenda) || !Number.isFinite(candidate.checks)
    || candidate.agenda! < 0.01 || candidate.agenda! > 0.95 || candidate.checks! < 0.01 || candidate.checks! > 0.95) {
    return { ...DEFAULT_TIMELINE_BAND_RATIOS };
  }
  if (candidate.agenda === 0.3 && candidate.checks === 0.18) return { ...DEFAULT_TIMELINE_BAND_RATIOS };
  return { agenda: candidate.agenda!, checks: candidate.checks! };
};

const minimums = (available: number, collapsed: boolean) => {
  const scale = Math.min(1, available / (collapsed ? 274 : 338));
  return { agenda: 114 * scale, checks: collapsed ? 0 : 64 * scale, timeline: 160 * scale };
};

export const resolveTimelineBandSizes = (height: number, ratios: TimelineBandRatios, collapsed: boolean): TimelineBandSizes => {
  const available = Math.max(0, height - TIMELINE_BAND_DIVIDER_HEIGHT * (collapsed ? 1 : 2));
  const min = minimums(available, collapsed);
  const agenda = Math.max(min.agenda, Math.min(available * ratios.agenda, available - min.checks - min.timeline));
  const checks = collapsed ? 0 : Math.max(min.checks, Math.min(available * ratios.checks, available - agenda - min.timeline));
  return { agenda, checks, timeline: available - agenda - checks, available };
};

export const resizeTimelineBand = (sizes: TimelineBandSizes, divider: 'agenda' | 'checks', delta: number, collapsed: boolean): TimelineBandRatios => {
  if (sizes.available <= 0) return { ...DEFAULT_TIMELINE_BAND_RATIOS };
  const min = minimums(sizes.available, collapsed);
  if (divider === 'agenda') {
    const following = collapsed ? sizes.timeline : sizes.checks;
    const followingMin = collapsed ? min.timeline : min.checks;
    const change = Math.max(min.agenda - sizes.agenda, Math.min(delta, following - followingMin));
    return { agenda: (sizes.agenda + change) / sizes.available, checks: collapsed ? DEFAULT_TIMELINE_BAND_RATIOS.checks : (sizes.checks - change) / sizes.available };
  }
  const change = Math.max(min.checks - sizes.checks, Math.min(delta, sizes.timeline - min.timeline));
  return { agenda: sizes.agenda / sizes.available, checks: (sizes.checks + change) / sizes.available };
};

export const getTimelineReviewPeriod = (date: Date, kind: TimelineReviewKind): { start: Date; end: Date } => {
  if (kind === 'monthly') return { start: new Date(date.getFullYear(), date.getMonth(), 1), end: new Date(date.getFullYear(), date.getMonth() + 1, 0) };
  const start = kind === 'weekly' ? getStartOfWeek(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + (kind === 'weekly' ? 6 : 0)) };
};

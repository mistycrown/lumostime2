/**
 * @file timelineMultiDayLayout.ts
 * @input Workspace height, saved agenda ratio and local calendar dates
 * @output A bounded agenda/time split and date-specific review rows and periods
 * @pos Utility (Timeline)
 * @updated 2026-11-12: Removes the daily-check band and places weekly/monthly review entries on period-ending dates.
 */
import { getStartOfWeek } from './todoScheduleUtils';

export type TimelineReviewKind = 'daily' | 'weekly' | 'monthly';
export const TIMELINE_BAND_DIVIDER_HEIGHT = 10;
export const DEFAULT_TIMELINE_AGENDA_RATIO = 0.2;

export const normalizeTimelineAgendaRatio = (value: unknown): number => (
  typeof value === 'number' && Number.isFinite(value) && value >= 0.01 && value <= 0.95 ? value : DEFAULT_TIMELINE_AGENDA_RATIO
);

export const resolveTimelineAgendaHeight = (height: number, ratio: number): number => {
  const available = Math.max(0, height - TIMELINE_BAND_DIVIDER_HEIGHT);
  const scale = Math.min(1, available / 224);
  return Math.max(64 * scale, Math.min(available * normalizeTimelineAgendaRatio(ratio), available - 160 * scale));
};

export const resizeTimelineAgendaRatio = (height: number, agendaHeight: number, delta: number): number => {
  const available = Math.max(0, height - TIMELINE_BAND_DIVIDER_HEIGHT);
  if (!available) return DEFAULT_TIMELINE_AGENDA_RATIO;
  const ratio = Math.max(0.01, Math.min(0.95, (agendaHeight + delta) / available));
  return resolveTimelineAgendaHeight(height, ratio) / available;
};

export const getTimelineReviewKinds = (date: Date): TimelineReviewKind[] => {
  const kinds: TimelineReviewKind[] = ['daily'];
  if (date.getDay() === 0) kinds.push('weekly');
  if (date.getDate() === new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()) kinds.push('monthly');
  return kinds;
};

export const getTimelineReviewPeriod = (date: Date, kind: TimelineReviewKind): { start: Date; end: Date } => {
  if (kind === 'monthly') return { start: new Date(date.getFullYear(), date.getMonth(), 1), end: new Date(date.getFullYear(), date.getMonth() + 1, 0) };
  const start = kind === 'weekly' ? getStartOfWeek(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + (kind === 'weekly' ? 6 : 0)) };
};

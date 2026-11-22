/**
 * @file timelineShareLayout.ts
 * @input Daily timeline entries, category colors and optional color sequences
 * @output Pure layout helpers for folded time mapping, grid slots, treemap rectangles and category color assignment
 * @pos Utils (Timeline Sharing)
 * @updated 2026-11-22: Grades treemap labels by rendered tile size.
 * @updated 2026-11-21: Adds the layout geometry used by the five workshop timeline cards.
 */

export const TIMELINE_FOLD_MINUTES = 180;
export const TIMELINE_SLOT_MINUTES = 15;
export const TIMELINE_TREEMAP_CANVAS_WIDTH = 339;
export const TIMELINE_TREEMAP_CANVAS_HEIGHT = 212;
export const TIMELINE_TREEMAP_BOTH_MIN_WIDTH = 42;
export const TIMELINE_TREEMAP_BOTH_MIN_HEIGHT = 37;
export const TIMELINE_TREEMAP_NAME_MIN_WIDTH = 30;
export const TIMELINE_TREEMAP_NAME_MIN_HEIGHT = 24;

export const isTimelineSleepCategory = (name: string): boolean => /睡眠|休息|小憩|睡觉/.test(name || '');

const normalizeHex = (color: string): string | null => {
  const value = color.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(value)) {
    return `#${value.split('').map(character => character + character).join('')}`.toLowerCase();
  }
  if (/^[0-9a-f]{6}$/i.test(value)) return `#${value}`.toLowerCase();
  return null;
};

export const withColorAlpha = (color: string, alpha: number): string => {
  const normalized = normalizeHex(color);
  if (!normalized) return color;
  const red = parseInt(normalized.slice(1, 3), 16);
  const green = parseInt(normalized.slice(3, 5), 16);
  const blue = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

export type TimelineTreemapLabel = 'both' | 'name' | 'none';

export const resolveTimelineTreemapLabel = (rectangle: { w: number; h: number }): TimelineTreemapLabel => {
  const width = rectangle.w / 100 * TIMELINE_TREEMAP_CANVAS_WIDTH;
  const height = rectangle.h / 100 * TIMELINE_TREEMAP_CANVAS_HEIGHT;
  if (width >= TIMELINE_TREEMAP_BOTH_MIN_WIDTH && height >= TIMELINE_TREEMAP_BOTH_MIN_HEIGHT) return 'both';
  if (width >= TIMELINE_TREEMAP_NAME_MIN_WIDTH && height >= TIMELINE_TREEMAP_NAME_MIN_HEIGHT) return 'name';
  return 'none';
};

export interface TimelineFoldRange {
  start: number;
  end: number;
  originalSpan: number;
  visualSpan: number;
}

export const findTimelineFoldRange = (
  entries: Array<{ startMin: number; endMin: number; category: string }>,
  enabled = true
): TimelineFoldRange | null => {
  if (!enabled) return null;
  const folded = entries.find((entry) => (
    isTimelineSleepCategory(entry.category) && entry.endMin - entry.startMin > TIMELINE_FOLD_MINUTES
  ));
  if (!folded) return null;
  return {
    start: folded.startMin,
    end: folded.endMin,
    originalSpan: folded.endMin - folded.startMin,
    visualSpan: 110
  };
};

export const buildDualTimeMapper = (fold: TimelineFoldRange | null) => {
  const totalVisual = fold ? 1440 - fold.originalSpan + fold.visualSpan : 1440;
  return (minute: number): number => {
    const value = Math.max(0, Math.min(1440, minute));
    if (!fold) return (value / 1440) * 100;
    if (value <= fold.start) return (value / totalVisual) * 100;
    if (value >= fold.end) return ((value - fold.originalSpan + fold.visualSpan) / totalVisual) * 100;
    const ratio = (value - fold.start) / fold.originalSpan;
    return ((fold.start + ratio * fold.visualSpan) / totalVisual) * 100;
  };
};

export const buildTimelineGridSlots = (
  entries: Array<{ startMin: number; endMin: number; color: string }>,
  slotMinutes = TIMELINE_SLOT_MINUTES
): Array<string | null> => {
  const slotCount = Math.ceil(1440 / slotMinutes);
  return Array.from({ length: slotCount }, (_, index) => {
    const slotStart = index * slotMinutes;
    const slotEnd = slotStart + slotMinutes;
    let overlap = 0;
    let color: string | null = null;
    entries.forEach((entry) => {
      const currentOverlap = Math.min(slotEnd, entry.endMin) - Math.max(slotStart, entry.startMin);
      if (currentOverlap > overlap) {
        overlap = currentOverlap;
        color = entry.color;
      }
    });
    return overlap >= Math.min(4, slotMinutes / 2) ? color : null;
  });
};

export interface TimelineTreemapRect<T> {
  item: T;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const computeTimelineTreemap = <T extends { weight: number }>(
  items: T[],
  x = 0,
  y = 0,
  w = 100,
  h = 100
): Array<TimelineTreemapRect<T>> => {
  if (items.length === 0) return [];
  if (items.length === 1) return [{ item: items[0], x, y, w, h }];
  const weights = items.map(item => Math.max(0.01, item.weight));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const half = total / 2;

  let splitIndex = 1;
  let bestDifference = Number.POSITIVE_INFINITY;
  let accumulated = 0;
  for (let index = 0; index < items.length - 1; index += 1) {
    accumulated += weights[index];
    const difference = Math.abs(accumulated - half);
    if (difference < bestDifference) {
      bestDifference = difference;
      splitIndex = index + 1;
    }
  }

  const left = items.slice(0, splitIndex);
  const right = items.slice(splitIndex);
  const leftWeight = weights.slice(0, splitIndex).reduce((sum, weight) => sum + weight, 0);
  const ratio = leftWeight / total;

  if (w >= h) {
    const leftWidth = w * ratio;
    return [
      ...computeTimelineTreemap(left, x, y, leftWidth, h),
      ...computeTimelineTreemap(right, x + leftWidth, y, w - leftWidth, h)
    ];
  }

  const topHeight = h * ratio;
  return [
    ...computeTimelineTreemap(left, x, y, w, topHeight),
    ...computeTimelineTreemap(right, x, y + topHeight, w, h - topHeight)
  ];
};

export const buildTimelineCategoryColors = (
  categories: Array<{ id: string; color: string }>,
  sequenceColors?: string[]
): Map<string, string> => new Map(categories.map((category, index) => [
  category.id,
  sequenceColors && sequenceColors.length > 0
    ? sequenceColors[index % sequenceColors.length]
    : category.color
]));

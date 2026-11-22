/**
 * @file timelineShareLayout.test.ts
 * @input Timeline layout helpers
 * @output Regression checks for fold mapping, grid slots, treemap tiling and category sequence colors
 * @pos Test (Timeline Sharing)
 * @updated 2026-11-21: Covers the five workshop timeline layout helpers and treemap label thresholds.
 */
import { describe, expect, test } from 'vitest';
import {
  buildDualTimeMapper,
  buildTimelineCategoryColors,
  buildTimelineGridSlots,
  computeTimelineTreemap,
  findTimelineFoldRange,
  resolveTimelineTreemapLabel,
  withColorAlpha
} from './timelineShareLayout';

describe('timeline share layout helpers', () => {
  test('finds a long sleep block and compresses it in the dual ruler', () => {
    const entries = [
      { startMin: 15, endMin: 435, category: '睡眠' },
      { startMin: 480, endMin: 540, category: '学习' }
    ];
    const fold = findTimelineFoldRange(entries);
    expect(fold).toEqual({ start: 15, end: 435, originalSpan: 420, visualSpan: 110 });

    const map = buildDualTimeMapper(fold);
    expect(map(15)).toBeCloseTo((15 / (1440 - 420 + 110)) * 100, 5);
    expect(map(435)).toBeCloseTo(((15 + 110) / (1440 - 420 + 110)) * 100, 5);
    expect(map(435)).toBeLessThan(30);
  });

  test('ignores short rest blocks and disabled folding', () => {
    expect(findTimelineFoldRange([{ startMin: 0, endMin: 110, category: '休息' }])).toBeNull();
    expect(findTimelineFoldRange([{ startMin: 0, endMin: 300, category: '睡眠' }], false)).toBeNull();
  });

  test('fills 96 grid slots with the dominant overlapping color', () => {
    const slots = buildTimelineGridSlots([{ startMin: 60, endMin: 90, color: '#112233' }]);
    expect(slots).toHaveLength(96);
    expect(slots[4]).toBe('#112233');
    expect(slots[5]).toBe('#112233');
    expect(slots[3]).toBeNull();
    expect(slots[6]).toBeNull();
  });

  test('tiles treemap items across the full canvas', () => {
    const rectangles = computeTimelineTreemap([{ weight: 60 }, { weight: 30 }, { weight: 10 }]);
    expect(rectangles).toHaveLength(3);
    rectangles.forEach(rectangle => {
      expect(rectangle.x).toBeGreaterThanOrEqual(0);
      expect(rectangle.y).toBeGreaterThanOrEqual(0);
      expect(rectangle.x + rectangle.w).toBeLessThanOrEqual(100.0001);
      expect(rectangle.y + rectangle.h).toBeLessThanOrEqual(100.0001);
    });
    const area = rectangles.reduce((sum, rectangle) => sum + rectangle.w * rectangle.h, 0);
    expect(area).toBeCloseTo(10000, 3);
  });

  test('grades treemap text by real tile size', () => {
    expect(resolveTimelineTreemapLabel({ w: 50, h: 7 })).toBe('none');
    expect(resolveTimelineTreemapLabel({ w: 8, h: 60 })).toBe('none');
    expect(resolveTimelineTreemapLabel({ w: 30, h: 12 })).toBe('name');
    expect(resolveTimelineTreemapLabel({ w: 10, h: 60 })).toBe('name');
    expect(resolveTimelineTreemapLabel({ w: 25, h: 20 })).toBe('both');
    expect(resolveTimelineTreemapLabel({ w: 16.6, h: 22.6 })).toBe('both');
    expect(resolveTimelineTreemapLabel({ w: 27.8, h: 16.8 })).toBe('name');
    expect(resolveTimelineTreemapLabel({ w: 40, h: 25 })).toBe('both');
  });

  test('uses tag colors by default and cycles sequence colors by category order', () => {
    const categories = [
      { id: 'study', color: '#111111' },
      { id: 'life', color: '#222222' }
    ];
    expect(Array.from(buildTimelineCategoryColors(categories).entries())).toEqual([
      ['study', '#111111'],
      ['life', '#222222']
    ]);
    expect(Array.from(buildTimelineCategoryColors(categories, ['#ff0000']).entries())).toEqual([
      ['study', '#ff0000'],
      ['life', '#ff0000']
    ]);
    expect(Array.from(buildTimelineCategoryColors(categories, ['#ff0000', '#00ff00']).entries())).toEqual([
      ['study', '#ff0000'],
      ['life', '#00ff00']
    ]);
  });

  test('converts hex colors to translucent tints', () => {
    expect(withColorAlpha('#4F6C84', 0.13)).toBe('rgba(79, 108, 132, 0.13)');
    expect(withColorAlpha('not-a-color', 0.13)).toBe('not-a-color');
  });
});

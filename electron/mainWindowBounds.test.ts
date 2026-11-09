/**
 * @file mainWindowBounds.test.ts
 * @input Large, laptop and offset display work areas
 * @output Regression checks for a wide default and screen-safe centering
 * @pos Electron tests
 * @updated 2026-11-09: Covers desktop startup sizing without launching Electron.
 */
import { describe, expect, it } from 'vitest';
import { getMainWindowBounds } from './mainWindowBounds';

describe('main window desktop bounds', () => {
  it('opens a centered wide window on a large display', () => {
    expect(getMainWindowBounds({ x: 0, y: 0, width: 1920, height: 1080 })).toEqual({ x: 240, y: 60, width: 1440, height: 960 });
  });
  it.each([{ x: 0, y: 0, width: 1366, height: 728 }, { x: -1280, y: 40, width: 1280, height: 680 }, { x: 0, y: 0, width: 800, height: 600 }])('fits the work area %j', area => {
    const bounds = getMainWindowBounds(area);
    expect(bounds.x).toBeGreaterThanOrEqual(area.x);
    expect(bounds.y).toBeGreaterThanOrEqual(area.y);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(area.x + area.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(area.y + area.height);
    expect(bounds.width).toBe(area.width - 48);
    expect(bounds.height).toBe(area.height - 48);
  });
});

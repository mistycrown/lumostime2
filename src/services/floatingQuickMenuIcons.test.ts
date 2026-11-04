/**
 * @file floatingQuickMenuIcons.test.ts
 * @input Default/custom themes, image failures and canvas export
 * @output Checks UIIcon selection, aspect preservation and native vector fallbacks
 * @updated 2026-11-04: Covers bundled/imported icon snapshots without a browser dependency.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { uiIconService } from './uiIconService';
import { getFloatingMenuThemedIcon, rasterizeFloatingMenuIcon } from './floatingQuickMenuIcons';

vi.mock('./uiIconService', () => ({ uiIconService: {
  getCurrentTheme: vi.fn(), getIconPathWithFallback: vi.fn()
} }));

let loaded: string[];
let failures: Set<string>;
let drawImage: ReturnType<typeof vi.fn>;
let exportPng: ReturnType<typeof vi.fn>;

beforeEach(() => {
  loaded = [];
  failures = new Set();
  drawImage = vi.fn();
  exportPng = vi.fn(() => 'data:image/png;base64,cGljdHVyZQ==');
  vi.mocked(uiIconService.getCurrentTheme).mockReturnValue('custom-import');
  vi.mocked(uiIconService.getIconPathWithFallback).mockReturnValue({ primary: 'blob:theme-icon', fallback: '/uiicon/theme/06.png' });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage }), toDataURL: exportPng }) });
  vi.stubGlobal('Image', class {
    naturalWidth = 200;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      loaded.push(value);
      if (failures.has(value)) this.onerror?.();
      else this.onload?.();
    }
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('default theme uses packaged Lucide vectors without loading raster assets', async () => {
  vi.mocked(uiIconService.getCurrentTheme).mockReturnValue('default');
  expect(await getFloatingMenuThemedIcon('timer')).toBeNull();
  expect(loaded).toEqual([]);
});

test('uses hydrated imported UIIcon URLs and preserves image aspect ratio', async () => {
  expect(await getFloatingMenuThemedIcon('timer')).toContain('data:image/png;base64,');
  expect(uiIconService.getIconPathWithFallback).toHaveBeenLastCalledWith('timer');
  expect(loaded).toEqual(['blob:theme-icon']);
  expect(drawImage.mock.calls[0].slice(1)).toEqual([0, 20, 80, 40]);
});

test('tries the existing PNG fallback and then falls back to a Lucide vector', async () => {
  failures.add('blob:theme-icon');
  expect(await getFloatingMenuThemedIcon('timer')).not.toBeNull();
  expect(loaded).toEqual(['blob:theme-icon', '/uiicon/theme/06.png']);
  failures.add('/uiicon/theme/06.png');
  expect(await getFloatingMenuThemedIcon('timer')).toBeNull();
});

test('failed canvas export does not save a broken themed image', async () => {
  exportPng.mockImplementation(() => { throw new Error('tainted canvas'); });
  expect(await getFloatingMenuThemedIcon('ai')).toBeNull();
});

test('unresponsive images time out and release their callbacks', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Image', class { set src(_value: string) {} });
  const promise = rasterizeFloatingMenuIcon('blob:pending');
  vi.advanceTimersByTime(3000);
  expect(await promise).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

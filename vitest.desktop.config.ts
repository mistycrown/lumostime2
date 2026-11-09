/**
 * @file vitest.desktop.config.ts
 * @updated 2026-11-09: Covers caption palettes and trusted native theme IPC.
 * @updated 2026-11-09: Includes screen-clamped main-window startup bounds.
 * @input Desktop startup and widget persistence regression tests
 * @output Node tests independent of Vite's Electron launch plugins
 * @pos Test configuration
 * @updated 2026-10-13: Added focused desktop startup checks.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['electron/mainWindowBounds.test.ts', 'electron/mainWindowTitleBar.test.ts', 'electron/desktopWidgetState.test.ts', 'electron/loginItemSettings.test.ts', 'src/services/desktopWidgetService.test.ts']
  }
});

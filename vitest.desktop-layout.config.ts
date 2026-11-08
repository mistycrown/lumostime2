/**
 * @file vitest.desktop-layout.config.ts
 * @input Desktop layout and existing navigation regression tests
 * @output Node-based checks without Electron startup
 * @pos Test configuration
 * @updated 2026-11-08: Adds the desktop workspace verification suite.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/utils/desktopTodayUtils.test.ts', 'src/components/DesktopNavigation.test.tsx', 'src/components/BottomNavigation.test.tsx', 'src/components/MainLayout.transparentTitleBar.test.ts']
  }
});

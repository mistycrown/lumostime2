/**
 * @file vitest.desktop-layout.config.ts
 * @updated 2026-11-09: Includes focus-shell, card-background and statistic-calendar regressions.
 * @updated 2026-11-09: Includes the reused desktop month grid and sidebar regressions.
 * @input Desktop layout and existing navigation regression tests
 * @output Node-based checks without Electron startup
 * @pos Test configuration
 * @updated 2026-11-08: Adds the desktop workspace verification suite.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/services/__tests__/widgetTestSetup.ts'],
    include: ['src/utils/desktopTodayUtils.test.ts', 'src/components/DesktopNavigation.test.tsx', 'src/components/BottomNavigation.test.tsx', 'src/components/MainLayout.transparentTitleBar.test.ts', 'src/views/desktop/DesktopMonthCalendar.test.ts', 'src/views/desktop/DesktopMonthWidgetView.test.ts', 'src/utils/desktopMonthWidgetSidebarUtils.test.ts', 'src/views/FocusDetailView.test.tsx', 'src/components/ActivityAttributeStatistics.test.tsx', 'src/services/cardBackgroundService.test.ts']
  }
});

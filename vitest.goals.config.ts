/**
 * @file vitest.goals.config.ts
 * @input Goal migration, evaluation, sync and scope rendering regressions.
 * @output Node tests without Electron development startup plugins.
 * @updated 2026-11-24: Adds a focused migration-cutover verification command.
 * @updated 2026-11-27: Includes goal editor quota rendering coverage.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
    onConsoleLog: () => false,
    include: ['src/utils/goal*.test.ts', 'src/constants/goalExamples.test.ts', 'src/views/ScopeView.test.tsx', 'src/repositories/dataRepository.test.ts', 'src/utils/journalExport.test.ts', 'src/services/goalSetup*.test.ts', 'src/components/GoalV2Editor.test.tsx', 'src/components/BottomNavigation.test.tsx', 'src/components/DesktopNavigation.test.tsx', 'src/components/MainLayout.transparentTitleBar.test.ts']
  }
});

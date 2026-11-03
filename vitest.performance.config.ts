/**
 * @file vitest.performance.config.ts
 * @input Global sync, node cache, Feishu projection and reminder regressions
 * @output Focused performance/correctness runner without Electron build plugins
 * @pos Test configuration
 * @updated 2026-11-03: Covers global work reduction and cache invalidation.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
    include: [
      'src/utils/syncContentTracking.test.ts',
      'src/utils/nodeCache.test.ts',
      'src/utils/nodeUtils.test.ts',
      'src/services/todoReminderService.test.ts',
      'src/services/feishuAutoSyncService.test.ts',
      'src/utils/feishuAutoSyncState.test.ts'
    ]
  }
});

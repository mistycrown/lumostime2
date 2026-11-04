/**
 * @file vitest.error-reporting.config.ts
 * @updated 2026-11-04: Includes debug-size and storage-capacity regression checks.
 * @updated 2026-11-04: Includes AI request and storage diagnostics regressions.
 * @input Error-reporting and diagnostic identity regression tests
 * @output Isolated Node tests without Electron startup or production integrations
 * @pos Test configuration
 * @updated 2026-10-25: Adds focused coverage for automatic and manual error receipts.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    onConsoleLog: () => false,
    setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
    include: ['src/services/errorReporting*.test.ts', 'src/services/diagnosticIdentityService.test.ts',
      'src/services/aiErrorReporting.test.ts', 'src/services/aiService.test.ts',
      'src/services/aiChatStorageService.test.ts', 'src/services/assistantMemoryService.test.ts',
      'src/utils/aiStorageDebugBudget.test.ts', 'src/utils/localStorageCapacity.test.ts',
      'src/components/ai-chat/AIBackfillChatForegroundTurn.test.ts',
      'src/components/ai-chat/useAIBackfillChatAssistantTaskHandlers.test.ts']
  }
});

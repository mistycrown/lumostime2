/** @file vitest.assistant.config.ts @input Assistant/memory regression suites @output Node tests without Electron startup @updated 2026-11-10: Preserves background lifecycle coverage and adds unified memory suites. @updated 2026-11-22: Includes debug-cache and snapshot-budget regressions. */
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: {
  environment: 'node',
  setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
  include: ['src/services/aiDebugCacheService.test.ts', 'src/utils/aiStorageDebugBudget.test.ts', 'src/services/syncBackupStability.test.ts', 'src/components/ai-chat/AIBackfillChatForegroundTurn.test.ts', 'scripts/assistant-background-reminder.test.ts', 'src/components/ai-chat/AIBackfillChatBackgroundRecovery.test.ts', 'src/utils/assistantTime.test.ts', 'src/services/assistant*.test.ts', 'src/services/dream*.test.ts', 'src/services/aiService*.test.ts', 'src/utils/assistantMemory*.test.ts', 'src/components/ai-chat/*Memory*.test.tsx', 'src/components/ai-chat/*Retry*.test.ts*']
} });

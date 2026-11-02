/**
 * @file vitest.assistant.config.ts
 * @input Assistant reminder, native lifecycle contract, and background delivery tests
 * @output Focused Node regression runner without Electron startup plugins
 * @pos Test configuration
 * @updated 2026-11-02: Adds a dedicated assistant background reminder regression suite.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
    include: [
      'scripts/assistant-background-reminder.test.ts',
      'src/services/assistantReminderQueueService.test.ts',
      'src/services/assistantScheduledTaskService.test.ts',
      'src/services/assistantOrchestratorService.test.ts',
      'src/components/ai-chat/AIBackfillChatBackgroundRecovery.test.ts',
      'src/utils/assistantTime.test.ts'
    ]
  }
});

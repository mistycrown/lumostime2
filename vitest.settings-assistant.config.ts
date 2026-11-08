/**
 * @file vitest.settings-assistant.config.ts
 * @input Settings-assistant context, runtime and chat integration regression tests
 * @output Focused Node test runner without Electron startup
 * @pos Test configuration
 * @updated 2026-11-08: Adds isolated settings-assistant coverage and session regressions.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['src/utils/__tests__/todoTestSetup.ts'],
    include: [
      'src/services/settingsAssistant*.test.ts',
      'src/components/ai-chat/*SettingsAssistant*.test.ts*',
      'src/components/ai-chat/AIBackfillChatInitialization.test.ts',
      'src/components/ai-chat/AIBackfillChatSessionHelpers.test.ts'
    ]
  }
});

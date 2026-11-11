/**
 * @file vitest.settings-assistant.config.ts
 * @updated 2026-11-11: Includes goal and achievement proposal and command coverage.
 * @updated 2026-11-09: Includes time-block scene proposals and recovery commands.
 * @updated 2026-11-09: Includes activity-system command, icon and storage coverage.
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
      'src/services/activitySetup*.test.ts',
      'src/services/goalSetup*.test.ts',
      'src/services/achievementSetup*.test.ts',
      'src/services/sceneSetup*.test.ts',
      'src/views/SceneView.test.ts',
      'src/components/SceneCard.test.ts',
      'src/utils/sceneCardActionUtils.test.ts',
      'src/repositories/storageRepository.test.ts',
      'src/services/settingsAssistant*.test.ts',
      'src/components/ai-chat/*SettingsAssistant*.test.ts*',
      'src/components/ai-chat/AIBackfillChatInitialization.test.ts',
      'src/components/ai-chat/AIBackfillChatSessionHelpers.test.ts'
    ]
  }
});

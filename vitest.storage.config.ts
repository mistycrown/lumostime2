/**
 * @file vitest.storage.config.ts
 * @input Scene, repository, AI and image storage regression suites
 * @output Isolated storage safety tests without Electron startup plugins
 * @updated 2026-11-08: Covers quota recovery, duplicate cleanup and bounded disposable caches.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    onConsoleLog: () => false,
    include: [
      'src/utils/sceneGroupStorage.test.ts',
      'src/utils/principleGroupUtils.test.ts',
      'src/repositories/storageRepository.test.ts',
      'src/repositories/dataRepository.test.ts',
      'src/services/aiChatStorageService.test.ts',
      'src/utils/aiStorageDebugBudget.test.ts',
      'src/utils/localStorageCapacity.test.ts',
      'src/utils/imageAssetStorage.test.ts'
    ]
  }
});

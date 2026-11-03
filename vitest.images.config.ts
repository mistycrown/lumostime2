/**
 * @file vitest.images.config.ts
 * @updated 2026-11-03: Covers TimePal deletion across saved catalogs and legacy image manifests.
 * @input Image indexing, references, cleanup, archives and theme backup regressions
 * @output Focused Node verification without launching Electron
 * @updated 2026-11-03: Adds a repeatable check for the complete image management pipeline.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/services/image*.test.ts',
      'src/services/timePalCustomService.test.ts',
      'src/services/settingsImageReferenceService.test.ts',
      'src/services/cloudImageConsistencyService.test.ts',
      'src/services/appearanceBackupService.test.ts',
      'src/services/themeSnapshotService.test.ts',
      'src/services/customStickerAssetService.test.ts',
      'src/services/themePackage*.test.ts',
      'src/services/navigationImageStorage.test.ts'
    ]
  }
});

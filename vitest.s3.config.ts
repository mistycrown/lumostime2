/**
 * @file vitest.s3.config.ts
 * @input COS/compatible-S3 pagination and desktop network boundary regressions
 * @output Node tests without application launch plugins
 * @updated 2026-10-30: Adds focused cross-platform client identity verification.
 * @updated 2026-11-03: Includes COS pagination beyond the 1000-object page boundary.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/services/s3Service.test.ts', 'src/services/compatibleS3*.test.ts', 'src/utils/compatibleS3Transport.test.ts', 'src/utils/cloudJsonCache.test.ts', 'electron/compatibleS3Request.test.ts']
  }
});

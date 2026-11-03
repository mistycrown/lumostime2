/**
 * @file imageManagementMocks.tsx
 * @input Isolated image-management renderer requests
 * @output Web platform and offline adapters; real image storage/ZIP services remain active
 * @updated 2026-11-03: Adds an isolated cloud object store for recovery and missing-reference UI checks.
 * @updated 2026-11-03: Avoids external connections and unrelated document export UI during smoke checks.
 */
export const Capacitor = { isNativePlatform: () => false, getPlatform: () => 'web' };
export const Directory = { Data: 'DATA' };
export const Filesystem = {};
export const webdavService = { getConfig: () => null };
export const cloudFiles = new Map<string, ArrayBuffer>();
const cloud = { getConfig: () => ({ bucketName: 'offline-test' }), checkConnection: async () => true };
export const syncService = {
  getActiveStorageService: () => cloud,
  async restoreImage(filename: string) {
    const buffer = cloudFiles.get(filename);
    if (!buffer) throw Object.assign(new Error('missing cloud object'), { code: 'NoSuchKey' });
    const { imageService } = await import('../../services/imageService');
    await imageService.writeImage(filename, buffer);
  }
};
export const JournalPdfExportPanel = () => null;
export default {};

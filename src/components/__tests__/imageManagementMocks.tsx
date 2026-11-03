/**
 * @file imageManagementMocks.tsx
 * @input Isolated image-management renderer requests
 * @output Web platform and offline adapters; real image storage/ZIP services remain active
 * @updated 2026-11-03: Avoids external connections and unrelated document export UI during smoke checks.
 */
export const Capacitor = { isNativePlatform: () => false, getPlatform: () => 'web' };
export const Directory = { Data: 'DATA' };
export const Filesystem = {};
export const webdavService = { getConfig: () => null };
export const JournalPdfExportPanel = () => null;
export default {};

/**
 * @file imageExportService.test.ts
 * @updated 2026-11-03: Exports over 1000 logical images and verifies every original/thumbnail in the archives.
 * @input Real ZIP payloads and mocked native filesystem/image storage
 * @output Archive-content, partial failure, classification and import regression checks
 * @updated 2026-11-03: Verifies counts against actual ZIP entries and keeps paired files in one part.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { Filesystem } from '@capacitor/filesystem';
import { imageService } from './imageService';
import { imageExportService } from './imageExportService';

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true } }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: vi.fn(), appendFile: vi.fn() },
  Directory: { ExternalStorage: 'EXTERNAL', Documents: 'DOCUMENTS' }
}));
vi.mock('./imageService', () => ({ imageService: {
  listImages: vi.fn(), readImage: vi.fn(), writeImage: vi.fn(),
  getReferencedImageManifest: vi.fn(), notifyImagesChanged: vi.fn()
} }));

let archives: Map<string, string>;
beforeEach(() => {
  vi.resetAllMocks();
  archives = new Map();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(imageService.listImages).mockResolvedValue(['photo.jpg', 'thumb_photo.jpg', 'theme.png', 'theme.png']);
  vi.mocked(imageService.getReferencedImageManifest).mockReturnValue({ content: ['photo.jpg', 'thumb_photo.jpg'], theme: ['theme.png'] });
  vi.mocked(imageService.readImage).mockResolvedValue(new Blob(['image']));
  vi.mocked(Filesystem.writeFile).mockImplementation(async ({ path, data }) => {
    archives.set(path, data as string);
    return { uri: path };
  });
  vi.mocked(Filesystem.appendFile).mockImplementation(async ({ path, data }) => {
    archives.set(path, archives.get(path)! + data);
  });
});
afterEach(() => vi.restoreAllMocks());

describe('image archives', () => {
  it('backs up 1001 images and all 2002 paired files without a 1000-image cutoff', async () => {
    const files = Array.from({ length: 1001 }, (_, i) => [`image-${i}.jpg`, `thumb_image-${i}.jpg`]).flat();
    vi.mocked(imageService.listImages).mockResolvedValue(files);
    const result = await imageExportService.exportImagesToZip({ chunkSize: 200 });
    expect(result).toMatchObject({ totalImages: 1001, totalFiles: 2002, totalChunks: 6, failedFiles: [] });
    const entries = (await Promise.all([...archives.values()].map(async value => Object.keys((await JSZip.loadAsync(value, { base64: true })).files)))).flat();
    expect(entries.sort()).toEqual([...files].sort());
  }, 20000);
  it('reports image/file categories consistently and deduplicates disk entries', async () => {
    expect(await imageExportService.getExportImageSummary()).toMatchObject({
      totalImages: 2, totalFiles: 3, originalFiles: 2, thumbnailFiles: 1,
      contentImages: 1, themeImages: 1, unreferencedFiles: 0
    });
    const result = await imageExportService.exportImagesToZip({ chunkSize: 1 });
    expect(result).toMatchObject({ totalChunks: 2, totalImages: 2, totalFiles: 3, failedFiles: [] });
    const entries = await Promise.all([...archives.values()].map(async data => Object.keys((await JSZip.loadAsync(data, { base64: true })).files)));
    expect(entries).toEqual([['photo.jpg', 'thumb_photo.jpg'], ['theme.png']]);
    expect(entries.flat().sort()).toEqual(result.exportedFiles.sort());
  });

  it('reports actual contents after a read failure and never writes an empty failed part', async () => {
    vi.mocked(imageService.readImage).mockImplementation(async filename => {
      if (filename === 'theme.png') throw new Error('disk unavailable');
      if (filename === 'thumb_photo.jpg') return undefined as any;
      return new ArrayBuffer(4);
    });
    const result = await imageExportService.exportImagesToZip({ chunkSize: 1 });
    expect(result).toMatchObject({ totalChunks: 1, totalImages: 1, totalFiles: 1, exportedOriginals: 1, exportedThumbnails: 0 });
    expect(result.failedFiles.map(file => file.filename)).toEqual(['thumb_photo.jpg', 'theme.png']);
    expect(archives.size).toBe(1);
    expect(Object.keys((await JSZip.loadAsync([...archives.values()][0], { base64: true })).files)).toEqual(['photo.jpg']);
    expect(result.summary.totalFiles).toBe(3);
  });

  it('rejects empty payloads instead of exporting empty files or empty archives', async () => {
    vi.mocked(imageService.readImage).mockResolvedValue('');
    await expect(imageExportService.exportImagesToZip()).rejects.toThrow('没有成功处理任何图片');
    expect(archives.size).toBe(0);
  });

  it('imports only images, flattens folders, skips duplicates and publishes one refresh', async () => {
    const zip = new JSZip();
    zip.file('images/new.png', 'new');
    zip.file('other/new.png', 'duplicate');
    zip.file('images/photo.jpg', 'existing');
    zip.file('thumb_new.png', 'thumb');
    zip.file('notes.txt', 'text');
    zip.file('__MACOSX/hidden.png', 'hidden');
    zip.file('images/.hidden.png', 'hidden');
    const payload = await zip.generateAsync({ type: 'uint8array' });
    const preview = await imageExportService.previewZipContents(payload as any);
    expect(preview.fileCount).toBe(4);
    const result = await imageExportService.importImagesFromZip(payload as any);
    expect(result).toEqual({ success: 2, failed: 0, skipped: 2 });
    expect(vi.mocked(imageService.writeImage).mock.calls.map(([filename]) => filename)).toEqual(['new.png', 'thumb_new.png']);
    expect(imageService.notifyImagesChanged).toHaveBeenCalledTimes(1);
  });
});

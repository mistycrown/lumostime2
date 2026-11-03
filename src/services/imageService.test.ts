/**
 * @file imageService.test.ts
 * @updated 2026-11-03: Traces missing records and saved-theme assets while excluding bundled defaults.
 * @updated 2026-11-03: Verifies rebuild counts/missing references and single-file deletion outcomes.
 * @updated 2026-11-01: Verifies draft saves stay out of sync manifests and survive cleanup.
 * @input Image formats, stored manifests, and persisted theme image references
 * @output Regression coverage for image formats and theme manifest rebuilding
 * @pos Test (Image Management)
 * @updated 2026-10-04: Protects modern navigation backgrounds during manifest rebuild and cleanup.
 * @updated 2026-10-11: Covers original-only theme saves, legacy manifests, and retained content thumbnails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Filesystem } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

import { imageService } from './imageService';
import { savePersistedActiveSessions } from '../utils/sessionPersistence';

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { readFile: vi.fn(), readdir: vi.fn(), deleteFile: vi.fn() },
  Directory: { Data: 'DATA' }
}));

describe('imageService format preservation', () => {
  it.each(['gallery', 'camera'])('keeps %s timer photos local until submission', async (source) => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    });
    vi.spyOn(Filesystem, 'readFile').mockResolvedValue({ data: 'aW1hZ2U=' });
    const write = vi.spyOn(imageService, 'writeImage').mockResolvedValue(undefined);
    vi.spyOn(imageService as any, 'checkFileExists').mockResolvedValue(true);
    vi.spyOn(imageService as any, 'generateThumbnail').mockResolvedValue(new Blob(['thumb']));
    try {
      const filename = source === 'gallery'
        ? await imageService.saveImage(new Blob(['image'], { type: 'image/png' }), 'content', true)
        : await imageService.saveNativeCameraImage('camera/photo.png', 'png', 'content', true);
      expect(write.mock.calls.map(([name]) => name)).toEqual([filename, `thumb_${filename}`]);
      expect(imageService.getReferencedImagesList()).toEqual([]);
      savePersistedActiveSessions([{ id: 'timer', activityId: 'work', categoryId: 'category', activityName: 'Work', activityIcon: 'W', startTime: 100, images: [filename] }]);
      vi.spyOn(imageService, 'listImages').mockResolvedValue([filename, `thumb_${filename}`]);
      expect((await imageService.cleanupUnreferencedImages([])).cleaned).toBe(0);
      expect(imageService.getReferencedImagesList()).toEqual([]);
      imageService.addToReferencedList(filename);
      expect(imageService.getReferencedImagesList()).toEqual([filename, `thumb_${filename}`]);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });
  it('preserves transparent-friendly formats for stored files and thumbnails', () => {
    expect(imageService.getStorageExtensionForTest('image/png')).toBe('png');
    expect(imageService.getThumbnailMimeTypeForTest('image/png')).toBe('image/png');
    expect(imageService.getStorageExtensionForTest('image/webp')).toBe('webp');
    expect(imageService.getThumbnailMimeTypeForTest('image/webp')).toBe('image/webp');
    expect(imageService.getThumbnailMimeTypeForTest('image/gif')).toBe('image/png');
  });

  it('keeps opaque formats on the jpeg path', () => {
    expect(imageService.getStorageExtensionForTest('image/jpeg')).toBe('jpg');
    expect(imageService.getThumbnailMimeTypeForTest('image/jpeg')).toBe('image/jpeg');
    expect(imageService.getStorageExtensionForTest('')).toBe('jpg');
  });

  it('persists grouped content and theme manifests with a legacy migration path', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    });

    imageService.updateReferencedImageManifest({
      content: ['log.jpg'],
      theme: ['theme.png']
    });

    expect(imageService.getReferencedImageManifest()).toEqual({
      content: ['log.jpg'],
      theme: ['theme.png']
    });

    values.set('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'theme.png' }]));
    values.set('lumos_referenced_images', JSON.stringify(['theme.png', 'thumb_theme.png', 'log.jpg']));
    expect(imageService.getReferencedImageManifest()).toEqual({
      content: ['log.jpg'],
      theme: ['theme.png']
    });

    vi.unstubAllGlobals();
  });

  it('retains navigation originals while dropping obsolete thumbnails from the theme manifest', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    });
    const images = ['navigation.webp', 'thumb_navigation.webp'];
    const listImages = vi.spyOn(imageService, 'listImages').mockResolvedValue(images);
    const deleteFile = vi.spyOn(imageService, 'deleteImageLocalOnly').mockResolvedValue(undefined);
    try {
      values.set('navigation_new_background_custom_list', JSON.stringify([{ imageFilename: images[0] }]));
      values.set('lumos_referenced_images', JSON.stringify(images));
      expect(imageService.getReferencedImageManifest()).toEqual({ content: [], theme: [images[0]] });
      expect(await imageService.rebuildReferencedListFromLogs([])).toEqual([images[0]]);
      expect(imageService.getReferencedImageManifest()).toEqual({ content: [], theme: [images[0]] });
      expect(await imageService.cleanupUnreferencedImages([])).toEqual({ cleaned: 1, kept: 1 });
    } finally {
      listImages.mockRestore();
      deleteFile.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it.each(['theme', 'content'] as const)('creates thumbnails only when saving %s images requires them', async group => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    });
    const writeImage = vi.spyOn(imageService, 'writeImage').mockResolvedValue(undefined);
    vi.spyOn(imageService as any, 'checkFileExists').mockResolvedValue(true);
    const generateThumbnail = vi.spyOn(imageService as any, 'generateThumbnail').mockResolvedValue(new Blob(['thumb']));
    try {
      const filename = await imageService.saveImage(new Blob(['image'], { type: 'image/webp' }), group);
      const expected = group === 'theme' ? [filename] : [filename, `thumb_${filename}`];
      expect(writeImage.mock.calls.map(([name]) => name)).toEqual(expected);
      expect(generateThumbnail).toHaveBeenCalledTimes(group === 'theme' ? 0 : 1);
      expect(imageService.getReferencedImageManifest()[group]).toEqual(expected);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it.each(['theme', 'content'] as const)('keeps native camera thumbnail handling consistent for %s images', async group => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    });
    vi.spyOn(Filesystem, 'readFile').mockResolvedValue({ data: 'aW1hZ2U=' });
    const writeImage = vi.spyOn(imageService, 'writeImage').mockResolvedValue(undefined);
    vi.spyOn(imageService as any, 'checkFileExists').mockResolvedValue(true);
    const generateThumbnail = vi.spyOn(imageService as any, 'generateThumbnail').mockResolvedValue(new Blob(['thumb']));
    try {
      const filename = await imageService.saveNativeCameraImage('camera/photo.png', 'png', group);
      const expected = group === 'theme' ? [filename] : [filename, `thumb_${filename}`];
      expect(writeImage.mock.calls.map(([name]) => name)).toEqual(expected);
      expect(generateThumbnail).toHaveBeenCalledTimes(group === 'theme' ? 0 : 1);
      expect(imageService.getReferencedImageManifest()[group]).toEqual(expected);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });
});

describe('image inventory and protected deletion', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('reports the exact record and saved scheme that retain missing files', async () => {
    localStorage.setItem('lumostime_custom_presets', JSON.stringify([{ name: '旧方案', snapshot: { storage: {
      lumostime_timepal_custom_items: JSON.stringify([{ name: '旧小友', stageFilenames: ['old-stage.jpg'] }])
    } } }]));
    vi.spyOn(imageService, 'listImages').mockResolvedValue([]);
    const result = await imageService.rebuildReferencedImageManifest(
      [{ id: 'log-1', title: '旧日志', images: ['photo.jpg'] }] as any,
      [], [{ date: '2026-01-01', moodEmoji: 'image:/sticker/water1/04' }] as any
    );
    expect(result.inventory.missingFiles).toEqual(['photo.jpg', 'thumb_photo.jpg', 'old-stage.jpg']);
    expect(result.missingReferences).toEqual([
      { filename: 'photo.jpg', sources: ['日志「旧日志」'] },
      { filename: 'thumb_photo.jpg', sources: ['日志「旧日志」的缩略图'] },
      { filename: 'old-stage.jpg', sources: ['保存方案「旧方案」 / 时光小友「旧小友」第 1 阶段'] }
    ]);
    expect(result.report).not.toContain('/sticker/');
    expect(result.report).toContain('保存方案中的历史资源引用不等同于当前主题异常');
  });

  it('rebuilds classified statistics while preserving missing references for recovery', async () => {
    localStorage.setItem('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'theme.webp' }]));
    vi.spyOn(imageService, 'listImages').mockResolvedValue(['photo.jpg', 'thumb_photo.jpg', 'theme.webp', 'thumb_theme.webp']);
    const result = await imageService.rebuildReferencedImageManifest([{ images: ['photo.jpg', 'missing.png'] }] as any);
    expect(result.inventory.local).toMatchObject({ totalImages: 2, originalFiles: 2, thumbnailFiles: 2 });
    expect(result.inventory.content).toMatchObject({ totalImages: 1, totalFiles: 2 });
    expect(result.inventory.theme).toMatchObject({ totalImages: 1, thumbnailFiles: 0 });
    expect(result.inventory.missingFiles).toEqual(['missing.png', 'thumb_missing.png']);
    expect(imageService.getReferencedImagesList()).toContain('missing.png');
    expect(result.report).toContain('日志/待办：1 张');
    expect(result.report).toContain('主题资源：1 张原图');
  });

  it('recreates missing thumbnails for content originals only and reports generation failures', async () => {
    localStorage.setItem('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'theme.png' }]));
    vi.spyOn(imageService, 'listImages').mockResolvedValue(['photo.jpg', 'broken.jpg', 'theme.png']);
    vi.spyOn(imageService, 'readImage').mockImplementation(async filename => {
      if (filename === 'broken.jpg') throw new Error('unreadable original');
      return new Blob(['photo']);
    });
    vi.spyOn(imageService as any, 'generateThumbnail').mockResolvedValue(new Blob(['thumbnail']));
    const write = vi.spyOn(imageService, 'writeImage').mockResolvedValue(undefined);
    vi.spyOn(imageService as any, 'checkFileExists').mockResolvedValue(true);
    const result = await imageService.rebuildReferencedImageManifest([{ images: ['photo.jpg', 'broken.jpg'] }] as any);
    expect(result.generatedThumbnails).toEqual(['thumb_photo.jpg']);
    expect(result.thumbnailErrors).toEqual(['thumb_broken.jpg：unreadable original']);
    expect(write.mock.calls.map(([filename]) => filename)).toEqual(['thumb_photo.jpg']);
    expect(result.inventory.missingFiles).toEqual(['thumb_broken.jpg']);
    expect(result.inventory.local).toMatchObject({ originalFiles: 3, thumbnailFiles: 1 });
  });

  it('defers deleting content attachments and originals retained in saved settings', async () => {
    imageService.updateReferencedImageManifest({ content: ['photo.jpg', 'thumb_photo.jpg'], theme: [] });
    localStorage.setItem('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'theme.webp' }]));
    const deletion = vi.spyOn(imageService, 'deleteImageLocalOnly');
    await imageService.deleteImage('photo.jpg');
    await imageService.deleteImage('theme.webp');
    expect(imageService.getDeletedImages()).toEqual([]);
    expect(imageService.getReferencedImagesList()).toContain('photo.jpg');
    expect(deletion).not.toHaveBeenCalled();
  });

  it('preserves content thumbnails during flat-list migration when the original is also a theme asset', () => {
    localStorage.setItem('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'shared.webp' }]));
    localStorage.setItem('lumostime_logs', JSON.stringify([{ images: ['shared.webp'] }]));
    localStorage.setItem('lumos_referenced_images', JSON.stringify(['shared.webp', 'thumb_shared.webp']));
    expect(imageService.getReferencedImageManifest()).toEqual({
      content: ['shared.webp', 'thumb_shared.webp'], theme: ['shared.webp']
    });
  });

  it('retains review mood files even without catalog records or a current manifest', async () => {
    localStorage.setItem('lumostime_dailyReviews', JSON.stringify([{ moodEmoji: 'image:archived.webp' }]));
    await imageService.deleteImage('archived.webp');
    expect(imageService.getDeletedImages()).toEqual([]);
  });

  it('does not mark a failed native deletion as deleted or count it as cleaned', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.mocked(Filesystem.deleteFile).mockRejectedValue(new Error('permission denied'));
    vi.spyOn(imageService, 'listImages').mockResolvedValue(['unused.png']);
    expect(await imageService.cleanupUnreferencedImages([])).toEqual({ cleaned: 0, kept: 1 });
    expect(imageService.getDeletedImages()).toEqual([]);
  });

  it('excludes native directories from image counts and surfaces inventory failures', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.mocked(Filesystem.readdir).mockResolvedValue({ files: [
      { name: 'photo.png', type: 'file' }, { name: 'folder', type: 'directory' }
    ] } as any);
    expect(await imageService.listImages()).toEqual(['photo.png']);
    vi.mocked(Filesystem.readdir).mockRejectedValue(new Error('permission denied'));
    await expect(imageService.listImages()).rejects.toThrow('无法读取本地图片目录');
  });
});

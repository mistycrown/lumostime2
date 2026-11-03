/**
 * @file syncService.test.ts
 * @updated 2026-11-03: Distinguishes verified native WebDAV saved files from genuinely empty downloads.
 * @updated 2026-11-03: Rejects empty downloaded data and reports missing upload references.
 * @updated 2026-10-30: Verifies upload/download progress waits for actual completion, including out-of-order failures.
 * @input Local image deletion records, backup references, and cloud image inventories
 * @output Regression coverage for safe image deletion during backup uploads
 * @pos Test (Cloud Sync)
 * @updated 2026-10-11: Covers empty clouds, restored references, unknown inventories, and deletion retries.
 * @updated 2026-10-11: Ensures unavailable storage stops remaining batches instead of continuing transfers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncService, type StorageService } from './syncService';
import { imageService } from './imageService';
import { Capacitor } from '@capacitor/core';
import { webdavService } from './webdavService';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: {}, Directory: { Data: 'DATA' } }));
vi.mock('./webdavService', () => ({ webdavService: { downloadImage: vi.fn() } }));
vi.mock('./s3Service', () => ({ s3Service: {} }));
vi.mock('./compatibleS3Service', () => ({ compatibleS3Service: {} }));
vi.mock('./imageService', () => ({
  imageService: {
    listImages: vi.fn(),
    readImage: vi.fn(),
    writeImage: vi.fn(),
    getDeletedImages: vi.fn(),
    clearDeletedImages: vi.fn(),
    notifyImagesChanged: vi.fn()
  }
}));

let pendingDeletions: string[];
const createStorageService = () => ({
  deleteImage: vi.fn().mockResolvedValue(true),
  uploadImage: vi.fn().mockResolvedValue(true)
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  pendingDeletions = ['old.webp', 'thumb_old.webp'];
  vi.mocked(imageService.listImages).mockResolvedValue(['new.webp']);
  vi.mocked(imageService.readImage).mockResolvedValue(new ArrayBuffer(3));
  vi.mocked(imageService.getDeletedImages).mockImplementation(() => [...pendingDeletions]);
  vi.mocked(imageService.clearDeletedImages).mockImplementation((filenames) => {
    pendingDeletions = pendingDeletions.filter((filename) => !filenames.includes(filename));
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('image transfer progress', () => {
  it('accepts native WebDAV direct-to-file downloads only after verifying the saved file', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    vi.mocked(webdavService.downloadImage).mockResolvedValue(new ArrayBuffer(0));
    await expect(syncService.restoreImage('saved.png', webdavService as any)).resolves.toBeUndefined();
    expect(imageService.readImage).toHaveBeenCalledWith('saved.png');
    expect(imageService.writeImage).not.toHaveBeenCalled();
    vi.mocked(imageService.readImage).mockResolvedValue(new ArrayBuffer(0));
    await expect(syncService.restoreImage('empty.png', webdavService as any)).rejects.toThrow('为空');
    vi.mocked(imageService.readImage).mockRejectedValue(new Error('file missing'));
    await expect(syncService.restoreImage('absent.png', webdavService as any)).rejects.toThrow('file missing');
  });
  it('does not count empty downloads as completed image files', async () => {
    vi.mocked(imageService.listImages).mockResolvedValue([]);
    const service = { ...createStorageService(), downloadImage: vi.fn().mockResolvedValue(new ArrayBuffer(0)) };
    const result = await syncService.downloadImages(service as any, undefined, ['empty.jpg']);
    expect(result.downloaded).toBe(0);
    expect(result.failedFiles).toEqual(['empty.jpg']);
    expect(imageService.writeImage).not.toHaveBeenCalled();
  });

  it('reports local references unavailable both locally and remotely', async () => {
    pendingDeletions = [];
    vi.mocked(imageService.listImages).mockResolvedValue([]);
    const result = await syncService.uploadImages(createStorageService() as any, undefined, ['missing.jpg'], []);
    expect(result.uploaded).toBe(0);
    expect(result.failedFiles).toEqual(['missing.jpg']);
    expect(result.errors[0]).toContain('本地缺少引用文件');
  });
  it.each(['upload', 'download'] as const)('counts settled %s transfers rather than scheduled requests', async direction => {
    const files = ['first.webp', 'second.webp', 'third.webp'];
    pendingDeletions = [];
    vi.mocked(imageService.listImages).mockResolvedValue(direction === 'upload' ? files : []);
    const pending: { resolve: (value: any) => void; reject: (error: Error) => void }[] = [];
    const transfer = vi.fn(() => new Promise<any>((resolve, reject) => pending.push({ resolve, reject })));
    const service = { ...createStorageService(), uploadImage: transfer, downloadImage: transfer };
    const progress = vi.fn();
    const counts = () => progress.mock.calls.filter((call) => call[1]).map((call) => call[1]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const operation = direction === 'upload'
      ? syncService.uploadImages(service as unknown as StorageService, progress, files, [])
      : syncService.downloadImages(service as unknown as StorageService, progress, files);
    await vi.waitFor(() => expect(transfer).toHaveBeenCalledTimes(3));
    expect(counts()).toEqual([{ completed: 0, total: 3 }]);
    pending[1].resolve(direction === 'upload' ? true : new ArrayBuffer(3));
    await vi.waitFor(() => expect(counts()).toHaveLength(2));
    pending[2].reject(new Error('Missing image'));
    await vi.waitFor(() => expect(counts()).toHaveLength(3));
    pending[0].resolve(direction === 'upload' ? true : new ArrayBuffer(3));
    const result = await operation;
    expect(counts()).toEqual([0, 1, 2, 3].map(completed => ({ completed, total: 3 })));
    expect(result.failedFiles).toEqual(['third.webp']);
    expect(direction === 'upload' ? result.uploaded : result.downloaded).toBe(2);
  });
});

describe('image deletion during backup upload', () => {
  it('uploads into an empty cloud without deleting historical originals or thumbnails', async () => {
    const service = createStorageService();
    const onProgress = vi.fn();

    const result = await syncService.uploadImages(service as unknown as StorageService, onProgress, ['new.webp'], []);

    expect(service.deleteImage).not.toHaveBeenCalled();
    expect(service.uploadImage).toHaveBeenCalledWith('new.webp', expect.any(ArrayBuffer));
    expect(result).toMatchObject({ uploaded: 1, deletedRemote: 0, errors: [] });
    expect(pendingDeletions).toEqual([]);
    expect(onProgress.mock.calls.some(([message]) => message.includes('同步删除'))).toBe(false);
  });

  it('only deletes pending files that exist in the current cloud inventory', async () => {
    const service = createStorageService();

    const result = await syncService.uploadImages(service as unknown as StorageService, undefined, ['new.webp'], ['old.webp']);

    expect(service.deleteImage.mock.calls).toEqual([['old.webp']]);
    expect(result.deletedRemote).toBe(1);
    expect(pendingDeletions).toEqual([]);
  });

  it.each([true, false])('protects restored references when the image exists remotely: %s', async (exists) => {
    const service = createStorageService();
    pendingDeletions = ['new.webp'];

    const result = await syncService.uploadImages(
      service as unknown as StorageService, undefined, ['new.webp'], exists ? ['new.webp'] : []
    );

    expect(service.deleteImage).not.toHaveBeenCalled();
    expect(result.uploaded).toBe(exists ? 0 : 1);
    expect(pendingDeletions).toEqual([]);
  });

  it('does not consume deletion records when the cloud inventory is unknown', async () => {
    const service = createStorageService();

    await syncService.uploadImages(service as unknown as StorageService, undefined, ['new.webp']);

    expect(service.deleteImage).not.toHaveBeenCalled();
    expect(pendingDeletions).toEqual(['old.webp', 'thumb_old.webp']);
  });

  it('retains both false and rejected deletions and retries them on the next upload', async () => {
    const service = createStorageService();
    service.deleteImage.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('network unavailable'));
    const inventory = ['old.webp', 'thumb_old.webp'];

    const first = await syncService.uploadImages(service as unknown as StorageService, undefined, [], inventory);
    expect(first.deletedRemote).toBe(0);
    expect(pendingDeletions).toEqual(inventory);

    const retry = await syncService.uploadImages(service as unknown as StorageService, undefined, [], inventory);
    expect(retry.deletedRemote).toBe(2);
    expect(service.deleteImage).toHaveBeenCalledTimes(4);
    expect(pendingDeletions).toEqual([]);
  });

  it.each([2, 5])('stops after a 503 in a batch of %s pending uploads', async count => {
    const service = createStorageService();
    const files = Array.from({ length: count }, (_, index) => `photo_${index}.webp`);
    pendingDeletions = [];
    vi.mocked(imageService.listImages).mockResolvedValue(files);
    service.uploadImage.mockRejectedValue({ status: 503 });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(syncService.uploadImages(service as unknown as StorageService, undefined, files, []))
      .rejects.toMatchObject({ status: 503 });
    expect(service.uploadImage).toHaveBeenCalledTimes(Math.min(3, count));
  });
});

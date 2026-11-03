/**
 * @file s3Service.test.ts
 * @updated 2026-11-03: Covers inventories beyond 1000 objects and rejects failed or stalled pagination.
 * @description Regression tests for COS data download behavior.
 * @updated 2026-10-22: Covers conditional COS responses and full verification reads.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getObjectMock = vi.fn();
const headBucketMock = vi.fn();
const putObjectMock = vi.fn();
const getBucketMock = vi.fn();

vi.mock('cos-js-sdk-v5', () => {
  const COSMock = vi.fn(function MockCOS(this: Record<string, unknown>) {
    this.getObject = getObjectMock;
    this.headBucket = headBucketMock;
    this.putObject = putObjectMock;
    this.getBucket = getBucketMock;
  });

  return {
    default: COSMock
  };
});

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

describe('S3Service', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', createLocalStorageMock());
  });

  const configured = async () => {
    const { S3Service } = await import('./s3Service');
    const service = new S3Service();
    service.saveConfig({ bucketName: 'bucket-1234567890', region: 'ap-beijing', secretId: 'id', secretKey: 'key' });
    return service;
  };

  it('reads every COS page beyond 1000 files, including string truncation flags', async () => {
    const service = await configured();
    const first = Array.from({ length: 1000 }, (_, i) => ({ Key: `images/${i}.jpg` }));
    getBucketMock.mockImplementationOnce((_params, callback) => callback(null, { Contents: first, IsTruncated: 'true', NextMarker: 'next-page' }))
      .mockImplementationOnce((_params, callback) => callback(null, { Contents: [{ Key: 'images/1000.jpg' }], IsTruncated: 'false' }));
    expect(await service.getDirectoryContents('images')).toEqual([...first, { Key: 'images/1000.jpg' }]);
    expect(getBucketMock.mock.calls.map(([input]) => input.Marker)).toEqual([undefined, 'next-page']);
    expect(getBucketMock.mock.calls.every(([input]) => input.Prefix === 'images/' && input.MaxKeys === 1000)).toBe(true);
  });

  it('uses the last object key when COS omits NextMarker without a delimiter', async () => {
    const service = await configured();
    getBucketMock.mockImplementationOnce((_params, callback) => callback(null, { Contents: [{ Key: 'images/a.jpg' }], IsTruncated: true }))
      .mockImplementationOnce((_params, callback) => callback(null, { Contents: [], IsTruncated: false }));
    expect(await service.getDirectoryContents('images/')).toHaveLength(1);
    expect(getBucketMock.mock.calls[1][0].Marker).toBe('images/a.jpg');
  });

  it.each(['first', 'later', 'missing-marker', 'repeated-marker'])('rejects incomplete COS inventories: %s', async reason => {
    const service = await configured();
    if (reason === 'first') getBucketMock.mockImplementationOnce((_params, callback) => callback(new Error('access denied')));
    if (reason === 'later') getBucketMock
      .mockImplementationOnce((_params, callback) => callback(null, { Contents: [{ Key: 'images/a.jpg' }], IsTruncated: true, NextMarker: 'next' }))
      .mockImplementationOnce((_params, callback) => callback(new Error('network failure')));
    if (reason === 'missing-marker') getBucketMock.mockImplementationOnce((_params, callback) => callback(null, { Contents: [], IsTruncated: true }));
    if (reason === 'repeated-marker') getBucketMock.mockImplementation((_params, callback) => callback(null, { Contents: [], IsTruncated: true, NextMarker: 'same' }));
    await expect(service.getDirectoryContents('images')).rejects.toThrow();
  });

  it('uses exact response ETags, accepts resolved/rejected 304s and bypasses cache for verification', async () => {
    const { S3Service } = await import('./s3Service');
    const service = new S3Service();
    service.saveConfig({ bucketName: 'bucket-1234567890', region: 'ap-beijing', secretId: 'id', secretKey: 'key' });
    const body = { logs: [{ note: '文字' }] };
    getObjectMock.mockImplementationOnce((_params, callback) => callback(null, { Body: JSON.stringify(body), headers: { ETag: '"v1"' }, statusCode: 200 }))
      .mockImplementationOnce((_params, callback) => callback(null, { statusCode: 304 }))
      .mockImplementationOnce((_params, callback) => callback({ statusCode: 304 }))
      .mockImplementationOnce((_params, callback) => callback(null, { Body: JSON.stringify(body), headers: { etag: '"v1"' } }));
    for (let i = 0; i < 3; i++) expect(await service.downloadData('lumostime_backup.json', { conditional: true })).toEqual(body);
    await service.downloadData();
    expect(getObjectMock.mock.calls.map(([params]) => params.IfNoneMatch)).toEqual([undefined, '"v1"', '"v1"', undefined]);
  });

  it('clears cached ETags before uploads even when the response is lost', async () => {
    const { S3Service } = await import('./s3Service');
    const service = new S3Service();
    service.saveConfig({ bucketName: 'bucket-1234567890', region: 'ap-beijing', secretId: 'id', secretKey: 'key' });
    getObjectMock.mockImplementation((_params, callback) => callback(null, { Body: '{"logs":[]}', headers: { etag: '"v1"' } }));
    putObjectMock.mockImplementation((_params, callback) => callback(new Error('lost response')));
    await service.downloadData('lumostime_backup.json', { conditional: true });
    await expect(service.uploadData({ logs: [] })).rejects.toThrow('lost response');
    await service.downloadData('lumostime_backup.json', { conditional: true });
    expect(getObjectMock.mock.calls.map(([params]) => params.IfNoneMatch)).toEqual([undefined, undefined]);
  });

  it('adds cache-busting query params when downloading JSON data from COS', async () => {
    getObjectMock.mockImplementation((_params, callback) => {
      callback(null, {
        Body: JSON.stringify({
          logs: [],
          todos: [],
          categories: [],
          timestamp: 1
        })
      });
    });

    const { S3Service } = await import('./s3Service');
    const service = new S3Service();

    service.saveConfig({
      bucketName: 'bucket-1234567890',
      region: 'ap-beijing',
      secretId: 'secret-id',
      secretKey: 'secret-key'
    });

    await service.downloadData();

    expect(getObjectMock).toHaveBeenCalledTimes(1);
    expect(getObjectMock).toHaveBeenCalledWith(
      expect.objectContaining({
        Bucket: 'bucket-1234567890',
        Region: 'ap-beijing',
        Key: 'lumostime_backup.json',
        DataType: 'text',
        Query: expect.objectContaining({
          _: expect.any(String)
        }),
        ResponseCacheControl: 'no-cache, no-store, must-revalidate'
      }),
      expect.any(Function)
    );
  });

  it('uploads JSON data with no-cache metadata for the canonical main backup', async () => {
    putObjectMock.mockImplementation((_params, callback) => {
      callback(null, {});
    });

    const { S3Service } = await import('./s3Service');
    const service = new S3Service();

    service.saveConfig({
      bucketName: 'bucket-1234567890',
      region: 'ap-beijing',
      secretId: 'secret-id',
      secretKey: 'secret-key'
    });

    await service.uploadData({
      logs: [],
      todos: [],
      categories: [],
      timestamp: 3
    });

    expect(putObjectMock).toHaveBeenCalledWith(
      expect.objectContaining({
        Bucket: 'bucket-1234567890',
        Region: 'ap-beijing',
        Key: 'lumostime_backup.json',
        CacheControl: 'no-cache, no-store, must-revalidate'
      }),
      expect.any(Function)
    );
  });
});

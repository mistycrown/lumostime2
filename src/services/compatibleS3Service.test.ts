/**
 * @file compatibleS3Service.test.ts
 * @updated 2026-11-03: Covers continuation beyond 1000 objects and rejects partial or stalled listings.
 * @updated 2026-10-30: Covers optional client identity persistence, clearing and atomic validation.
 * @description Regression tests for the compatible S3 service.
 * @updated 2026-10-22: Covers conditional GET, changed versions and upload/config invalidation.
 * @updated 2026-10-25: Covers OSS JSON reads that reject response content-type overrides.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.fn();

vi.mock('@aws-sdk/client-s3', () => {
  class MockS3Client {
    send = sendMock;
  }

  class MockHeadBucketCommand {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  class MockGetObjectCommand {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  class MockPutObjectCommand {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  class MockHeadObjectCommand {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  class MockDeleteObjectCommand {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  class MockListObjectsV2Command {
    input: Record<string, unknown>;

    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }

  return {
    S3Client: MockS3Client,
    HeadBucketCommand: MockHeadBucketCommand,
    GetObjectCommand: MockGetObjectCommand,
    PutObjectCommand: MockPutObjectCommand,
    HeadObjectCommand: MockHeadObjectCommand,
    DeleteObjectCommand: MockDeleteObjectCommand,
    ListObjectsV2Command: MockListObjectsV2Command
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

describe('CompatibleS3Service', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', createLocalStorageMock());
  });

  const configured = async () => {
    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();
    service.saveConfig({ bucketName: 'bucket', region: 'r', endpoint: 'https://example.com', accessKeyId: 'ak', secretAccessKey: 'sk', forcePathStyle: true });
    return service;
  };

  it('follows continuation tokens beyond 1000 objects without losing later files', async () => {
    const service = await configured();
    const first = Array.from({ length: 1000 }, (_, i) => ({ Key: `images/${i}.jpg` }));
    sendMock.mockResolvedValueOnce({ Contents: first, IsTruncated: true, NextContinuationToken: 'token-1' })
      .mockResolvedValueOnce({ Contents: [{ Key: 'images/1000.jpg' }], IsTruncated: true, NextContinuationToken: 'token-2' })
      .mockResolvedValueOnce({ Contents: [{ Key: 'images/1001.jpg' }], IsTruncated: false });
    expect(await service.getDirectoryContents('images')).toEqual([...first, { Key: 'images/1000.jpg' }, { Key: 'images/1001.jpg' }]);
    expect(sendMock.mock.calls.map(([command]) => command.input.ContinuationToken)).toEqual([undefined, 'token-1', 'token-2']);
    expect(sendMock.mock.calls.every(([command]) => command.input.Prefix === 'images/' && command.input.MaxKeys === 1000)).toBe(true);
  });

  it.each(['first', 'later', 'missing-token', 'repeated-token'])('rejects incomplete compatible S3 inventories: %s', async reason => {
    const service = await configured();
    if (reason === 'first') sendMock.mockRejectedValueOnce(new Error('access denied'));
    if (reason === 'later') sendMock.mockResolvedValueOnce({ Contents: [{ Key: 'images/a.jpg' }], IsTruncated: true, NextContinuationToken: 'next' })
      .mockRejectedValueOnce(new Error('network failure'));
    if (reason === 'missing-token') sendMock.mockResolvedValueOnce({ Contents: [], IsTruncated: true });
    if (reason === 'repeated-token') sendMock.mockResolvedValue({ Contents: [], IsTruncated: true, NextContinuationToken: 'same' });
    await expect(service.getDirectoryContents('images')).rejects.toThrow();
  });

  it('persists a trimmed identity and removes it when cleared', async () => {
    const service = await configured();
    const { CompatibleS3Service } = await import('./compatibleS3Service');
    service.saveConfig({ ...service.getConfig()!, userAgent: ' S3Drive ' });
    expect(new CompatibleS3Service().getConfig()?.userAgent).toBe('S3Drive');
    expect(localStorage.getItem('lumos_compatible_s3_user_agent')).toBe('S3Drive');
    service.saveConfig({ ...service.getConfig()!, userAgent: '  ' });
    expect(new CompatibleS3Service().getConfig()).not.toHaveProperty('userAgent');
    expect(localStorage.getItem('lumos_compatible_s3_user_agent')).toBeNull();
    service.saveConfig({ ...service.getConfig()!, userAgent: 'rclone/test' });
    service.clearStorage();
    expect(new CompatibleS3Service().getConfig()).toBeNull();
    expect(localStorage.getItem('lumos_compatible_s3_user_agent')).toBeNull();
  });

  it('does not replace saved credentials when identity validation fails', async () => {
    const service = await configured();
    const previous = service.getConfig();
    expect(() => service.saveConfig({ ...previous!, accessKeyId: 'changed', userAgent: 'S3Drive\nInjected' })).toThrow('User-Agent');
    expect(service.getConfig()).toEqual(previous);
    expect(localStorage.getItem('lumos_compatible_s3_access_key_id')).toBe('ak');
  });

  it('does not prevent startup when a stored identity is invalid', async () => {
    const service = await configured();
    const { CompatibleS3Service } = await import('./compatibleS3Service');
    localStorage.setItem('lumos_compatible_s3_user_agent', 'invalid\nheader');
    expect(new CompatibleS3Service().getConfig()).toEqual(service.getConfig());
  });

  it('logs safe connection failures without credentials and retains the original service message', async () => {
    const service = await configured();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      sendMock.mockRejectedValueOnce(Object.assign(new Error('Client type mismatch'), {
        name: 'Unauthorized', $metadata: { httpStatusCode: 401 }
      }));
      const result = await service.checkConnection();
      expect(result).toMatchObject({ success: false, message: expect.stringContaining('Client type mismatch') });
      expect(log).toHaveBeenCalledWith('[CompatibleS3] Connection check failed:', expect.objectContaining({
        operation: 'HeadBucket', httpStatus: 401, code: 'Unauthorized', userAgent: '(default)', transport: 'sdk-default'
      }));
      const diagnostics = JSON.stringify(log.mock.calls);
      expect(diagnostics).not.toContain('accessKeyId');
      expect(diagnostics).not.toContain('secretAccessKey');
      expect(diagnostics).not.toContain('authorization');
    } finally {
      log.mockRestore();
    }
  });

  it('uses conditional reads for unchanged snapshots and full reads for verification', async () => {
    const service = await configured();
    const body = { logs: [{ note: 'original' }], timestamp: 1 };
    sendMock.mockResolvedValueOnce({ Body: JSON.stringify(body), ETag: '"first"' })
      .mockRejectedValueOnce({ $metadata: { httpStatusCode: 304 } })
      .mockResolvedValueOnce({ Body: JSON.stringify({ ...body, timestamp: 2 }), ETag: '"second"' })
      .mockResolvedValueOnce({ Body: JSON.stringify(body), ETag: '"first"' });
    expect(await service.downloadData('lumostime_backup.json', { conditional: true })).toEqual(body);
    expect(await service.downloadData('lumostime_backup.json', { conditional: true })).toEqual(body);
    expect((await service.downloadData('lumostime_backup.json', { conditional: true })).timestamp).toBe(2);
    await service.downloadData();
    expect(sendMock.mock.calls.map(([command]) => command.input.IfNoneMatch)).toEqual([undefined, '"first"', '"first"', undefined]);
  });

  it('invalidates before a failed main upload and when changing accounts', async () => {
    const service = await configured();
    const result = { Body: '{"logs":[]}', ETag: '"same"' };
    sendMock.mockResolvedValueOnce(result).mockRejectedValueOnce(new Error('lost upload response')).mockResolvedValue(result);
    await service.downloadData('lumostime_backup.json', { conditional: true });
    await expect(service.uploadData({ logs: [] })).rejects.toThrow('lost upload response');
    await service.downloadData('lumostime_backup.json', { conditional: true });
    service.saveConfig({ ...service.getConfig()!, accessKeyId: 'another-account' });
    await service.downloadData('lumostime_backup.json', { conditional: true });
    expect(sendMock.mock.calls.map(([command]) => command.input.IfNoneMatch)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('persists config and reconnects from localStorage', async () => {
    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();

    service.saveConfig({
      bucketName: 'bucket-a',
      region: 'cn-east-1',
      endpoint: 'https://s3.cn-east-1.qiniucs.com',
      accessKeyId: 'ak-1',
      secretAccessKey: 'sk-1',
      forcePathStyle: true
    });

    const restored = new CompatibleS3Service();

    expect(restored.getConfig()).toEqual({
      bucketName: 'bucket-a',
      region: 'cn-east-1',
      endpoint: 'https://s3.cn-east-1.qiniucs.com',
      accessKeyId: 'ak-1',
      secretAccessKey: 'sk-1',
      forcePathStyle: true
    });
  });

  it('checks connection with head bucket', async () => {
    sendMock.mockResolvedValueOnce({});

    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();

    service.saveConfig({
      bucketName: 'bucket-b',
      region: 'us-east-1',
      endpoint: 'https://example.com',
      accessKeyId: 'ak-2',
      secretAccessKey: 'sk-2',
      forcePathStyle: false
    });

    const result = await service.checkConnection();

    expect(result).toEqual({ success: true });
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0][0].input).toEqual({
      Bucket: 'bucket-b'
    });
  });

  it('adds https to endpoints that omit the protocol', async () => {
    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();

    service.saveConfig({
      bucketName: 'bucket-protocol',
      region: 'cn-north-1',
      endpoint: 's3.cn-north-1.qiniucs.com',
      accessKeyId: 'ak-protocol',
      secretAccessKey: 'sk-protocol',
      forcePathStyle: true
    });

    expect(service.getConfig()).toEqual({
      bucketName: 'bucket-protocol',
      region: 'cn-north-1',
      endpoint: 'https://s3.cn-north-1.qiniucs.com',
      accessKeyId: 'ak-protocol',
      secretAccessKey: 'sk-protocol',
      forcePathStyle: true
    });
  });

  it('parses JSON data downloaded from compatible S3', async () => {
    sendMock.mockResolvedValueOnce({
      Body: {
        transformToString: async () => JSON.stringify({
          logs: [],
          todos: [],
          categories: [],
          timestamp: 2
        })
      }
    });

    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();

    service.saveConfig({
      bucketName: 'bucket-c',
      region: 'cn-east-1',
      endpoint: 'https://s3.cn-east-1.qiniucs.com',
      accessKeyId: 'ak-3',
      secretAccessKey: 'sk-3',
      forcePathStyle: true
    });

    const data = await service.downloadData();

    expect(data).toEqual({
      logs: [],
      todos: [],
      categories: [],
      timestamp: 2
    });
    expect(sendMock.mock.calls[0][0].input).toEqual(expect.objectContaining({
      Bucket: 'bucket-c',
      Key: 'lumostime_backup.json',
      ResponseCacheControl: 'no-cache, no-store, must-revalidate',
      ResponseContentDisposition: expect.stringContaining('fresh='),
      ResponseExpires: expect.any(Date)
    }));
    expect(sendMock.mock.calls[0][0].input).not.toHaveProperty('ResponseContentType');
  });

  it('reads back uploaded backups and image manifests when OSS rejects content-type overrides', async () => {
    const service = await configured();
    const objects = new Map<string, string>();
    sendMock.mockImplementation(async (command) => {
      const input = command.input;
      if (input.ResponseContentType !== undefined) {
        throw Object.assign(new Error('Can not override response header on content-type'), {
          name: 'InvalidRequest',
          $metadata: { httpStatusCode: 400 }
        });
      }
      if (input.Body !== undefined) {
        objects.set(input.Key, input.Body);
        return {};
      }
      return { Body: objects.get(input.Key), ETag: '"uploaded"' };
    });

    const backup = { logs: [{ note: 'backup' }], todos: [], categories: [], timestamp: 2 };
    await service.uploadData(backup);
    expect(await service.downloadData()).toEqual(backup);

    await service.uploadImageList(['photo.jpg']);
    expect(await service.downloadImageList()).toEqual(expect.objectContaining({ images: ['photo.jpg'] }));

    const reads = sendMock.mock.calls.map(([command]) => command.input).filter((input) => input.Body === undefined);
    expect(reads.map((input) => input.Key)).toEqual(['lumostime_backup.json', 'lumostime_images.json']);
    for (const input of reads) {
      expect(input).not.toHaveProperty('ResponseContentType');
      expect(input).not.toHaveProperty('IfNoneMatch');
      expect(input.ResponseCacheControl).toBe('no-cache, no-store, must-revalidate');
      expect(input.ResponseContentDisposition).toContain('fresh=');
    }
  });

  it('uploads image bodies as Uint8Array for browser-safe transport', async () => {
    sendMock.mockResolvedValueOnce({});

    const { CompatibleS3Service } = await import('./compatibleS3Service');
    const service = new CompatibleS3Service();

    service.saveConfig({
      bucketName: 'bucket-d',
      region: 'cn-east-1',
      endpoint: 'https://s3.cn-east-1.qiniucs.com',
      accessKeyId: 'ak-4',
      secretAccessKey: 'sk-4',
      forcePathStyle: true
    });

    await service.uploadImage('demo.jpg', new Blob(['abc'], { type: 'image/jpeg' }));

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0][0].input).toEqual(expect.objectContaining({
      Bucket: 'bucket-d',
      Key: 'images/demo.jpg',
      ContentType: 'image/jpeg',
      Body: expect.any(Uint8Array)
    }));
  });
});

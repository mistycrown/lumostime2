/**
 * @file s3Service.ts
 * @updated 2026-11-03: Reads all COS listing pages and rejects incomplete cloud inventories.
 * @updated 2026-11-03: Retains NoSuchKey metadata so cloud absence is distinct from transport failures.
 * @input S3 Credentials, Local Data
 * @output Remote Storage Operations (Upload/Download)
 * @pos Service (Data Synchronization)
 * @description Manages Tencent Cloud COS connections and file operations using official COS SDK, providing the same interface as WebDAV service.
 * @updated 2026-09-25: Stores versioned content/theme image groups in the cloud manifest.
 * @updated 2026-10-22: Uses conditional COS reads with exact response ETags and full upload verification.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
// @ts-ignore
import COS from 'cos-js-sdk-v5';
import { Capacitor } from '@capacitor/core';
import { buildCloudImageManifest, CloudImageManifest, ImageManifestUpload } from './imageManifest';
import { CloudJsonCache, CloudJsonReadOptions, CloudJsonResponse, getCloudResponseHeader } from '../utils/cloudJsonCache';

// S3 Configuration Interface (now for Tencent Cloud COS)
export interface S3Config {
    bucketName: string;
    region: string;
    secretId: string;      // Changed from accessKeyId
    secretKey: string;     // Changed from secretAccessKey
    endpoint?: string;     // Optional custom endpoint (usually not needed for COS)
}

// Storage keys for COS configuration
const STORAGE_KEY_BUCKET = 'lumos_cos_bucket';
const STORAGE_KEY_REGION = 'lumos_cos_region';
const STORAGE_KEY_SECRET_ID = 'lumos_cos_secret_id';
const STORAGE_KEY_SECRET_KEY = 'lumos_cos_secret_key';
const STORAGE_KEY_ENDPOINT = 'lumos_cos_endpoint';

export class S3Service {
    private jsonCache = new CloudJsonCache();
    private config: S3Config | null = null;
    private client: any = null; // COS client instance

    constructor() {
        this.loadConfig();
    }

    private loadConfig() {
        const bucketName = localStorage.getItem(STORAGE_KEY_BUCKET);
        const region = localStorage.getItem(STORAGE_KEY_REGION);
        const secretId = localStorage.getItem(STORAGE_KEY_SECRET_ID);
        const secretKey = localStorage.getItem(STORAGE_KEY_SECRET_KEY);
        const endpoint = localStorage.getItem(STORAGE_KEY_ENDPOINT);

        if (bucketName && region && secretId && secretKey) {
            this.config = {
                bucketName,
                region,
                secretId,
                secretKey,
                endpoint: endpoint || undefined
            };
            this.initializeClient();
        }
    }

    private initializeClient() {
        if (!this.config) return;

        try {
            const cosConfig: any = {
                SecretId: this.config.secretId,
                SecretKey: this.config.secretKey,
            };

            // 在 Capacitor 环境下，配置额外选项以避免跨域问题
            if (Capacitor.isNativePlatform()) {
                console.log('[COS] Initializing for native platform (Capacitor)');
                // 使用更宽松的配置
                cosConfig.Protocol = 'https:';
                cosConfig.UseAccelerate = false;
                cosConfig.Timeout = 60000; // 60秒超时
                
                // 禁用预检请求（OPTIONS）
                cosConfig.ForcePathStyle = false;
            }

            this.client = new COS(cosConfig);

            console.log('[COS] Client initialized successfully', {
                isNative: Capacitor.isNativePlatform(),
                region: this.config.region,
                bucket: this.config.bucketName
            });
        } catch (error) {
            console.error('[COS] Failed to initialize client:', error);
            this.client = null;
        }
    }

    /**
     * 调试日志输出方法（支持移动端）
     */


    saveConfig(config: S3Config) {
        this.jsonCache.clear();
        // Trim inputs to prevent copy-paste whitespace errors
        config.bucketName = config.bucketName.trim();
        config.region = config.region.trim();
        config.secretId = config.secretId.trim();
        config.secretKey = config.secretKey.trim();

        this.config = config;
        localStorage.setItem(STORAGE_KEY_BUCKET, config.bucketName);
        localStorage.setItem(STORAGE_KEY_REGION, config.region);
        localStorage.setItem(STORAGE_KEY_SECRET_ID, config.secretId);
        localStorage.setItem(STORAGE_KEY_SECRET_KEY, config.secretKey);

        if (config.endpoint) {
            config.endpoint = config.endpoint.trim();
            localStorage.setItem(STORAGE_KEY_ENDPOINT, config.endpoint);
        } else {
            localStorage.removeItem(STORAGE_KEY_ENDPOINT);
        }
        this.initializeClient();
    }

    getConfig(): S3Config | null {
        return this.config;
    }

    disconnect() {
        this.jsonCache.clear();
        this.config = null;
        this.client = null;
    }

    clearStorage() {
        localStorage.removeItem(STORAGE_KEY_BUCKET);
        localStorage.removeItem(STORAGE_KEY_REGION);
        localStorage.removeItem(STORAGE_KEY_SECRET_ID);
        localStorage.removeItem(STORAGE_KEY_SECRET_KEY);
        localStorage.removeItem(STORAGE_KEY_ENDPOINT);
        this.disconnect();
    }

    private buildFreshJsonDownloadParams(filename: string) {
        return {
            Bucket: this.config!.bucketName,
            Region: this.config!.region,
            Key: filename,
            DataType: 'text' as const,
            Query: {
                _: Date.now().toString()
            },
            ResponseCacheControl: 'no-cache, no-store, must-revalidate',
            ResponseContentType: 'application/json'
        };
    }

    private async normalizeJsonBody(body: string | Blob | ArrayBuffer): Promise<string> {
        if (typeof body === 'string') {
            return body;
        }

        if (body instanceof Blob) {
            return await body.text();
        }

        return new TextDecoder('utf-8').decode(new Uint8Array(body));
    }

    /**
     * Test COS connection by attempting to access the bucket
     */
    /**
     * Test COS connection by attempting to access the bucket
     */
    async checkConnection(): Promise<{ success: boolean; message?: string }> {
        if (!this.config || !this.client) return { success: false, message: '请先保存配置' };

        return new Promise((resolve) => {
            console.log('[COS] Testing connection to bucket:', this.config!.bucketName);
            console.log('[COS] Region:', this.config!.region);
            console.log('[COS] SecretId:', this.config!.secretId.substring(0, 10) + '...');

            this.client.headBucket({
                Bucket: this.config!.bucketName,
                Region: this.config!.region
            }, (err: any, data: any) => {
                if (err) {
                    console.error('[COS] Connection test failed:', err);
                    console.error(`[COS] Error details - simple code: ${err.code}, message: ${err.message}, statusCode: ${err.statusCode}`);

                    let message = `连接失败: ${err.message || err.code}`;

                    // Provide more specific error messages
                    if (err.statusCode === 403 || err.code === 'AccessDenied') {
                        message = '权限拒绝(403): 请检查SecretId/Key是否正确，且拥有Bucket读写权限';
                    } else if (err.code === 'NoSuchBucket') {
                        message = '存储桶不存在: 请检查名称是否正确(需包含APPID后缀)及区域是否匹配';
                    } else if (err.code === 'InvalidAccessKeyId') {
                        message = '无效的SecretId: 请检查账号ID是否正确';
                    } else if (err.code === 'SignatureDoesNotMatch') {
                        message = '签名不匹配: 请检查SecretKey是否正确';
                    } else if (err.code === 'Error' && !err.message) {
                        message = '连接失败(通用错误): 可能是跨域(CORS)或网络问题，请检查控制台';
                    }

                    resolve({ success: false, message });
                } else {
                    // console.log('[COS] ✓ Connection test passed');
                    // console.log(`[COS] Status: ${data.statusCode}`);
                    resolve({ success: true });
                }
            });
        });
    }

    /**
     * Get file metadata (last modified date)
     */
    async statFile(filename: string = 'lumostime_backup.json'): Promise<Date | null> {
        if (!this.config || !this.client) return null;

        return new Promise((resolve) => {
            console.log(`[COS] Getting file stats: ${filename}`);

            this.client.headObject({
                Bucket: this.config!.bucketName,
                Region: this.config!.region,
                Key: filename
            }, (err: any, data: any) => {
                if (err) {
                    if (err.code !== 'NoSuchKey') {
                        console.error(`[COS] Failed to get file stats: ${filename}`, err);
                        console.error(`[COS] Error details:`, {
                            code: err.code,
                            message: err.message,
                            statusCode: err.statusCode,
                            isNative: Capacitor.isNativePlatform()
                        });
                    }
                    resolve(null);
                } else {
                    const lastModified = data.headers && data.headers['last-modified']
                        ? new Date(data.headers['last-modified'])
                        : null;
                    console.log(`[COS] ✓ File stats retrieved: ${filename}, lastModified: ${lastModified?.toLocaleString()}`);
                    resolve(lastModified);
                }
            });
        });
    }

    /**
     * Upload data to COS
     */
    async uploadData(data: any, filename: string = 'lumostime_backup.json'): Promise<boolean> {
        if (filename === 'lumostime_backup.json') this.jsonCache.clear();
        if (!this.config || !this.client) throw new Error('COS not configured');

        const content = JSON.stringify(data, null, 2);
        // 在Capacitor环境下，将字符串转换为Blob对象
        const contentBlob = new Blob([content], { type: 'application/json' });

        return new Promise((resolve, reject) => {
            // console.log(`[COS] 上传数据: ${filename}`);


            this.client.putObject({
                Bucket: this.config!.bucketName,
                Region: this.config!.region,
                Key: filename,
                Body: contentBlob,
                CacheControl: 'no-cache, no-store, must-revalidate',
                Headers: {
                    'Content-Length': String(contentBlob.size),
                    'Content-Type': 'application/json'
                }
            }, (err: any, data: any) => {
                if (err) {
                    console.error(`[COS] ERROR: 数据上传失败 ${filename}`, err);
                    reject(err);
                } else {
                    // console.log(`[COS] ✓ 数据上传成功: ${filename}`);
                    resolve(true);
                }
            });
        });
    }

    /**
     * Download data from COS
     */
    async downloadData(filename: string = 'lumostime_backup.json', options: CloudJsonReadOptions = {}): Promise<any> {
        if (!this.config || !this.client) throw new Error('COS not configured');
        const fetchJson = (etag?: string) => new Promise<CloudJsonResponse>((resolve, reject) => {
            this.client.getObject({
                ...this.buildFreshJsonDownloadParams(filename),
                ...(etag ? { IfNoneMatch: etag } : {})
            }, async (err: any, data: any) => {
                if (err) {
                    reject(err);
                } else {
                    try {
                        resolve({
                            text: data.statusCode === 304 ? '' : await this.normalizeJsonBody(data.Body),
                            etag: getCloudResponseHeader(data.headers, 'etag'),
                            status: data.statusCode
                        });
                    } catch (parseError) {
                        reject(parseError);
                    }
                }
            });
        });
        if (filename === 'lumostime_backup.json') return this.jsonCache.read(filename, options, fetchJson);
        return JSON.parse((await fetchJson()).text);
    }

    /**
     * Upload image to COS
     */
    async uploadImage(filename: string, buffer: ArrayBuffer | string | Blob): Promise<boolean> {
        if (!this.config || !this.client) throw new Error('COS not configured');

        return new Promise(async (resolve, reject) => {
            try {
                // console.log(`[COS] Uploading image: ${filename}`);


                let body: Blob | string;
                let contentType = 'image/jpeg';

                if (buffer instanceof ArrayBuffer) {
                    // Convert ArrayBuffer to Blob
                    body = new Blob([buffer], { type: contentType });
                } else if (buffer instanceof Blob) {
                    body = buffer;
                    contentType = buffer.type || 'image/jpeg';
                } else if (typeof buffer === 'string') {
                    // Handle base64 string
                    if (buffer.startsWith('data:')) {
                        const [header, base64Data] = buffer.split(',');
                        contentType = header.split(':')[1].split(';')[0];
                        const binaryString = atob(base64Data);
                        const uint8Array = new Uint8Array(binaryString.length);
                        for (let i = 0; i < binaryString.length; i++) {
                            uint8Array[i] = binaryString.charCodeAt(i);
                        }
                        body = new Blob([uint8Array], { type: contentType });
                    } else {
                        // Plain base64 string
                        const binaryString = atob(buffer);
                        const uint8Array = new Uint8Array(binaryString.length);
                        for (let i = 0; i < binaryString.length; i++) {
                            uint8Array[i] = binaryString.charCodeAt(i);
                        }
                        body = new Blob([uint8Array], { type: contentType });
                    }
                } else {
                    throw new Error('Unsupported buffer type');
                }

                this.client.putObject({
                    Bucket: this.config!.bucketName,
                    Region: this.config!.region,
                    Key: `images/${filename}`,
                    Body: body,
                    ContentType: contentType,
                    Metadata: {
                        'uploaded-by': 'lumostime'
                    }
                }, (err: any, data: any) => {
                    if (err) {
                        console.error(`[COS] Image upload failed: ${filename}`, err);
                        // Enhance error object with more context
                        if (err && typeof err === 'object') {
                            err.message = `COS Upload Failed: ${err.message || 'Unknown Error'} (Code: ${err.code || 'N/A'}, Status: ${err.statusCode || 'N/A'})`;
                            err.filename = filename;
                        }
                        reject(err);
                    } else {
                        // console.log(`[COS] ✓ Image upload completed: ${filename}`);
                        resolve(true);
                    }
                });
            } catch (error) {
                console.error(`[COS] Image upload error: ${filename}`, error);
                reject(error);
            }
        });
    }

    /**
     * Download image from COS
     */
    async downloadImage(filename: string): Promise<ArrayBuffer> {
        if (!this.config || !this.client) throw new Error('COS not configured');

        return new Promise((resolve, reject) => {
            // console.log(`[COS] Downloading image: ${filename}`);


            this.client.getObject({
                Bucket: this.config!.bucketName,
                Region: this.config!.region,
                Key: `images/${filename}`,
                DataType: 'blob'
            }, (err: any, data: any) => {
                if (err) {
                    console.error(`[COS] Image download failed: ${filename}`, err);

                    if (err.code === 'NoSuchKey') {
                        reject(Object.assign(new Error(`Image not found: ${filename}`), { code: 'NoSuchKey', statusCode: 404 }));
                    } else {
                        reject(err);
                    }
                } else {
                    try {
                        // Convert the response body to ArrayBuffer
                        const body = data.Body;
                        let arrayBuffer: ArrayBuffer;

                        if (body instanceof ArrayBuffer) {
                            arrayBuffer = body;
                        } else if (body instanceof Blob) {
                            // Convert Blob to ArrayBuffer
                            const reader = new FileReader();
                            reader.onload = () => resolve(reader.result as ArrayBuffer);
                            reader.onerror = () => reject(new Error('Failed to read blob'));
                            reader.readAsArrayBuffer(body);
                            return;
                        } else if (body instanceof Uint8Array) {
                            arrayBuffer = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
                        } else if (typeof body === 'string') {
                            // If it's a base64 string, decode it
                            const binaryString = atob(body);
                            const bytes = new Uint8Array(binaryString.length);
                            for (let i = 0; i < binaryString.length; i++) {
                                bytes[i] = binaryString.charCodeAt(i);
                            }
                            arrayBuffer = bytes.buffer;
                        } else {
                            // Try to convert to Uint8Array first
                            const uint8Array = new Uint8Array(body);
                            arrayBuffer = uint8Array.buffer;
                        }

                        // console.log(`[COS] ✓ Image download completed: ${filename}, size: ${arrayBuffer.byteLength} bytes`);
                        resolve(arrayBuffer);
                    } catch (conversionError) {
                        console.error(`[COS] Failed to convert image data: ${filename}`, conversionError);
                        reject(new Error('Failed to convert image data'));
                    }
                }
            });
        });
    }

    /**
     * Delete image from COS
     */
    /**
     * Delete image from COS
     */
    async deleteImage(filename: string): Promise<boolean> {
        return this.deleteFile(`images/${filename}`);
    }

    /**
     * Delete generic file from COS
     */
    async deleteFile(key: string): Promise<boolean> {
        if (!this.config || !this.client) return false;

        return new Promise((resolve) => {
            console.log(`[COS] Deleting file: ${key}`);

            this.client.deleteObject({
                Bucket: this.config!.bucketName,
                Region: this.config!.region,
                Key: key
            }, (err: any, data: any) => {
                if (err) {
                    console.error(`[COS] File deletion failed: ${key}`, err);
                    resolve(false);
                } else {
                    // console.log(`[COS] ✓ File deleted: ${key}`);
                    resolve(true);
                }
            });
        });
    }

    /**
     * Upload image reference list
     */
    async uploadImageList(imageList: ImageManifestUpload): Promise<boolean> {
        if (!this.config || !this.client) throw new Error('COS not configured');

        return new Promise((resolve, reject) => {
            const data = buildCloudImageManifest(imageList);

            const filename = 'lumostime_images.json';
            const bodyContent = JSON.stringify(data, null, 2);
            // 在Capacitor环境下，将字符串转换为Blob对象
            const bodyBlob = new Blob([bodyContent], { type: 'application/json' });

            // console.log(`[COS] 上传图片列表: ${imageList.length}张图片`);

            this.client.putObject({
                Bucket: this.config!.bucketName,
                Region: this.config!.region,
                Key: filename,
                Body: bodyBlob,
                CacheControl: 'no-cache, no-store, must-revalidate',
                Headers: {
                    'Content-Length': String(bodyBlob.size),
                    'Content-Type': 'application/json'
                }
            }, (err: any, data: any) => {
                if (err) {
                    console.error('[COS] ERROR: 图片列表上传失败', err);
                    reject(err);
                } else {
                    // console.log(`[COS] ✓ 图片列表上传成功: ${filename}`);
                    resolve(true);
                }
            });
        });
    }

    /**
     * Download image reference list
     */
    async downloadImageList(): Promise<CloudImageManifest | { images: string[], timestamp: number } | null> {
        if (!this.config || !this.client) throw new Error('COS not configured');

        const filename = 'lumostime_images.json';

        return new Promise((resolve, reject) => {
            // console.log(`[COS] Downloading image list: ${filename}`);

            this.client.getObject(this.buildFreshJsonDownloadParams(filename), async (err: any, data: any) => {
                if (err) {
                    if (err.code === 'NoSuchKey') {
                        // console.log('[COS] Image list file not found');
                        resolve(null);
                    } else {
                        console.error('[COS] Image list download failed', err);
                        resolve(null);
                    }
                } else {
                    try {
                        const content = await this.normalizeJsonBody(data.Body);
                        const parsedData = JSON.parse(content);

                        // console.log(`[COS] ✓ Image list downloaded: ${parsedData.images?.length || 0} images`);
                        resolve(parsedData);
                    } catch (parseError) {
                        console.error('[COS] Failed to parse image list JSON', parseError);
                        resolve(null);
                    }
                }
            });
        });
    }

    /**
     * Get image list timestamp
     */
    async getImageListTimestamp(): Promise<number> {
        try {
            const data = await this.downloadImageList();
            return data?.timestamp || 0;
        } catch (e) {
            return 0;
        }
    }

    /**
     * Create directory (not needed for COS, but kept for interface compatibility)
     */
    async createDirectory(path: string): Promise<boolean> {
        // COS doesn't have directories, objects are stored with keys that can contain "/"
        // console.log(`[COS] Directory creation not needed for COS: ${path}`);
        return true;
    }

    /**
     * Get directory contents (list objects with prefix)
     */
    async getDirectoryContents(path: string): Promise<any[]> {
        if (!this.config || !this.client) throw new Error('COS not configured');
        const client = this.client;
        const { bucketName, region } = this.config;
        const contents: any[] = [];
        const markers = new Set<string>();
        let marker: string | undefined;
        do {
            const page = await new Promise<any>((resolve, reject) => {
                client.getBucket({
                    Bucket: bucketName,
                    Region: region,
                    Prefix: path.endsWith('/') ? path : `${path}/`,
                    MaxKeys: 1000,
                    ...(marker ? { Marker: marker } : {})
                }, (error: any, data: any) => error ? reject(error) : resolve(data));
            });
            contents.push(...(page.Contents || []));
            if (page.IsTruncated !== true && page.IsTruncated !== 'true') break;
            const next = page.NextMarker || page.Contents?.[page.Contents.length - 1]?.Key;
            if (typeof next !== 'string' || !next || markers.has(next)) {
                throw new Error('COS 图片目录分页标记缺失或重复，无法确认完整云端列表');
            }
            markers.add(next);
            marker = next;
        } while (true);
        return contents;
    }
}

export const s3Service = new S3Service();

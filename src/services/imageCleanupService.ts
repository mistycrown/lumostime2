/**
 * @file imageCleanupService.ts
 * @updated 2026-11-03: Uses shared references/inventory; ignores stale ownership and deletes/counts each file independently.
 * @updated 2026-11-01: Excludes running timer attachments from cleanup without publishing them.
 * @input Log records, Todo cover images, grouped theme settings references, local images
 * @output Cleanup operations
 * @pos Service (Image Management)
 * @description Automatically detects and removes unreferenced images to free up storage space with separate content/theme reference strategies.
 * @updated 2026-10-11: Detects obsolete theme thumbnails, preserves referenced counterparts, and supports single-file cleanup on Web/Electron.
 * @updated 2026-09-25: Applies separate content/theme reference strategies and reports cleanup candidates by group.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */

import { Capacitor } from '@capacitor/core';
import { CustomStickerRecord, CustomStickerSetRecord, DailyReview, Log, TodoItem } from '../types';
import { imageService } from './imageService';
import { webdavService } from './webdavService';
import { buildImageInventory, formatImageInventory, type ImageInventory } from './imageManifest';
import { collectImageReferences } from './imageReferenceService';
import { getActiveSessionImageFiles } from '../utils/sessionPersistence';

export interface CleanupResult {
    totalImages: number;
    referencedImages: number;
    unreferencedImages: string[];
    orphanedThumbnails?: string[];
    orphanedOriginals?: string[];
    deletedLocal: number;
    deletedRemote: number;
    errors: string[];
}

export class ImageCleanupService {
    
    /**
     * 检查是否为缩略图文件
     */
    private isThumbnailFile(filename: string): boolean {
        return filename.startsWith('thumb_');
    }
    
    /**
     * 获取原图文件名（如果是缩略图）
     */
    private getOriginalFilename(filename: string): string {
        if (this.isThumbnailFile(filename)) {
            return filename.substring(6); // 移除 'thumb_' 前缀
        }
        return filename;
    }
    
    /**
     * 将图片文件按原图和缩略图分组
     */
    private groupImagesByPairs(imageFiles: string[]): {
        originalImages: string[];
        thumbnailImages: string[];
        pairedImages: Map<string, { original: boolean; thumbnail: boolean }>;
    } {
        const originalImages: string[] = [];
        const thumbnailImages: string[] = [];
        const pairedImages = new Map<string, { original: boolean; thumbnail: boolean }>();
        
        imageFiles.forEach(filename => {
            if (this.isThumbnailFile(filename)) {
                thumbnailImages.push(filename);
                const originalName = this.getOriginalFilename(filename);
                const existing = pairedImages.get(originalName) || { original: false, thumbnail: false };
                existing.thumbnail = true;
                pairedImages.set(originalName, existing);
            } else {
                originalImages.push(filename);
                const existing = pairedImages.get(filename) || { original: false, thumbnail: false };
                existing.original = true;
                pairedImages.set(filename, existing);
            }
        });
        
        return { originalImages, thumbnailImages, pairedImages };
    }
    
    /**
     * 检查未引用的图片
     */
    async checkUnreferencedImages(
        logs: Log[],
        todos: TodoItem[] = [],
        dailyReviews: DailyReview[] = [],
        customStickerSets: CustomStickerSetRecord[] = [],
        customStickers: CustomStickerRecord[] = []
    ): Promise<{
        totalImages: number;
        referencedImages: number;
        contentReferencedImages: number;
        themeReferencedImages: number;
        unreferencedImages: string[];
        unreferencedContentImages: string[];
        unreferencedThemeImages: string[];
        orphanedThumbnails: string[];
        orphanedOriginals: string[];
        obsoleteThemeThumbnails: string[];
        inventory: ImageInventory;
        protectedDraftFiles: string[];
    }> {
        try {
            // 获取所有本地图片
            const allImageFiles = [...new Set(await imageService.listImages())];
            
            // 按原图和缩略图分组
            const { originalImages, thumbnailImages, pairedImages } = this.groupImagesByPairs(allImageFiles);
            
            // 获取所有被引用的图片（包括对应的缩略图）
            const referencedGroups = collectImageReferences(logs, todos, dailyReviews, customStickerSets, customStickers);
            const referencedImages = new Set([...referencedGroups.content, ...referencedGroups.theme]);
            const manifest = imageService.getReferencedImageManifest();
            const activeImageFiles = getActiveSessionImageFiles();
            const inventory = buildImageInventory(allImageFiles, referencedGroups);
            const protectedDraftFiles = allImageFiles.filter(filename => activeImageFiles.has(filename) && !referencedImages.has(filename));
            const isReferenced = (filename: string): boolean => activeImageFiles.has(filename) || referencedImages.has(filename);

            // Check every file independently: a retained theme original does not retain its thumbnail.
            const unreferencedOriginals = originalImages.filter(imageName => !isReferenced(imageName));
            const unreferencedContentImages = unreferencedOriginals.filter((filename) => manifest.content.includes(filename));
            const unreferencedThemeImages = unreferencedOriginals.filter((filename) => manifest.theme.includes(filename));
            
            // 找出孤立的缩略图（没有对应原图的缩略图）
            const orphanedThumbnails = thumbnailImages.filter(thumbName => {
                const originalName = this.getOriginalFilename(thumbName);
                const pair = pairedImages.get(originalName);
                return !pair?.original; // 没有对应的原图
            });
            
            // 找出孤立的原图（没有对应缩略图的原图，但这不算错误，只是统计信息）
            const orphanedOriginals = originalImages.filter(originalName => {
                const pair = pairedImages.get(originalName);
                return !pair?.thumbnail && referencedGroups.content.includes(originalName);
            });

            const unreferencedImages = allImageFiles.filter(filename => !isReferenced(filename));
            const obsoleteThemeThumbnails = thumbnailImages.filter(filename => (
                referencedGroups.theme.includes(this.getOriginalFilename(filename)) && !isReferenced(filename)
            ));
            
            console.log(`[ImageCleanup] 检查完成:`);
            console.log(`  - 总图片文件数: ${allImageFiles.length}`);
            console.log(`  - 原图数量: ${originalImages.length}`);
            console.log(`  - 缩略图数量: ${thumbnailImages.length}`);
            console.log(`  - 被引用原图: ${originalImages.length - unreferencedOriginals.length}`);
            console.log(`  - 未引用原图: ${unreferencedOriginals.length}`);
            console.log(`  - 孤立缩略图: ${orphanedThumbnails.length}`);
            console.log(`  - 孤立原图: ${orphanedOriginals.length}`);
            console.log(`  - 待清理文件总数: ${unreferencedImages.length}`);
            
            if (unreferencedImages.length > 0) {
                console.log(`  - 待清理文件列表:`, unreferencedImages);
            }
            
            return {
                totalImages: allImageFiles.length,
                referencedImages: inventory.available.totalFiles,
                contentReferencedImages: inventory.content.totalFiles,
                themeReferencedImages: inventory.theme.totalFiles,
                unreferencedImages,
                unreferencedContentImages,
                unreferencedThemeImages,
                orphanedThumbnails,
                orphanedOriginals,
                obsoleteThemeThumbnails,
                inventory,
                protectedDraftFiles
            };
        } catch (error) {
            console.error('[ImageCleanup] 检查未引用图片失败:', error);
            throw error;
        }
    }
    
    /**
     * 自动清理未引用的图片
     */
    async cleanupUnreferencedImages(
        logs: Log[], 
        options: {
            deleteLocal?: boolean;
            deleteRemote?: boolean;
            dryRun?: boolean;
        } = {},
        todos: TodoItem[] = [],
        dailyReviews: DailyReview[] = [],
        customStickerSets: CustomStickerSetRecord[] = [],
        customStickers: CustomStickerRecord[] = []
    ): Promise<CleanupResult> {
        const { deleteLocal = true, deleteRemote = true, dryRun = false } = options;
        
        // 如果需要删除远程图片，检查WebDAV配置
        if (deleteRemote) {
            const config = webdavService.getConfig();
            if (!config) {
                console.log('[ImageCleanup] WebDAV未配置，跳过远程删除');
                // 修改选项，只进行本地删除
                return this.cleanupUnreferencedImages(logs, { 
                    deleteLocal, 
                    deleteRemote: false, 
                    dryRun 
                }, todos, dailyReviews, customStickerSets, customStickers);
            }
        }
        
        const result: CleanupResult = {
            totalImages: 0,
            referencedImages: 0,
            unreferencedImages: [],
            deletedLocal: 0,
            deletedRemote: 0,
            errors: []
        };
        
        try {
            // 检查未引用的图片
            const checkResult = await this.checkUnreferencedImages(logs, todos, dailyReviews, customStickerSets, customStickers);
            result.totalImages = checkResult.totalImages;
            result.referencedImages = checkResult.referencedImages;
            result.unreferencedImages = checkResult.unreferencedImages;
            
            if (checkResult.unreferencedImages.length === 0) {
                console.log('[ImageCleanup] 没有发现未引用的图片');
                return result;
            }
            
            if (dryRun) {
                console.log(`[ImageCleanup] 试运行模式 - 发现 ${checkResult.unreferencedImages.length} 个未引用图片，但不会删除`);
                return result;
            }

            // Native directory listing is unavailable; Web/Electron can skip absent remote files.
            let remoteFiles: Set<string> | null = null;
            if (deleteRemote && !Capacitor.isNativePlatform()) {
                try {
                    const contents = await webdavService.getDirectoryContents('/images');
                    remoteFiles = new Set(contents
                        .filter(item => item?.type === 'file')
                        .map(item => item.basename || String(item.filename || '').split('/').pop() || ''));
                } catch (error: any) {
                    if (Number(error?.status ?? error?.response?.status) !== 404) throw error;
                    remoteFiles = new Set();
                }
            }
            const existsRemotely = (filename: string) => deleteRemote && (remoteFiles === null || remoteFiles.has(filename));
            
            console.log(`[ImageCleanup] 开始清理 ${checkResult.unreferencedImages.length} 个未引用图片...`);
            
            // Delete each candidate independently so one failure cannot inflate pair counts
            // or prevent the other destination from being attempted.
            for (const filename of checkResult.unreferencedImages) {
                if (deleteLocal) {
                    try {
                        await imageService.deleteSingleImage(filename);
                        result.deletedLocal++;
                    } catch (error: any) {
                        result.errors.push('本地删除失败: ' + filename + ' - ' + (error?.message || '未知错误'));
                    }
                }
                if (existsRemotely(filename)) {
                    try {
                        if (await webdavService.deleteImage(filename)) result.deletedRemote++;
                        else result.errors.push('远程删除失败: ' + filename);
                    } catch (error: any) {
                        result.errors.push('远程删除失败: ' + filename + ' - ' + (error?.message || '未知错误'));
                    }
                }
            }
            if (deleteLocal) {
                imageService.updateReferencedImageManifest(collectImageReferences(logs, todos, dailyReviews, customStickerSets, customStickers));
            }

            console.log(`[ImageCleanup] 清理完成:`);
            console.log(`  - 本地删除: ${result.deletedLocal} 个文件`);
            console.log(`  - 远程删除: ${result.deletedRemote} 个文件`);
            console.log(`  - 错误: ${result.errors.length} 个`);
            
            return result;
            
        } catch (error: any) {
            console.error('[ImageCleanup] 清理过程失败:', error);
            result.errors.push(`清理过程失败: ${error?.message}`);
            return result;
        }
    }
    
    /**
     * 生成清理报告
     */
    async generateCleanupReport(
        logs: Log[],
        todos: TodoItem[] = [],
        dailyReviews: DailyReview[] = [],
        customStickerSets: CustomStickerSetRecord[] = [],
        customStickers: CustomStickerRecord[] = []
    ): Promise<string> {
        try {
            const checkResult = await this.checkUnreferencedImages(logs, todos, dailyReviews, customStickerSets, customStickers);
            let report = '# 图片清理报告\n\n' + formatImageInventory(checkResult.inventory);
            report += '\n- **待清理文件数**: ' + checkResult.unreferencedImages.length;
            report += '\n- **计时草稿保护文件数**: ' + checkResult.protectedDraftFiles.length + '\n';
            const sections: Array<[string, string[]]> = [
                ['待清理文件', checkResult.unreferencedImages],
                ['多余的主题缩略图', checkResult.obsoleteThemeThumbnails],
                ['引用但本地缺失的文件', checkResult.inventory.missingFiles],
                ['缺少缩略图的原图', checkResult.orphanedOriginals],
                ['孤立的缩略图', checkResult.orphanedThumbnails],
                ['计时草稿保护文件', checkResult.protectedDraftFiles]
            ];
            sections.forEach(([title, files]) => {
                if (files.length) report += '\n## ' + title + ' (' + files.length + ' 个)\n' + files.join('\n') + '\n';
            });

            return report;
            
        } catch (error: any) {
            return `# 图片清理报告\n\n❌ 生成报告失败: ${error?.message}`;
        }
    }
}

export const imageCleanupService = new ImageCleanupService();

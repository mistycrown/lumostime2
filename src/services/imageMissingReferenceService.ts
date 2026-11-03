/**
 * @file imageMissingReferenceService.ts
 * @input Current records/settings, local files, active cloud storage and selected missing-image identities
 * @output Cloud recovery followed by previewed, revalidated unlinking without deleting files
 * @pos Service (Image Management)
 * @updated 2026-11-03: Checks cloud recovery before selective unlinking, including concurrent-edit protection and settings rollback.
 */
import type { CustomStickerRecord, CustomStickerSetRecord, DailyReview, Log, TodoItem } from '../types';
import { getActiveSessionImageFiles } from '../utils/sessionPersistence';
import { imageService } from './imageService';
import { syncService, type StorageService } from './syncService';
import { flattenImageManifestGroups } from './imageManifest';
import { collectImageReferences, getImageReferenceSources } from './imageReferenceService';
import {
  collectSettingsImageReferences, getImageSettingsSnapshot, getSettingsImageReferenceSources,
  pruneSettingsImageReferences, type ImageSettingsSnapshot
} from './settingsImageReferenceService';

export interface ImageReferenceData {
  logs: Log[];
  todos: TodoItem[];
  dailyReviews: DailyReview[];
  customStickerSets: CustomStickerSetRecord[];
  customStickers: CustomStickerRecord[];
}

export interface MissingImageReferencePreview {
  signature: string;
  candidates: Array<{ filename: string; missingFiles: string[]; sources: string[] }>;
  restoredFiles?: number;
}

const originalName = (filename: string) => filename.startsWith('thumb_') ? filename.slice(6) : filename;
const imageGroups = (data: ImageReferenceData, settings: ImageSettingsSnapshot) => collectImageReferences(
  data.logs, data.todos, data.dailyReviews, data.customStickerSets, data.customStickers,
  collectSettingsImageReferences(settings)
);

export const buildMissingImageReferencePreview = (
  data: ImageReferenceData, files: string[], settings: ImageSettingsSnapshot, protectedFiles: Iterable<string> = []
): MissingImageReferencePreview => {
  const localFiles = new Set(files);
  const protectedNames = new Set([...protectedFiles].map(originalName));
  const references = flattenImageManifestGroups(imageGroups(data, settings));
  const sources = getImageReferenceSources(data.logs, data.todos, data.dailyReviews, data.customStickerSets,
    data.customStickers, getSettingsImageReferenceSources(settings));
  const names = [...new Set(references.map(originalName))];
  const candidates = names.filter(filename => !localFiles.has(filename) && !localFiles.has(`thumb_${filename}`)
    && !protectedNames.has(filename)).map(filename => ({
    filename,
    missingFiles: references.filter(reference => originalName(reference) === filename),
    sources: [...new Set([...(sources.get(filename) || []), ...(sources.get(`thumb_${filename}`) || [])])]
  }));
  const signature = JSON.stringify({
    logs: data.logs.filter(log => log.images?.length).map(log => [log.id, log.images]),
    todos: data.todos.filter(todo => todo.coverImage).map(todo => [todo.id, todo.coverImage]),
    reviews: data.dailyReviews.filter(review => review.moodEmoji?.startsWith('image:')).map(review => [review.id, review.moodEmoji]),
    stickers: data.customStickers, sets: data.customStickerSets, settings
  });
  return { signature, candidates };
};

export const planMissingImageReferenceRemoval = (
  data: ImageReferenceData, settings: ImageSettingsSnapshot, selectedNames: string[]
) => {
  const removed = new Set(selectedNames.flatMap(filename => [filename, `thumb_${filename}`]));
  const customStickers = data.customStickers.filter(sticker => !removed.has(sticker.imageFilename));
  const removedStickerIds = new Set(data.customStickers.filter(sticker => removed.has(sticker.imageFilename)).map(sticker => sticker.id));
  const nextData: ImageReferenceData = {
    logs: data.logs.map(log => log.images?.some(filename => removed.has(filename))
      ? { ...log, images: log.images.filter(filename => !removed.has(filename)) } : log),
    todos: data.todos.map(todo => {
      if (!todo.coverImage || !removed.has(todo.coverImage)) return todo;
      const { coverImage, ...next } = todo;
      return next;
    }),
    dailyReviews: data.dailyReviews.map(review => {
      if (!review.moodEmoji?.startsWith('image:') || !removed.has(review.moodEmoji.slice(6))) return review;
      const { moodEmoji, ...next } = review;
      return next;
    }),
    customStickerSets: data.customStickerSets.map(set => ({ ...set, stickerIds: set.stickerIds.filter(id => !removedStickerIds.has(id)) })),
    customStickers
  };
  return { data: nextData, settings: pruneSettingsImageReferences(settings, removed) };
};

const writeSettings = (values: ImageSettingsSnapshot, keys: string[]) => {
  keys.forEach(key => {
    if (values[key] === null) localStorage.removeItem(key);
    else localStorage.setItem(key, values[key]);
  });
};

// Only previews produced after successful cloud checks may authorize unlinking.
const verifiedPreviews = new WeakMap<MissingImageReferencePreview, { service: StorageService; config: string }>();
const isMissingCloudObject = (error: any) => {
  const code = error?.code || error?.name;
  if (code === 'NoSuchBucket') return false;
  return code === 'NoSuchKey' || code === 'NotFound' || error?.status === 404
    || error?.statusCode === 404 || error?.$metadata?.httpStatusCode === 404;
};

export const imageMissingReferenceService = {
  async preview(data: ImageReferenceData, onProgress?: (completed: number, total: number) => void): Promise<MissingImageReferencePreview> {
    const settings = getImageSettingsSnapshot();
    const initial = buildMissingImageReferencePreview(data, await imageService.listImages(), settings, getActiveSessionImageFiles());
    if (!initial.candidates.length) return { ...initial, restoredFiles: 0 };
    const service = syncService.getActiveStorageService();
    if (!service?.checkConnection) throw new Error('请先连接云端，核对并恢复图片后再清除引用');
    const config = JSON.stringify(service.getConfig());
    const connection = await service.checkConnection();
    if (connection === false || (typeof connection === 'object' && !connection.success)) {
      throw new Error('云端连接检查失败，请检查网络和权限后重试');
    }
    let restoredFiles = 0;
    let checkedFiles = 0;
    const totalFiles = initial.candidates.length * 2;
    onProgress?.(0, totalFiles);
    try {
      for (const item of initial.candidates) {
        // Probe actual objects, including the counterpart, rather than trusting an old cloud manifest.
        for (const filename of [item.filename, `thumb_${item.filename}`]) {
          try {
            await syncService.restoreImage(filename, service);
            restoredFiles += 1;
          } catch (error) {
            if (!isMissingCloudObject(error)) throw new Error(`无法确认云端图片：${filename}，请检查网络、权限或文件状态后重试`);
          }
          onProgress?.(++checkedFiles, totalFiles);
        }
      }
    } finally {
      if (restoredFiles) imageService.notifyImagesChanged();
    }
    if (service !== syncService.getActiveStorageService() || config !== JSON.stringify(service.getConfig())) {
      throw new Error('云端配置已变化，请重新检查');
    }
    const preview = buildMissingImageReferencePreview(data, await imageService.listImages(), getImageSettingsSnapshot(), getActiveSessionImageFiles());
    // References added during the check have not been checked in the cloud.
    if (preview.signature !== initial.signature) throw new Error('引用状态已变化，请重新检查');
    preview.restoredFiles = restoredFiles;
    verifiedPreviews.set(preview, { service, config });
    return preview;
  },

  async remove(
    data: ImageReferenceData, preview: MissingImageReferencePreview, selected: string[],
    applyData: (data: ImageReferenceData) => Promise<void>, readCurrentData: () => ImageReferenceData = () => data
  ): Promise<{ removedImages: number; removedFiles: number }> {
    if (!selected.length) throw new Error('请先选择要清除的图片引用');
    const verified = verifiedPreviews.get(preview);
    if (!verified || verified.service !== syncService.getActiveStorageService()
      || verified.config !== JSON.stringify(verified.service.getConfig())) {
      throw new Error('云端检查已失效，请重新检查后再清除');
    }
    const files = await imageService.listImages();
    const settings = getImageSettingsSnapshot();
    const fresh = buildMissingImageReferencePreview(data, files, settings, getActiveSessionImageFiles());
    const selectedNames = [...new Set(selected)];
    if (fresh.signature !== preview.signature || selectedNames.some(filename => !fresh.candidates.some(item => item.filename === filename))) {
      throw new Error('图片或引用状态已变化，请重新检查后再清除');
    }
    const cloudRecheck = await this.preview(data);
    if (cloudRecheck.signature !== preview.signature || selectedNames.some(filename => !cloudRecheck.candidates.some(item => item.filename === filename))) {
      throw new Error('图片或引用状态已变化，已恢复可用图片，请重新检查后再清除');
    }
    const finalFiles = await imageService.listImages();
    data = readCurrentData();
    const finalSettings = getImageSettingsSnapshot();
    const finalPreview = buildMissingImageReferencePreview(data, finalFiles, finalSettings, getActiveSessionImageFiles());
    if (verified.service !== syncService.getActiveStorageService() || verified.config !== JSON.stringify(verified.service.getConfig())) {
      throw new Error('云端配置已变化，请重新检查后再清除');
    }
    if (finalPreview.signature !== preview.signature || selectedNames.some(filename => !finalPreview.candidates.some(item => item.filename === filename))) {
      throw new Error('图片或引用状态已变化，请重新检查后再清除');
    }
    verifiedPreviews.delete(preview);
    const plan = planMissingImageReferenceRemoval(data, finalSettings, selectedNames);
    const changedKeys = Object.keys(finalSettings).filter(key => finalSettings[key] !== plan.settings[key]);
    try {
      writeSettings(plan.settings, changedKeys);
      await applyData(plan.data);
    } catch (error) {
      writeSettings(finalSettings, changedKeys);
      await applyData(data);
      throw error;
    }
    imageService.updateReferencedImageManifest(imageGroups(plan.data, plan.settings));
    return {
      removedImages: selectedNames.length,
      removedFiles: fresh.candidates.filter(item => selectedNames.includes(item.filename)).reduce((sum, item) => sum + item.missingFiles.length, 0)
    };
  }
};

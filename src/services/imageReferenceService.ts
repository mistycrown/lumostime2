/**
 * @file imageReferenceService.ts
 * @input Logs, todos, reviews, sticker metadata and settings storage
 * @output Shared content/theme image references for indexing, cleanup and backup
 * @pos Service (Image Management)
 * @updated 2026-11-03: Centralizes reference collection and avoids double thumbnail prefixes.
 */
import type { CustomStickerRecord, CustomStickerSetRecord, DailyReview, Log, TodoItem } from '../types';
import { collectCustomStickerReferencedImages, getStoredCustomStickerState } from './customStickerAssetService';
import { REVIEW_KEYS, USER_DATA_KEYS } from '../constants/storageKeys';
import { getSettingsReferencedImages } from './settingsImageReferenceService';
import { normalizeImageManifestGroups, type ImageManifestGroups } from './imageManifest';

export const collectImageReferences = (
  logs: Log[] = [],
  todos: TodoItem[] = [],
  dailyReviews: DailyReview[] = [],
  customStickerSets: CustomStickerSetRecord[] = [],
  customStickers: CustomStickerRecord[] = [],
  settingsReferences: Iterable<string> = getSettingsReferencedImages()
): ImageManifestGroups => {
  const content = new Set<string>();
  const addContent = (filename: unknown) => {
    if (typeof filename !== 'string' || !filename.trim()) return;
    content.add(filename);
    if (!filename.startsWith('thumb_')) content.add(`thumb_${filename}`);
  };
  logs.forEach(log => {
    if (Array.isArray(log?.images)) log.images.forEach(addContent);
  });
  todos.forEach(todo => addContent(todo?.coverImage));
  return normalizeImageManifestGroups({
    content: [...content],
    theme: [...settingsReferences, ...collectCustomStickerReferencedImages(dailyReviews, customStickerSets, customStickers)]
  });
};

export const getPersistedImageReferences = (): ImageManifestGroups => {
  const readArray = <T>(key: string): T[] => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const value = JSON.parse(raw);
    if (!Array.isArray(value)) throw new Error(`无法读取图片引用数据：${key}`);
    return value;
  };
  const { customStickerSets, customStickers } = getStoredCustomStickerState();
  return collectImageReferences(
    readArray<Log>(USER_DATA_KEYS.LOGS), readArray<TodoItem>(USER_DATA_KEYS.TODOS),
    readArray<DailyReview>(REVIEW_KEYS.DAILY_REVIEWS), customStickerSets, customStickers
  );
};

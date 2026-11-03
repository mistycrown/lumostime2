/**
 * @file imageReferenceService.ts
 * @input Logs, todos, reviews, sticker metadata and settings storage
 * @output Shared content/theme image references for indexing, cleanup and backup
 * @pos Service (Image Management)
 * @updated 2026-11-03: Accepts explicit settings-source snapshots for revalidated reference cleanup.
 * @updated 2026-11-03: Filters bundled assets and traces missing references to records, settings and saved themes.
 * @updated 2026-11-03: Centralizes reference collection and avoids double thumbnail prefixes.
 */
import type { CustomStickerRecord, CustomStickerSetRecord, DailyReview, Log, TodoItem } from '../types';
import { collectCustomStickerReferencedImages, getStoredCustomStickerState } from './customStickerAssetService';
import { REVIEW_KEYS, USER_DATA_KEYS } from '../constants/storageKeys';
import { getSettingsReferencedImages, getSettingsImageReferenceSources } from './settingsImageReferenceService';
import { isManagedImageFilename, normalizeImageManifestGroups, type ImageManifestGroups } from './imageManifest';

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
    if (!isManagedImageFilename(filename)) return;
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

export const getImageReferenceSources = (
  logs: Log[] = [], todos: TodoItem[] = [], dailyReviews: DailyReview[] = [],
  customStickerSets: CustomStickerSetRecord[] = [], customStickers: CustomStickerRecord[] = [],
  settingsSources?: Map<string, Set<string>>
): Map<string, Set<string>> => {
  const sources = settingsSources || getSettingsImageReferenceSources();
  const add = (filename: string, label: string) => {
    if (!isManagedImageFilename(filename)) return;
    const labels = sources.get(filename) || new Set<string>();
    labels.add(label);
    sources.set(filename, labels);
  };
  logs.forEach((log, index) => {
    if (!Array.isArray(log?.images)) return;
    const label = `日志「${log.title || log.id || index + 1}」`;
    log.images.forEach(filename => {
      add(filename, label);
      if (isManagedImageFilename(filename) && !filename.startsWith('thumb_')) add(`thumb_${filename}`, label + '的缩略图');
    });
  });
  todos.forEach((todo, index) => {
    if (!isManagedImageFilename(todo?.coverImage)) return;
    const label = `待办封面「${todo.title || todo.id || index + 1}」`;
    add(todo.coverImage, label);
    if (!todo.coverImage.startsWith('thumb_')) add(`thumb_${todo.coverImage}`, label + '的缩略图');
  });
  dailyReviews.forEach((review, index) => {
    if (typeof review?.moodEmoji === 'string' && review.moodEmoji.startsWith('image:')) {
      add(review.moodEmoji.slice(6), `每日回顾「${review.date || review.id || index + 1}」的心情贴纸`);
    }
  });
  collectCustomStickerReferencedImages([], customStickerSets, customStickers).forEach(filename => add(filename, '当前自定义贴纸库'));
  return sources;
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

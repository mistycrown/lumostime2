/**
 * @file imageManifest.ts
 * @input Legacy flat image lists and grouped image manifest payloads
 * @output Normalized content/theme image groups and cloud manifest payloads
 * @pos Service (Image Management)
 * @updated 2026-11-03: Excludes bundled asset paths and runtime URLs from managed image manifests.
 * @updated 2026-11-03: Preserves shared group references and centralizes image/file inventory counts.
 * @description Defines the versioned image manifest format shared by local indexing, cloud sync, and cleanup.
 * @updated 2026-10-11: Normalizes grouped theme assets to originals only while preserving content thumbnails.
 * @updated 2026-09-25: Added version 2 content/theme image groups with legacy flat-list compatibility.
 */

export type ImageReferenceGroup = 'content' | 'theme';

export interface ImageManifestGroups {
  content: string[];
  theme: string[];
}

export interface CloudImageManifest {
  version: '2.0.0';
  timestamp: number;
  images: string[];
  groups: ImageManifestGroups;
}

export type ImageManifestUpload = string[] | ImageManifestGroups;

/** Managed images live directly in images/ or IndexedDB; bundled paths/URLs do not. */
export const isManagedImageFilename = (value: unknown): value is string => (
  typeof value === 'string' && !!value.trim() && !/[\\/:?#]/.test(value)
  && value !== '.' && value !== '..'
);

const normalizeList = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return [...new Set(value.filter(isManagedImageFilename))];
};

export const createEmptyImageManifestGroups = (): ImageManifestGroups => ({
  content: [],
  theme: []
});

export const normalizeImageManifestGroups = (value: unknown): ImageManifestGroups => {
  if (!value || typeof value !== 'object') {
    return createEmptyImageManifestGroups();
  }

  const candidate = value as Partial<ImageManifestGroups>;
  const theme = normalizeList(candidate.theme).filter((filename) => !filename.startsWith('thumb_'));

  return {
    content: normalizeList(candidate.content),
    theme
  };
};

export const flattenImageManifestGroups = (groups: ImageManifestGroups): string[] => (
  [...new Set([...groups.content, ...groups.theme])]
);

export const normalizeCloudImageManifest = (value: unknown): {
  groups: ImageManifestGroups;
  images: string[];
  hasGroups: boolean;
  timestamp: number;
} => {
  if (!value || typeof value !== 'object') {
    return {
      groups: createEmptyImageManifestGroups(),
      images: [],
      hasGroups: false,
      timestamp: 0
    };
  }

  const candidate = value as {
    groups?: unknown;
    images?: unknown;
    timestamp?: unknown;
  };
  const groupCandidate = candidate.groups as Partial<ImageManifestGroups> | undefined;
  const hasGroups = !!groupCandidate && Array.isArray(groupCandidate.content) && Array.isArray(groupCandidate.theme);
  const groups = normalizeImageManifestGroups(candidate.groups);
  const groupedImages = flattenImageManifestGroups(groups);
  const legacyImages = normalizeList(candidate.images);

  return {
    groups,
    images: hasGroups ? groupedImages : legacyImages,
    hasGroups,
    timestamp: typeof candidate.timestamp === 'number' ? candidate.timestamp : 0
  };
};

export interface ImageFileStats {
  totalImages: number;
  totalFiles: number;
  originalFiles: number;
  thumbnailFiles: number;
  orphanedThumbnails: number;
}

export const getImageFileStats = (filenames: Iterable<string>): ImageFileStats => {
  const files = new Set(filenames);
  const originals = [...files].filter(filename => !filename.startsWith('thumb_'));
  const thumbnails = [...files].filter(filename => filename.startsWith('thumb_'));
  return {
    totalImages: new Set([...files].map(filename => filename.startsWith('thumb_') ? filename.slice(6) : filename)).size,
    totalFiles: files.size,
    originalFiles: originals.length,
    thumbnailFiles: thumbnails.length,
    orphanedThumbnails: thumbnails.filter(filename => !files.has(filename.slice(6))).length
  };
};

export const buildImageInventory = (filenames: string[], manifest: ImageManifestGroups) => {
  const files = [...new Set(filenames)];
  const fileSet = new Set(files);
  const groups = normalizeImageManifestGroups(manifest);
  const references = flattenImageManifestGroups(groups);
  const referenceSet = new Set(references);
  const availableGroups = {
    content: groups.content.filter(filename => fileSet.has(filename)),
    theme: groups.theme.filter(filename => fileSet.has(filename))
  };
  const available = flattenImageManifestGroups(availableGroups);
  const contentSet = new Set(availableGroups.content);
  return {
    local: getImageFileStats(files),
    referenced: getImageFileStats(references),
    available: getImageFileStats(available),
    content: getImageFileStats(availableGroups.content),
    theme: getImageFileStats(availableGroups.theme),
    sharedImages: availableGroups.theme.filter(filename => contentSet.has(filename)).length,
    availableGroups,
    missingFiles: references.filter(filename => !fileSet.has(filename)),
    unreferencedFiles: files.filter(filename => !referenceSet.has(filename))
  };
};

export type ImageInventory = ReturnType<typeof buildImageInventory>;

export const formatImageInventory = (inventory: ImageInventory): string => [
  `本地共 ${inventory.local.totalImages} 张图片，${inventory.local.totalFiles} 个文件（原图 ${inventory.local.originalFiles} 个，缩略图 ${inventory.local.thumbnailFiles} 个）`,
  `已引用且本地存在：${inventory.available.totalImages} 张，${inventory.available.totalFiles} 个文件（原图 ${inventory.available.originalFiles} 个，缩略图 ${inventory.available.thumbnailFiles} 个）`,
  `日志/待办：${inventory.content.totalImages} 张（原图 ${inventory.content.originalFiles} 个，缩略图 ${inventory.content.thumbnailFiles} 个）`,
  `主题资源：${inventory.theme.totalImages} 张原图，无需缩略图`,
  `两组共用：${inventory.sharedImages} 张（合计按图片去重）`,
  `引用但本地缺失：${inventory.missingFiles.length} 个文件`,
  `未被持久化数据引用：${inventory.unreferencedFiles.length} 个文件`,
  `仅有缩略图、缺少原图：${inventory.local.orphanedThumbnails} 张`,
  '图片张数按原图文件名去重；同一张图片的原图和缩略图计为 1 张、2 个文件。'
].join('\n');

export const buildCloudImageManifest = (
  manifest: ImageManifestUpload,
  timestamp = Date.now()
): CloudImageManifest => {
  const groups = Array.isArray(manifest)
    ? { content: normalizeList(manifest), theme: [] }
    : normalizeImageManifestGroups(manifest);

  return {
    version: '2.0.0',
    timestamp,
    images: flattenImageManifestGroups(groups),
    groups
  };
};

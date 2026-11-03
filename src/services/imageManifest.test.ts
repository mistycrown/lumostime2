/**
 * @file imageManifest.test.ts
 * @updated 2026-11-03: Checks shared ownership, actual file counts and stale compatibility fields.
 * @input Legacy flat manifests and grouped content/theme manifests
 * @output Regression coverage for manifest normalization and cloud serialization
 * @pos Test
 * @description Verifies grouped image manifest behavior and compatibility with the old flat image-list format.
 * @updated 2026-09-25: Added coverage for group normalization, deduplication, and legacy fallback.
 * @updated 2026-10-11: Covers legacy theme thumbnail removal and shared content image references.
 */

import { describe, expect, it } from 'vitest';
import {
  buildCloudImageManifest,
  buildImageInventory,
  getImageFileStats,
  flattenImageManifestGroups,
  normalizeCloudImageManifest,
  normalizeImageManifestGroups
} from './imageManifest';

describe('image manifest groups', () => {
  it('drops old theme thumbnails while retaining thumbnails used by content', () => {
    expect(normalizeImageManifestGroups({
      content: ['photo.webp', 'thumb_photo.webp', 'shared.webp', 'thumb_shared.webp'],
      theme: ['icon.webp', 'thumb_icon.webp', 'shared.webp', 'thumb_shared.webp']
    })).toEqual({
      content: ['photo.webp', 'thumb_photo.webp', 'shared.webp', 'thumb_shared.webp'],
      theme: ['icon.webp', 'shared.webp']
    });
  });

  it('deduplicates files while preserving both uses of a shared original', () => {
    const groups = normalizeImageManifestGroups({
      content: ['log.jpg', 'shared.jpg', 'log.jpg'],
      theme: ['theme.png', 'shared.jpg']
    });

    expect(groups).toEqual({
      content: ['log.jpg', 'shared.jpg'],
      theme: ['theme.png', 'shared.jpg']
    });
    expect(flattenImageManifestGroups(groups)).toEqual(['log.jpg', 'shared.jpg', 'theme.png']);
  });

  it('reads legacy flat cloud manifests without losing files', () => {
    const normalized = normalizeCloudImageManifest({
      images: ['a.jpg', 'thumb_a.jpg'],
      timestamp: 42,
      version: '1.0.0'
    });

    expect(normalized.hasGroups).toBe(false);
    expect(normalized.images).toEqual(['a.jpg', 'thumb_a.jpg']);
  });

  it('uses grouped references instead of resurrecting obsolete theme thumbnails from images', () => {
    expect(normalizeCloudImageManifest({
      groups: { content: [], theme: ['theme.png', 'thumb_theme.png'] },
      images: ['theme.png', 'thumb_theme.png']
    }).images).toEqual(['theme.png']);
  });

  it('falls back to the flat field if the grouped payload is malformed', () => {
    expect(normalizeCloudImageManifest({ groups: {}, images: ['recover.jpg'] }).images).toEqual(['recover.jpg']);
  });

  it('counts duplicates, shared originals, missing files and thumbnail-only images consistently', () => {
    const files = ['photo.jpg', 'thumb_photo.jpg', 'theme.png', 'thumb_lost.jpg', 'photo.jpg'];
    const inventory = buildImageInventory(files, {
      content: ['photo.jpg', 'thumb_photo.jpg', 'thumb_lost.jpg', 'missing.jpg', 'thumb_missing.jpg'],
      theme: ['photo.jpg', 'theme.png']
    });
    expect(inventory.local).toEqual({ totalImages: 3, totalFiles: 4, originalFiles: 2, thumbnailFiles: 2, orphanedThumbnails: 1 });
    expect(inventory.sharedImages).toBe(1);
    expect(inventory.content.totalImages).toBe(2);
    expect(inventory.theme.totalImages).toBe(2);
    expect(inventory.missingFiles).toEqual(['missing.jpg', 'thumb_missing.jpg']);
    expect(getImageFileStats([]).totalFiles).toBe(0);
  });

  it('serializes grouped manifests with a flattened compatibility field', () => {
    const manifest = buildCloudImageManifest({
      content: ['log.jpg'],
      theme: ['theme.png']
    }, 42);

    expect(manifest).toEqual({
      version: '2.0.0',
      timestamp: 42,
      images: ['log.jpg', 'theme.png'],
      groups: {
        content: ['log.jpg'],
        theme: ['theme.png']
      }
    });
  });
});

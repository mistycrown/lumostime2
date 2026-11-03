/**
 * @file imageReferenceService.test.ts
 * @updated 2026-11-03: Keeps catalog-free custom mood images without treating built-in mood stickers as user files.
 * @input Shared photos, legacy thumbnail references, settings and catalog-free review images
 * @output Regression coverage for the shared reference collector
 * @updated 2026-11-03: Checks content thumbnail requirements and original-only theme references.
 */
import { describe, expect, it } from 'vitest';
import { collectImageReferences } from './imageReferenceService';

describe('shared image references', () => {
  it('retains a shared original in both groups and generates only one thumbnail reference', () => {
    expect(collectImageReferences(
      [{ images: ['shared.webp', 'shared.webp', 'thumb_legacy.jpg', '', null] }] as any,
      [{ coverImage: 'cover.png' }] as any,
      [{ moodEmoji: 'image:review.png' }] as any,
      [], [], ['shared.webp', 'theme.png', 'thumb_theme.png']
    )).toEqual({
      content: ['shared.webp', 'thumb_shared.webp', 'thumb_legacy.jpg', 'cover.png', 'thumb_cover.png'],
      theme: ['shared.webp', 'theme.png', 'review.png']
    });
  });

  it('does not turn built-in mood stickers into local missing files', () => {
    expect(collectImageReferences([], [], [
      { moodEmoji: 'image:/sticker/water1/04' },
      { moodEmoji: 'image:/sticker/things2/11' },
      { moodEmoji: 'image:uploaded-sticker.webp' }
    ] as any, [], [], [])).toEqual({ content: [], theme: ['uploaded-sticker.webp'] });
  });
});

/**
 * @file imageReferenceService.test.ts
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
});

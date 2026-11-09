/**
 * @file activitySetupIcons.test.ts
 * @updated 2026-11-09: Requires a uiicon-only catalog without emoji suggestions or conversions.
 * @input Verified unlock states and canonical theme slot metadata
 * @output Semantic number/word catalog and dual-icon validation coverage
 * @pos Test (Settings Assistant Skills)
 * @updated 2026-11-09: Checks unlocked themes without exposing redemption credentials.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
const { verified } = vi.hoisted(() => ({ verified: vi.fn() }));
vi.mock('./redemptionService', () => ({ RedemptionService: class { isVerified = verified; } }));
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { getActivitySetupIconCatalog, validateActivitySetupIcons } from './activitySetupIcons';
import { uiIconService } from './uiIconService';
afterEach(() => vi.restoreAllMocks());

describe('activity-system icon catalog', () => {
  it('returns canonical words and actual image numbers for an unlocked theme', async () => {
    verified.mockResolvedValue({ isVerified: true, code: 'PRIVATE_CODE', deviceId: 'PRIVATE_DEVICE' });
    vi.spyOn(uiIconService, 'getCurrentTheme').mockReturnValue('purple');
    const catalog = await getActivitySetupIconCatalog();
    expect(catalog).toMatchObject({ theme: 'purple', unlocked: true });
    expect(catalog.entries).toHaveLength(96);
    expect(new Set(catalog.entries.map((entry) => entry.number)).size).toBe(96);
    expect(catalog.entries.find((entry) => entry.uiIcon === 'ui:book')).toMatchObject({ word: '书籍', number: '36' });
    expect(JSON.stringify(catalog)).not.toContain('PRIVATE');
    expect(catalog.entries.every((entry) => !('emojiSuggestion' in entry))).toBe(true);
  });

  it('keeps semantic uiicon choices but omits image numbers and emoji advice when themes are locked', async () => {
    verified.mockResolvedValue({ isVerified: false });
    vi.spyOn(uiIconService, 'getCurrentTheme').mockReturnValue('purple');
    const convert = vi.spyOn(uiIconService, 'convertUIIconToEmoji');
    const catalog = await getActivitySetupIconCatalog();
    expect(catalog.theme).toBe('default');
    expect(catalog.entries.every((entry) => !('number' in entry))).toBe(true);
    expect(catalog.entries.every((entry) => !('emojiSuggestion' in entry))).toBe(true);
    expect(convert).not.toHaveBeenCalled();
  });

  it('validates semantic ids rather than accepting guessed image paths', () => {
    expect(() => validateActivitySetupIcons('📖', 'ui:book')).not.toThrow();
    expect(() => validateActivitySetupIcons('📖', '/uiicon/purple/01.png')).toThrow();
    expect(() => validateActivitySetupIcons('书本', 'ui:book')).toThrow();
  });
});

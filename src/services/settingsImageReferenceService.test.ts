/**
 * @file settingsImageReferenceService.test.ts
 * @updated 2026-11-03: Separates built-in avatars and labels saved-theme historical resource sources.
 * @updated 2026-11-03: Covers snapshot-only resources, malformed catalogs and metadata display names.
 * @updated 2026-10-11: Verifies original-only settings references across theme image categories.
 * @input Persisted settings image filenames
 * @output Regression coverage for settings image references used by sync and cleanup
 * @pos Test (Image Management)
 * @updated 2026-10-04: Covers selected and unused modern navigation backgrounds and thumbnails.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { TIMEPAL_KEYS, THEME_KEYS } from '../constants/storageKeys';
import { collectSettingsImageReferences, getSettingsReferencedImages, getSettingsImageReferenceSources, collectAIChatImageReferences } from './settingsImageReferenceService';

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const AI_CHAT_PERSONAS_KEY = 'lumostime_ai_chat_personas_v1';
const AI_CHAT_USER_PROFILE_KEY = 'lumostime_ai_chat_user_profile_v1';
const CUSTOM_BACKGROUND_KEY = 'lumos_custom_backgrounds';
const CUSTOM_NAVIGATION_KEY = 'navigation_decoration_custom_list';
const CUSTOM_NAVIGATION_ICON_KEY = 'navigation_icon_custom_list_v1';
const CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY = 'mood_calendar_fill_background_custom_list';

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

describe('getSettingsReferencedImages', () => {
  it('retains uploaded avatars while excluding every built-in and runtime avatar source', () => {
    expect(collectAIChatImageReferences([
      { avatarImage: '/aipic/default.webp' }, { avatarImage: 'https://example.test/avatar.png' },
      { avatarImage: 'blob:avatar' }, { avatarImage: 'data:image/png;base64,AA' }, { avatarImage: 'uploaded-avatar.png' }
    ], { avatarImage: '/aipic/cat.webp' })).toEqual(['uploaded-avatar.png']);
  });

  it('identifies a removed TimePal retained only by a named saved scheme', () => {
    localStorage.setItem(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([{ name: '旧方案', snapshot: { storage: {
      [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([{ name: '旧小友', stageFilenames: ['old-stage.jpg'] }])
    } } }]));
    expect([...getSettingsReferencedImages()]).toEqual(['old-stage.jpg']);
    expect([...getSettingsImageReferenceSources().get('old-stage.jpg')!]).toEqual(['保存方案「旧方案」 / 时光小友「旧小友」第 1 阶段']);
  });
  it('scans all resource categories inside saved presets with no current catalog', () => {
    const snapshot = {
      'lumostime_card_background_groups_v1': JSON.stringify([{ imageFilenames: ['saved-card.png'] }]),
      [THEME_KEYS.FLOATING_BUTTON_BACKGROUND]: 'saved-button.png',
      [THEME_KEYS.FLOATING_BUTTON_BACKGROUND_SCHEMES]: JSON.stringify([{ imageFilename: 'saved-scheme.png' }]),
      [THEME_KEYS.IMPORTED_THEME_PACKAGES]: JSON.stringify([{ imageAssets: { sticker: 'saved-package.png' } }]),
      'lumostime_achievement_bottle_custom_icon_packs_v1': JSON.stringify({ pack: { name: 'Display name', filenames: ['saved-bottle.png'] } })
    };
    localStorage.setItem(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([{ snapshot: { storage: snapshot } }]));
    expect([...getSettingsReferencedImages()].sort()).toEqual([
      'saved-bottle.png', 'saved-button.png', 'saved-card.png', 'saved-package.png', 'saved-scheme.png'
    ]);
    expect([...collectSettingsImageReferences(snapshot)].sort()).toEqual([...getSettingsReferencedImages()].sort());
  });

  it('tolerates valid JSON with wrong catalog shapes', () => {
    const snapshot = {
      lumos_custom_backgrounds: '{}',
      navigation_decoration_custom_list: 'null',
      [THEME_KEYS.CUSTOM_PRESETS]: 'true',
      [THEME_KEYS.FLOATING_BUTTON_BACKGROUND]: 'button.webp'
    };
    expect([...collectSettingsImageReferences(snapshot)]).toEqual(['button.webp']);
  });
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
  });

  it('keeps TimePal images and AI chat avatars in the protected reference set', () => {
    localStorage.setItem(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([
      {
        stageFilenames: ['timepal-stage-1.png', 'timepal-stage-2.png']
      }
    ]));
    localStorage.setItem(AI_CHAT_PERSONAS_KEY, JSON.stringify([
      { avatarImage: 'assistant-avatar.png' },
      { avatarImage: 'assistant-avatar-2.png' },
      { avatarImage: '   ' }
    ]));
    localStorage.setItem(AI_CHAT_USER_PROFILE_KEY, JSON.stringify({
      avatarImage: 'user-avatar.png'
    }));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'assistant-avatar-2.png',
      'assistant-avatar.png',
      'timepal-stage-1.png',
      'timepal-stage-2.png',
      'user-avatar.png'
    ]);
  });

  it('keeps custom background and navigation theme images from being cleaned up', () => {
    localStorage.setItem(CUSTOM_BACKGROUND_KEY, JSON.stringify([
      { imageFilename: 'custom-background.png' }
    ]));
    localStorage.setItem(CUSTOM_NAVIGATION_KEY, JSON.stringify([
      { imageFilename: 'custom-navigation.png' }
    ]));
    localStorage.setItem(CUSTOM_NAVIGATION_ICON_KEY, JSON.stringify([
      { imageFilename: 'custom-navigation-icon.webp' }
    ]));
    localStorage.setItem(CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY, JSON.stringify([
      { imageFilename: 'custom-mood-calendar-fill.png' }
    ]));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'custom-background.png',
      'custom-mood-calendar-fill.png',
      'custom-navigation-icon.webp',
      'custom-navigation.png',
    ]);
  });

  it('keeps imported theme package originals protected', () => {
    localStorage.setItem('lumostime_theme_packages_v1', JSON.stringify([
      {
        imageAssets: {
          'assets/background/main.webp': 'theme-background.webp',
          'assets/stickers/moon/001.webp': 'theme-sticker.webp'
        }
      }
    ]));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'theme-background.webp',
      'theme-sticker.webp',
    ]);
  });

  it('keeps every modern navigation background even when the mode is disabled', () => {
    localStorage.setItem('navigation_new_mode_enabled', 'false');
    localStorage.setItem('navigation_new_background_custom_list', JSON.stringify([
      { imageFilename: 'modern-navigation.png', url: 'blob:old-device' },
      { imageFilename: 'unused-navigation.webp' },
      { imageFilename: '' },
      { url: '/preset.webp' }
    ]));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'modern-navigation.png',
      'unused-navigation.webp'
    ]);
  });

  it('keeps named custom achievement icon-pack originals protected', () => {
    localStorage.setItem('lumostime_achievement_bottle_custom_icon_packs_v1', JSON.stringify({
      'custom-comet': {
        name: 'Comet Pack',
        filenames: ['frame-1.png', 'frame-2.webp']
      }
    }));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'frame-1.png',
      'frame-2.webp',
    ]);
  });

  it('keeps custom card-background group originals', () => {
    localStorage.setItem('lumostime_card_background_groups_v1', JSON.stringify([
      { imageFilenames: ['card-background-1.webp', 'card-background-2.png'] }
    ]));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'card-background-1.webp',
      'card-background-2.png',
    ]);
  });

  it('continues to read legacy achievement icon-pack filename arrays', () => {
    localStorage.setItem('lumostime_achievement_bottle_custom_icon_packs_v1', JSON.stringify({
      legacy: ['legacy-frame.png']
    }));

    expect(Array.from(getSettingsReferencedImages()).sort()).toEqual([
      'legacy-frame.png',
    ]);
  });
});

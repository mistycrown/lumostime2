/**
 * @file settingsImageReferenceService.ts
 * @input Current settings or serialized appearance/theme snapshots
 * @output Referenced original filenames from all user-owned settings resources
 * @pos Service (Image Management)
 * @updated 2026-11-03: Shares snapshot scanning across cleanup, rebuild, appearance backup and theme removal.
 */
import { THEME_KEYS, TIMEPAL_KEYS } from '../constants/storageKeys';

const AI_CHAT_PERSONAS_KEY = 'lumostime_ai_chat_personas_v1';
const AI_CHAT_USER_PROFILE_KEY = 'lumostime_ai_chat_user_profile_v1';
const CUSTOM_BACKGROUND_KEY = 'lumos_custom_backgrounds';
const CUSTOM_NAVIGATION_KEY = 'navigation_decoration_custom_list';
const CUSTOM_NAVIGATION_BACKGROUND_KEY = 'navigation_new_background_custom_list';
const CUSTOM_NAVIGATION_ICON_KEY = 'navigation_icon_custom_list_v1';
const CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY = 'mood_calendar_fill_background_custom_list';
const CUSTOM_STICKERS_KEY = 'lumostime_custom_stickers_v2';
const CUSTOM_UI_ICON_ASSETS_KEY = 'lumostime_ui_icon_custom_assets_v1';
const CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY = 'lumostime_achievement_bottle_custom_icon_packs_v1';
const CARD_BACKGROUND_GROUPS_KEY = 'lumostime_card_background_groups_v1';
const FLOATING_BUTTON_BACKGROUND_KEY = 'lumostime_floating_button_background_v1';
const FLOATING_BUTTON_BACKGROUND_SCHEMES_KEY = 'lumostime_floating_button_background_schemes_v1';


const IMAGE_LIST_KEYS = [
  CUSTOM_BACKGROUND_KEY, CUSTOM_NAVIGATION_KEY, CUSTOM_NAVIGATION_BACKGROUND_KEY,
  CUSTOM_NAVIGATION_ICON_KEY, CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY,
  FLOATING_BUTTON_BACKGROUND_SCHEMES_KEY
];
const SETTINGS_IMAGE_KEYS = [
  ...IMAGE_LIST_KEYS, AI_CHAT_PERSONAS_KEY, AI_CHAT_USER_PROFILE_KEY,
  TIMEPAL_KEYS.CUSTOM_ITEMS, CUSTOM_STICKERS_KEY, CUSTOM_UI_ICON_ASSETS_KEY,
  CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY, CARD_BACKGROUND_GROUPS_KEY,
  FLOATING_BUTTON_BACKGROUND_KEY, THEME_KEYS.IMPORTED_THEME_PACKAGES, THEME_KEYS.CUSTOM_PRESETS
];

export type ImageSettingsSnapshot = Record<string, string | null>;

export const collectAIChatImageReferences = (personas: unknown, userProfile: unknown): string[] => {
  const profile = userProfile as { avatarImage?: unknown } | null;
  const candidates = [
    ...(Array.isArray(personas) ? personas.map(persona => persona?.avatarImage) : []),
    profile?.avatarImage
  ];
  return [...new Set(candidates.filter((filename): filename is string => (
    typeof filename === 'string' && !!filename.trim() && !filename.startsWith('thumb_')
  )))];
};

export const collectSettingsImageReferences = (
  snapshot: ImageSettingsSnapshot,
  savedSnapshot = false
): Set<string> => {
  const references = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value.trim() && !value.startsWith('thumb_')) references.add(value);
  };
  const parse = (key: string): any => {
    try { return JSON.parse(snapshot[key] || 'null'); } catch { return null; }
  };
  const list = (key: string): any[] => {
    const value = parse(key);
    return Array.isArray(value) ? value : [];
  };
  const addValues = (value: unknown) => {
    if (typeof value === 'string') add(value);
    else if (Array.isArray(value)) value.forEach(addValues);
    else if (value && typeof value === 'object') Object.values(value).forEach(addValues);
  };

  add(snapshot[FLOATING_BUTTON_BACKGROUND_KEY]);
  IMAGE_LIST_KEYS.forEach(key => list(key).forEach(item => add(item?.imageFilename)));
  list(TIMEPAL_KEYS.CUSTOM_ITEMS).forEach(item => {
    if (Array.isArray(item?.stageFilenames)) item.stageFilenames.forEach(add);
  });
  list(CARD_BACKGROUND_GROUPS_KEY).forEach(group => {
    if (Array.isArray(group?.imageFilenames)) group.imageFilenames.forEach(add);
  });
  collectAIChatImageReferences(parse(AI_CHAT_PERSONAS_KEY), parse(AI_CHAT_USER_PROFILE_KEY)).forEach(add);
  list(CUSTOM_STICKERS_KEY).forEach(sticker => {
    if (savedSnapshot || sticker?.status === 'active') add(sticker?.imageFilename);
  });
  list(THEME_KEYS.IMPORTED_THEME_PACKAGES).forEach(themePackage => addValues(themePackage?.imageAssets));
  addValues(parse(CUSTOM_UI_ICON_ASSETS_KEY));
  const packs = parse(CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY);
  if (packs && typeof packs === 'object' && !Array.isArray(packs)) {
    Object.values(packs).forEach((pack: any) => {
      const filenames = Array.isArray(pack) ? pack : pack?.filenames;
      if (Array.isArray(filenames)) filenames.forEach(add);
    });
  }
  list(THEME_KEYS.CUSTOM_PRESETS).forEach(preset => {
    const nested = preset?.snapshot?.storage;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      collectSettingsImageReferences(nested, true).forEach(add);
    }
  });
  return references;
};

export const getSettingsReferencedImages = (): Set<string> => collectSettingsImageReferences(
  Object.fromEntries(SETTINGS_IMAGE_KEYS.map(key => [key, localStorage.getItem(key)]))
);

/**
 * @file settingsImageReferenceService.ts
 * @input Current settings or serialized appearance/theme snapshots
 * @output Referenced original filenames from all user-owned settings resources
 * @pos Service (Image Management)
 * @updated 2026-11-03: Filters bundled/runtime sources and records current versus saved-theme reference origins.
 * @updated 2026-11-03: Shares snapshot scanning across cleanup, rebuild, appearance backup and theme removal.
 */
import { THEME_KEYS, TIMEPAL_KEYS } from '../constants/storageKeys';
import { isManagedImageFilename } from './imageManifest';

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
const IMAGE_LIST_LABELS: Record<string, string> = {
  [CUSTOM_BACKGROUND_KEY]: '背景库',
  [CUSTOM_NAVIGATION_KEY]: '导航装饰库',
  [CUSTOM_NAVIGATION_BACKGROUND_KEY]: '导航背景库',
  [CUSTOM_NAVIGATION_ICON_KEY]: '导航图标库',
  [CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY]: '心情日历背景库',
  [FLOATING_BUTTON_BACKGROUND_SCHEMES_KEY]: '悬浮按钮背景库'
};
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
    isManagedImageFilename(filename) && !filename.startsWith('thumb_')
  )))];
};

export const collectSettingsImageReferences = (
  snapshot: ImageSettingsSnapshot,
  savedSnapshot = false,
  onReference?: (filename: string, source: string) => void
): Set<string> => {
  const references = new Set<string>();
  let source = '当前设置';
  const add = (value: unknown) => {
    if (!isManagedImageFilename(value) || value.startsWith('thumb_')) return;
    references.add(value);
    onReference?.(value, source);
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

  source = '当前悬浮按钮背景';
  add(snapshot[FLOATING_BUTTON_BACKGROUND_KEY]);
  IMAGE_LIST_KEYS.forEach(key => list(key).forEach((item, index) => {
    source = `${IMAGE_LIST_LABELS[key]}「${item?.name || item?.id || index + 1}」`;
    add(item?.imageFilename);
  }));
  list(TIMEPAL_KEYS.CUSTOM_ITEMS).forEach((item, index) => {
    if (!Array.isArray(item?.stageFilenames)) return;
    item.stageFilenames.forEach((filename: unknown, stageIndex: number) => {
      source = `时光小友「${item?.name || item?.id || index + 1}」第 ${stageIndex + 1} 阶段`;
      add(filename);
    });
  });
  list(CARD_BACKGROUND_GROUPS_KEY).forEach((group, index) => {
    source = `卡片背景组「${group?.name || group?.id || index + 1}」`;
    if (Array.isArray(group?.imageFilenames)) group.imageFilenames.forEach(add);
  });
  source = 'AI 角色/用户自定义头像';
  collectAIChatImageReferences(parse(AI_CHAT_PERSONAS_KEY), parse(AI_CHAT_USER_PROFILE_KEY)).forEach(add);
  list(CUSTOM_STICKERS_KEY).forEach((sticker, index) => {
    source = `自定义贴纸「${sticker?.name || sticker?.id || index + 1}」`;
    if (savedSnapshot || sticker?.status === 'active') add(sticker?.imageFilename);
  });
  list(THEME_KEYS.IMPORTED_THEME_PACKAGES).forEach((themePackage, index) => {
    source = `导入主题包「${themePackage?.name || themePackage?.id || index + 1}」`;
    addValues(themePackage?.imageAssets);
  });
  source = '自定义界面图标库';
  addValues(parse(CUSTOM_UI_ICON_ASSETS_KEY));
  const packs = parse(CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY);
  if (packs && typeof packs === 'object' && !Array.isArray(packs)) {
    Object.values(packs).forEach((pack: any) => {
      source = `成就瓶图标包「${pack?.name || '未命名'}」`;
      const filenames = Array.isArray(pack) ? pack : pack?.filenames;
      if (Array.isArray(filenames)) filenames.forEach(add);
    });
  }
  list(THEME_KEYS.CUSTOM_PRESETS).forEach((preset, index) => {
    const nested = preset?.snapshot?.storage;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      collectSettingsImageReferences(nested, true, (filename, nestedSource) => {
        references.add(filename);
        onReference?.(filename, `保存方案「${preset?.name || preset?.id || index + 1}」 / ${nestedSource}`);
      });
    }
  });
  return references;
};

const readSettingsSnapshot = (): ImageSettingsSnapshot => (
  Object.fromEntries(SETTINGS_IMAGE_KEYS.map(key => [key, localStorage.getItem(key)]))
);

export const getSettingsReferencedImages = (): Set<string> => collectSettingsImageReferences(readSettingsSnapshot());

export const getSettingsImageReferenceSources = (): Map<string, Set<string>> => {
  const sources = new Map<string, Set<string>>();
  collectSettingsImageReferences(readSettingsSnapshot(), false, (filename, source) => {
    const labels = sources.get(filename) || new Set<string>();
    labels.add(source);
    sources.set(filename, labels);
  });
  return sources;
};

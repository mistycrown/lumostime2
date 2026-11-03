/**
 * @file settingsImageReferenceService.ts
 * @input Current settings or serialized appearance/theme snapshots
 * @output Referenced original filenames from all user-owned settings resources
 * @pos Service (Image Management)
 * @updated 2026-11-03: Supports field-scoped removal of explicitly selected missing references and stale resource selections.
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
const CUSTOM_STICKER_SETS_KEY = 'lumostime_custom_sticker_sets_v2';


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

export const getImageSettingsSnapshot = (): ImageSettingsSnapshot => Object.fromEntries([
  ...new Set([...SETTINGS_IMAGE_KEYS, CUSTOM_STICKER_SETS_KEY,
    TIMEPAL_KEYS.TYPE, THEME_KEYS.CURRENT_BACKGROUND, THEME_KEYS.NAVIGATION_DECORATION,
    'navigation_new_background', 'mood_calendar_fill_background',
    THEME_KEYS.NAVIGATION_ICON_SELECTION, THEME_KEYS.NAVIGATION_ICON_SCHEMES,
    THEME_KEYS.FLOATING_BUTTON_BACKGROUND_CURRENT, THEME_KEYS.ACHIEVEMENT_BOTTLE_ICON_PACK,
    'lumostime_card_background_current_v1'
  ])
].map(key => [key, localStorage.getItem(key)]));

/** Only reference-bearing fields are removed; matching notes, titles and asset paths stay intact. */
export const pruneSettingsImageReferences = (snapshot: ImageSettingsSnapshot, removed: Set<string>): ImageSettingsSnapshot => {
  const next = { ...snapshot };
  const parse = (key: string): any => snapshot[key] ? JSON.parse(snapshot[key]!) : null;
  const write = (key: string, value: unknown) => {
    const original = parse(key);
    if (JSON.stringify(original) !== JSON.stringify(value)) next[key] = JSON.stringify(value);
  };
  const pruneMap = (value: any): any => {
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => (
      typeof item === 'string' ? removed.has(item) ? [] : [[key, item]] : [[key, pruneMap(item)]]
    )));
  };
  const visit = (value: any, arrayItem = false): any => {
    if (Array.isArray(value)) return value.map(item => visit(item, true)).filter(item => item !== undefined);
    if (!value || typeof value !== 'object') return value;
    const hasFallback = [value.url, value.filePath].some(source => typeof source === 'string' && !!source.trim()
      && !source.startsWith('blob:'));
    if (arrayItem && removed.has(value.imageFilename) && !hasFallback) return undefined;
    const result: Record<string, any> = {};
    Object.entries(value).forEach(([key, item]) => {
      if (['imageFilename', 'thumbnailFilename', 'avatarImage', 'previewImageFilename'].includes(key)) {
        if (!removed.has(item as string)) result[key] = item;
      } else if (key === 'stageFilenames' && Array.isArray(item)) {
        result[key] = item.map(filename => removed.has(filename) ? '' : filename);
      } else if (['imageFilenames', 'filenames'].includes(key) && Array.isArray(item)) {
        result[key] = item.filter(filename => !removed.has(filename));
      } else if (key === 'imageAssets') result[key] = pruneMap(item);
      else result[key] = visit(item);
    });
    if (arrayItem && ['stageFilenames', 'imageFilenames', 'filenames'].some(key => (
      Array.isArray(value[key]) && value[key].some((item: unknown) => removed.has(item as string))
      && !result[key].some(Boolean)
    ))) return undefined;
    return result;
  };

  const removedStickerIds = new Set<string>();
  const stickers = parse(CUSTOM_STICKERS_KEY);
  if (Array.isArray(stickers)) stickers.forEach(sticker => {
    if (removed.has(sticker?.imageFilename)) removedStickerIds.add(sticker.id);
  });
  SETTINGS_IMAGE_KEYS.forEach(key => {
    if (!snapshot[key] || key === THEME_KEYS.CUSTOM_PRESETS) return;
    if (key === FLOATING_BUTTON_BACKGROUND_KEY) {
      if (removed.has(snapshot[key]!)) next[key] = null;
      return;
    }
    const original = parse(key);
    const value = key === CUSTOM_UI_ICON_ASSETS_KEY ? pruneMap(original) : visit(original);
    write(key, value);
  });
  const stickerSets = parse(CUSTOM_STICKER_SETS_KEY);
  if (Array.isArray(stickerSets)) write(CUSTOM_STICKER_SETS_KEY, stickerSets.map(set => ({
    ...set, stickerIds: Array.isArray(set?.stickerIds) ? set.stickerIds.filter((id: string) => !removedStickerIds.has(id)) : set?.stickerIds
  })));

  const resetSelectedListItem = (listKey: string, selectionKey: string, fallback: string | null, prefix = '', resetPartial = false) => {
    const original = parse(listKey);
    if (!Array.isArray(original)) return;
    const selected = snapshot[selectionKey];
    const affected = original.find(item => prefix + item?.id === selected);
    if (affected) {
      const updated = visit(affected, true);
      if (updated === undefined || (resetPartial && JSON.stringify(updated) !== JSON.stringify(affected))) next[selectionKey] = fallback;
    }
  };
  resetSelectedListItem(TIMEPAL_KEYS.CUSTOM_ITEMS, TIMEPAL_KEYS.TYPE, 'cat', 'custom:', true);
  resetSelectedListItem(CUSTOM_BACKGROUND_KEY, THEME_KEYS.CURRENT_BACKGROUND, 'default');
  resetSelectedListItem(CUSTOM_NAVIGATION_KEY, THEME_KEYS.NAVIGATION_DECORATION, 'default');
  resetSelectedListItem(CUSTOM_NAVIGATION_BACKGROUND_KEY, 'navigation_new_background', 'new-none');
  resetSelectedListItem(CUSTOM_MOOD_CALENDAR_FILL_BACKGROUND_KEY, 'mood_calendar_fill_background', 'none');
  resetSelectedListItem(FLOATING_BUTTON_BACKGROUND_SCHEMES_KEY, THEME_KEYS.FLOATING_BUTTON_BACKGROUND_CURRENT, null);
  resetSelectedListItem(CARD_BACKGROUND_GROUPS_KEY, 'lumostime_card_background_current_v1', null);

  const packs = parse(CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY);
  if (packs && typeof packs === 'object' && !Array.isArray(packs)) {
    const updated = JSON.parse(next[CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY] || '{}');
    Object.entries(packs).forEach(([id, pack]: [string, any]) => {
      const filenames = Array.isArray(pack) ? pack : pack?.filenames;
      if (Array.isArray(pack)) updated[id] = pack.filter(filename => !removed.has(filename));
      if (Array.isArray(filenames) && filenames.some(filename => removed.has(filename)) && filenames.every(filename => removed.has(filename))) {
        delete updated[id];
        if (snapshot[THEME_KEYS.ACHIEVEMENT_BOTTLE_ICON_PACK] === id) next[THEME_KEYS.ACHIEVEMENT_BOTTLE_ICON_PACK] = 'star1';
      }
    });
    write(CUSTOM_ACHIEVEMENT_ICON_PACKS_KEY, updated);
  }

  const icons = parse(CUSTOM_NAVIGATION_ICON_KEY);
  const removedIconIds = new Set(Array.isArray(icons) ? icons.filter(icon => removed.has(icon?.imageFilename)).map(icon => icon.id) : []);
  [THEME_KEYS.NAVIGATION_ICON_SELECTION, THEME_KEYS.NAVIGATION_ICON_SCHEMES].forEach(key => {
    if (!snapshot[key] || !removedIconIds.size) return;
    const cleanMappings = (value: any): any => {
      if (Array.isArray(value)) return value.map(cleanMappings);
      if (!value || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).map(([field, item]) => [field,
        ['mapping', 'customMapping'].includes(field) && item && typeof item === 'object'
          ? Object.fromEntries(Object.entries(item).filter(([, id]) => !removedIconIds.has(id))) : cleanMappings(item)
      ]));
    };
    write(key, cleanMappings(parse(key)));
  });
  const presets = parse(THEME_KEYS.CUSTOM_PRESETS);
  if (Array.isArray(presets)) write(THEME_KEYS.CUSTOM_PRESETS, presets.map(preset => (
    preset?.snapshot?.storage ? { ...preset, snapshot: { ...preset.snapshot, storage: pruneSettingsImageReferences(preset.snapshot.storage, removed) } } : preset
  )));
  return next;
};

export const getImageSettingsChatPatch = (snapshot: ImageSettingsSnapshot) => ({ chat: {
  ...(snapshot[AI_CHAT_PERSONAS_KEY] ? { personas: JSON.parse(snapshot[AI_CHAT_PERSONAS_KEY]!) } : {}),
  ...(snapshot[AI_CHAT_USER_PROFILE_KEY] ? { userProfile: JSON.parse(snapshot[AI_CHAT_USER_PROFILE_KEY]!) } : {})
} });

export const getSettingsReferencedImages = (): Set<string> => collectSettingsImageReferences(readSettingsSnapshot());

export const getSettingsImageReferenceSources = (snapshot = readSettingsSnapshot()): Map<string, Set<string>> => {
  const sources = new Map<string, Set<string>>();
  collectSettingsImageReferences(snapshot, false, (filename, source) => {
    const labels = sources.get(filename) || new Set<string>();
    labels.add(source);
    sources.set(filename, labels);
  });
  return sources;
};

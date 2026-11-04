/**
 * @file floatingQuickMenuIcons.ts
 * @input Active UIIcon theme and menu icon identifiers
 * @output Small PNG snapshots for native themed icons, with vector fallback on failure
 * @pos Service (Floating menu appearance)
 * @updated 2026-11-04: Supports bundled and hydrated imported theme assets without native network fetches.
 */
import { uiIconService, type UIIconType } from './uiIconService';
import type { FloatingMenuIcon } from './floatingQuickMenuConfig';

export const FLOATING_MENU_ICON_TYPES: Record<FloatingMenuIcon, UIIconType> = {
  timer: 'timer', ai: 'ai', backfill: 'add-record', home: 'home',
  punch: 'star', review: 'calendar', search: 'search', gallery: 'photo'
};

export const rasterizeFloatingMenuIcon = (url: string): Promise<string | null> => new Promise(resolve => {
  if (!url || typeof Image === 'undefined' || typeof document === 'undefined') return resolve(null);
  const image = new Image();
  let finished = false;
  const finish = (data: string | null) => {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    image.onload = null;
    image.onerror = null;
    resolve(data);
  };
  const timeout = setTimeout(() => finish(null), 3000);
  image.crossOrigin = 'anonymous';
  image.onerror = () => finish(null);
  image.onload = () => {
    try {
      if (!image.naturalWidth || !image.naturalHeight) return finish(null);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 80;
      const context = canvas.getContext('2d');
      if (!context) return finish(null);
      const scale = Math.min(80 / image.naturalWidth, 80 / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (80 - width) / 2, (80 - height) / 2, width, height);
      finish(canvas.toDataURL('image/png'));
    } catch {
      finish(null);
    }
  };
  image.src = url;
});

export const getFloatingMenuThemedIcon = async (icon: FloatingMenuIcon): Promise<string | null> => {
  if (uiIconService.getCurrentTheme() === 'default') return null;
  const paths = uiIconService.getIconPathWithFallback(FLOATING_MENU_ICON_TYPES[icon]);
  const primary = await rasterizeFloatingMenuIcon(paths.primary);
  return primary || (paths.primary !== paths.fallback ? rasterizeFloatingMenuIcon(paths.fallback) : null);
};

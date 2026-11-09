/**
 * @file AppIcon.tsx
 * @input Existing application icon selection and appearance restore notifications
 * @output Live application branding with the packaged icon as an image fallback
 * @pos Component (Desktop branding)
 * @updated 2026-11-09: Shares the selected application icon across the caption and navigation.
 */
import React, { useSyncExternalStore } from 'react';
import { APP_ICON_CHANGED_EVENT, ICON_OPTIONS, iconService } from '../services/iconService';
import { resolveAssetPath } from '../utils/assetPath';

const subscribe = (onChange: () => void) => {
  const events = [APP_ICON_CHANGED_EVENT, 'storage', 'lumostime:appearance-restored'];
  events.forEach((event) => window.addEventListener(event, onChange));
  return () => events.forEach((event) => window.removeEventListener(event, onChange));
};

export const AppIcon: React.FC<{ className?: string }> = ({ className }) => {
  const iconId = useSyncExternalStore(subscribe, () => iconService.getCurrentIcon(), () => 'default');
  const source = resolveAssetPath(ICON_OPTIONS.find((icon) => icon.id === iconId)?.desktopIcon || '/icon.ico');
  const fallback = resolveAssetPath('/icon.ico');

  return <img key={source} src={source} alt="" aria-hidden="true" draggable={false} className={className}
    onError={(event) => {
      if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
    }} />;
};

/**
 * @file DesktopTitleBar.tsx
 * @input Main Electron window capability and the resolved document theme
 * @output Draggable paper caption beside Windows native window controls
 * @pos Component (Desktop shell)
 * @updated 2026-11-09: Keeps the caption available during startup and above full-page editors.
 * @updated 2026-11-09: Displays the application's selected icon instead of a letter placeholder.
 */
import React, { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from './AppIcon';
import '../styles/desktopWindow.css';

export const DesktopTitleBar: React.FC = () => {
  const enabled = typeof window !== 'undefined' && window.desktopTitleBar?.enabled === true;
  const [focused, setFocused] = useState(() => typeof document === 'undefined' || document.hasFocus());

  useLayoutEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.setAttribute('data-desktop-titlebar', 'true');
    const syncTheme = () => window.desktopTitleBar?.setTheme(root.dataset.themeMode === 'dark' ? 'dark' : 'light');
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme-mode'] });
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      observer.disconnect();
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      root.removeAttribute('data-desktop-titlebar');
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <header className="desktop-window-titlebar" data-focused={focused} aria-label="LumosTime 窗口标题栏">
      <AppIcon className="desktop-window-app-icon" />
      <span>LumosTime</span>
    </header>, document.body
  );
};

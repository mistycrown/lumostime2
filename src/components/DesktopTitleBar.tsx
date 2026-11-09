/**
 * @file DesktopTitleBar.tsx
 * @updated 2026-11-09: Reveals the black immersive caption on top-edge hover without shifting timer content.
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
    let immersive = false;
    let revealed = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const cancelHide = () => {
      clearTimeout(hideTimer);
      hideTimer = undefined;
    };
    const updateCaption = () => {
      root.dataset.desktopCaptionVisible = String(!immersive || revealed);
      window.desktopTitleBar?.setTheme(immersive
        ? revealed ? 'immersive' : 'immersive-hidden'
        : root.dataset.themeMode === 'dark' ? 'dark' : 'light');
    };
    const syncTheme = () => {
      const next = root.dataset.immersiveTimer === 'true';
      if (next !== immersive) {
        immersive = next;
        revealed = false;
        cancelHide();
      }
      updateCaption();
    };
    const hideCaption = () => {
      cancelHide();
      if (!immersive || !revealed) return;
      hideTimer = setTimeout(() => {
        hideTimer = undefined;
        revealed = false;
        updateCaption();
      }, 350);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!immersive) return;
      if (event.clientY <= 8) {
        cancelHide();
        if (!revealed) {
          revealed = true;
          updateCaption();
        }
      } else if (event.clientY > 52) {
        // Do not restart the delay on every movement away from the caption.
        if (revealed && hideTimer === undefined) hideCaption();
      } else {
        cancelHide();
        hideTimer = undefined;
      }
    };
    const onPointerOut = (event: PointerEvent) => {
      // Moving onto native caption buttons must not dismiss them.
      if (!event.relatedTarget && (event.clientY < 0 || event.clientY >= innerHeight
        || event.clientX < 0 || event.clientX >= innerWidth)) hideCaption();
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme-mode', 'data-immersive-timer'] });
    const onFocus = () => setFocused(true);
    const onBlur = () => {
      setFocused(false);
      cancelHide();
      hideTimer = undefined;
      revealed = false;
      updateCaption();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerout', onPointerOut);
    return () => {
      observer.disconnect();
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerout', onPointerOut);
      cancelHide();
      root.removeAttribute('data-desktop-titlebar');
      root.removeAttribute('data-desktop-caption-visible');
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <><div className="desktop-window-reveal-zone" aria-hidden="true" />
    <header className="desktop-window-titlebar" data-focused={focused} aria-label="LumosTime 窗口标题栏">
      <AppIcon className="desktop-window-app-icon" />
      <span>LumosTime</span>
    </header></>, document.body
  );
};

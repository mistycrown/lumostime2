/**
 * @file useFloatingQuickMenuSync.ts
 * @input Local menu changes, UIIcon theme hydration and foreground activation
 * @output Native menu configuration refreshed independently from overlay visibility
 * @pos Hook (Android floating menu)
 * @updated 2026-11-04: Keeps custom menu icons aligned with live and imported UIIcon themes.
 */
import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { FLOATING_MENU_CONFIG_CHANGED_EVENT } from '../services/floatingQuickMenuConfig';
import { syncFloatingMenuConfig } from '../services/floatingQuickMenuSync';

export const useFloatingQuickMenuSync = () => {
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const sync = () => { void syncFloatingMenuConfig().catch(error => console.warn('[FloatingQuickMenu] Sync failed', error)); };
    sync();
    window.addEventListener('ui-icon-theme-changed', sync);
    window.addEventListener(FLOATING_MENU_CONFIG_CHANGED_EVENT, sync);
    const listener = App.addListener('appStateChange', state => { if (state.isActive) sync(); });
    return () => {
      window.removeEventListener('ui-icon-theme-changed', sync);
      window.removeEventListener(FLOATING_MENU_CONFIG_CHANGED_EVENT, sync);
      void listener.then(handle => handle.remove()).catch(() => {});
    };
  }, []);
};

/**
 * @file floatingWindowPreferences.ts
 * @input Device-local floating menu preference and native preference bridge
 * @output Persisted opt-in menu mode, defaulting to classic behavior
 * @pos Service (Android floating window)
 * @updated 2026-11-03: Adds an explicit local-only opt-in without starting the overlay service.
 */
import FocusNotification from '../plugins/FocusNotificationPlugin';

export const FLOATING_QUICK_MENU_STORAGE_KEY = 'floating_window_quick_menu_enabled';

export const isFloatingQuickMenuEnabled = (): boolean => (
  typeof localStorage !== 'undefined'
  && localStorage.getItem(FLOATING_QUICK_MENU_STORAGE_KEY) === 'true'
);

export const syncFloatingQuickMenuPreference = async (): Promise<void> => {
  await FocusNotification.setFloatingQuickMenuEnabled({ enabled: isFloatingQuickMenuEnabled() });
};

export const setFloatingQuickMenuEnabled = async (enabled: boolean): Promise<void> => {
  const previous = isFloatingQuickMenuEnabled();
  await FocusNotification.setFloatingQuickMenuEnabled({ enabled });
  try {
    localStorage.setItem(FLOATING_QUICK_MENU_STORAGE_KEY, String(enabled));
  } catch (error) {
    await FocusNotification.setFloatingQuickMenuEnabled({ enabled: previous });
    throw error;
  }
};

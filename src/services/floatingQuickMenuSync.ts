/**
 * @file floatingQuickMenuSync.ts
 * @input Local menu slots and current hydrated theme assets
 * @output Persisted native menu snapshot without changing service/visibility state
 * @pos Service (Floating menu native bridge)
 * @updated 2026-11-04: Syncs configurable menus and rejects stale asynchronous theme snapshots.
 */
import FocusNotification from '../plugins/FocusNotificationPlugin';
import {
  FLOATING_MENU_CONFIG_KEY, FLOATING_MENU_CONFIG_CHANGED_EVENT,
  normalizeFloatingMenuSlots, readFloatingMenuSlots, resolveFloatingMenuIcon, type FloatingMenuSlot
} from './floatingQuickMenuConfig';
import { getFloatingMenuThemedIcon } from './floatingQuickMenuIcons';

let revision = 0;

export const buildFloatingMenuSnapshot = async (slots: FloatingMenuSlot[]) => {
  const icons = new Map<string, Promise<string | null>>();
  return Promise.all(slots.map(async slot => {
    const icon = resolveFloatingMenuIcon(slot);
    if (slot.action === 'none') return { action: slot.action, icon, iconData: null };
    if (!icons.has(icon)) icons.set(icon, getFloatingMenuThemedIcon(icon));
    return { action: slot.action, icon, iconData: await icons.get(icon)! };
  }));
};

export const syncFloatingMenuConfig = async (): Promise<void> => {
  const currentRevision = ++revision;
  const buttons = await buildFloatingMenuSnapshot(readFloatingMenuSlots());
  if (currentRevision !== revision) return;
  await FocusNotification.setFloatingQuickMenuConfig({ buttons });
};

export const saveFloatingMenuSlots = async (value: unknown): Promise<FloatingMenuSlot[]> => {
  const slots = normalizeFloatingMenuSlots(value);
  let currentRevision: number;
  let buttons: Awaited<ReturnType<typeof buildFloatingMenuSnapshot>>;
  do {
    currentRevision = ++revision;
    buttons = await buildFloatingMenuSnapshot(slots);
  } while (currentRevision !== revision);
  await FocusNotification.setFloatingQuickMenuConfig({ buttons });
  try {
    localStorage.setItem(FLOATING_MENU_CONFIG_KEY, JSON.stringify(slots));
  } catch (error) {
    await syncFloatingMenuConfig();
    throw error;
  }
  window.dispatchEvent(new Event(FLOATING_MENU_CONFIG_CHANGED_EVENT));
  return slots;
};

/**
 * @file floatingQuickMenuSync.test.ts
 * @input Menu snapshots, asynchronous theme images and native persistence failures
 * @output Checks native sync ordering and rollback without enabling the floating ball
 * @updated 2026-11-04: Covers custom menu save, theme snapshots and stale asynchronous work.
 */
import { beforeEach, expect, test, vi } from 'vitest';
import FocusNotification from '../plugins/FocusNotificationPlugin';
import { getFloatingMenuThemedIcon } from './floatingQuickMenuIcons';
import { FLOATING_MENU_CONFIG_KEY, readFloatingMenuSlots } from './floatingQuickMenuConfig';
import { buildFloatingMenuSnapshot, saveFloatingMenuSlots, syncFloatingMenuConfig } from './floatingQuickMenuSync';

vi.mock('../plugins/FocusNotificationPlugin', () => ({ default: {
  setFloatingQuickMenuConfig: vi.fn(), startFloatingWindow: vi.fn(), setSideBubbleEnabled: vi.fn()
} }));
vi.mock('./floatingQuickMenuIcons', () => ({ getFloatingMenuThemedIcon: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.stubGlobal('window', new EventTarget());
  vi.mocked(FocusNotification.setFloatingQuickMenuConfig).mockReset().mockResolvedValue(undefined);
  vi.mocked(getFloatingMenuThemedIcon).mockReset().mockResolvedValue(null);
});

test('preserves slot order, skips hidden images and reuses repeated icon snapshots', async () => {
  const slots = readFloatingMenuSlots();
  slots[0] = { action: 'open_search', icon: 'ai' };
  slots[2] = { action: 'none', icon: 'auto' };
  vi.mocked(getFloatingMenuThemedIcon).mockResolvedValue('data:image/png;base64,dGhlbWU=');
  const snapshot = await buildFloatingMenuSnapshot(slots);
  expect(snapshot.map(item => item.action)).toEqual(['open_search', 'open_ai_assistant', 'none', 'return_app']);
  expect(snapshot[0].iconData).toBe(snapshot[1].iconData);
  expect(snapshot[2].iconData).toBeNull();
  expect(getFloatingMenuThemedIcon).toHaveBeenCalledTimes(2);
});

test('saves customization without changing mode or visibility', async () => {
  const slots = readFloatingMenuSlots();
  slots.reverse();
  await saveFloatingMenuSlots(slots);
  expect(readFloatingMenuSlots()).toEqual(slots);
  expect(FocusNotification.startFloatingWindow).not.toHaveBeenCalled();
  expect(FocusNotification.setSideBubbleEnabled).not.toHaveBeenCalled();
});

test('does not persist failed native saves and rolls back failed local saves', async () => {
  const slots = readFloatingMenuSlots().reverse();
  vi.mocked(FocusNotification.setFloatingQuickMenuConfig).mockRejectedValueOnce(new Error('native failure'));
  await expect(saveFloatingMenuSlots(slots)).rejects.toThrow('native failure');
  expect(localStorage.getItem(FLOATING_MENU_CONFIG_KEY)).toBeNull();
  vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('storage full'); });
  await expect(saveFloatingMenuSlots(slots)).rejects.toThrow('storage full');
  expect(vi.mocked(FocusNotification.setFloatingQuickMenuConfig).mock.calls.at(-1)?.[0].buttons[0].action).toBe('timer');
});

test('a slow earlier theme snapshot cannot overwrite a newer theme', async () => {
  let resolveOld: (value: string | null) => void;
  vi.mocked(getFloatingMenuThemedIcon).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const oldSync = syncFloatingMenuConfig();
  vi.mocked(getFloatingMenuThemedIcon).mockResolvedValue('new-theme');
  await syncFloatingMenuConfig();
  resolveOld!('old-theme');
  await oldSync;
  expect(FocusNotification.setFloatingQuickMenuConfig).toHaveBeenCalledTimes(1);
  expect(vi.mocked(FocusNotification.setFloatingQuickMenuConfig).mock.calls[0][0].buttons[0].iconData).toBe('new-theme');
});

/**
 * @file floatingWindowPreferences.test.ts
 * @input Local storage and mocked native floating-window bridge
 * @output Regression coverage for classic defaults and explicit, reversible mode changes
 * @updated 2026-11-03: Covers persistence failures and independent overlay visibility.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import FocusNotification from '../plugins/FocusNotificationPlugin';
import {
  FLOATING_QUICK_MENU_STORAGE_KEY,
  isFloatingQuickMenuEnabled,
  setFloatingQuickMenuEnabled,
  syncFloatingQuickMenuPreference
} from './floatingWindowPreferences';

vi.mock('../plugins/FocusNotificationPlugin', () => ({
  default: {
    setFloatingQuickMenuEnabled: vi.fn(),
    setSideBubbleEnabled: vi.fn(),
    startFloatingWindow: vi.fn()
  }
}));

describe('floating menu development opt-in', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.mocked(FocusNotification.setFloatingQuickMenuEnabled).mockReset().mockResolvedValue(undefined);
  });

  test.each([null, 'false', '1', 'invalid'])('defaults to classic for %s', value => {
    if (value !== null) localStorage.setItem(FLOATING_QUICK_MENU_STORAGE_KEY, value);
    expect(isFloatingQuickMenuEnabled()).toBe(false);
  });

  test('persists explicit opt-in and opt-out without enabling the bubble', async () => {
    await setFloatingQuickMenuEnabled(true);
    expect(isFloatingQuickMenuEnabled()).toBe(true);
    await setFloatingQuickMenuEnabled(false);
    expect(isFloatingQuickMenuEnabled()).toBe(false);
    expect(FocusNotification.setFloatingQuickMenuEnabled).toHaveBeenNthCalledWith(1, { enabled: true });
    expect(FocusNotification.setFloatingQuickMenuEnabled).toHaveBeenNthCalledWith(2, { enabled: false });
    expect(FocusNotification.setSideBubbleEnabled).not.toHaveBeenCalled();
    expect(FocusNotification.startFloatingWindow).not.toHaveBeenCalled();
  });

  test('restores classic mode or the explicit opt-in on startup', async () => {
    await syncFloatingQuickMenuPreference();
    expect(FocusNotification.setFloatingQuickMenuEnabled).toHaveBeenLastCalledWith({ enabled: false });
    localStorage.setItem(FLOATING_QUICK_MENU_STORAGE_KEY, 'true');
    await syncFloatingQuickMenuPreference();
    expect(FocusNotification.setFloatingQuickMenuEnabled).toHaveBeenLastCalledWith({ enabled: true });
  });

  test('keeps the saved mode if the native bridge fails', async () => {
    vi.mocked(FocusNotification.setFloatingQuickMenuEnabled).mockRejectedValueOnce(new Error('bridge failed'));
    await expect(setFloatingQuickMenuEnabled(true)).rejects.toThrow('bridge failed');
    expect(isFloatingQuickMenuEnabled()).toBe(false);
  });

  test('rolls back the native mode if local persistence fails', async () => {
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('storage full'); });
    await expect(setFloatingQuickMenuEnabled(true)).rejects.toThrow('storage full');
    expect(FocusNotification.setFloatingQuickMenuEnabled).toHaveBeenLastCalledWith({ enabled: false });
    expect(isFloatingQuickMenuEnabled()).toBe(false);
  });
});

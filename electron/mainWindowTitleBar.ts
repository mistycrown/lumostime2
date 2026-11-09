/**
 * @file mainWindowTitleBar.ts
 * @input Main-window identity, trusted renderer URL and resolved application theme
 * @output Windows caption overlay options and restricted theme synchronization
 * @pos Electron window management
 * @updated 2026-11-09: Matches the main caption to the paper workspace while preserving native window controls.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions, IpcMain, TitleBarOverlayOptions } from 'electron';

export const MAIN_TITLE_BAR_ARGUMENT = '--lumostime-main-titlebar';
export const MAIN_TITLE_BAR_THEME_CHANNEL = 'desktop-window:titlebar-theme';
export const MAIN_TITLE_BAR_HEIGHT = 36;

export const getTitleBarOverlay = (theme: 'light' | 'dark'): TitleBarOverlayOptions => ({
  color: theme === 'dark' ? '#1c1917' : '#faf9f6',
  symbolColor: theme === 'dark' ? '#e7e5e4' : '#44403c',
  height: MAIN_TITLE_BAR_HEIGHT
});

export const getMainWindowTitleBarOptions = (platform: string, dark: boolean): BrowserWindowConstructorOptions => (
  platform === 'win32' ? {
    titleBarStyle: 'hidden',
    titleBarOverlay: getTitleBarOverlay(dark ? 'dark' : 'light'),
    backgroundColor: dark ? '#1c1917' : '#faf9f6'
  } : {}
);

export const registerMainWindowTitleBar = (ipc: Pick<IpcMain, 'on'>, getWindow: () => BrowserWindow | null, rendererUrl: string): void => {
  ipc.on(MAIN_TITLE_BAR_THEME_CHANNEL, (event, theme: unknown) => {
    const target = getWindow();
    if (!target || target.isDestroyed() || (theme !== 'light' && theme !== 'dark')
      || event.sender !== target.webContents || event.senderFrame !== target.webContents.mainFrame) return;
    try {
      const actual = new URL(event.senderFrame.url);
      const expected = new URL(rendererUrl);
      if (actual.origin !== expected.origin || actual.pathname !== expected.pathname || actual.search !== expected.search) return;
    } catch { return; }
    target.setTitleBarOverlay(getTitleBarOverlay(theme));
    target.setBackgroundColor(theme === 'dark' ? '#1c1917' : '#faf9f6');
  });
};

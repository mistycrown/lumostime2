/**
 * @file mainWindowTitleBar.ts
 * @updated 2026-11-09: Collapses native caption controls during immersive timing and reveals them on top-edge hover.
 * @input Main-window identity, trusted renderer URL and resolved application theme
 * @output Windows caption overlay options and restricted theme synchronization
 * @pos Electron window management
 * @updated 2026-11-09: Matches the main caption to the paper workspace while preserving native window controls.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions, IpcMain, TitleBarOverlayOptions } from 'electron';

export const MAIN_TITLE_BAR_ARGUMENT = '--lumostime-main-titlebar';
export const MAIN_TITLE_BAR_THEME_CHANNEL = 'desktop-window:titlebar-theme';
export const MAIN_TITLE_BAR_HEIGHT = 36;

export const getTitleBarOverlay = (theme: 'light' | 'dark' | 'immersive' | 'immersive-hidden'): TitleBarOverlayOptions => ({
  color: theme.startsWith('immersive') ? '#000000' : theme === 'dark' ? '#1c1917' : '#faf9f6',
  symbolColor: theme === 'immersive-hidden' ? '#000000' : theme === 'light' ? '#44403c' : '#e7e5e4',
  // Windows interprets zero as its default caption height. One black pixel keeps
  // the native controls collapsed while retaining the top-edge reveal region.
  height: theme === 'immersive-hidden' ? 1 : MAIN_TITLE_BAR_HEIGHT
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
    if (!target || target.isDestroyed() || (theme !== 'light' && theme !== 'dark' && theme !== 'immersive' && theme !== 'immersive-hidden')
      || event.sender !== target.webContents || event.senderFrame !== target.webContents.mainFrame) return;
    try {
      const actual = new URL(event.senderFrame.url);
      const expected = new URL(rendererUrl);
      if (actual.origin !== expected.origin || actual.pathname !== expected.pathname || actual.search !== expected.search) return;
    } catch { return; }
    target.setTitleBarOverlay(getTitleBarOverlay(theme));
    target.setBackgroundColor(getTitleBarOverlay(theme).color!);
  });
};

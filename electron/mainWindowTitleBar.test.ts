/**
 * @file mainWindowTitleBar.test.ts
 * @updated 2026-11-09: Covers immersive caption collapse, reveal and both light/dark exit palettes.
 * @input Caption themes and main/foreign frame IPC requests
 * @output Coverage for native caption options and trusted theme updates
 * @pos Test (Electron)
 * @updated 2026-11-09: Covers platform fallback, palette changes and sender restrictions.
 */
import { describe, expect, it, vi } from 'vitest';
import { getMainWindowTitleBarOptions, getTitleBarOverlay, MAIN_TITLE_BAR_THEME_CHANNEL, registerMainWindowTitleBar } from './mainWindowTitleBar';

describe('main caption', () => {
  it('uses paper palettes and keeps native Windows caption controls', () => {
    expect(getMainWindowTitleBarOptions('win32', false)).toMatchObject({ titleBarStyle: 'hidden', titleBarOverlay: { height: 36, color: '#faf9f6', symbolColor: '#44403c' } });
    expect(getTitleBarOverlay('dark')).toEqual({ color: '#1c1917', symbolColor: '#e7e5e4', height: 36 });
    expect(getMainWindowTitleBarOptions('darwin', false)).toEqual({});
    expect(getMainWindowTitleBarOptions('linux', true)).toEqual({});
  });

  const setup = () => {
    let listener: (...args: any[]) => void;
    const frame = { url: 'http://localhost:3002/#timeline' };
    const target = { isDestroyed: () => false, webContents: { mainFrame: frame }, setTitleBarOverlay: vi.fn(), setBackgroundColor: vi.fn() };
    const on = vi.fn((_channel, callback) => { listener = callback; });
    registerMainWindowTitleBar({ on } as any, () => target as any, 'http://localhost:3002/');
    expect(on).toHaveBeenCalledWith(MAIN_TITLE_BAR_THEME_CHANNEL, expect.any(Function));
    return { target, frame, send: (patch = {}, theme: unknown = 'dark') => listener({ sender: target.webContents, senderFrame: frame, ...patch }, theme) };
  };

  it('syncs a valid resolved theme from the main page', () => {
    const { target, send } = setup();
    send();
    expect(target.setTitleBarOverlay).toHaveBeenCalledWith(getTitleBarOverlay('dark'));
    expect(target.setBackgroundColor).toHaveBeenCalledWith('#1c1917');
    send({}, 'light');
    expect(target.setTitleBarOverlay).toHaveBeenLastCalledWith(getTitleBarOverlay('light'));
  });

  it('rejects other windows, child frames and arbitrary themes', () => {
    const { target, send } = setup();
    send({ sender: {} });
    send({ senderFrame: { url: 'http://localhost:3002/' } });
    send({}, 'system');
    send({}, { color: 'red' });
    expect(target.setTitleBarOverlay).not.toHaveBeenCalled();
  });

  it.each(['light', 'dark'] as const)('restores %s after the pure black immersive caption', theme => {
    const { target, send } = setup();
    send({}, 'immersive-hidden');
    expect(target.setTitleBarOverlay).toHaveBeenLastCalledWith({ color: '#000000', symbolColor: '#000000', height: 1 });
    send({}, 'immersive');
    expect(target.setTitleBarOverlay).toHaveBeenLastCalledWith({ color: '#000000', symbolColor: '#e7e5e4', height: 36 });
    expect(target.setBackgroundColor).toHaveBeenLastCalledWith('#000000');
    send({}, theme);
    expect(target.setTitleBarOverlay).toHaveBeenLastCalledWith(getTitleBarOverlay(theme));
    expect(target.setBackgroundColor).toHaveBeenLastCalledWith(getTitleBarOverlay(theme).color);
  });

  it.each(['https://example.com/', 'http://localhost:3002/other', 'http://localhost:3002/?window=desktop-month', 'invalid'])('rejects navigation away from the app: %s', url => {
    const { target, frame, send } = setup();
    frame.url = url;
    send();
    expect(target.setTitleBarOverlay).not.toHaveBeenCalled();
  });
});

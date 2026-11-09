/**
 * @file mainWindowBounds.ts
 * @input Primary display work area in device-independent pixels
 * @output Centered desktop main-window bounds that fit the available display
 * @pos Electron window management
 * @updated 2026-11-09: Replaces the phone-sized main window with a 1440x960 desktop default.
 */
import type { Rectangle } from 'electron';

export const getMainWindowBounds = (workArea: Rectangle): Rectangle => {
  const width = Math.max(1, Math.min(1440, Math.floor(workArea.width - 48)));
  const height = Math.max(1, Math.min(960, Math.floor(workArea.height - 48)));
  return {
    width,
    height,
    x: workArea.x + Math.floor((workArea.width - width) / 2),
    y: workArea.y + Math.floor((workArea.height - height) / 2)
  };
};

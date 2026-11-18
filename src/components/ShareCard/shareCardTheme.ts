/**
 * @file shareCardTheme.ts
 * @input Six-digit theme color
 * @output Theme-derived card colors, tints and transparent accents
 * @pos Helper (ShareCard)
 * @updated 2026-11-18: Adds color mixing and alpha helpers for themed print-card paper, spines and rules.
 * @updated 2026-10-12: Shares the deepened palette between text and photo layouts.
 */
const parseHexColor = (color: string): [number, number, number] => {
  const hex = color.replace('#', '').trim();
  const normalized = hex.length === 3 ? hex.split('').map((character) => character + character).join('') : hex;
  return [0, 2, 4].map((offset) => parseInt(normalized.slice(offset, offset + 2), 16)) as [number, number, number];
};

const toHexColor = (channels: number[]): string => '#' + channels
  .map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0'))
  .join('');

export const deepenThemeColor = (color: string): string => '#' + [1, 3, 5]
  .map((offset) => Math.round(parseInt(color.slice(offset, offset + 2), 16) * 0.82).toString(16).padStart(2, '0'))
  .join('');

export const mixThemeColors = (from: string, to: string, amount: number): string => {
  const fromChannels = parseHexColor(from);
  const toChannels = parseHexColor(to);
  return toHexColor(fromChannels.map((value, index) => value + (toChannels[index] - value) * amount));
};

export const themeColorAlpha = (color: string, alpha: number): string => {
  const [red, green, blue] = parseHexColor(color);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

/**
 * @file FloatingWindowPreferences.test.tsx
 * @updated 2026-12-01: Checks the new floating menu has no development label.
 * @updated 2026-11-04: Checks custom button controls are available only after opting in.
 * @input Persisted opt-in mode and real preference markup
 * @output Checks the menu label and accessible switch state
 * @updated 2026-11-03: Covers safe default-off rendering and saved opt-in rendering.
 */
import React from 'react';
import { beforeEach, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FloatingWindowPreferences } from './FloatingWindowPreferences';
import { FLOATING_QUICK_MENU_STORAGE_KEY } from '../services/floatingWindowPreferences';

beforeEach(() => localStorage.clear());

test('shows the new mode switch without a development label and defaults to classic mode', () => {
  const html = renderToStaticMarkup(<FloatingWindowPreferences onToast={() => {}} />);
  expect(html).toContain('aria-label="新版悬浮球" aria-checked="false"');
  expect(html).not.toContain('开发中');
  expect(html).not.toContain('开启新版');
  expect(html).not.toContain('快捷按钮');
});

test('reflects a previously confirmed local opt-in', () => {
  localStorage.setItem(FLOATING_QUICK_MENU_STORAGE_KEY, 'true');
  const html = renderToStaticMarkup(<FloatingWindowPreferences onToast={() => {}} />);
  expect(html).toContain('aria-checked="true"');
  expect(html).toContain('快捷按钮');
  expect(html).toContain('按钮 1 的功能');
  expect(html).toContain('按钮 4 的图标');
});

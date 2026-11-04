/**
 * @file floatingQuickMenuConfig.test.ts
 * @input Custom, malformed and legacy menu configurations
 * @output Regression coverage for stable defaults, hidden slots and icon/action independence
 * @updated 2026-11-04: Tests configurable menu normalization without browser or native dependencies.
 */
import { beforeEach, expect, test } from 'vitest';
import {
  FLOATING_MENU_CONFIG_KEY, DEFAULT_FLOATING_MENU_SLOTS,
  normalizeFloatingMenuSlots, readFloatingMenuSlots, resolveFloatingMenuIcon
} from './floatingQuickMenuConfig';

beforeEach(() => localStorage.clear());

test('keeps classic default menu ordering when no customization exists', () => {
  expect(readFloatingMenuSlots()).toEqual(DEFAULT_FLOATING_MENU_SLOTS);
  localStorage.setItem(FLOATING_MENU_CONFIG_KEY, '{broken');
  expect(readFloatingMenuSlots()).toEqual(DEFAULT_FLOATING_MENU_SLOTS);
});

test('preserves custom ordering, independent icon selection and hidden slots', () => {
  const slots = normalizeFloatingMenuSlots([
    { action: 'open_search', icon: 'ai' }, { action: 'none', icon: 'auto' },
    { action: 'open_ai_assistant', icon: 'auto' }, { action: 'timer', icon: 'review' }
  ]);
  expect(slots.map(slot => slot.action)).toEqual(['open_search', 'none', 'open_ai_assistant', 'timer']);
  expect(slots.map(resolveFloatingMenuIcon)).toEqual(['ai', 'timer', 'ai', 'review']);
});

test('repairs invalid actions and icons and always keeps at least one slot', () => {
  expect(normalizeFloatingMenuSlots([{ action: 'delete_all', icon: 'invalid' }])[0]).toEqual({ action: 'timer', icon: 'auto' });
  expect(normalizeFloatingMenuSlots(Array(4).fill({ action: 'none', icon: 'auto' })).filter(slot => slot.action !== 'none'))
    .toEqual([{ action: 'timer', icon: 'auto' }]);
  const defaults = normalizeFloatingMenuSlots(null);
  defaults[0].action = 'none';
  expect(DEFAULT_FLOATING_MENU_SLOTS[0].action).toBe('timer');
});

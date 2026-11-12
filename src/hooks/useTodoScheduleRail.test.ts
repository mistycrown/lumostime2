/**
 * @file useTodoScheduleRail.test.ts
 * @input Workspace/viewport sizes and remembered panel preferences
 * @output Regression coverage for shared month/multi-day default width and usable layout limits
 * @pos Test
 * @updated 2026-11-12: Verifies default parity and resizing boundaries across desktop sizes.
 */
import { expect, test } from 'vitest';
import { resolveTodoScheduleRailWidth } from './useTodoScheduleRail';

test('keeps the month default width across both scheduling rails', () => {
  expect(resolveTodoScheduleRailWidth(1244,1440,null)).toBe(300);
  expect(resolveTodoScheduleRailWidth(1024,1024,null)).toBe(240);
  expect(resolveTodoScheduleRailWidth(1244,1440,348)).toBe(348);
});
test('clamps remembered widths so the calendar retains enough space', () => {
  expect(resolveTodoScheduleRailWidth(800,1024,560)).toBe(360);
  expect(resolveTodoScheduleRailWidth(1800,2048,700)).toBe(560);
  expect(resolveTodoScheduleRailWidth(1244,1440,90)).toBe(180);
});

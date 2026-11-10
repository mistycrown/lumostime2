/** @file assistantRuntimeStateService.test.ts @input State lifetimes @output Expiration regressions @updated 2026-11-10 */
import { beforeEach, expect, it } from 'vitest';
import { assistantRuntimeStateService as service } from './assistantRuntimeStateService';
beforeEach(() => localStorage.clear());
it('expires current state after at most six hours', () => {
  const time = Date.now(); service.setState({ text: 'busy' }, time);
  expect(service.getActive(time)?.text).toBe('busy');
  expect(service.getActive(time + 6 * 3600000)).toBeUndefined();
});
it('respects shorter explicit expiry and rejects already expired input', () => {
  const time = Date.now(); service.setState({ text: 'busy', expiresAt: new Date(time + 60000).toISOString() }, time);
  expect(service.getActive(time + 60001)).toBeUndefined();
});

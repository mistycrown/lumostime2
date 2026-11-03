/**
 * @file syncContentTracking.test.ts
 * @input Raw storage snapshots, notification bursts and lifecycle flushes
 * @output Regression coverage for idle audits, bounded delay and cleanup
 * @pos Test (Cloud Sync)
 * @updated 2026-11-03: Covers unchanged audits and writers without change events.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCoalescedSyncCheck, createStorageChangeDetector } from './syncContentTracking';

afterEach(() => vi.useRealTimers());

describe('lightweight storage audit', () => {
  it('detects writes, removals and same-sized key replacement without parsing values', () => {
    const values = new Map([['theme', 'original'], ['legacy', '{not-json']]);
    const storage = {
      get length() { return values.size; },
      key: (index: number) => [...values.keys()][index] ?? null,
      getItem: (key: string) => values.get(key) ?? null
    };
    const changed = createStorageChangeDetector(storage);
    expect(changed()).toBe(false);
    expect(changed()).toBe(false);
    values.set('theme', 'new');
    expect(changed()).toBe(true);
    expect(changed()).toBe(false);
    values.delete('legacy'); values.set('replacement', '{not-json');
    expect(changed()).toBe(true);
    values.delete('theme');
    expect(changed()).toBe(true);
  });
});

describe('coalesced content checks', () => {
  it('performs no work while idle and merges a burst into one trailing check', () => {
    vi.useFakeTimers();
    const check = vi.fn();
    const queue = createCoalescedSyncCheck(check);
    vi.advanceTimersByTime(60_000);
    expect(check).not.toHaveBeenCalled();
    for (let index = 0; index < 20; index += 1) queue.request();
    vi.advanceTimersByTime(199);
    expect(check).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('does not starve continuous edits past the maximum wait', () => {
    vi.useFakeTimers();
    const check = vi.fn();
    const queue = createCoalescedSyncCheck(check);
    for (let index = 0; index < 20; index += 1) {
      queue.request(); vi.advanceTimersByTime(100);
    }
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('flushes before backgrounding and cancels pending work on disposal', () => {
    vi.useFakeTimers();
    const check = vi.fn();
    const queue = createCoalescedSyncCheck(check);
    queue.request(); queue.flush();
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(check).toHaveBeenCalledTimes(1);
    queue.request(); queue.dispose(); queue.request(); queue.flush();
    vi.advanceTimersByTime(5000);
    expect(check).toHaveBeenCalledTimes(1);
  });
});

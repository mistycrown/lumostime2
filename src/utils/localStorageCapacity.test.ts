/**
 * @file localStorageCapacity.test.ts
 * @updated 2026-11-08: Tests privacy-safe identification of fallback duplicates, scenes and daily caches.
 * @input Browser storage inventories with private keys and values
 * @output Coverage for approximate size accounting and safe diagnostic categories
 * @pos Utility test
 * @updated 2026-11-04: Verifies capacity summaries never include stored keys or contents.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLocalStorageCapacitySummary } from './localStorageCapacity';

describe('localStorage capacity summary', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('counts UTF-16 sizes by fixed category without leaking names, paths or values', () => {
    const values = new Map([
      ['lumostime_ai_chat_sessions', 'private conversation 中文'],
      ['lumostime_assistant_memory_v1', 'private memory'],
      ['lumostime_sync_checkpoint_v2:private-destination', 'private hash'],
      ['custom-private-user-email@example.test', 'private token']
    ]);
    vi.stubGlobal('localStorage', { length: values.size, key: (index: number) => [...values.keys()][index],
      getItem: (key: string) => values.get(key) ?? null });
    const summary = getLocalStorageCapacitySummary();
    expect(summary.key_count).toBe(4);
    expect(summary.estimated_bytes).toBe([...values].reduce((bytes, [key, value]) => bytes + (key.length + value.length) * 2, 0));
    expect(summary.groups).toMatchObject({ ai_history: { key_count: 1 }, ai_memory: { key_count: 1 },
      sync_checkpoints: { key_count: 1 }, other: { key_count: 1 } });
    expect(JSON.stringify(summary)).not.toMatch(/private|email|conversation|token|lumostime/);
  });

  it('returns an unavailable summary when browser storage cannot be inspected', () => {
    vi.stubGlobal('localStorage', { get length() { throw new Error('denied'); } });
    expect(getLocalStorageCapacitySummary()).toEqual({ available: false });
  });

  it('distinguishes fallback duplicates, scene records and daily caches without reporting their names', () => {
    const values = new Map([
      ['lumostime_repo:data:todos', 'x'.repeat(1000)],
      ['sceneGroupState', '{}'], ['sceneTimeSlots', '[]'],
      ['principle_random_private-card_2026-11-08', 'private-value']
    ]);
    vi.stubGlobal('localStorage', { length: values.size, key: (index: number) => [...values.keys()][index],
      getItem: (key: string) => values.get(key) ?? null });
    const summary = getLocalStorageCapacitySummary();
    expect(summary.groups).toMatchObject({ repository_fallback: { key_count: 1, largest_entry_estimated_bytes: 2050 },
      scenes: { key_count: 2 }, runtime_caches: { key_count: 1 } });
    expect(JSON.stringify(summary)).not.toMatch(/private|sceneGroupState|todos/);
  });
});

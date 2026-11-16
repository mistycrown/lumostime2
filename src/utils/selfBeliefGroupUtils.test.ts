/**
 * @file selfBeliefGroupUtils.test.ts
 * @input Persisted self-belief groups and group-aware self-belief items
 * @output Regression coverage for group normalization, loading, and filtering
 * @pos Utility Test (Settings)
 * @description Verifies self-belief groups behave like principle groups and keep legacy items ungrouped.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  filterSelfBeliefsByGroup,
  loadSelfBeliefGroups,
  normalizeSelfBeliefGroups,
  SELF_BELIEF_GROUPS_STORAGE_KEY,
  UNGROUPED_SELF_BELIEFS
} from './selfBeliefGroupUtils';

const groups = [{ id: 'identity', name: '身份' }, { id: 'ability', name: '能力' }];
const selfBeliefs = [
  { id: 'a', title: 'A', groupId: 'identity' },
  { id: 'b', title: 'B', groupId: 'ability' },
  { id: 'c', title: 'C' },
  { id: 'd', title: 'D', groupId: 'deleted' }
];

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key)
  });
  localStorage.setItem(SELF_BELIEF_GROUPS_STORAGE_KEY, JSON.stringify(groups));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('self-belief groups', () => {
  it('normalizes groups and safely reads corrupt storage', () => {
    expect(normalizeSelfBeliefGroups([null, {}, { id: ' identity ', name: ' 身份 ' }, groups[0]])).toEqual([groups[0]]);
    expect(loadSelfBeliefGroups()).toEqual(groups);
    localStorage.setItem(SELF_BELIEF_GROUPS_STORAGE_KEY, '{bad');
    expect(loadSelfBeliefGroups()).toEqual([]);
  });

  it('preserves the all-library scope and treats legacy or orphan records as ungrouped', () => {
    expect(filterSelfBeliefsByGroup(selfBeliefs)).toEqual(selfBeliefs);
    expect(filterSelfBeliefsByGroup(selfBeliefs, 'identity', groups)).toEqual([selfBeliefs[0]]);
    expect(filterSelfBeliefsByGroup(selfBeliefs, UNGROUPED_SELF_BELIEFS, groups)).toEqual([selfBeliefs[2], selfBeliefs[3]]);
    expect(filterSelfBeliefsByGroup(selfBeliefs, 'missing', groups)).toEqual([]);
  });
});

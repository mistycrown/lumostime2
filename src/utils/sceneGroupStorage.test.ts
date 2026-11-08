/**
 * @file sceneGroupStorage.test.ts
 * @updated 2026-11-08: Covers quota pressure, read-only fallback and preservation of complete scene groups.
 * @input SceneGroupState reorder helper inputs
 * @output Regression coverage for manual scene-group ordering behavior
 * @description Verifies moving scene groups up and down preserves the active group id while changing the saved group order consumed by manual-mode selectors.
 * @updated 2026-05-11: Added regression coverage for manual scene-group ordering so SceneView quick-switch menus can follow the saved group sequence.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneGroupState } from '../types';
import { loadSceneGroupStateFromStorage, moveSceneGroup, saveSceneGroupStateToStorage } from './sceneGroupStorage';

const buildState = (): SceneGroupState => ({
  version: 1,
  switchMode: 'manual',
  activeGroupId: 'group-b',
  groups: [
    {
      id: 'group-a',
      name: 'Alpha',
      timeSlots: [],
      autoSwitch: { mode: 'disabled' }
    },
    {
      id: 'group-b',
      name: 'Beta',
      timeSlots: [],
      autoSwitch: { mode: 'disabled' }
    },
    {
      id: 'group-c',
      name: 'Gamma',
      timeSlots: [],
      autoSwitch: { mode: 'disabled' }
    }
  ]
});

describe('scene storage under quota pressure', () => {
  let values: Map<string, string>;

  beforeEach(() => {
    values = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: vi.fn((key: string, value: string) => { values.set(key, value); })
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('loads complete groups without rewriting storage even when the legacy mirror is stale and quota is full', () => {
    const state = buildState();
    const raw = JSON.stringify(state);
    values.set('sceneGroupState', raw);
    values.set('sceneTimeSlots', '[]');
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });

    expect(loadSceneGroupStateFromStorage()).toEqual(state);
    expect(values.get('sceneGroupState')).toBe(raw);
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it.each(['missing', 'malformed'])('keeps %s primary data untouched when displaying legacy groups', (kind) => {
    if (kind === 'malformed') values.set('sceneGroupState', '{broken');
    values.set('sceneTimeSlots', '[]');
    const before = new Map(values);
    expect(loadSceneGroupStateFromStorage().groups).toHaveLength(1);
    expect(values).toEqual(before);
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it('does not persist defaults during a first read', () => {
    expect(loadSceneGroupStateFromStorage().groups).toHaveLength(1);
    expect(values.size).toBe(0);
  });

  it('retains the full saved groups when only the optional legacy mirror exceeds quota', () => {
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => {
      if (key === 'sceneTimeSlots') throw new DOMException('full', 'QuotaExceededError');
      values.set(key, value);
    });
    expect(saveSceneGroupStateToStorage(buildState())).toEqual(buildState());
    expect(JSON.parse(values.get('sceneGroupState')!)).toEqual(buildState());
    expect(loadSceneGroupStateFromStorage()).toEqual(buildState());
  });

  it('rejects a failed primary save without touching either saved copy', () => {
    values.set('sceneGroupState', JSON.stringify(buildState()));
    values.set('sceneTimeSlots', '[]');
    const before = new Map(values);
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(() => saveSceneGroupStateToStorage({ ...buildState(), activeGroupId: 'group-c' })).toThrow();
    expect(values).toEqual(before);
  });
});

describe('moveSceneGroup', () => {
  it('moves a middle group upward without changing the active group id', () => {
    const moved = moveSceneGroup(buildState(), 'group-b', 'up');

    expect(moved.activeGroupId).toBe('group-b');
    expect(moved.groups.map(group => group.id)).toEqual(['group-b', 'group-a', 'group-c']);
  });

  it('moves a middle group downward without changing the active group id', () => {
    const moved = moveSceneGroup(buildState(), 'group-b', 'down');

    expect(moved.activeGroupId).toBe('group-b');
    expect(moved.groups.map(group => group.id)).toEqual(['group-a', 'group-c', 'group-b']);
  });

  it('leaves the order unchanged when the requested move is out of bounds', () => {
    const state = buildState();

    expect(moveSceneGroup(state, 'group-a', 'up')).toBe(state);
    expect(moveSceneGroup(state, 'group-c', 'down')).toBe(state);
  });
});

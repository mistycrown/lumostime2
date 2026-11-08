/**
 * @file settingsAssistantContext.test.ts
 * @input Synthetic settings, goals, scene storage and help queries
 * @output Regression coverage for privacy, units, pagination and side-effect-free reads
 * @pos Test (AI Settings Assistant)
 * @updated 2026-11-08: Covers on-demand field projection and explicit read failure states.
 */
import { describe, expect, it, vi } from 'vitest';
import { readSettingsAssistantContext } from './settingsAssistantContext';
import type { SettingsAssistantSnapshot } from '../types/settingsAssistant';

const snapshot = (): SettingsAssistantSnapshot => ({
  ready: true,
  settings: { autocompleteEnabled: false, apiKey: 'secret-key', setAutocompleteEnabled: () => undefined },
  scopes: [{ id: 'reading', name: '阅读', icon: '书', isArchived: false, order: 0, themeColor: '#888888' }],
  goals: [{ id: 'g1', title: '阅读', scopeId: 'reading', metric: 'duration_raw', targetValue: 18000, startDate: '2026-11-08', endDate: '2026-11-14', status: 'active' }]
});

describe('settings assistant context', () => {
  it('projects only the requested safe setting and does not expose secrets or setters', () => {
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'settings.preferences', keys: ['autocompleteEnabled'] }, snapshot);
    expect(result.items).toEqual([{ key: 'autocompleteEnabled', title: '自动补全', available: true, value: false }]);
    expect(JSON.stringify(result)).not.toContain('secret-key');
    expect(result).toMatchObject({ status: 'ok', schemaVersion: 1, truncated: false });
    expect(result.dataRevision).toBeTruthy();
  });

  it('rejects requests for secret fields rather than falling back to all settings', () => {
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'settings.preferences', keys: ['apiKey'] }, snapshot);
    expect(result).toMatchObject({ status: 'error', items: [] });
  });

  it('preserves time-goal values with an explicit seconds unit', () => {
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items', query: '阅读' }, snapshot);
    expect(result.items).toEqual([expect.objectContaining({ targetValue: 18000, targetUnit: 'seconds', scopeName: '阅读' })]);
  });

  it('keeps same-name goal candidates distinct and exposes pagination', () => {
    const getSnapshot = () => ({ ...snapshot(), goals: [snapshot().goals[0], { ...snapshot().goals[0], id: 'g2' }] });
    const first = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items', query: '阅读', limit: 1 }, getSnapshot);
    expect(first).toMatchObject({ totalCount: 2, truncated: true, nextOffset: 1 });
    expect(first.items).toEqual([expect.objectContaining({ id: 'g1' })]);
    const second = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items', offset: 1, limit: 1 }, getSnapshot);
    expect(second.items).toEqual([expect.objectContaining({ id: 'g2' })]);
  });

  it('distinguishes loading, no matches and storage failure', () => {
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items' }, () => ({ ...snapshot(), ready: false })).status).toBe('not_ready');
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items', id: 'missing' }, snapshot).status).toBe('empty');
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.groups' }, snapshot, { getItem: () => { throw new Error('private storage diagnostic'); } })).toMatchObject({ status: 'error', items: [] });
  });

  it('reads scenes without invoking any storage writes and strips private card notes', () => {
    const state = {
      version: 1, switchMode: 'manual', activeGroupId: 's1', groups: [{
        id: 's1', name: '晨间', timeSlots: [{ id: 'slot1', name: '早晨', startTime: '06:00', endTime: '09:00', cards: [
          { id: 'card1', title: '阅读', type: 'timer', frontText: 'private journal', action: { activityId: 'a1' } }
        ] }]
      }]
    };
    const storage = { getItem: vi.fn(() => JSON.stringify(state)), setItem: vi.fn() };
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.groups' }, snapshot, storage);
    expect(result.status).toBe('ok');
    expect(JSON.stringify(result)).not.toContain('private journal');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(result.items).toEqual([expect.objectContaining({ name: '晨间', isStoredActiveGroup: true })]);
  });

  it('uses default/legacy scenes without persisting a migration', () => {
    const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.groups' }, snapshot, storage).status).toBe('ok');
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('finds goal guidance including all six metrics without reading personal data', () => {
    const getSnapshot = vi.fn(snapshot);
    const result = readSettingsAssistantContext({ tool: 'get_help_topic', id: 'goals' }, getSnapshot);
    expect(JSON.stringify(result)).toContain('record_count');
    expect(getSnapshot).not.toHaveBeenCalled();
    expect(readSettingsAssistantContext({ tool: 'search_help', query: '怎么关闭自动补全' }, getSnapshot).items).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'preferences' })]));
  });

  it('returns current state on subsequent reads instead of cached values', () => {
    let current = snapshot();
    const request = { tool: 'read_context', moduleId: 'settings.preferences', keys: ['autocompleteEnabled'] } as const;
    const read = () => readSettingsAssistantContext({ ...request, keys: [...request.keys] }, () => current);
    const before = read();
    current = { ...current, settings: { autocompleteEnabled: true } };
    const after = read();
    expect(before.dataRevision).not.toBe(after.dataRevision);
    expect(after.items).toEqual([expect.objectContaining({ value: true })]);
  });

  it('does not send excessively large query results to the model', () => {
    const getSnapshot = () => ({ ...snapshot(), goals: [{ ...snapshot().goals[0], filterExpression: 'x'.repeat(25000) }] });
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items' }, getSnapshot)).toMatchObject({ status: 'error', truncated: true, items: [] });
  });
});

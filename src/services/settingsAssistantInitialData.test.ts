/**
 * @file settingsAssistantInitialData.test.ts
 * @input Shipped example records, edited examples and new-user context reads
 * @output Verifies local-only classification, omitted defaults and safe default-name reuse
 * @pos Test (Settings Assistant Onboarding)
 * @updated 2026-11-15: Prevents built-in academic examples from becoming personal context.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { INITIAL_GOALS, INITIAL_LOGS } from '../constants';
import { classifySettingsAssistantLogs, normalizeNewUserActivityProposal, personalActivitySetupPreview } from './settingsAssistantInitialData';
import { getActivitySetupProfile } from './activitySetupProfile';
import { readSettingsAssistantContext } from './settingsAssistantContext';
import { defaultActivitySetupState, activitySetupExample } from './__tests__/activitySetupFixtures';
import { buildActivitySetupPlan, materializeActivitySetupChanges } from './activitySetupProposal';
import type { SettingsAssistantSnapshot } from '../types/settingsAssistant';

const initialSnapshot = (): SettingsAssistantSnapshot => ({
  ...defaultActivitySetupState(), settings: { apiKey: 'PRIVATE_KEY' }, goals: structuredClone(INITIAL_GOALS), majorGoals: [], ready: true,
  timeRecordCount: INITIAL_LOGS.length, timeRecordState: classifySettingsAssistantLogs(INITIAL_LOGS), activeTimerCount: 0
});

describe('new-user initial context', () => {
  it('recognizes empty logs and the complete shipped examples locally', () => {
    expect(classifySettingsAssistantLogs([])).toBe('empty');
    expect(classifySettingsAssistantLogs(structuredClone(INITIAL_LOGS).reverse())).toBe('initial');
    expect(getActivitySetupProfile(defaultActivitySetupState().categories, initialSnapshot())).toMatchObject({ isNewUser: true, usage: { timeRecordCount: 0 } });
  });
  it('recognizes examples persisted on a previous day while keeping the fixed-date examples unchanged', () => {
    const logs = structuredClone(INITIAL_LOGS);
    for (const log of logs) if (/^l_(?:today|y|d\d+|extra)_/u.test(log.id)) {
      for (const key of ['startTime', 'endTime'] as const) if (log[key] !== undefined) {
        const date = new Date(log[key]!); date.setDate(date.getDate() - 37); log[key] = date.getTime();
      }
    }
    expect(classifySettingsAssistantLogs(logs)).toBe('initial');
  });
  it.each(['note', 'time', 'duration', 'new-record', 'subset'])('does not mistake modified or personal logs for initial examples: %s', (kind) => {
    const logs = structuredClone(INITIAL_LOGS);
    if (kind === 'note') logs[0].note = '我自己的真实记录';
    if (kind === 'time') logs[0].startTime += 60000;
    if (kind === 'duration') logs[0].duration += 60;
    if (kind === 'new-record') logs[0].id = 'personal';
    if (kind === 'subset') logs.pop();
    expect(classifySettingsAssistantLogs(logs)).toBe('personal');
  });
  it('returns an empty personal structure, scopes and goals without sending default examples or credentials', () => {
    const snapshot = initialSnapshot(); const original = structuredClone(snapshot);
    for (const moduleId of ['setup.structure', 'scopes.catalog', 'goals.structure', 'goals.items'] as const) {
      const result = readSettingsAssistantContext({ tool: 'read_context', moduleId }, () => snapshot);
      expect(result).toMatchObject({ status: 'empty', totalCount: 0, items: [], truncated: false });
      expect(JSON.stringify(result)).not.toMatch(/博士|Q1|百年孤独|PRIVATE_KEY|l_today_1/);
      if (moduleId === 'setup.structure') expect(result.setupProfile).toMatchObject({ isNewUser: true, initialDefaultsOmitted: true });
    }
    expect(snapshot).toEqual(original);
  });
  it('keeps personalized tasks, scopes and goals even when their original ids come from defaults', () => {
    const snapshot = initialSnapshot();
    snapshot.todos![0].note = '真实项目'; snapshot.scopes[0].name = '我的职业'; snapshot.goals[0].targetValue = 12;
    const structure = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'setup.structure' }, () => snapshot);
    expect(structure.items).toContainEqual(expect.objectContaining({ kind: 'todo', id: snapshot.todos![0].id }));
    expect(structure.items).toContainEqual(expect.objectContaining({ kind: 'scope', name: '我的职业' }));
    expect(JSON.stringify(structure)).not.toContain('真实项目');
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'goals.items' }, () => snapshot).items).toHaveLength(1);
  });
  it('preserves real context when tags are customized or logs are personal', () => {
    const snapshot = initialSnapshot(); snapshot.timeRecordState = 'personal';
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'setup.structure' }, () => snapshot).totalCount).toBeGreaterThan(0);
    snapshot.timeRecordState = 'empty'; snapshot.categories![0].name = '我的生活';
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'setup.structure' }, () => snapshot).setupProfile?.isNewUser).toBe(false);
  });
  it('accepts a fresh proposal without hidden default ids and preserves local examples and history references', async () => {
    const state = defaultActivitySetupState(); const original = structuredClone(state);
    const proposal = activitySetupExample();
    const normalized = normalizeNewUserActivityProposal(state, proposal);
    const plan = await buildActivitySetupPlan(state, normalized);
    plan.preview = personalActivitySetupPreview(plan, state);
    expect(plan.preview?.initialDefaultsOmitted).toBe(true);
    expect(JSON.stringify(plan.preview)).not.toContain('博士课题');
    expect(plan.preview?.categories.map((item) => item.name)).toEqual(['学习']);
    const next = materializeActivitySetupChanges(state, plan);
    expect(next.categories.filter((category) => category.id === 'study')).toHaveLength(1);
    expect(next.todos.at(-1)?.linkedActivityId).toBeTruthy();
    expect(materializeActivitySetupChanges(next, plan, true)).toEqual(original);
    expect(state).toEqual(original);
    expect(proposal).toEqual(activitySetupExample());
  });
});

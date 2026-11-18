/**
 * @file settingsAssistantActivitySetup.test.ts
 * @updated 2026-11-18: Checks model-written summaries, bounded text and preparation failure handling.
 * @updated 2026-11-11: Distinguishes the newly enabled goal skill from unsupported tools.
 * @input Scripted onboarding model output and safe context readers
 * @output Skill discovery and proposal-boundary integration coverage
 * @pos Test (Settings Assistant Skills)
 * @updated 2026-11-09: Verifies context prerequisites, privacy and preparation without execution.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { runSettingsAssistantTurn, parseSettingsAssistantStep } from './settingsAssistantService';
import { readSettingsAssistantContext, settingsAssistantResult } from './settingsAssistantContext';
import { activitySetupExample, emptyActivitySetupState } from './__tests__/activitySetupFixtures';
import type { AIDebugExchange } from './aiService';
import type { SettingsAssistantStep, SettingsAssistantSnapshot } from '../types/settingsAssistant';

const readStep: SettingsAssistantStep = { kind: 'read', requests: [
  { tool: 'read_skill', id: 'activity_system' },
  { tool: 'read_context', moduleId: 'setup.structure' },
  { tool: 'read_context', moduleId: 'icons.catalog' }
] };
const proposal: SettingsAssistantStep = { kind: 'proposal', proposal: activitySetupExample() };
const respond = (result: SettingsAssistantStep) => ({ result, debug: {} as AIDebugExchange });
const options = () => ({ message: '一起设置活动体系', history: [], platform: 'web', signal: new AbortController().signal,
  readContext: (request: Parameters<typeof readSettingsAssistantContext>[0]) => request.tool === 'read_context' && request.moduleId === 'icons.catalog'
    ? settingsAssistantResult('icons.catalog', [{ entries: [] }])
    : readSettingsAssistantContext(request, () => ({ ready: true, settings: {}, goals: [], ...emptyActivitySetupState() })) });

describe('activity skill in the settings agent', () => {
  it('returns the model summary only after preparing the plan, without listing the full system', async () => {
    const summary = '已准备新增“阅读”活动，请在下方核对。';
    const step: SettingsAssistantStep = { ...proposal, reply: summary };
    const onProposal = vi.fn(async () => undefined);
    const requestModel = vi.fn().mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(step));
    expect(await runSettingsAssistantTurn({ ...options(), requestModel, onProposal })).toBe(summary);
    expect(onProposal).toHaveBeenCalledOnce();
    const failedModel = vi.fn().mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(step));
    await expect(runSettingsAssistantTurn({ ...options(), requestModel: failedModel,
      onProposal: async () => { throw new Error('方案保存失败'); } })).rejects.toThrow('方案保存失败');
    for (const reply of ['', 'x'.repeat(4001), {}, 1]) {
      expect(() => parseSettingsAssistantStep({ ...proposal, reply })).toThrow();
    }
  });
  it('accepts only the available skill and read-only icon catalog shape', () => {
    expect(parseSettingsAssistantStep(readStep)).toEqual(readStep);
    for (const requests of [[{ tool: 'read_skill', id: 'unknown_skill' }], [{ tool: 'confirm_plan', id: 'a' }], [{ tool: 'read_context', moduleId: 'icons.catalog', query: 'private' }]]) {
      expect(() => parseSettingsAssistantStep({ kind: 'read', requests })).toThrow();
    }
  });

  it('prepares a proposal only after loading the skill, structure and icon catalog', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(proposal));
    const onProposal = vi.fn();
    expect(await runSettingsAssistantTurn({ ...options(), requestModel, onProposal })).toContain('确认后才会保存');
    expect(onProposal).toHaveBeenCalledExactlyOnceWith(activitySetupExample());
    const initial = requestModel.mock.calls[0][0];
    expect(initial.systemPrompt).toContain('activity_system');
    expect(initial.userPrompt).not.toContain('我的阅读与学习体系');
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).results).toHaveLength(3);
  });

  it('rejects premature proposals and feeds the missing prerequisites back to the model', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(respond(proposal)).mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(proposal));
    const onProposal = vi.fn();
    await runSettingsAssistantTurn({ ...options(), requestModel, onProposal });
    expect(onProposal).toHaveBeenCalledOnce();
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).results[0].result.status).toBe('error');
  });

  it('never prepares a proposal when structure is unavailable or the window cannot write', async () => {
    const onProposal = vi.fn();
    const requestModel = vi.fn().mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(proposal)).mockResolvedValue(respond({ kind: 'clarify', reply: '请等待数据加载。' }));
    await runSettingsAssistantTurn({ ...options(), onProposal, requestModel, readContext: (request) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : request.tool, [], { status: 'not_ready' }) });
    expect(onProposal).not.toHaveBeenCalled();
    const unavailable = vi.fn().mockResolvedValueOnce(respond(readStep)).mockResolvedValueOnce(respond(proposal));
    await expect(runSettingsAssistantTurn({ ...options(), requestModel: unavailable })).rejects.toThrow('主应用');
  });

  it('projects structure references and dual icons without task notes or logs', () => {
    const snapshot: SettingsAssistantSnapshot = { ready: true, settings: { apiKey: 'PRIVATE_API_KEY' }, goals: [], ...emptyActivitySetupState(),
      todos: [{ id: 't', title: '阅读', categoryId: 'cat', icon: '📖', uiIcon: 'ui:book', linkedActivityId: 'a', defaultScopeIds: ['s'], isCompleted: false, createdAt: 1, note: 'PRIVATE_NOTE' }] };
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'setup.structure' }, () => snapshot);
    expect(result.items).toContainEqual(expect.objectContaining({ kind: 'todo', activityId: 'a', scopeIds: ['s'], icon: '📖', uiIcon: 'ui:book' }));
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE/);
  });
});

/**
 * @file settingsAssistantService.test.ts
 * @updated 2026-11-18: Expects the v10 change-first proposal profile and cache scope.
 * @updated 2026-11-18: Verifies the model receives instruction policy even with old planning history.
 * @updated 2026-11-11: Verifies goal and achievement proposals require their context reads.
 * @input Scripted model responses and isolated context readers
 * @output Agent-loop regression coverage without network calls or user data
 * @pos Test (AI Settings Assistant)
 * @updated 2026-11-08: Covers tool validation, privacy, result feedback, budgets and cancellation.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
import { parseSettingsAssistantStep, runSettingsAssistantTurn } from './settingsAssistantService';
import { settingsAssistantResult } from './settingsAssistantContext';
import type { AIDebugExchange } from './aiService';
import type { SettingsAssistantRequest, SettingsAssistantStep } from '../types/settingsAssistant';
import { resolveSettingsAssistantPage } from '../constants/settingsAssistantHelp';
import { SETTINGS_ASSISTANT_INSTRUCTION_POLICY } from '../constants/settingsAssistantSkills';

const response = (result: SettingsAssistantStep) => ({ result, debug: {} as AIDebugExchange });
const base = () => ({ message: '自动补全开了吗？', history: [], platform: 'web', signal: new AbortController().signal, readContext: vi.fn(() => settingsAssistantResult('settings.preferences', [{ value: false }])) });

describe('settings assistant read-only contract', () => {
  it.each([
    { kind: 'reply', reply: 'done', toolCalls: [{ toolName: 'create_todo' }] },
    { kind: 'read', requests: [{ tool: 'update_preferences', key: 'autocompleteEnabled', value: false }] },
    { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'secrets' }] },
    { kind: 'reply', reply: 'open', pageIds: ['../../data'] },
    { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'goals.items', limit: 500 }] },
    { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'goals.items', keys: ['secret'] }] },
    { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'settings.preferences', id: 'anything' }] },
    { kind: 'read', requests: [] }
  ])('rejects unsupported or malformed output: %j', (raw) => {
    expect(() => parseSettingsAssistantStep(raw)).toThrow('未执行任何修改');
  });

  it('allows only exact known navigation destinations', () => {
    expect(resolveSettingsAssistantPage('#lumostime-help/preferences')).toMatchObject({ submenu: 'preferences' });
    expect(resolveSettingsAssistantPage('https://example.com/#lumostime-help/preferences')).toBeUndefined();
    expect(resolveSettingsAssistantPage('#lumostime-help/../data')).toBeUndefined();
  });

  it('accepts only the strict goal proposal envelope', () => {
    expect(parseSettingsAssistantStep({ kind: 'goal_proposal', proposal: {
      title: '计划', majorGoals: [], goals: [{ ref: 'one', title: '读书', scopeId: 'life', metric: 'record_count', targetValue: 2, startDate: '2026-01-01', endDate: '2026-12-31' }]
    } }).kind).toBe('goal_proposal');
    expect(() => parseSettingsAssistantStep({ kind: 'goal_proposal', proposal: { title: '计划', goals: [], majorGoals: [], execute: true } })).toThrow('未执行任何修改');
  });
});

describe('settings assistant loop', () => {
  it('sends the explicit-instruction policy before any skill read, including old planning conversations', async () => {
    const options = base();
    const requestModel = vi.fn().mockResolvedValue(response({ kind: 'clarify', reply: '请明确要新增或修改的对象、名称和具体内容。' }));
    const onProposal = vi.fn();
    const onSceneProposal = vi.fn();
    const onGoalProposal = vi.fn();
    const onAchievementProposal = vi.fn();
    await runSettingsAssistantTurn({ ...options, message: '我是自由职业者，你看着帮我规划',
      history: [{ role: 'assistant', content: '我会先了解你的生活安排，再帮你生成一套体系。' }],
      requestModel, onProposal, onSceneProposal, onGoalProposal, onAchievementProposal });
    const sent = requestModel.mock.calls[0][0];
    for (const rule of SETTINGS_ASSISTANT_INSTRUCTION_POLICY) expect(sent.systemPrompt).toContain(rule);
    expect(sent.cacheHint.scope).toBe('settings-assistant-v12');
    expect(JSON.parse(sent.userPrompt).profile.version).toBe(12);
    expect(options.readContext).not.toHaveBeenCalled();
    for (const prepare of [onProposal, onSceneProposal, onGoalProposal, onAchievementProposal]) expect(prepare).not.toHaveBeenCalled();
  });
  it('prepares an achievement proposal only after all required reads', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(response({ kind: 'read', requests: [
      { tool: 'read_skill', id: 'achievement_rules' }, { tool: 'read_context', moduleId: 'achievement.rules' }, { tool: 'read_context', moduleId: 'setup.structure' }
    ] })).mockResolvedValueOnce(response({ kind: 'achievement_proposal', proposal: { title: '规则', rules: [
      { ref: 'r', name: '阅读', effectType: 'earn', targetType: 'activity', targetIds: ['a'], unitAmount: 30, deltaPerUnit: 1 }
    ] } }));
    const onAchievementProposal = vi.fn(async () => undefined);
    const options = { ...base(), readContext: vi.fn((request: SettingsAssistantRequest) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : request.tool, request.tool === 'read_skill' ? [{ id: request.id }] : [])) };
    expect(await runSettingsAssistantTurn({ ...options, requestModel, onAchievementProposal })).toContain('重新计算当前瓶快照');
    expect(onAchievementProposal).toHaveBeenCalledOnce();
  });
  it('dispatches a goal proposal only after skill, hierarchy and scope reads', async () => {
    const requestModel = vi.fn()
      .mockResolvedValueOnce(response({ kind: 'read', requests: [
        { tool: 'read_skill', id: 'goal_breakdown' },
        { tool: 'read_context', moduleId: 'goals.structure' },
        { tool: 'read_context', moduleId: 'scopes.catalog' }
      ] }))
      .mockResolvedValueOnce(response({ kind: 'goal_proposal', proposal: {
        title: '目标方案', majorGoals: [], goals: [{ ref: 'g', title: '读书', scopeId: 'life', metric: 'record_count', targetValue: 3, startDate: '2026-01-01', endDate: '2026-12-31' }]
      } }));
    const onGoalProposal = vi.fn(async () => undefined);
    const options = { ...base(), readContext: vi.fn((request: SettingsAssistantRequest) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : request.tool, request.tool === 'read_skill' ? [{ id: request.id }] : [])) };
    const reply = await runSettingsAssistantTurn({ ...options, requestModel, onGoalProposal });
    expect(reply).toContain('目标拆解方案已准备好');
    expect(onGoalProposal).toHaveBeenCalledOnce();
  });

  it('requires setup structure when goal proposals refer to filters', async () => {
    const requestModel = vi.fn()
      .mockResolvedValueOnce(response({ kind: 'read', requests: [
        { tool: 'read_skill', id: 'goal_breakdown' },
        { tool: 'read_context', moduleId: 'goals.structure' },
        { tool: 'read_context', moduleId: 'scopes.catalog' }
      ] }))
      .mockResolvedValueOnce(response({ kind: 'goal_proposal', proposal: {
        title: '筛选计划', majorGoals: [], goals: [{ ref: 'g', title: '写作', scopeId: 'life', metric: 'duration_raw', targetValue: 3600, startDate: '2026-01-01', endDate: '2026-12-31', filterActivityIds: ['writing'] }]
      } }))
      .mockResolvedValueOnce(response({ kind: 'reply', reply: '先读取对应活动。' }));
    const onGoalProposal = vi.fn(async () => undefined);
    const options = { ...base(), readContext: vi.fn((request: SettingsAssistantRequest) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : request.tool, request.tool === 'read_skill' ? [{ id: request.id }] : [])) };
    await runSettingsAssistantTurn({ ...options, requestModel, onGoalProposal });
    expect(onGoalProposal).not.toHaveBeenCalled();
    expect(JSON.parse(requestModel.mock.calls[2][0].userPrompt).results.at(-1).result.status).toBe('error');
  });

  it('starts with only the directory, then returns requested facts to the model', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(response({ kind: 'read', requests: [{ tool: 'read_context', moduleId: 'settings.preferences', keys: ['autocompleteEnabled'] }] }))
      .mockResolvedValueOnce(response({ kind: 'reply', reply: '当前已关闭自动补全。', pageIds: ['preferences'] }));
    const options = base();
    const result = await runSettingsAssistantTurn({ ...options, requestModel });
    expect(options.readContext).toHaveBeenCalledOnce();
    expect(JSON.parse(requestModel.mock.calls[0][0].userPrompt).results).toEqual([]);
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).results[0].result.items).toEqual([{ value: false }]);
    expect(result).toContain('[交互偏好](#lumostime-help/preferences)');
  });

  it('answers guidance without touching personal configuration', async () => {
    const options = base();
    const requestModel = vi.fn().mockResolvedValue(response({ kind: 'reply', reply: '可以先打开使用指南。', pageIds: ['guide'] }));
    await runSettingsAssistantTurn({ ...options, requestModel });
    expect(options.readContext).not.toHaveBeenCalled();
  });

  it('reports reader failures to the model with no raw error detail', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(response({ kind: 'read', requests: [{ tool: 'read_context', moduleId: 'goals.items' }] }))
      .mockResolvedValueOnce(response({ kind: 'clarify', reply: '目标读取失败，请稍后再试。' }));
    await runSettingsAssistantTurn({ ...base(), readContext: () => { throw new Error('private-secret'); }, requestModel });
    expect(requestModel.mock.calls[1][0].userPrompt).not.toContain('private-secret');
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).results[0].result.status).toBe('error');
  });

  it('bounds repeated queries and stops after the read budget', async () => {
    const options = base();
    const requestModel = vi.fn().mockResolvedValue(response({ kind: 'read', requests: [{ tool: 'get_help_topic', id: 'goals' }] }));
    expect(await runSettingsAssistantTurn({ ...options, requestModel })).toContain('读取上限');
    expect(requestModel).toHaveBeenCalledTimes(5);
    expect(options.readContext).toHaveBeenCalledOnce();
    expect(JSON.parse(requestModel.mock.calls[2][0].userPrompt).results[1].result.status).toBe('rejected_duplicate');
  });

  it('does not read or publish a reply after cancellation', async () => {
    const controller = new AbortController();
    const options = base();
    const requestModel = vi.fn(async () => {
      controller.abort();
      return response({ kind: 'read', requests: [{ tool: 'get_help_topic', id: 'goals' }] });
    });
    await expect(runSettingsAssistantTurn({ ...options, signal: controller.signal, requestModel })).rejects.toMatchObject({ name: 'AbortError' });
    expect(options.readContext).not.toHaveBeenCalled();
  });

  it('rejects writes even when an adapter skips normalization', async () => {
    const options = base();
    const requestModel = vi.fn().mockResolvedValue({ result: { kind: 'read', requests: [{ tool: 'create_goal' }] }, debug: {} });
    await expect(runSettingsAssistantTurn({ ...options, requestModel })).rejects.toThrow('未执行任何修改');
    expect(options.readContext).not.toHaveBeenCalled();
  });
});

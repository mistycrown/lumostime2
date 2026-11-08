/**
 * @file settingsAssistantService.test.ts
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
import type { SettingsAssistantStep } from '../types/settingsAssistant';
import { resolveSettingsAssistantPage } from '../constants/settingsAssistantHelp';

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
});

describe('settings assistant loop', () => {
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

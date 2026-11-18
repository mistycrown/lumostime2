/**
 * @file settingsAssistantProtocol.test.ts
 * @updated 2026-11-18: Repairs non-string proposal replies while allowing concise valid text.
 * @updated 2026-11-15: Covers id-only existing updates and indexed activity-field repair feedback.
 * @input Successful context reads followed by malformed model replies and transport failures
 * @output Bounded schema repair, retained diagnostics and unchanged execution permissions
 * @pos Test (Settings Assistant Protocol)
 * @updated 2026-11-09: Reproduces failure after a complete two-page, seventy-object structure read.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { parseSettingsAssistantStep, runSettingsAssistantTurn, SettingsAssistantProtocolError, type RunSettingsAssistantTurnOptions } from './settingsAssistantService';
import { readSettingsAssistantContext, settingsAssistantResult } from './settingsAssistantContext';
import { settingsAssistantPaginationFixture } from './__tests__/settingsAssistantPaginationFixtures';
import { activitySetupExample } from './__tests__/activitySetupFixtures';
import type { AIDebugExchange } from './aiService';

const debugFor = (output: unknown): AIDebugExchange => ({
  provider: 'openai', transport: 'web-fetch', requestedAt: 'now', completedAt: 'now',
  request: { url: 'https://example.invalid', method: 'POST', headers: {}, body: {} },
  response: { ok: true, status: 200, body: { choices: [{ message: { content: JSON.stringify(output) } }] } }
});
const modelFor = (outputs: unknown[]) => vi.fn<NonNullable<RunSettingsAssistantTurnOptions['requestModel']>>(async (params) => {
  const output = outputs.shift(); const debug = debugFor(output);
  try { return { result: params.normalizeResult(output), debug }; }
  catch (error) { Object.assign(error as object, { debug }); throw error; }
});
const options = () => ({ message: '我是自由职业设计师，请先梳理活动体系。', history: [], platform: 'web', signal: new AbortController().signal,
  readContext: vi.fn(() => settingsAssistantResult('setup.structure', [])) });
const reads = { kind: 'read', requests: [
  { tool: 'read_skill', id: 'activity_system' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'icons.catalog' }
] };

describe('strict settings reply repair', () => {
  it('prepares an id-only existing category without wasting format repair attempts', async () => {
    const existing = { id: 'life', name: '生活', icon: '🏠', uiIcon: 'ui:home', activities: [
      { ref: 'petcare', name: '照顾猫', icon: '🐱', uiIcon: 'ui:pet' }
    ] };
    const requestModel = modelFor([reads, { kind: 'proposal', proposal: { title: '养猫生活', categories: [existing] } }]);
    const onProposal = vi.fn(); const onOutputValidation = vi.fn();
    await runSettingsAssistantTurn({ ...options(), requestModel, onProposal, onOutputValidation,
      readContext: (request) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : 'read_skill', [{}]) });
    expect(onProposal).toHaveBeenCalledOnce();
    expect(onProposal.mock.calls[0][0].categories[0]).toMatchObject({ id: 'life', ref: 'life' });
    expect(onOutputValidation).not.toHaveBeenCalled();
    expect(requestModel).toHaveBeenCalledTimes(2);
  });

  it('feeds an indexed missing-ref error back to the model before preparing a corrected proposal', async () => {
    const proposal = activitySetupExample();
    const { ref: omitted, ...newScope } = proposal.scopes[0];
    const requestModel = modelFor([reads, { kind: 'proposal', proposal: { ...proposal, scopes: [newScope] } }, { kind: 'proposal', proposal }]);
    const onProposal = vi.fn();
    await runSettingsAssistantTurn({ ...options(), requestModel, onProposal,
      readContext: (request) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : 'read_skill', [{}]) });
    const repair = JSON.parse(requestModel.mock.calls[2][0].userPrompt);
    expect(repair.outputValidation.expected).toContain('scopes[0].ref');
    expect(repair.outputValidation.expected).toContain('新增对象必须提供唯一 ref');
    expect(onProposal).toHaveBeenCalledExactlyOnceWith(proposal);
  });

  it('keeps completed two-page reads and the failed raw reply while correcting unexpected top-level fields', async () => {
    const snapshot = settingsAssistantPaginationFixture();
    snapshot.categories!.forEach((category, index) => { category.activities = category.activities.slice(0, index < 2 ? 5 : 4); });
    snapshot.todoCategories = Array.from({ length: 6 }, (_, i) => ({ ...snapshot.todoCategories![0], id: `tc-${i}` }));
    snapshot.todos = Array.from({ length: 26 }, (_, i) => ({ ...snapshot.todos![0], id: `t-${i}` }));
    snapshot.autoLinkRules = Array.from({ length: 2 }, (_, i) => ({ id: `rule-${i}`, activityId: 'act-0-0', scopeId: `scope-${i}` }));
    const readContext = vi.fn((request) => request.tool === 'read_context' && request.moduleId === 'icons.catalog'
      ? settingsAssistantResult('icons.catalog', [{ entries: [] }]) : readSettingsAssistantContext(request, () => snapshot));
    const invalid = { kind: 'clarify', reply: '先讨论生活角色。', counts: { activity: 26 } };
    const requestModel = modelFor([reads, invalid, { kind: 'clarify', reply: '已完整读取26项活动和26项待办。请问近期最重要的项目是什么？' }]);
    const onExchange = vi.fn(); const onOutputValidation = vi.fn(); const onProposal = vi.fn();
    await expect(runSettingsAssistantTurn({ ...options(), readContext, requestModel, onExchange, onOutputValidation, onProposal })).resolves.toContain('26项活动');
    expect(requestModel).toHaveBeenCalledTimes(3); expect(readContext).toHaveBeenCalledTimes(4);
    const before = JSON.parse(requestModel.mock.calls[1][0].userPrompt); const repair = JSON.parse(requestModel.mock.calls[2][0].userPrompt);
    expect(repair.results).toEqual(before.results); expect(repair.readBudgetRemaining).toBe(before.readBudgetRemaining);
    expect(repair.results[1].result).toMatchObject({ totalCount: 70, retrievedCount: 70, readPages: 2, truncated: false,
      countsByKind: { category: 6, activity: 26, scope: 4, todoCategory: 6, todo: 26, autoLink: 2 } });
    expect(repair.outputValidation).toMatchObject({ path: '$', willRetry: true });
    expect(onExchange.mock.calls[1][0]).toEqual(debugFor(invalid)); expect(onExchange).toHaveBeenCalledTimes(3);
    expect(onOutputValidation).toHaveBeenCalledOnce(); expect(onProposal).not.toHaveBeenCalled();
    expect(requestModel.mock.calls[2][0].userPrompt).not.toContain('PRIVATE');
  });

  it('reports the exact invalid request field and never dispatches any part of an invalid batch', async () => {
    const h = options(); const requestModel = modelFor([
      { kind: 'read', requests: [{ tool: 'get_help_topic', id: 'goals' }, { tool: 'read_context', moduleId: 'setup.structure', limit: 100 }] },
      { kind: 'reply', reply: '先按目录允许的范围读取。' }
    ]);
    await runSettingsAssistantTurn({ ...h, requestModel });
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).outputValidation.path).toBe('requests[1].limit');
    expect(h.readContext).not.toHaveBeenCalled();
  });

  it('repairs an invalid proposal format before invoking the preview callback', async () => {
    const invalid = { kind: 'proposal', proposal: activitySetupExample(), reply: { text: '请确认' } };
    const requestModel = modelFor([reads, invalid, { kind: 'proposal', proposal: activitySetupExample() }]);
    const onProposal = vi.fn();
    await runSettingsAssistantTurn({ ...options(), requestModel, onProposal,
      readContext: (request) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : 'read_skill', [{}]) });
    expect(onProposal).toHaveBeenCalledExactlyOnceWith(activitySetupExample());
  });

  it('repairs missing reply text without accepting an alias or stringifying an object', async () => {
    expect(() => parseSettingsAssistantStep({ kind: 'clarify', reply: { questions: ['项目？'] } })).toThrow(SettingsAssistantProtocolError);
    const requestModel = modelFor([{ kind: 'clarify' }, { kind: 'clarify', reply: '近期有哪些项目？' }]);
    await expect(runSettingsAssistantTurn({ ...options(), requestModel })).resolves.toBe('近期有哪些项目？');
    expect(JSON.parse(requestModel.mock.calls[1][0].userPrompt).outputValidation.path).toBe('reply');
  });

  it('shares two repair attempts across the whole turn and stops without executing unsupported tools', async () => {
    const h = options(); const onProposal = vi.fn(); const onOutputValidation = vi.fn();
    const requestModel = modelFor(Array.from({ length: 4 }, () => ({ kind: 'read', requests: [{ tool: 'delete_activity' }] })));
    await expect(runSettingsAssistantTurn({ ...h, requestModel, onProposal, onOutputValidation })).rejects.toThrow('已停止自动纠正');
    expect(requestModel).toHaveBeenCalledTimes(3); expect(h.readContext).not.toHaveBeenCalled(); expect(onProposal).not.toHaveBeenCalled();
    expect(onOutputValidation.mock.calls.at(-1)![0]).toMatchObject({ attempt: 3, willRetry: false });
  });

  it('does not consume read rounds for format repairs even on the last response', async () => {
    const read = (id: string) => ({ kind: 'read', requests: [{ tool: 'get_help_topic', id }] });
    const requestModel = modelFor([read('a'), read('b'), read('c'), read('d'), { kind: 'clarify' }, { kind: 'reply', reply: '读取完成。' }]);
    await expect(runSettingsAssistantTurn({ ...options(), requestModel })).resolves.toBe('读取完成。');
    expect(requestModel).toHaveBeenCalledTimes(6);
    expect(JSON.parse(requestModel.mock.calls[5][0].userPrompt).readBudgetRemaining).toBe(0);
  });

  it('does not renew the repair budget after valid reads in later rounds', async () => {
    const invalid = { kind: 'read', requests: [{ tool: 'delete_activity' }] };
    const read = (id: string) => ({ kind: 'read', requests: [{ tool: 'get_help_topic', id }] });
    const h = options(); const requestModel = modelFor([invalid, read('a'), invalid, read('b'), invalid]);
    await expect(runSettingsAssistantTurn({ ...h, requestModel })).rejects.toThrow('已停止自动纠正');
    expect(requestModel).toHaveBeenCalledTimes(5); expect(h.readContext).toHaveBeenCalledTimes(2);
  });

  it('keeps transport failure diagnostics and does not retry authorization or network errors', async () => {
    const debug = { ...debugFor(null), response: { ok: false, status: 401, body: { error: 'unauthorized' } } };
    const error = Object.assign(new Error('unauthorized'), { debug });
    const requestModel = vi.fn().mockRejectedValue(error); const onExchange = vi.fn(); const onOutputValidation = vi.fn();
    await expect(runSettingsAssistantTurn({ ...options(), requestModel, onExchange, onOutputValidation })).rejects.toBe(error);
    expect(requestModel).toHaveBeenCalledOnce(); expect(onExchange).toHaveBeenCalledExactlyOnceWith(debug);
    expect(onOutputValidation).not.toHaveBeenCalled();
  });

  it('does not retry a valid proposal rejected by historical-data protection', async () => {
    const requestModel = modelFor([reads, { kind: 'proposal', proposal: activitySetupExample() }]);
    const onProposal = vi.fn().mockRejectedValue(new Error('历史统计引用冲突'));
    await expect(runSettingsAssistantTurn({ ...options(), requestModel, onProposal,
      readContext: (request) => settingsAssistantResult(request.tool === 'read_context' ? request.moduleId : 'read_skill', [{}]) })).rejects.toThrow('历史统计');
    expect(requestModel).toHaveBeenCalledTimes(2); expect(onProposal).toHaveBeenCalledOnce();
  });

  it('honors cancellation after invalid output without issuing a repair request', async () => {
    const controller = new AbortController(); const onExchange = vi.fn();
    const requestModel = vi.fn(async (params) => { controller.abort(); return { result: params.normalizeResult({ kind: 'execute' }), debug: debugFor(null) }; });
    await expect(runSettingsAssistantTurn({ ...options(), signal: controller.signal, requestModel, onExchange })).rejects.toMatchObject({ name: 'AbortError' });
    expect(requestModel).toHaveBeenCalledOnce(); expect(onExchange).not.toHaveBeenCalled();
  });

  it('checks cancellation again immediately before a repair request', async () => {
    const controller = new AbortController(); const requestModel = modelFor([{ kind: 'execute' }]);
    await expect(runSettingsAssistantTurn({ ...options(), signal: controller.signal, requestModel,
      onProgress: () => controller.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    expect(requestModel).toHaveBeenCalledOnce();
  });
});

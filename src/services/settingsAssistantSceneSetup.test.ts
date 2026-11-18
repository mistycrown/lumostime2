/**
 * @file settingsAssistantSceneSetup.test.ts
 * @updated 2026-11-18: Reproduces boundary edits on the shipped default group using model output.
 * @input Scripted scene skill reads and proposal output
 * @output Exact skill gating, scene structure privacy and preparation-only coverage
 * @pos Test (Settings Assistant Skills)
 * @updated 2026-11-09: Verifies the scene workflow cannot reuse another skill as authorization.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { runSettingsAssistantTurn, parseSettingsAssistantStep } from './settingsAssistantService';
import { readSettingsAssistantContext, settingsAssistantResult } from './settingsAssistantContext';
import { sceneSetupExample, sceneSetupState, sceneSetupStructure } from './__tests__/sceneSetupFixtures';
import type { AIDebugExchange } from './aiService';
import type { SettingsAssistantStep } from '../types/settingsAssistant';
import { buildSceneSetupPlan, SceneSetupProposalError } from './sceneSetupProposal';
import { readSceneSetupState } from './sceneSetupCommands';
const respond = (result: SettingsAssistantStep) => ({ result, debug: {} as AIDebugExchange });
const first: SettingsAssistantStep = { kind: 'read', requests: [{ tool: 'read_skill', id: 'time_blocks' }, { tool: 'read_context', moduleId: 'setup.structure' }, { tool: 'read_context', moduleId: 'scenes.structure' }] };
const second: SettingsAssistantStep = { kind: 'read', requests: [{ tool: 'read_context', moduleId: 'icons.catalog' }] };
const proposal: SettingsAssistantStep = { kind: 'scene_proposal', proposal: sceneSetupExample() };
const options = () => ({ message: '设置工作日时间块', history: [], platform: 'web', signal: new AbortController().signal,
  readContext: (request: Parameters<typeof readSettingsAssistantContext>[0]) => request.tool === 'read_context' && request.moduleId === 'icons.catalog'
    ? settingsAssistantResult('icons.catalog', [{ entries: [] }])
    : readSettingsAssistantContext(request, () => ({ ready: true, goals: [], settings: {}, ...sceneSetupStructure() }), { getItem: (key) => key === 'sceneGroupState' ? JSON.stringify(sceneSetupState()) : null }) });

describe('scene skill runtime', () => {
  it.each(['with-reply', 'without-reply', 'only-changed-times'])('prepares the default morning boundary edit: %s', async (variant) => {
    const storage = { getItem: () => null };
    const scenes = readSceneSetupState(storage);
    const structure = sceneSetupStructure();
    const reply = '已准备调整早晨与上午的分界，请核对预览。';
    const morning = { id: 'morning', name: '早晨', icon: '🌅', startTime: '0600', endTime: '0800' };
    const forenoon = { id: 'forenoon', name: '上午', icon: '☀️', startTime: '0800', endTime: '1200' };
    const timeSlots = variant === 'only-changed-times'
      ? [{ id: 'morning', endTime: '0800' }, { id: 'forenoon', startTime: '0800' }]
      : variant === 'without-reply'
        ? [{ ...morning, uiIcon: 'ui:home' }, { ...forenoon, uiIcon: 'ui:study' }]
        : [morning, forenoon];
    const modelOutput = { kind: 'scene_proposal', ...(variant === 'with-reply' ? { reply } : {}), proposal: {
      title: '调整早晨与上午的时间段', groups: [{ id: 'scene-group-default',
        ...(variant === 'only-changed-times' ? {} : { name: '默认分组' }), timeSlots }]
    } };
    const requestModel = vi.fn().mockResolvedValueOnce(respond(first)).mockResolvedValueOnce(respond(second))
      .mockResolvedValue({ result: modelOutput });
    const prepare = vi.fn((raw: unknown) => buildSceneSetupPlan({ scenes, structure }, raw));
    const result = await runSettingsAssistantTurn({ ...options(), requestModel, onSceneProposal: async (raw) => { await prepare(raw); },
      readContext: (request) => request.tool === 'read_context' && request.moduleId === 'icons.catalog'
        ? settingsAssistantResult('icons.catalog', [{ entries: [] }])
        : readSettingsAssistantContext(request, () => ({ ready: true, goals: [], settings: {}, ...structure }), storage) });
    expect(result).toBe(variant === 'with-reply' ? reply : '时间块场景方案已准备好，请查看下方预览。确认后才会保存。');
    expect(requestModel).toHaveBeenCalledTimes(3);
    expect(prepare).toHaveBeenCalledOnce();
    const [plan] = await Promise.all(prepare.mock.results.map((call) => call.value));
    const slotUpdates = variant === 'without-reply' ? [{ uiIcon: 'ui:home' }, { uiIcon: 'ui:study' }] : [{}, {}];
    const original = scenes.groups[0];
    expect(plan.changes[0].after).toEqual({ ...original, timeSlots: [
      { ...original.timeSlots[0], ...slotUpdates[0], endTime: '08:00' },
      { ...original.timeSlots[1], ...slotUpdates[1], startTime: '08:00' },
      ...original.timeSlots.slice(2)
    ] });
    expect(plan.switching.after).toEqual(plan.switching.before);
  });

  it('feeds proposal validation failures back to the model for correction without executing', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(respond(first)).mockResolvedValueOnce(respond(second)).mockResolvedValue(respond(proposal));
    const onSceneProposal = vi.fn().mockRejectedValueOnce(new SceneSetupProposalError('上午与睡眠时间重叠')).mockResolvedValueOnce(undefined);
    await runSettingsAssistantTurn({ ...options(), requestModel, onSceneProposal });
    expect(onSceneProposal).toHaveBeenCalledTimes(2);
    expect(JSON.parse(requestModel.mock.calls[3][0].userPrompt).results.at(-1).result.error).toContain('重叠');
  });
  it('loads the skill and four prerequisite modules before preparing, without execution tools', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(respond(first)).mockResolvedValueOnce(respond(second)).mockResolvedValueOnce(respond(proposal));
    const onSceneProposal = vi.fn(); const onProposal = vi.fn();
    expect(await runSettingsAssistantTurn({ ...options(), requestModel, onSceneProposal, onProposal })).toContain('确认后才会保存');
    expect(onSceneProposal).toHaveBeenCalledExactlyOnceWith(sceneSetupExample()); expect(onProposal).not.toHaveBeenCalled();
    expect(JSON.parse(requestModel.mock.calls[2][0].userPrompt).results).toHaveLength(4);
  });

  it('blocks a scene proposal when only the activity skill was read', async () => {
    const other: SettingsAssistantStep = { ...first, requests: [{ tool: 'read_skill', id: 'activity_system' }, ...first.requests.slice(1)] };
    const requestModel = vi.fn().mockResolvedValueOnce(respond(other)).mockResolvedValueOnce(respond(second)).mockResolvedValueOnce(respond(proposal)).mockResolvedValue(respond({ kind: 'clarify', reply: '还需要加载时间块技能。' }));
    const onSceneProposal = vi.fn(); await runSettingsAssistantTurn({ ...options(), requestModel, onSceneProposal });
    expect(onSceneProposal).not.toHaveBeenCalled();
    expect(JSON.parse(requestModel.mock.calls[3][0].userPrompt).results.at(-1).result.status).toBe('error');
  });

  it('does not prepare after cancellation or in a read-only widget window', async () => {
    const requestModel = vi.fn().mockResolvedValueOnce(respond(first)).mockResolvedValueOnce(respond(second)).mockResolvedValueOnce(respond(proposal));
    await expect(runSettingsAssistantTurn({ ...options(), requestModel })).rejects.toThrow('主应用');
    expect(() => parseSettingsAssistantStep({ kind: 'scene_proposal', proposal: sceneSetupExample(), confirm: true })).toThrow();
  });

  it('paginates scene/card ids without reading private text or launch metadata', () => {
    const state = sceneSetupState(); state.groups[0].timeSlots.push({ id: 's', name: '上午', icon: '📖', startTime: '09:00', endTime: '10:00', cards: [
      { id: 'c', type: 'timer', title: '阅读', icon: '📖', uiIcon: 'ui:book', frontText: 'PRIVATE_NOTE', referencedAnswer: 'PRIVATE_REVIEW', action: { type: 'startTimer', activityId: 'reading', categoryId: 'cat', appPackageName: 'PRIVATE_APP' } }
    ] });
    const storage = { getItem: vi.fn((key) => key === 'sceneGroupState' ? JSON.stringify(state) : null), setItem: vi.fn() };
    const snapshot = () => ({ ready: true, goals: [], settings: {}, ...sceneSetupStructure() });
    const page = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.structure', offset: 2, limit: 1 }, snapshot, storage);
    expect(page).toMatchObject({ status: 'ok', totalCount: 3 });
    expect(page.items).toEqual([expect.objectContaining({ id: 'c', slotId: 's', action: expect.objectContaining({ activityId: 'reading' }) })]);
    expect(JSON.stringify(page)).not.toContain('PRIVATE'); expect(storage.setItem).not.toHaveBeenCalled();
    expect(readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.structure' }, snapshot, { getItem: () => '{invalid' })).toMatchObject({ status: 'error', items: [] });
  });

  it('offers the actual editable card targets without principle text or automatic checks', () => {
    const storage = { getItem: (key: string) => key === 'lumostime_principles'
      ? JSON.stringify([{ id: 'p', title: '专注眼前', frontText: 'PRIVATE_FRONT', backText: 'PRIVATE_BACK', groupId: 'group' }])
      : key === 'lumostime_principle_groups' ? JSON.stringify([{ id: 'group', name: '专注' }]) : null };
    const result = readSettingsAssistantContext({ tool: 'read_context', moduleId: 'scenes.cardTargets' }, () => ({
      ready: true, goals: [], settings: {}, ...sceneSetupStructure(),
      checkTemplates: [{ id: 'check', title: '习惯', enabled: true, isDaily: true, order: 1,
        items: [{ id: 'water', content: '喝水', manualMode: 'count' }, { id: 'auto', content: '自动日课', type: 'auto' },
          { id: 'disabled', content: '已停用', enabled: false }] }],
      reviewTemplates: [{ id: 'review', title: '日回顾', isDailyTemplate: true, isSystem: true, order: 1, syncToTimeline: false,
        questions: [{ id: 'q', question: '学了什么', type: 'text' }] }]
    }), storage);
    expect(result.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'manualCheck', id: 'water', manualMode: 'count' }),
      expect.objectContaining({ kind: 'reviewQuestion', id: 'q', sourceType: 'dailyReview' }),
      expect.objectContaining({ kind: 'principle', id: 'p', groupId: 'group' }),
      expect.objectContaining({ kind: 'principleGroup', id: 'group' })
    ]));
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE_|"id":"auto"|"id":"disabled"/);
  });
});

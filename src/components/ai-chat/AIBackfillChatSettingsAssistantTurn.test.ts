/**
 * @file AIBackfillChatSettingsAssistantTurn.test.ts
 * @updated 2026-11-22: Covers errors before a model exchange callback.
 * @updated 2026-11-16: Tests manual migration approval and exclusion of private transaction snapshots.
 * @updated 2026-11-15: Tests explicit confirmation, ambiguous discussion and current-plan binding.
 * @updated 2026-11-09: Keeps invalid model output and validation details in the foreground debug viewer.
 * @updated 2026-11-09: Covers prepared plan references and bounded local proposal history.
 * @input Deferred read-only runtime replies and shared foreground lifecycle state
 * @output Regression coverage for duplicate submission and cancellation/retry races
 * @pos Test (AI Settings Assistant Lifecycle)
 * @updated 2026-11-08: Ensures late cancelled requests cannot clear a newer request with the same reply id.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../services/settingsAssistantService', () => ({ runSettingsAssistantTurn: vi.fn() }));
import { runSettingsAssistantTurn } from '../../services/settingsAssistantService';
import { runSettingsAssistantChatTurn } from './AIBackfillChatSettingsAssistantTurn';
import type { AIChatSession } from './AIBackfillChatShared';
import type { ActivitySetupExecution, ActivitySetupPlan } from '../../types/activitySetup';
import type { SceneSetupPlan } from '../../types/sceneSetup';

const resolvers: ((value: string) => void)[] = [];
const fixture = () => {
  let session: AIChatSession = {
    id: 'session', title: '设置助手', createdAt: 1, updatedAt: 1, personaId: 'default', contextCacheEnabled: true,
    templateMeta: { templateType: 'settings_assistant', stage: 'ready' },
    messages: [{ id: 'reply', role: 'assistant', content: '请求失败', tone: 'error', createdAt: 1 }]
  };
  let activeId: string | null = null;
  let loading = false;
  const options: Parameters<typeof runSettingsAssistantChatTurn>[0] = {
    session, text: '查看设置', retryOptions: { replaceMessageId: 'reply', retrySourceUserMessageId: 'user' },
    activeRequestRef: { current: null }, conversationHistoryCache: new Map(), buildRetryConversationHistory: () => [],
    mutateSession: (_id, update) => { session = update(session); },
    replacePendingWithResult: vi.fn(), readContext: vi.fn(), platform: 'web', debugMode: false,
    setActiveRequestId: (value) => { activeId = typeof value === 'function' ? value(activeId) : value; },
    setIsLoading: (value) => { loading = value; }, setInputText: vi.fn(), setIsHistoryPanelOpen: vi.fn(),
    setIsPersonaPanelOpen: vi.fn(), getRetryableAIErrorMessage: String
  };
  return { options, getLoading: () => loading, getActiveId: () => activeId };
};

beforeEach(() => {
  resolvers.length = 0;
  vi.mocked(runSettingsAssistantTurn).mockReset().mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
});

describe('settings assistant foreground lifecycle', () => {
  it('keeps inspectable error details if a request fails before any exchange callback', async () => {
    const { options } = fixture(); options.debugMode = true;
    vi.mocked(runSettingsAssistantTurn).mockRejectedValueOnce(new Error('request preparation failed'));
    await runSettingsAssistantChatTurn(options);
    expect(vi.mocked(options.replacePendingWithResult).mock.calls.at(-1)?.[3]).toMatchObject({
      tone: 'error', debugSections: [{ label: '设置助手 · 请求失败', blocks: expect.arrayContaining([
        expect.objectContaining({ label: '异常信息', content: expect.stringContaining('request preparation failed') })
      ]) }]
    });
  });
  it('waits for the initial-data choice before messages or model calls and blocks duplicate sends', async () => {
    const { options } = fixture();
    let choose: (profile: NonNullable<typeof options.setupProfile> | null) => void = () => undefined;
    options.beforeStart = () => new Promise((resolve) => { choose = resolve; });
    vi.mocked(runSettingsAssistantTurn).mockResolvedValueOnce('开始设置');
    const pending = runSettingsAssistantChatTurn(options);
    await runSettingsAssistantChatTurn(options);
    expect(runSettingsAssistantTurn).not.toHaveBeenCalled(); expect(options.setInputText).not.toHaveBeenCalled();
    const profile = { isDefaultTagSystem: false, isNewUser: false, onboardingCandidate: false, usage: { timeRecordCount: 0, activeTimerCount: 0, timeRecordState: 'empty' as const }, basis: '本机选择', guidance: '已清空' };
    choose(profile); await pending;
    expect(runSettingsAssistantTurn).toHaveBeenCalledOnce();
    expect(vi.mocked(runSettingsAssistantTurn).mock.calls[0][0].setupProfile).toEqual(profile);
  });
  it('does not call AI or consume input when the initial-data choice is dismissed', async () => {
    const { options } = fixture(); options.beforeStart = async () => null;
    await runSettingsAssistantChatTurn(options);
    expect(runSettingsAssistantTurn).not.toHaveBeenCalled(); expect(options.setInputText).not.toHaveBeenCalled();
  });
  const reviewedPlan = (): ActivitySetupPlan => ({ id: 'reviewed', version: 1, skillId: 'activity_system', title: '完整讨论方案', createdAt: 1,
    baseRevision: 'revision', status: 'pending', changes: [], summary: [], rulesBefore: [], rulesAfter: [] });
  it('executes only the latest reviewed plan on explicit confirmation without another model call', async () => {
    const { options } = fixture(); options.text = '确认执行';
    options.session.messages = [{ id: 'draft', role: 'assistant', content: '完整方案和拟删除清单', createdAt: 1, activitySetupPlanId: 'reviewed' }];
    options.loadProposal = vi.fn(async () => reviewedPlan());
    options.confirmProposal = vi.fn(async (): Promise<ActivitySetupExecution> => ({ plan: { ...reviewedPlan(), status: 'applied' }, state: { categories: [], scopes: [], todos: [], todoCategories: [], autoLinkRules: [] }, status: 'applied', message: '已设置完整体系。' }));
    await runSettingsAssistantChatTurn(options);
    expect(options.confirmProposal).toHaveBeenCalledExactlyOnceWith('reviewed');
    expect(runSettingsAssistantTurn).not.toHaveBeenCalled();
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', expect.any(String), '已设置完整体系。', { activitySetupPlanId: 'reviewed' });
  });
  it('requires the manual migration checkbox instead of treating chat confirmation as migration consent', async () => {
    const { options } = fixture(); options.text = '确认执行';
    options.session.messages = [{ id: 'draft', role: 'assistant', content: '迁移方案', createdAt: 1, activitySetupPlanId: 'reviewed' }];
    options.loadProposal = vi.fn(async () => ({ ...reviewedPlan(), migrationReview: { operations: ['移动跑步'], impacts: [{ label: '历史记录', count: 2 }], filters: [] } }));
    options.confirmProposal = vi.fn();
    await runSettingsAssistantChatTurn(options);
    expect(options.confirmProposal).not.toHaveBeenCalled(); expect(runSettingsAssistantTurn).not.toHaveBeenCalled();
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', expect.any(String), expect.stringContaining('勾选确认'), { activitySetupPlanId: 'reviewed' });
  });
  it('shares migration impact with the model without sharing the private transaction history', async () => {
    const { options } = fixture(); options.text = '这次迁移会影响哪些数据？';
    options.session.messages = [{ id: 'draft', role: 'assistant', content: '迁移方案', createdAt: 1, activitySetupPlanId: 'reviewed' }];
    options.loadProposal = vi.fn(async (): Promise<ActivitySetupPlan> => ({ ...reviewedPlan(), migrationReview: { operations: ['移动跑步'], impacts: [{ label: '历史记录', count: 2 }], filters: [] },
      migrationTransaction: { before: [{ kind: 'data', key: 'logs', label: '历史记录', value: [{ note: 'PRIVATE_MIGRATION_HISTORY' }] }], after: [] } }));
    vi.mocked(runSettingsAssistantTurn).mockImplementationOnce(async (runtime) => {
      expect(runtime.reviewedActivityPlan?.migrationReview?.impacts).toEqual([{ label: '历史记录', count: 2 }]);
      expect(JSON.stringify(runtime.reviewedActivityPlan)).not.toContain('PRIVATE_MIGRATION_HISTORY');
      expect(JSON.stringify(runtime.history)).not.toContain('PRIVATE_MIGRATION_HISTORY');
      return '会迁移2条历史引用。';
    });
    await runSettingsAssistantChatTurn(options);
  });
  it('keeps ambiguous confirmation with requested changes in discussion and supplies the complete prior draft', async () => {
    const { options } = fixture(); options.text = '确认，但是先不要删除阅读';
    options.session.messages = [{ id: 'draft', role: 'assistant', content: '完整方案', createdAt: 1, activitySetupPlanId: 'reviewed' }];
    options.loadProposal = vi.fn(async () => reviewedPlan()); options.confirmProposal = vi.fn();
    vi.mocked(runSettingsAssistantTurn).mockResolvedValueOnce('我们先调整方案。');
    await runSettingsAssistantChatTurn(options);
    expect(options.confirmProposal).not.toHaveBeenCalled();
    expect(vi.mocked(runSettingsAssistantTurn).mock.calls[0][0].reviewedActivityPlan).toMatchObject({ id: 'reviewed', status: 'pending' });
  });
  it('does not approve an older plan after the latest assistant message asks a different question', async () => {
    const { options } = fixture(); options.text = '确认';
    options.session.messages.unshift({ id: 'old', role: 'assistant', content: '旧方案', createdAt: 0, activitySetupPlanId: 'reviewed' });
    options.loadProposal = vi.fn(async () => reviewedPlan()); options.confirmProposal = vi.fn();
    vi.mocked(runSettingsAssistantTurn).mockResolvedValueOnce('请说明要确认的方案。');
    await runSettingsAssistantChatTurn(options);
    expect(options.confirmProposal).not.toHaveBeenCalled(); expect(runSettingsAssistantTurn).toHaveBeenCalledOnce();
  });
  it('retains a failed exchange and correction details when the runtime eventually fails', async () => {
    const { options } = fixture(); options.debugMode = true;
    const exchange = { response: { ok: true, body: { choices: [{ message: { content: '{"kind":"unknown"}' } }] } } } as never;
    vi.mocked(runSettingsAssistantTurn).mockImplementationOnce(async (runtime) => {
      runtime.onExchange!(exchange);
      runtime.onOutputValidation!({ path: 'kind', expected: '合法类型', attempt: 3, willRetry: false });
      throw new Error('格式纠正失败');
    });
    await runSettingsAssistantChatTurn(options);
    const result = vi.mocked(options.replacePendingWithResult).mock.calls.at(-1)![3]!;
    expect(result.tone).toBe('error');
    expect(result.debugSections).toMatchObject([
      { label: '设置助手 · 模型调用', exchange },
      { label: '设置助手 · 回复格式校验', blocks: [{ label: '已停止纠正' }] }
    ]);
  });
  it('attaches scene plans and provides local operation status for later scene discussion', async () => {
    const { options } = fixture();
    options.session.messages.unshift({ id: 'scene-old', role: 'assistant', content: '场景方案', createdAt: 1, sceneSetupPlanId: 'previous-scene' });
    options.loadSceneProposal = vi.fn(async () => ({ id: 'previous-scene', title: '工作日', status: 'applied', summary: [] } as unknown as SceneSetupPlan));
    options.prepareSceneProposal = vi.fn(async () => ({ id: 'new-scene' } as SceneSetupPlan));
    vi.mocked(runSettingsAssistantTurn).mockImplementationOnce(async (runtime) => {
      expect(runtime.history.at(-1)?.content).toContain('applied'); await runtime.onSceneProposal!({} as never); return '请确认场景';
    });
    await runSettingsAssistantChatTurn(options);
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', 'reply', '请确认场景', { debugSections: [], sceneSetupPlanId: 'new-scene' });
  });
  it('attaches prepared plan ids and provides recent saved proposal status to the next turn', async () => {
    const { options } = fixture();
    options.session.messages.unshift({ id: 'old', role: 'assistant', content: '方案预览', createdAt: 1, activitySetupPlanId: 'previous' });
    options.loadProposal = vi.fn(async () => ({ id: 'previous', title: '旧方案', status: 'cancelled', summary: [] } as unknown as ActivitySetupPlan));
    options.prepareProposal = vi.fn(async () => ({ id: 'new-plan' } as ActivitySetupPlan));
    vi.mocked(runSettingsAssistantTurn).mockImplementationOnce(async (runtime) => {
      expect(runtime.history.at(-1)?.content).toContain('cancelled');
      await runtime.onProposal!({} as never);
      return '请确认方案';
    });
    await runSettingsAssistantChatTurn(options);
    expect(options.prepareProposal).toHaveBeenCalledOnce();
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', 'reply', '请确认方案', { debugSections: [], activitySetupPlanId: 'new-plan' });
  });
  it('does not submit twice before React applies its loading state', async () => {
    const { options } = fixture();
    const pending = runSettingsAssistantChatTurn(options);
    await runSettingsAssistantChatTurn(options);
    expect(runSettingsAssistantTurn).toHaveBeenCalledOnce();
    resolvers[0]('查询完成');
    await pending;
  });

  it('leaves a replacement request intact when a cancelled request resolves late', async () => {
    const { options, getLoading, getActiveId } = fixture();
    const old = runSettingsAssistantChatTurn(options);
    options.activeRequestRef.current!.controller.abort();
    options.activeRequestRef.current = null;
    const current = runSettingsAssistantChatTurn(options);
    const newController = options.activeRequestRef.current!.controller;
    resolvers[0]('旧回复');
    await old;
    expect(options.activeRequestRef.current?.controller).toBe(newController);
    expect(getLoading()).toBe(true);
    expect(getActiveId()).toBe('reply');
    expect(options.replacePendingWithResult).not.toHaveBeenCalled();
    resolvers[1]('新回复');
    await current;
    expect(options.replacePendingWithResult).toHaveBeenCalledWith('session', 'reply', '新回复', { debugSections: [] });
    expect(options.activeRequestRef.current).toBeNull();
    expect(getLoading()).toBe(false);
  });
});

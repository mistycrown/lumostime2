/**
 * @file AIBackfillChatSettingsAssistant.test.ts
 * @updated 2026-11-22: Verifies local debug commands bypass model routing.
 * @updated 2026-11-18: Checks instruction examples and first-use guidance in the actual session greeting.
 * @updated 2026-11-09: Verifies the greeting introduces confirmed setup proposals.
 * @input Settings-template session creation, persistence and send routing
 * @output Regression coverage for template isolation and refresh restoration
 * @pos Test (AI Settings Assistant Integration)
 * @updated 2026-11-08: Verifies ordinary command handlers cannot execute in settings-template turns.
 */
import { describe, expect, it, vi } from 'vitest';
import { useAIBackfillChatSend } from './useAIBackfillChatSend';
import { useAIBackfillChatSessionCommandHandlers } from './useAIBackfillChatSessionCommandHandlers';
import { createDefaultSession, DEFAULT_AI_PERSONAS, normalizePersistedSessions } from './AIBackfillChatInitialization';
import { updateWeeklyReviewTemplateStageInSessions } from './AIBackfillChatSessionHelpers';
import { useAIBackfillChatResultHandlers } from './useAIBackfillChatResultHandlers';
import type { AIChatSession } from './AIBackfillChatShared';

describe('settings assistant template integration', () => {
  it.each(['/debug', '/debug on', '/debug off'])('handles %s locally before settings-assistant model routing', async input => {
    const session = createDefaultSession(DEFAULT_AI_PERSONAS[0].id, { templateMeta: { templateType: 'settings_assistant', stage: 'ready' } });
    const run = vi.fn();
    const handleDebugCommand = vi.fn(() => true);
    await useAIBackfillChatSend({ activeSession: session, handleSettingsAssistantTurn: run, handleDebugCommand })(input);
    expect(handleDebugCommand).toHaveBeenCalledWith(input, undefined);
    expect(run).not.toHaveBeenCalled();
  });
  it('keeps the prepared plan reference through actual result replacement and session restoration', () => {
    let session = createDefaultSession(DEFAULT_AI_PERSONAS[0].id);
    const handlers = useAIBackfillChatResultHandlers({
      isOpenRef: { current: true }, replaceMessage: (_sessionId, _messageId, message) => { session.messages = [message]; },
      setExpandedDreamUpdateMessageIds: vi.fn(), refreshAssistantMemorySnapshot: vi.fn()
    });
    handlers.replacePendingWithResult(session.id, 'reply', '请确认方案', { activitySetupPlanId: 'setup-plan', sceneSetupPlanId: 'scene-plan' });
    const [restored] = normalizePersistedSessions(JSON.parse(JSON.stringify([session])), DEFAULT_AI_PERSONAS, () => '2026-11-09');
    expect(restored.messages[0].activitySetupPlanId).toBe('setup-plan');
    expect(restored.messages[0].sceneSetupPlanId).toBe('scene-plan');
    expect(restored.messages[0].appliedActions).toBeUndefined();
  });
  it('creates a named template with an opening reply and restores its type after reload', () => {
    let sessions = [createDefaultSession(DEFAULT_AI_PERSONAS[0].id)];
    let activeId = '';
    const handlers = useAIBackfillChatSessionCommandHandlers({
      activeSession: sessions[0], isLoading: false,
      setSessions: (update) => { sessions = typeof update === 'function' ? update(sessions) : update; },
      setActiveSessionId: (id) => { activeId = id as string; },
      setIsNewSessionDialogOpen: vi.fn(), setIsHistoryPanelOpen: vi.fn(),
      setIsHomeView: vi.fn(), setInputText: vi.fn()
    } as unknown as Parameters<typeof useAIBackfillChatSessionCommandHandlers>[0]);
    handlers.handleCreateSettingsAssistantSession();
    expect(sessions[0]).toMatchObject({ title: '设置助手', templateMeta: { templateType: 'settings_assistant', stage: 'ready' } });
    expect(sessions[0].messages[0].content).toContain('确认后设置');
    expect(sessions[0].messages[0].content).toContain('明确说明对象和具体内容');
    expect(sessions[0].messages[0].content).toContain('不会根据身份或泛泛讨论自动设计体系');
    expect(sessions[0].messages[0].content).toContain('0900—1130');
    expect(sessions[0].messages[0].content).toContain('首次发送时');
    expect(activeId).toBe(sessions[0].id);
    const restored = normalizePersistedSessions(JSON.parse(JSON.stringify(sessions)), DEFAULT_AI_PERSONAS, () => '2026-11-08');
    expect(restored[0].templateMeta).toEqual({ templateType: 'settings_assistant', stage: 'ready' });
  });

  it.each(['+待办 买书', '+补记 刚才阅读一小时', 'dream', '叙事', '小报', '关闭自动补全'])('routes %s exclusively to the settings assistant', async (input) => {
    const session = createDefaultSession(DEFAULT_AI_PERSONAS[0].id, { templateMeta: { templateType: 'settings_assistant', stage: 'ready' } });
    const run = vi.fn();
    const ordinary = vi.fn(() => { throw new Error('Ordinary command must not run'); });
    const send = useAIBackfillChatSend({
      activeSession: session, isStopActionVisible: false, handleSettingsAssistantTurn: run,
      handleDebugCommand: ordinary, handleQuickAddTodo: ordinary, handleQuickAddBackfill: ordinary,
      extractQuickAddTodoDescription: ordinary, prepareForegroundTurn: ordinary,
      applyUnifiedToolCalls: ordinary, runOrdinaryForegroundTurn: ordinary
    });
    await send(input);
    expect(run).toHaveBeenCalledWith(session, input, undefined);
    expect(ordinary).not.toHaveBeenCalled();
  });

  it('preserves retry options on the isolated route', async () => {
    const session = createDefaultSession(DEFAULT_AI_PERSONAS[0].id, { templateMeta: { templateType: 'settings_assistant', stage: 'ready' } });
    const run = vi.fn();
    const retry = { replaceMessageId: 'reply1', retrySourceUserMessageId: 'user1' };
    await useAIBackfillChatSend({ activeSession: session, handleSettingsAssistantTurn: run })('查看目标', retry);
    expect(run).toHaveBeenCalledWith(session, '查看目标', retry);
  });

  it('does not corrupt a settings template through a review-stage update', () => {
    const session: AIChatSession = createDefaultSession(DEFAULT_AI_PERSONAS[0].id, { templateMeta: { templateType: 'settings_assistant', stage: 'ready' } });
    const updated = updateWeeklyReviewTemplateStageInSessions([session], session.id, 'select_range');
    expect(updated[0].templateMeta).toEqual(session.templateMeta);
  });

  it('keeps ordinary-chat routing available', async () => {
    const debugCommand = vi.fn(() => true);
    const run = vi.fn();
    await useAIBackfillChatSend({ activeSession: createDefaultSession(DEFAULT_AI_PERSONAS[0].id), handleDebugCommand: debugCommand, handleSettingsAssistantTurn: run })('debug');
    expect(debugCommand).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
  });

  it('retains the existing monthly-review stage reset behavior', () => {
    const session = createDefaultSession(DEFAULT_AI_PERSONAS[0].id, {
      templateMeta: { templateType: 'monthly_review', stage: 'select_range', pendingWriteIntent: true }
    });
    expect(updateWeeklyReviewTemplateStageInSessions([session], session.id, 'ready')[0].templateMeta)
      .toMatchObject({ templateType: 'monthly_review', stage: 'ready', pendingWriteIntent: false });
  });
});

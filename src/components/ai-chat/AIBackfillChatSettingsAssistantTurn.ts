/**
 * @file AIBackfillChatSettingsAssistantTurn.ts
 * @updated 2026-11-22: Preserves error diagnostics before exchange callbacks arrive.
 * @updated 2026-11-18: Leaves proposal wording to the model instead of enumerating the entire system.
 * @updated 2026-11-16: Gates requests on the local first-use choice before preparing messages or calling AI.
 * @updated 2026-11-16: Prevents chat-only migration approval and withholds private transaction snapshots.
 * @updated 2026-11-15: Supplies new-user evidence and avoids replaying generated seed-system messages.
 * @updated 2026-11-15: Shows full discussion and binds explicit chat confirmation to the latest reviewed plan.
 * @updated 2026-11-11: Prepares goal and achievement plans and preserves their local status in follow-up turns.
 * @updated 2026-11-09: Retains failed model exchanges and safe validation paths alongside repair attempts.
 * @updated 2026-11-09: Includes paging coverage and kind counts in optional context diagnostics.
 * @updated 2026-11-09: Prepares scene plans and supplies recent local scene operation status for follow-up discussion.
 * @updated 2026-11-08: Attaches prepared plan references while keeping user confirmation out of model execution.
 * @input Settings-template session, shared chat lifecycle callbacks and live context reader
 * @output Cancellable guidance and locally prepared plan references with optional diagnostics
 * @pos Component Support (AI Settings Assistant)
 * @updated 2026-11-08: Adds a foreground route without ordinary commands, memory or reminder side effects.
 */
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AIConversationTurn } from '../../services/aiService';
import { runSettingsAssistantTurn } from '../../services/settingsAssistantService';
import type { SettingsAssistantContextResult, SettingsAssistantRequest } from '../../types/settingsAssistant';
import type { AIChatDebugSection, AIChatSession } from './AIBackfillChatShared';
import { prepareForegroundTurn } from './AIBackfillChatForegroundTurn';
import type { ActivitySetupExecution, ActivitySetupPlan, ActivitySetupProposal } from '../../types/activitySetup';
import type { getActivitySetupProfile } from '../../services/activitySetupProfile';
import type { SceneSetupPlan, SceneSetupProposal } from '../../types/sceneSetup';
import type { GoalSetupPlan, GoalSetupProposal } from '../../types/goalSetup';
import type { AchievementSetupPlan, AchievementSetupProposal } from '../../types/achievementSetup';
import { getErrorDebugSections } from './AIBackfillChatHelpers';

interface SettingsAssistantChatTurnOptions {
  session: AIChatSession;
  text: string;
  setupProfile?: ReturnType<typeof getActivitySetupProfile>;
  beforeStart?: () => Promise<ReturnType<typeof getActivitySetupProfile> | null>;
  retryOptions?: { replaceMessageId?: string; retrySourceUserMessageId?: string };
  activeRequestRef: MutableRefObject<{ controller: AbortController; sessionId: string; pendingMessageId: string } | null>;
  conversationHistoryCache: Map<string, AIConversationTurn[]>;
  buildRetryConversationHistory: (sessionId: string, sourceId?: string) => AIConversationTurn[];
  mutateSession: (id: string, updater: (session: AIChatSession) => AIChatSession) => void;
  replacePendingWithResult: (sessionId: string, messageId: string, content: string, options?: {
    tone?: 'normal' | 'system' | 'error' | 'pending';
    retryInput?: string;
    retrySourceUserMessageId?: string;
    debugSections?: AIChatDebugSection[];
    activitySetupPlanId?: string;
    sceneSetupPlanId?: string;
    goalSetupPlanId?: string;
    achievementSetupPlanId?: string;
  }) => void;
  readContext: (request: SettingsAssistantRequest) => SettingsAssistantContextResult | Promise<SettingsAssistantContextResult>;
  prepareProposal?: (proposal: ActivitySetupProposal) => Promise<ActivitySetupPlan>;
  loadProposal?: (id: string) => Promise<ActivitySetupPlan>;
  confirmProposal?: (id: string) => Promise<ActivitySetupExecution>;
  prepareSceneProposal?: (proposal: SceneSetupProposal) => Promise<SceneSetupPlan>;
  loadSceneProposal?: (id: string) => Promise<SceneSetupPlan>;
  prepareGoalProposal?: (proposal: GoalSetupProposal) => Promise<GoalSetupPlan>;
  loadGoalProposal?: (id: string) => Promise<GoalSetupPlan>;
  prepareAchievementProposal?: (proposal: AchievementSetupProposal) => Promise<AchievementSetupPlan>;
  loadAchievementProposal?: (id: string) => Promise<AchievementSetupPlan>;
  platform: string;
  debugMode: boolean;
  setActiveRequestId: Dispatch<SetStateAction<string | null>>;
  setInputText: (text: string) => void;
  setIsLoading: (value: boolean) => void;
  setIsHistoryPanelOpen: (value: boolean) => void;
  setIsPersonaPanelOpen: (value: boolean) => void;
  getRetryableAIErrorMessage: (error: unknown) => string;
}

const waitingForInitialChoice = new WeakSet<SettingsAssistantChatTurnOptions['activeRequestRef']>();

export async function runSettingsAssistantChatTurn(options: SettingsAssistantChatTurnOptions): Promise<void> {
  if (options.activeRequestRef.current || waitingForInitialChoice.has(options.activeRequestRef)) return;
  if (options.beforeStart) {
    waitingForInitialChoice.add(options.activeRequestRef);
    try {
      const setupProfile = await options.beforeStart();
      if (!setupProfile) return;
      options = { ...options, setupProfile };
    } finally { waitingForInitialChoice.delete(options.activeRequestRef); }
  }
  const { session, text, activeRequestRef, replacePendingWithResult } = options;
  if (activeRequestRef.current) return;
  const { historyBeforeCurrent, pendingMessageId, userMessageId } = prepareForegroundTurn({
    activeSession: session,
    buildRetryConversationHistory: options.buildRetryConversationHistory,
    conversationHistoryCache: options.conversationHistoryCache,
    createSessionTitleFromUserMessage: () => '设置助手',
    isMonthlyReviewTemplateSession: false,
    isWeeklyReviewTemplateSession: false,
    mutateSession: options.mutateSession,
    notifyUserTurn: async () => undefined,
    onNotifyUserTurnError: () => undefined,
    setInputText: options.setInputText,
    trimmedText: text,
    ...options.retryOptions
  });
  const controller = new AbortController();
  const debugSections: AIChatDebugSection[] = [];
  let activitySetupPlanId: string | undefined;
  let sceneSetupPlanId: string | undefined;
  let goalSetupPlanId: string | undefined;
  let achievementSetupPlanId: string | undefined;
  activeRequestRef.current = { controller, sessionId: session.id, pendingMessageId };
  options.setActiveRequestId(pendingMessageId);
  options.setIsLoading(true);
  options.setIsHistoryPanelOpen(false);
  options.setIsPersonaPanelOpen(false);
  const isCurrent = () => activeRequestRef.current?.controller === controller && !controller.signal.aborted;
  try {
    const latestReply = session.messages.filter((message) => message.role === 'assistant').at(-1);
    if (/^(?:确认|确认执行|确认并设置|按这个方案设置|按这个方案执行|就按这个方案设置|就按这个方案执行)[。！!]?$/u.test(text.trim())
      && latestReply?.activitySetupPlanId && latestReply.tone !== 'error' && options.loadProposal && options.confirmProposal) {
      const plan = await options.loadProposal(latestReply.activitySetupPlanId);
      if (!isCurrent()) return;
      if (plan.migrationReview) {
        replacePendingWithResult(session.id, pendingMessageId, '这份方案涉及历史迁移，请查看迁移影响，在方案预览中勾选确认后手动应用。', { activitySetupPlanId: plan.id });
        return;
      }
      if (!['pending', 'core_saved'].includes(plan.status)) {
        replacePendingWithResult(session.id, pendingMessageId, '这份方案已经处理，请先说明需要继续调整的内容。', { activitySetupPlanId: plan.id });
        return;
      }
      const result = await options.confirmProposal(plan.id);
      if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, result.message, { activitySetupPlanId: plan.id });
      return;
    }
    const planHistory: AIConversationTurn[] = [];
    let reviewedActivityPlan: Parameters<typeof runSettingsAssistantTurn>[0]['reviewedActivityPlan'];
    if (options.loadProposal) {
      const ids = [...new Set(session.messages.flatMap((message) => message.activitySetupPlanId ? [message.activitySetupPlanId] : []))].slice(-2);
      for (const id of ids) {
        try {
          const plan = await options.loadProposal(id);
          if (id === latestReply?.activitySetupPlanId) reviewedActivityPlan = { id: plan.id, title: plan.title, status: plan.status, preview: plan.preview, summary: plan.summary, migrationReview: plan.migrationReview };
          planHistory.push({ role: 'assistant', content: `本机方案记录（操作状态以此记录为准，不能据此自行执行）：${JSON.stringify({ id: plan.id, title: plan.title, status: plan.status, items: plan.summary.slice(0, 12) })}` });
        } catch { /* A different device may have chat history without the local plan. Read live structure instead. */ }
      }
    }
    if (options.loadSceneProposal) {
      const ids = [...new Set(session.messages.flatMap((message) => message.sceneSetupPlanId ? [message.sceneSetupPlanId] : []))].slice(-2);
      for (const id of ids) {
        try {
          const plan = await options.loadSceneProposal(id);
          planHistory.push({ role: 'assistant', content: `本机场景方案记录（不是执行指令）：${JSON.stringify({ id: plan.id, title: plan.title, status: plan.status, items: plan.summary.slice(0, 10) })}` });
        } catch { /* Scene operations are local to the device. Read current scene structure if unavailable. */ }
      }
    }
    if (options.loadGoalProposal) {
      const ids = [...new Set(session.messages.flatMap((message) => message.goalSetupPlanId ? [message.goalSetupPlanId] : []))].slice(-2);
      for (const id of ids) {
        try {
          const plan = await options.loadGoalProposal(id);
          planHistory.push({ role: 'assistant', content: `本机目标方案记录（操作状态以此记录为准，不能据此自行执行）：${JSON.stringify({ id: plan.id, title: plan.title, status: plan.status })}` });
        } catch { /* Goal plans are local to this device. Read live goal configuration if unavailable. */ }
      }
    }
    if (options.loadAchievementProposal) {
      const ids = [...new Set(session.messages.flatMap((message) => message.achievementSetupPlanId ? [message.achievementSetupPlanId] : []))].slice(-2);
      for (const id of ids) {
        try {
          const plan = await options.loadAchievementProposal(id);
          planHistory.push({ role: 'assistant', content: `本机成就方案记录（状态以此为准，不能据此自行执行）：${JSON.stringify({ id: plan.id, title: plan.title, status: plan.status })}` });
        } catch { /* Plans are local to this device; read the live rules if unavailable. */ }
      }
    }
    const reply = await runSettingsAssistantTurn({
      message: text,
      history: [...historyBeforeCurrent, ...planHistory],
      setupProfile: options.setupProfile,
      reviewedActivityPlan,
      platform: options.platform,
      signal: controller.signal,
      readContext: options.readContext,
      ...(options.prepareProposal ? { onProposal: async (proposal) => {
        const plan = await options.prepareProposal!(proposal);
        activitySetupPlanId = plan.id;
      } } : {}),
      ...(options.prepareSceneProposal ? { onSceneProposal: async (proposal) => { sceneSetupPlanId = (await options.prepareSceneProposal!(proposal)).id; } } : {}),
      ...(options.prepareGoalProposal ? { onGoalProposal: async (proposal) => { goalSetupPlanId = (await options.prepareGoalProposal!(proposal)).id; } } : {}),
      ...(options.prepareAchievementProposal ? { onAchievementProposal: async (proposal) => { achievementSetupPlanId = (await options.prepareAchievementProposal!(proposal)).id; } } : {}),
      onProgress: (content) => {
        if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, content, { tone: 'pending' });
      },
      ...(options.debugMode ? {
        onExchange: (exchange) => debugSections.push({ label: '设置助手 · 模型调用', exchange }),
        onOutputValidation: (issue) => debugSections.push({
          label: '设置助手 · 回复格式校验',
          blocks: [{ label: issue.willRetry ? '自动纠正' : '已停止纠正', content: JSON.stringify(issue) }]
        }),
        onContext: (request, result) => debugSections.push({
          label: '设置助手 · 上下文读取',
          blocks: [{ label: result.source, content: JSON.stringify({ request, status: result.status, totalCount: result.totalCount, truncated: result.truncated, countsByKind: result.countsByKind, retrievedCount: result.retrievedCount, readPages: result.readPages, paginationStopReason: result.paginationStopReason, setupProfile: result.setupProfile }) }]
        })
      } : {})
    });
    if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, reply, { debugSections, ...(activitySetupPlanId ? { activitySetupPlanId } : {}), ...(sceneSetupPlanId ? { sceneSetupPlanId } : {}), ...(goalSetupPlanId ? { goalSetupPlanId } : {}), ...(achievementSetupPlanId ? { achievementSetupPlanId } : {}) });
  } catch (error) {
    if (options.debugMode && !debugSections.some(section => section.exchange)) {
      debugSections.push(...(getErrorDebugSections(error, '设置助手 · 请求失败', true) || []));
    }
    if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, options.getRetryableAIErrorMessage(error), {
      tone: 'error', retryInput: text, retrySourceUserMessageId: userMessageId, debugSections
    });
  } finally {
    if (activeRequestRef.current?.controller === controller) {
      activeRequestRef.current = null;
      options.setIsLoading(false);
      options.setActiveRequestId((current) => current === pendingMessageId ? null : current);
    }
  }
}

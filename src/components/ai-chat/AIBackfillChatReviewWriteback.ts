/**
 * @file AIBackfillChatReviewWriteback.ts
 * @updated 2026-11-22: Adds in-place retry support for failed daily-newspaper writebacks.
 * @updated 2026-11-22: Removes duplicate full conversation history from daily newspaper writeback requests.
 * @updated 2026-11-22: Retains request debug sections on failed review and newspaper writebacks when debug mode is enabled.
 * @input Review writeback sessions, prepared day/week/month data, and modal orchestration callbacks
 * @output Shared async runners for daily, weekly, and monthly AI narrative writeback flows
 * @pos Component Support (AI Integration)
 * @description Moves the long review-writeback async flows out of AIBackfillChatModal while preserving the same pending-message, review-persistence, and retry/error behavior.
 * @updated 2026-06-07: Added weekly/monthly newspaper writeback runners so periodic AI newspapers can persist and render dedicated result cards like the daily flow.
 * @updated 2026-05-17: Daily review and newspaper writeback flows now preserve provider reasoning summaries so the generated result message can render the same collapsible thinking block as ordinary chat.
 * @updated 2026-05-15: Extracted daily, weekly, and monthly narrative writeback runners from AIBackfillChatModal.
 * @updated 2026-09-23: Uses resolved template metadata types for writeback callbacks.
 */
import { aiService, type AIConversationTurn } from '../../services/aiService';
import { dailyNewspaperService } from '../../services/dailyNewspaperService';
import { dailyReviewTemplateService } from '../../services/dailyReviewTemplateService';
import { monthlyNewspaperService } from '../../services/monthlyNewspaperService';
import { monthlyReviewTemplateService } from '../../services/monthlyReviewTemplateService';
import { weeklyNewspaperService } from '../../services/weeklyNewspaperService';
import { weeklyReviewTemplateService } from '../../services/weeklyReviewTemplateService';
import { parseNarrative } from '../../utils/narrativeUtils';
import type { DailyReview, MonthlyReview, WeeklyReview } from '../../types';
import type { AssistantMemory, AssistantReasoningSummary, AssistantTurnStateContext } from '../../types/assistant';
import type {
  AIChatDailyNewspaperRetry,
  AIChatDailyNewspaperWritebackResult,
  AIChatDailyReviewWritebackResult,
  AIChatDebugSection,
  AIChatDreamUpdateCard,
  AIChatMemoryUpdateSection,
  AIChatMonthlyNewspaperWritebackResult,
  AIChatMonthlyReviewWritebackResult,
  AIChatPersona,
  AIChatSession,
  AIChatWeeklyNewspaperWritebackResult,
  AIChatWeeklyReviewWritebackResult,
  ChatTone
} from './AIBackfillChatShared';
import type { AppliedChatAction } from '../../services/assistantActionExecutor';
import type { WeeklyReviewTemplateSessionMeta } from '../../services/weeklyReviewTemplateService';
import type { MonthlyReviewTemplateSessionMeta } from '../../services/monthlyReviewTemplateService';

type AddToast = (type: 'success' | 'error' | 'info', message: string) => void;
type WeeklyReviewTemplateResolvedMeta = Required<Pick<WeeklyReviewTemplateSessionMeta, 'weekStartDate' | 'weekEndDate' | 'selectedRangeLabel' | 'methodId' | 'methodLabel'>>;
type MonthlyReviewTemplateResolvedMeta = Required<Pick<MonthlyReviewTemplateSessionMeta, 'monthStartDate' | 'monthEndDate' | 'selectedRangeLabel' | 'methodId' | 'methodLabel'>>;

interface ActiveRequestState {
  controller: AbortController;
  pendingMessageId: string;
  sessionId: string;
}

interface ReplacePendingResultOptions {
  appliedActions?: AppliedChatAction[];
  dailyNewspaperRetry?: AIChatDailyNewspaperRetry;
  dailyNewspaperWriteback?: AIChatDailyNewspaperWritebackResult;
  dailyReviewWriteback?: AIChatDailyReviewWritebackResult;
  debugSections?: AIChatDebugSection[];
  displayParts?: string[];
  dreamRetryYearMonth?: string;
  dreamUpdates?: AIChatDreamUpdateCard[];
  memoryUpdates?: AIChatMemoryUpdateSection[];
  monthlyNewspaperWriteback?: AIChatMonthlyNewspaperWritebackResult;
  monthlyReviewWriteback?: AIChatMonthlyReviewWritebackResult;
  reasoning?: AssistantReasoningSummary;
  reminderUpdates?: string[];
  retryInput?: string;
  retrySourceUserMessageId?: string;
  tone?: ChatTone;
  weeklyNewspaperWriteback?: AIChatWeeklyNewspaperWritebackResult;
  weeklyReviewWriteback?: AIChatWeeklyReviewWritebackResult;
}

interface ReviewWritebackRunnerBase {
  activeRequestRef: { current: ActiveRequestState | null };
  addToast: AddToast;
  buildConversationHistory: (session: AIChatSession) => AIConversationTurn[];
  buildPersonaPrompt: (persona: AIChatPersona) => string;
  debugMode: boolean;
  getErrorDebugSections: (error: unknown, label: string, enabled: boolean) => AIChatDebugSection[] | undefined;
  getConversationSummary: (sessionId: string) => string;
  getRetryableAIErrorMessage: (error: unknown) => string;
  isAbortError: (error: unknown) => boolean;
  mutateSession: (sessionId: string, updater: (session: AIChatSession) => AIChatSession) => void;
  replacePendingWithResult: (
    sessionId: string,
    pendingMessageId: string,
    content: string,
    options?: ReplacePendingResultOptions
  ) => void;
  resolveSessionPersona: (session: AIChatSession) => AIChatPersona;
  setInputText: (value: string) => void;
  setIsHistoryPanelOpen: (value: boolean) => void;
  setIsLoading: (value: boolean) => void;
  setIsPersonaPanelOpen: (value: boolean) => void;
}

interface WeeklyWritebackOptions extends ReviewWritebackRunnerBase {
  params: {
    createdReview: boolean;
    mergeMode: 'create' | 'overwrite';
    weekDataText: string;
    weeklyReview: WeeklyReview;
  };
  resolveTemplateMeta: (session: AIChatSession) => WeeklyReviewTemplateResolvedMeta | null;
  session: AIChatSession;
  setWeeklyReviews: (updater: (reviews: WeeklyReview[]) => WeeklyReview[]) => void;
  updateWeeklyReviewTemplateStage: (
    sessionId: string,
    stage: WeeklyReviewTemplateSessionMeta['stage'],
    pendingWriteIntent?: boolean
  ) => void;
}

interface DailyWritebackOptions extends ReviewWritebackRunnerBase {
  params: {
    createdReview: boolean;
    dailyReview: DailyReview;
    dayDataText: string;
    mergeMode: 'create' | 'overwrite';
  };
  session: AIChatSession;
  setDailyReviewWritebackConfirmation: (value: null) => void;
  setDailyReviews: (updater: (reviews: DailyReview[]) => DailyReview[]) => void;
}

interface DailyNewspaperWritebackOptions extends ReviewWritebackRunnerBase {
  assistantMemoryEnabled: boolean;
  applyUnifiedToolCalls: (toolCalls: any[], sourceText: string) => AppliedChatAction[];
  buildDreamContext: (query?: string) => string | undefined;
  buildForegroundAssistantMemory: () => AssistantMemory;
  buildForegroundAssistantReminderSummary: () => string | undefined;
  buildStateContext: (date: Date, reminderSummary?: string) => AssistantTurnStateContext;
  params: {
    createdReview: boolean;
    dailyReview: DailyReview;
    dayDataText: string;
    mergeMode: 'create' | 'overwrite';
    replaceMessageId?: string;
  };
  session: AIChatSession;
  setDailyNewspaperWritebackConfirmation: (value: null) => void;
  setDailyReviews: (updater: (reviews: DailyReview[]) => DailyReview[]) => void;
}

interface MonthlyWritebackOptions extends ReviewWritebackRunnerBase {
  params: {
    createdReview: boolean;
    mergeMode: 'create' | 'overwrite';
    monthDataText: string;
    monthlyReview: MonthlyReview;
  };
  resolveTemplateMeta: (session: AIChatSession) => MonthlyReviewTemplateResolvedMeta | null;
  session: AIChatSession;
  setMonthlyReviews: (updater: (reviews: MonthlyReview[]) => MonthlyReview[]) => void;
  updateWeeklyReviewTemplateStage: (
    sessionId: string,
    stage: WeeklyReviewTemplateSessionMeta['stage'],
    pendingWriteIntent?: boolean
  ) => void;
}

interface WeeklyNewspaperWritebackOptions extends ReviewWritebackRunnerBase {
  params: {
    createdReview: boolean;
    mergeMode: 'create' | 'overwrite';
    weekDataText: string;
    weeklyReview: WeeklyReview;
  };
  session: AIChatSession;
  setWeeklyNewspaperWritebackConfirmation: (value: null) => void;
  setWeeklyReviews: (updater: (reviews: WeeklyReview[]) => WeeklyReview[]) => void;
}

interface MonthlyNewspaperWritebackOptions extends ReviewWritebackRunnerBase {
  params: {
    createdReview: boolean;
    mergeMode: 'create' | 'overwrite';
    monthDataText: string;
    monthlyReview: MonthlyReview;
  };
  session: AIChatSession;
  setMonthlyNewspaperWritebackConfirmation: (value: null) => void;
  setMonthlyReviews: (updater: (reviews: MonthlyReview[]) => MonthlyReview[]) => void;
}

const appendPendingAssistantMessage = (
  mutateSession: ReviewWritebackRunnerBase['mutateSession'],
  sessionId: string,
  pendingMessageId: string,
  content: string,
  createdAt: number
) => {
  mutateSession(sessionId, (currentSession) => ({
    ...currentSession,
    messages: [
      ...currentSession.messages,
      {
        id: pendingMessageId,
        role: 'assistant',
        content,
        createdAt,
        tone: 'pending'
      }
    ]
  }));
};

export const runWeeklyReviewNarrativeWriteback = async ({
  activeRequestRef,
  addToast,
  buildConversationHistory: _buildConversationHistory,
  buildPersonaPrompt,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  resolveTemplateMeta,
  session,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen,
  setWeeklyReviews,
  updateWeeklyReviewTemplateStage
}: WeeklyWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);

  appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理成这周的 AI 叙事。', now);

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setWeeklyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.weeklyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.weeklyReview];
    });
  }

  try {
    const templateMeta = resolveTemplateMeta(session);
    if (!templateMeta) {
      throw new Error('周复盘上下文还没有准备好。');
    }

    const { systemPrompt, userPrompt } = await weeklyReviewTemplateService.buildNarrativeWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      weekDataText: params.weekDataText,
      conversationSummary,
      mergeMode: params.mergeMode,
      methodId: templateMeta.methodId
    });

    const rawToolCallResponse = await aiService.generateNarrative(userPrompt, systemPrompt);

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const toolCall = weeklyReviewTemplateService.parseNarrativeToolCallResponse(
      rawToolCallResponse,
      params.weeklyReview.weekStartDate,
      params.weeklyReview.weekEndDate,
      params.mergeMode
    );
    const narrative = weeklyReviewTemplateService.buildNarrativeFromToolCall(toolCall);

    setWeeklyReviews((previousReviews) => (
      weeklyReviewTemplateService.updateWeeklyReviewNarrative(previousReviews, params.weeklyReview.id, narrative)
    ));

    const parsedNarrative = parseNarrative(narrative, `周复盘 ${params.weeklyReview.weekStartDate}`);
    const writebackResultCard: AIChatWeeklyReviewWritebackResult = {
      weeklyReviewId: params.weeklyReview.id,
      weekStartDate: params.weeklyReview.weekStartDate,
      weekEndDate: params.weeklyReview.weekEndDate,
      title: parsedNarrative.title,
      preview: parsedNarrative.content,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    const successMessage = params.createdReview
      ? '已新建本周 Weekly Review，并写入 AI 叙事。'
      : '已覆盖写入这周的 AI 叙事。';

    replacePendingWithResult(sessionId, pendingMessageId, successMessage, {
      tone: 'system',
      weeklyReviewWriteback: writebackResultCard
    });
    updateWeeklyReviewTemplateStage(sessionId, 'ready');
    addToast('success', 'AI 叙事已写入周回顾');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      debugSections: getErrorDebugSections(error, '周复盘写入 AI 叙事', debugMode)
    });
    updateWeeklyReviewTemplateStage(sessionId, 'ready');
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

export const runDailyReviewNarrativeWriteback = async ({
  activeRequestRef,
  addToast,
  buildConversationHistory,
  buildPersonaPrompt,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  session,
  setDailyReviewWritebackConfirmation,
  setDailyReviews,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen
}: DailyWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);

  appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理今天的日报。', now);

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);
  setDailyReviewWritebackConfirmation(null);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setDailyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.dailyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.dailyReview];
    });
  }

  try {
    const { systemPrompt, userPrompt } = await dailyReviewTemplateService.buildNarrativeWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      dayDataText: params.dayDataText,
      conversationSummary,
      existingNarrative: params.dailyReview.narrative,
      mergeMode: params.mergeMode
    });

    const dailyWritebackResult = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt,
      conversationHistory: buildConversationHistory(session),
      cacheHint: {
        keySeed: `daily_review_writeback:${params.dailyReview.date}:${params.mergeMode}`,
        scope: 'daily_review_writeback'
      },
      normalizeResult: (rawValue, meta) => ({
        ...dailyReviewTemplateService.parseNarrativeToolCallResponse(
          rawValue,
          params.dailyReview.date,
          params.mergeMode
        ),
        ...(meta?.reasoning ? { reasoning: meta.reasoning } : {})
      })
    }, {
      signal: controller.signal
    });

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const narrative = dailyReviewTemplateService.buildNarrativeFromToolCall(dailyWritebackResult.result.toolCall);

    setDailyReviews((previousReviews) => (
      dailyReviewTemplateService.updateDailyReviewNarrative(previousReviews, params.dailyReview.id, narrative)
    ));

    const parsedNarrative = parseNarrative(narrative, `日报 ${params.dailyReview.date}`);
    const writebackResultCard: AIChatDailyReviewWritebackResult = {
      dailyReviewId: params.dailyReview.id,
      date: params.dailyReview.date,
      title: parsedNarrative.title,
      preview: parsedNarrative.content,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    replacePendingWithResult(sessionId, pendingMessageId, dailyWritebackResult.result.assistantReply, {
      tone: 'system',
      ...(dailyWritebackResult.result.reasoning ? { reasoning: dailyWritebackResult.result.reasoning } : {}),
      dailyReviewWriteback: writebackResultCard,
      ...(debugMode
        ? {
          debugSections: [{
            label: '日报写入 AI 叙事',
            exchange: dailyWritebackResult.debug
          }]
        }
        : {})
    });
    addToast('success', 'AI 叙事已写入日报');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      debugSections: getErrorDebugSections(error, '日报写入 AI 叙事', debugMode)
    });
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

export const runDailyNewspaperWriteback = async ({
  activeRequestRef,
  assistantMemoryEnabled,
  addToast,
  applyUnifiedToolCalls,
  buildDreamContext,
  buildForegroundAssistantMemory,
  buildForegroundAssistantReminderSummary,
  buildPersonaPrompt,
  buildStateContext,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  session,
  setDailyNewspaperWritebackConfirmation,
  setDailyReviews,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen
}: DailyNewspaperWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = params.replaceMessageId || crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);
  const reminderSummary = buildForegroundAssistantReminderSummary();
  const stateContext = buildStateContext(new Date(now), reminderSummary);
  const dreamContext = buildDreamContext();
  const memorySnapshot = assistantMemoryEnabled ? buildForegroundAssistantMemory() : undefined;

  if (params.replaceMessageId) {
    replacePendingWithResult(sessionId, pendingMessageId, '我来重新整理今天的小报。', { tone: 'pending' });
  } else {
    appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理今天的小报。', now);
  }

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);
  setDailyNewspaperWritebackConfirmation(null);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setDailyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.dailyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.dailyReview];
    });
  }

  try {
    const { systemPrompt, userPrompt } = await dailyNewspaperService.buildWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      dayDataText: params.dayDataText,
      conversationSummary,
      existingNewspaper: params.dailyReview.aiNewspaper,
      mergeMode: params.mergeMode,
      stateContext,
      ...(memorySnapshot ? { memorySnapshot } : {}),
      ...(dreamContext ? { dreamContext } : {})
    });

    const newspaperWritebackResult = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt,
      cacheHint: {
        keySeed: `daily_newspaper_writeback:${params.dailyReview.date}:${params.mergeMode}`,
        scope: 'daily_newspaper_writeback'
      },
      normalizeResult: (rawValue, meta) => ({
        ...dailyNewspaperService.parseWritebackResponse(
          rawValue,
          params.dailyReview.date,
          params.mergeMode
        ),
        ...(meta?.reasoning ? { reasoning: meta.reasoning } : {})
      })
    }, {
      signal: controller.signal
    });

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const appliedActions = Array.isArray(newspaperWritebackResult.result.toolCalls) && newspaperWritebackResult.result.toolCalls.length > 0
      ? applyUnifiedToolCalls(newspaperWritebackResult.result.toolCalls, '小报')
      : [];
    const newspaper = dailyNewspaperService.buildNewspaperFromToolCall(
      newspaperWritebackResult.result.newspaperToolCall,
      newspaperWritebackResult.result.assistantReply
    );

    setDailyReviews((previousReviews) => (
      dailyNewspaperService.updateDailyReviewNewspaper(previousReviews, params.dailyReview.id, newspaper)
    ));

    const writebackResultCard: AIChatDailyNewspaperWritebackResult = {
      dailyReviewId: params.dailyReview.id,
      date: params.dailyReview.date,
      title: newspaper.title,
      preview: newspaper.overallComment,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    replacePendingWithResult(sessionId, pendingMessageId, newspaperWritebackResult.result.assistantReply, {
      tone: 'system',
      ...(newspaperWritebackResult.result.reasoning ? { reasoning: newspaperWritebackResult.result.reasoning } : {}),
      ...(appliedActions.length > 0 ? { appliedActions } : {}),
      dailyNewspaperWriteback: writebackResultCard,
      ...(debugMode
        ? {
          debugSections: [{
            label: '日报小报写入',
            exchange: newspaperWritebackResult.debug
          }]
        }
        : {})
    });
    addToast('success', 'AI 小报已写入日报');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      dailyNewspaperRetry: {
        dailyReviewId: params.dailyReview.id,
        date: params.dailyReview.date,
        createdReview: params.createdReview,
        mergeMode: params.mergeMode
      },
      debugSections: getErrorDebugSections(error, '日报小报写入', debugMode)
    });
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

export const runWeeklyNewspaperWriteback = async ({
  activeRequestRef,
  addToast,
  buildConversationHistory,
  buildPersonaPrompt,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  session,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen,
  setWeeklyNewspaperWritebackConfirmation,
  setWeeklyReviews
}: WeeklyNewspaperWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);

  appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理这周的小报。', now);

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);
  setWeeklyNewspaperWritebackConfirmation(null);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setWeeklyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.weeklyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.weeklyReview];
    });
  }

  try {
    const { systemPrompt, userPrompt } = await weeklyNewspaperService.buildWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      weekDataText: params.weekDataText,
      conversationSummary,
      existingNewspaper: params.weeklyReview.aiNewspaper,
      mergeMode: params.mergeMode
    });

    const newspaperWritebackResult = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt,
      conversationHistory: buildConversationHistory(session),
      cacheHint: {
        keySeed: `weekly_newspaper_writeback:${params.weeklyReview.weekStartDate}:${params.mergeMode}`,
        scope: 'weekly_newspaper_writeback'
      },
      normalizeResult: (rawValue, meta) => ({
        ...weeklyNewspaperService.parseWritebackResponse(
          rawValue,
          params.weeklyReview.weekStartDate,
          params.weeklyReview.weekEndDate,
          params.mergeMode
        ),
        ...(meta?.reasoning ? { reasoning: meta.reasoning } : {})
      })
    }, {
      signal: controller.signal
    });

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const newspaper = weeklyNewspaperService.buildNewspaperFromToolCall(
      newspaperWritebackResult.result.newspaperToolCall,
      newspaperWritebackResult.result.assistantReply
    );

    setWeeklyReviews((previousReviews) => (
      weeklyNewspaperService.updateWeeklyReviewNewspaper(previousReviews, params.weeklyReview.id, newspaper)
    ));

    const writebackResultCard: AIChatWeeklyNewspaperWritebackResult = {
      weeklyReviewId: params.weeklyReview.id,
      weekStartDate: params.weeklyReview.weekStartDate,
      weekEndDate: params.weeklyReview.weekEndDate,
      title: newspaper.title,
      preview: newspaper.overallComment,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    replacePendingWithResult(sessionId, pendingMessageId, newspaperWritebackResult.result.assistantReply, {
      tone: 'system',
      ...(newspaperWritebackResult.result.reasoning ? { reasoning: newspaperWritebackResult.result.reasoning } : {}),
      weeklyNewspaperWriteback: writebackResultCard,
      ...(debugMode
        ? {
          debugSections: [{
            label: '周报小报写入',
            exchange: newspaperWritebackResult.debug
          }]
        }
        : {})
    });
    addToast('success', 'AI 小报已写入周回顾');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      debugSections: getErrorDebugSections(error, '周报小报写入', debugMode)
    });
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

export const runMonthlyReviewNarrativeWriteback = async ({
  activeRequestRef,
  addToast,
  buildConversationHistory: _buildConversationHistory,
  buildPersonaPrompt,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  resolveTemplateMeta,
  session,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen,
  setMonthlyReviews,
  updateWeeklyReviewTemplateStage
}: MonthlyWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);

  appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理成本月的 AI 叙事。', now);

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setMonthlyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.monthlyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.monthlyReview];
    });
  }

  try {
    const templateMeta = resolveTemplateMeta(session);
    if (!templateMeta) {
      throw new Error('月复盘上下文还没有准备好。');
    }

    const { systemPrompt, userPrompt } = await monthlyReviewTemplateService.buildNarrativeWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      monthDataText: params.monthDataText,
      conversationSummary,
      mergeMode: params.mergeMode
    });

    const rawToolCallResponse = await aiService.generateNarrative(userPrompt, systemPrompt);

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const toolCall = monthlyReviewTemplateService.parseNarrativeToolCallResponse(
      rawToolCallResponse,
      params.monthlyReview.monthStartDate,
      params.monthlyReview.monthEndDate,
      params.mergeMode
    );
    const narrative = monthlyReviewTemplateService.buildNarrativeFromToolCall(toolCall);

    setMonthlyReviews((previousReviews) => (
      monthlyReviewTemplateService.updateMonthlyReviewNarrative(previousReviews, params.monthlyReview.id, narrative)
    ));

    const parsedNarrative = parseNarrative(narrative, `月复盘 ${params.monthlyReview.monthStartDate}`);
    const writebackResultCard: AIChatMonthlyReviewWritebackResult = {
      monthlyReviewId: params.monthlyReview.id,
      monthStartDate: params.monthlyReview.monthStartDate,
      monthEndDate: params.monthlyReview.monthEndDate,
      title: parsedNarrative.title,
      preview: parsedNarrative.content,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    const successMessage = params.createdReview
      ? '已新建本月 Monthly Review，并写入 AI 叙事。'
      : '已覆盖写入这个月的 AI 叙事。';

    replacePendingWithResult(sessionId, pendingMessageId, successMessage, {
      tone: 'system',
      monthlyReviewWriteback: writebackResultCard
    });
    updateWeeklyReviewTemplateStage(sessionId, 'ready');
    addToast('success', 'AI 叙事已写入月回顾');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      debugSections: getErrorDebugSections(error, '月复盘写入 AI 叙事', debugMode)
    });
    updateWeeklyReviewTemplateStage(sessionId, 'ready');
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

export const runMonthlyNewspaperWriteback = async ({
  activeRequestRef,
  addToast,
  buildConversationHistory,
  buildPersonaPrompt,
  debugMode,
  getErrorDebugSections,
  getConversationSummary,
  getRetryableAIErrorMessage,
  isAbortError,
  mutateSession,
  params,
  replacePendingWithResult,
  resolveSessionPersona,
  session,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen,
  setMonthlyNewspaperWritebackConfirmation,
  setMonthlyReviews
}: MonthlyNewspaperWritebackOptions): Promise<void> => {
  const sessionId = session.id;
  const pendingMessageId = crypto.randomUUID();
  const now = Date.now();
  const sessionPersona = resolveSessionPersona(session);
  const conversationSummary = getConversationSummary(session.id);

  appendPendingAssistantMessage(mutateSession, sessionId, pendingMessageId, '我来整理这个月的小报。', now);

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);
  setMonthlyNewspaperWritebackConfirmation(null);

  const controller = new AbortController();
  activeRequestRef.current = { controller, sessionId, pendingMessageId };

  if (params.createdReview) {
    setMonthlyReviews((previousReviews) => {
      if (previousReviews.some((review) => review.id === params.monthlyReview.id)) {
        return previousReviews;
      }

      return [...previousReviews, params.monthlyReview];
    });
  }

  try {
    const { systemPrompt, userPrompt } = await monthlyNewspaperService.buildWritebackPrompts({
      personaPrompt: buildPersonaPrompt(sessionPersona),
      monthDataText: params.monthDataText,
      conversationSummary,
      existingNewspaper: params.monthlyReview.aiNewspaper,
      mergeMode: params.mergeMode
    });

    const newspaperWritebackResult = await aiService.requestStructuredJsonWithDebug({
      systemPrompt,
      userPrompt,
      conversationHistory: buildConversationHistory(session),
      cacheHint: {
        keySeed: `monthly_newspaper_writeback:${params.monthlyReview.monthStartDate}:${params.mergeMode}`,
        scope: 'monthly_newspaper_writeback'
      },
      normalizeResult: (rawValue, meta) => ({
        ...monthlyNewspaperService.parseWritebackResponse(
          rawValue,
          params.monthlyReview.monthStartDate,
          params.monthlyReview.monthEndDate,
          params.mergeMode
        ),
        ...(meta?.reasoning ? { reasoning: meta.reasoning } : {})
      })
    }, {
      signal: controller.signal
    });

    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) {
      return;
    }

    const newspaper = monthlyNewspaperService.buildNewspaperFromToolCall(
      newspaperWritebackResult.result.newspaperToolCall,
      newspaperWritebackResult.result.assistantReply
    );

    setMonthlyReviews((previousReviews) => (
      monthlyNewspaperService.updateMonthlyReviewNewspaper(previousReviews, params.monthlyReview.id, newspaper)
    ));

    const writebackResultCard: AIChatMonthlyNewspaperWritebackResult = {
      monthlyReviewId: params.monthlyReview.id,
      monthStartDate: params.monthlyReview.monthStartDate,
      monthEndDate: params.monthlyReview.monthEndDate,
      title: newspaper.title,
      preview: newspaper.overallComment,
      createdReview: params.createdReview,
      mergeMode: params.mergeMode
    };

    replacePendingWithResult(sessionId, pendingMessageId, newspaperWritebackResult.result.assistantReply, {
      tone: 'system',
      ...(newspaperWritebackResult.result.reasoning ? { reasoning: newspaperWritebackResult.result.reasoning } : {}),
      monthlyNewspaperWriteback: writebackResultCard,
      ...(debugMode
        ? {
          debugSections: [{
            label: '月报小报写入',
            exchange: newspaperWritebackResult.debug
          }]
        }
        : {})
    });
    addToast('success', 'AI 小报已写入月回顾');
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次写入。', { tone: 'system' });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      debugSections: getErrorDebugSections(error, '月报小报写入', debugMode)
    });
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

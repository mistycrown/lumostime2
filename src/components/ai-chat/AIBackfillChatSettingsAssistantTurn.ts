/**
 * @file AIBackfillChatSettingsAssistantTurn.ts
 * @input Settings-template session, shared chat lifecycle callbacks and live context reader
 * @output Read-only messages with cancellation, retry and optional diagnostics
 * @pos Component Support (AI Settings Assistant)
 * @updated 2026-11-08: Adds a foreground route without ordinary commands, memory or reminder side effects.
 */
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AIConversationTurn } from '../../services/aiService';
import { runSettingsAssistantTurn } from '../../services/settingsAssistantService';
import type { SettingsAssistantContextResult, SettingsAssistantRequest } from '../../types/settingsAssistant';
import type { AIChatDebugSection, AIChatSession } from './AIBackfillChatShared';
import { prepareForegroundTurn } from './AIBackfillChatForegroundTurn';

interface SettingsAssistantChatTurnOptions {
  session: AIChatSession;
  text: string;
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
  }) => void;
  readContext: (request: SettingsAssistantRequest) => SettingsAssistantContextResult;
  platform: string;
  debugMode: boolean;
  setActiveRequestId: Dispatch<SetStateAction<string | null>>;
  setInputText: (text: string) => void;
  setIsLoading: (value: boolean) => void;
  setIsHistoryPanelOpen: (value: boolean) => void;
  setIsPersonaPanelOpen: (value: boolean) => void;
  getRetryableAIErrorMessage: (error: unknown) => string;
}

export async function runSettingsAssistantChatTurn(options: SettingsAssistantChatTurnOptions): Promise<void> {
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
  activeRequestRef.current = { controller, sessionId: session.id, pendingMessageId };
  options.setActiveRequestId(pendingMessageId);
  options.setIsLoading(true);
  options.setIsHistoryPanelOpen(false);
  options.setIsPersonaPanelOpen(false);
  const isCurrent = () => activeRequestRef.current?.controller === controller && !controller.signal.aborted;
  try {
    const reply = await runSettingsAssistantTurn({
      message: text,
      history: historyBeforeCurrent,
      platform: options.platform,
      signal: controller.signal,
      readContext: options.readContext,
      onProgress: (content) => {
        if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, content, { tone: 'pending' });
      },
      ...(options.debugMode ? {
        onExchange: (exchange) => debugSections.push({ label: '设置助手 · 只读调用', exchange }),
        onContext: (request, result) => debugSections.push({
          label: '设置助手 · 上下文读取',
          blocks: [{ label: result.source, content: JSON.stringify({ request, status: result.status, totalCount: result.totalCount, truncated: result.truncated }) }]
        })
      } : {})
    });
    if (isCurrent()) replacePendingWithResult(session.id, pendingMessageId, reply, { debugSections });
  } catch (error) {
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

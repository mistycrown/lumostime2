/**
 * @file AIBackfillChatDreamFlow.ts
 * @updated 2026-11-22: Passes the capture preference into organization and format migration.
 * @updated 2026-11-12: Makes failed organization retryable and keeps failed request diagnostics visible.
 * @updated 2026-11-12: Sends ranged, user-directed memory organization with live progress and debug detail.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @input Dream month selections, conversation history, and modal orchestration callbacks
 * @output Shared Dream month parsing helpers plus the main Dream execution flow
 * @pos Component Support (AI Integration)
 * @description Extracts the Dream month parsing and workflow execution path from AIBackfillChatModal so the modal keeps only the UI entrypoints and state coordination.
 * @updated 2026-05-15: Moved Dream month parsing and the main Dream command runner out of AIBackfillChatModal.
 */
import { assistantMemoryDreamService } from '../../services/assistantMemoryDreamService';
import { buildMemoryChangeSections } from '../../utils/assistantMemoryDisplay';
import type { AIConversationTurn } from '../../services/aiService';
import type {
  AIChatDebugSection,
  AIChatDreamUpdateCard,
  AIChatMemoryUpdateSection,
  AIChatMonthlyReviewWritebackResult,
  AIChatSession,
  AIChatWeeklyReviewWritebackResult,
  ChatTone,
  DreamMonthRangeSelection
} from './AIBackfillChatShared';
import type { AppliedChatAction } from '../../services/assistantActionExecutor';
import type { AssistantReasoningSummary } from '../../types/assistant';
import { memoryDate } from '../../utils/assistantMemoryStructure';
import { assistantMemoryFormatMigrationService } from '../../services/assistantMemoryFormatMigrationService';

interface ActiveRequestState {
  controller: AbortController;
  pendingMessageId: string;
  sessionId: string;
}

interface ReplacePendingResultOptions {
  appliedActions?: AppliedChatAction[];
  dailyReviewWriteback?: {
    createdReview: boolean;
    dailyReviewId: string;
    date: string;
    mergeMode: 'create' | 'overwrite';
    preview: string;
    title: string;
  };
  debugSections?: AIChatDebugSection[];
  displayParts?: string[];
  dreamRetryYearMonth?: string;
  dreamUpdates?: AIChatDreamUpdateCard[];
  memoryUpdates?: AIChatMemoryUpdateSection[];
  monthlyReviewWriteback?: AIChatMonthlyReviewWritebackResult;
  reasoning?: AssistantReasoningSummary;
  reminderUpdates?: string[];
  retryInput?: string;
  retrySourceUserMessageId?: string;
  tone?: ChatTone;
  weeklyReviewWriteback?: AIChatWeeklyReviewWritebackResult;
}

interface DreamCommandOptions {
  activeRequestRef: { current: ActiveRequestState | null };
  buildConversationSummary: (history: AIConversationTurn[]) => string;
  buildDictionaryDigestText: (selectedMonth: DreamMonthRangeSelection) => string;
  buildStateContextText: (selectedMonth: DreamMonthRangeSelection, currentTurnDate: Date) => string;
  formatCurrentDateTime: (value: Date) => string;
  getErrorDebugSections: (error: unknown, label: string, enabled: boolean) => AIChatDebugSection[];
  getRetryableAIErrorMessage: (error: unknown) => string;
  historyBeforeCurrent: AIConversationTurn[];
  isAbortError: (error: unknown) => boolean;
  mutateSession: (sessionId: string, updater: (session: AIChatSession) => AIChatSession) => AIChatSession | void;
  options?: {
    replaceMessageId?: string;
    retrySourceUserMessageId?: string;
    userMessageAlreadyExists?: boolean;
  };
  refreshDreamSnapshot: () => void;
  replacePendingWithResult: (
    sessionId: string,
    pendingMessageId: string,
    content: string,
    options?: ReplacePendingResultOptions
  ) => void;
  session: AIChatSession;
  setInputText: (value: string) => void;
  setIsHistoryPanelOpen: (value: boolean) => void;
  setIsLoading: (value: boolean) => void;
  setIsPersonaPanelOpen: (value: boolean) => void;
  setSelectedDreamTopicId: (topicId: string) => void;
  selectedMonth: DreamMonthRangeSelection;
  userMessageId?: string;
  debugMode: boolean;
}

const buildDreamMonthRangeSelection = (year: number, month: number, getLocalDateStr: (date: Date) => string): DreamMonthRangeSelection => {
  const start = new Date(year, month - 1, 1, 12, 0, 0, 0);
  const end = new Date(year, month, 0, 12, 0, 0, 0);

  return {
    yearMonth: `${year}${String(month).padStart(2, '0')}`,
    year,
    month,
    label: `${year}年${month}月`,
    startDate: getLocalDateStr(start),
    endDate: getLocalDateStr(end)
  };
};

export const parseDreamMonthSelection = (
  value: string,
  getLocalDateStr: (date: Date) => string
): DreamMonthRangeSelection | null => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed === '迁移旧版记忆') return { yearMonth: trimmed, year: 0, month: 0, label: trimmed, startDate: '', endDate: '', migrateLegacy: true };

  const normalizedInput = trimmed
    .replace(/[。．，,！!？?；;：:]+$/g, '')
    .trim();
  const rangeMatch = normalizedInput.match(/^(\d{8})\s*(?:-|至|到)\s*(\d{8})(?:\s+(.+))?$/);
  if (rangeMatch) {
    const toDate = (value: string): string => `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
    const startDate = toDate(rangeMatch[1]);
    const endDate = toDate(rangeMatch[2]);
    if (memoryDate(startDate) !== startDate || memoryDate(endDate) !== endDate || startDate > endDate
      || Date.parse(`${endDate}T12:00:00`) - Date.parse(`${startDate}T12:00:00`) > 31 * 86400000) return null;
    const focusInstruction = rangeMatch[3]?.trim();
    return {
      yearMonth: `${rangeMatch[1]}-${rangeMatch[2]}`,
      year: Number(rangeMatch[1].slice(0, 4)),
      month: Number(rangeMatch[1].slice(4, 6)),
      label: `${startDate} 至 ${endDate}`,
      startDate,
      endDate,
      ...(focusInstruction ? { focusInstruction } : {})
    };
  }
  const legacyInput = normalizedInput.replace(/^dream(?:\s*[·•:：-]\s*|\s+)/i, '').trim();
  const directMatch = legacyInput.match(/^(\d{4})(\d{2})$/);
  const separatorMatch = legacyInput.match(/^(\d{4})\s*[-/]\s*(\d{1,2})$/);
  const chineseMatch = legacyInput.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月$/);
  const matchedGroups = directMatch || separatorMatch || chineseMatch;
  if (!matchedGroups) {
    return null;
  }

  const year = Number.parseInt(matchedGroups[1], 10);
  const month = Number.parseInt(matchedGroups[2], 10);
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  return buildDreamMonthRangeSelection(year, month, getLocalDateStr);
};

export const normalizeDreamRetryYearMonth = (
  value: unknown,
  getLocalDateStr: (date: Date) => string
): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }

  return parseDreamMonthSelection(value, getLocalDateStr) ? value.trim() : undefined;
};

export const runDreamCommand = async ({
  activeRequestRef,
  buildConversationSummary,
  buildDictionaryDigestText,
  buildStateContextText,
  debugMode,
  formatCurrentDateTime,
  getErrorDebugSections,
  getRetryableAIErrorMessage,
  historyBeforeCurrent,
  isAbortError,
  mutateSession,
  options,
  refreshDreamSnapshot,
  replacePendingWithResult,
  selectedMonth,
  session,
  setInputText,
  setIsHistoryPanelOpen,
  setIsLoading,
  setIsPersonaPanelOpen,
  setSelectedDreamTopicId,
  userMessageId
}: DreamCommandOptions): Promise<void> => {
  const sessionId = session.id;
  const retryMessageId = options?.replaceMessageId;
  const canRetryInPlace = Boolean(
    retryMessageId && session.messages.some((message) => message.id === retryMessageId)
  );
  const pendingMessageId = canRetryInPlace && retryMessageId
    ? retryMessageId
    : crypto.randomUUID();
  const now = Date.now();
  const nextUserMessageId = options?.retrySourceUserMessageId || userMessageId || crypto.randomUUID();

  if (canRetryInPlace) {
    mutateSession(sessionId, (currentSession) => ({
      ...currentSession,
      messages: currentSession.messages.map((message) => (
        message.id === pendingMessageId
          ? {
            id: pendingMessageId,
            role: 'assistant',
            content: '正在准备整理记忆。',
            createdAt: now,
            tone: 'pending'
          }
          : message
      ))
    }));
  } else {
    mutateSession(sessionId, (currentSession) => ({
      ...currentSession,
      messages: [
        ...currentSession.messages,
        ...(
          options?.userMessageAlreadyExists
            ? []
            : [{
              id: nextUserMessageId,
              role: 'user' as const,
              content: selectedMonth.migrateLegacy ? '迁移旧版记忆' : `整理记忆：${selectedMonth.startDate} 至 ${selectedMonth.endDate}${selectedMonth.focusInstruction ? `\n关注：${selectedMonth.focusInstruction}` : ''}`,
              createdAt: now
            }]
        ),
        {
          id: pendingMessageId,
          role: 'assistant',
          content: '正在准备整理记忆。',
          createdAt: now + 1,
          tone: 'pending'
        }
      ]
    }));
  }

  setInputText('');
  setIsLoading(true);
  setIsHistoryPanelOpen(false);
  setIsPersonaPanelOpen(false);

  const controller = new AbortController();
  activeRequestRef.current = {
    controller,
    sessionId,
    pendingMessageId
  };

  try {
    const updateProgress = (content: string) => mutateSession(sessionId, current => ({ ...current, messages: current.messages.map(message => message.id === pendingMessageId ? { ...message, content } : message) }));
    const run = selectedMonth.migrateLegacy ? await assistantMemoryFormatMigrationService.migrate(controller.signal, updateProgress, debugMode) : await assistantMemoryDreamService.organizeMemory({
      reason: 'manual',
      debugMode,
      signal: controller.signal,
      range: { start: selectedMonth.startDate, end: selectedMonth.endDate },
      focusInstruction: selectedMonth.focusInstruction,
      onProgress: progress => mutateSession(sessionId, current => ({
        ...current,
        messages: current.messages.map(message => message.id === pendingMessageId
          ? { ...message, content: progress.message }
          : message)
      }))
    });
    if (controller.signal.aborted || activeRequestRef.current?.pendingMessageId !== pendingMessageId) return;
    refreshDreamSnapshot();
    const dreamResult = {
      assistantReply: run.status === 'failed' ? `整理未完成：${getRetryableAIErrorMessage(new Error(run.error || '整理失败'))}\n已保存 ${run.changes.length} 项变更。` : run.status === 'no_evidence' ? '暂无新材料。' : run.status === 'busy' ? '正在整理中。' : run.status === 'disabled' ? '请先在 AI 设置中开启记忆。' : `记忆已整理，共 ${run.changes.length} 项变更。`,
      debugSections: debugMode ? (run.debugExchanges || []).map((exchange, index) => ({
        label: `记忆整理 · 第 ${index + 1} 批模型调用`,
        exchange
      })) : []
    };

    replacePendingWithResult(sessionId, pendingMessageId, dreamResult.assistantReply, {
      ...(run.status === 'failed' ? {
        tone: 'error' as const,
        retryInput: 'memory-organize',
        retrySourceUserMessageId: nextUserMessageId,
        dreamRetryYearMonth: selectedMonth.migrateLegacy ? '迁移旧版记忆' : `${selectedMonth.startDate.replaceAll('-', '')}-${selectedMonth.endDate.replaceAll('-', '')}${selectedMonth.focusInstruction ? ` ${selectedMonth.focusInstruction}` : ''}`,
        ...(!dreamResult.debugSections.length ? { debugSections: getErrorDebugSections(new Error(run.error || '整理失败'), '记忆整理', debugMode) } : {})
      } : {}),
      ...(dreamResult.debugSections.length ? { debugSections: dreamResult.debugSections } : {}),
      memoryUpdates: buildMemoryChangeSections({ changes: run.changes, conflicts: run.conflicts, epoch: run.libraryEpoch || '' })
    });
  } catch (error) {
    const isCurrentPendingRequest = activeRequestRef.current?.pendingMessageId === pendingMessageId;

    if (isAbortError(error)) {
      if (isCurrentPendingRequest) {
        replacePendingWithResult(sessionId, pendingMessageId, '已停止这次记忆整理。', {
          tone: 'system'
        });
      }
      return;
    }

    if (!isCurrentPendingRequest || controller.signal.aborted) {
      return;
    }

    replacePendingWithResult(sessionId, pendingMessageId, getRetryableAIErrorMessage(error), {
      tone: 'error',
      retryInput: 'memory-organize',
      retrySourceUserMessageId: nextUserMessageId,
      dreamRetryYearMonth: selectedMonth.migrateLegacy ? '迁移旧版记忆' : `${selectedMonth.startDate.replaceAll('-', '')}-${selectedMonth.endDate.replaceAll('-', '')}${selectedMonth.focusInstruction ? ` ${selectedMonth.focusInstruction}` : ''}`,
      debugSections: getErrorDebugSections(error, 'Dream 整理', debugMode)
    });
  } finally {
    if (activeRequestRef.current?.pendingMessageId === pendingMessageId) {
      activeRequestRef.current = null;
      setIsLoading(false);
    }
  }
};

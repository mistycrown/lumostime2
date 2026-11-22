/**
 * @file useAIBackfillChatRetry.ts
 * @updated 2026-11-22: Retries failed daily-newspaper writebacks through their dedicated flow.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @updated 2026-10-27: Imports the Dream month parser directly so retries cannot omit this dependency.
 * @updated 2026-10-09: Rolls node metadata back atomically with logs before resending.
 * @updated 2026-10-09: Resends from a post-commit effect so the send callback sees restored data.
 * @input Assistant message retry state and rollback callbacks
 * @output Message retry handler
 * @pos Component Support (AI Integration)
 * @description Keeps retry rollback and delayed resend behavior out of the modal coordinator.
 * @updated 2026-09-22: Extracted message retry handling.
 */
import { useEffect, useRef, useState } from 'react';
import { parseDreamMonthSelection } from './AIBackfillChatDreamFlow';
import type { AIChatDailyNewspaperRetry } from './AIBackfillChatShared';

interface PendingRetry {
  input: string;
  options: { replaceMessageId: string; retrySourceUserMessageId?: string };
  selectedMonth?: ReturnType<typeof parseDreamMonthSelection>;
  dailyNewspaperRetry?: AIChatDailyNewspaperRetry;
}

export function useAIBackfillChatRetry(options: Record<string, any>) {
  const {

    activeSession,
    addToast,
    assistantMemoryService,
    assistantReminderQueueService,
    getLocalDateStr,
    handleDailyNewspaperRetry,
    handleDreamCommand,
    handleSend,
    isLoading,
    logs,
    nodes,
    updateNodeRecords,
    refreshAssistantMemorySnapshot,
    refreshAssistantReminderSnapshot,
    resetAssistantPartRevealState,
    resolveRetrySourceUserMessageId,
    retryingMessageIdRef,
    rollbackAppliedChatActions,
    setTodos,
    todos,
    updateAppliedActionStatus
  } = options;

  const [pendingRetry, setPendingRetry] = useState<PendingRetry | null>(null);
  const pendingRetryRef = useRef<PendingRetry | null>(null);
  useEffect(() => {
    if (!pendingRetry || pendingRetryRef.current !== pendingRetry) return;
    pendingRetryRef.current = null;
    setPendingRetry(null);
    retryingMessageIdRef.current = null;
    if (pendingRetry.dailyNewspaperRetry) {
      void handleDailyNewspaperRetry(activeSession, pendingRetry.dailyNewspaperRetry, pendingRetry.options.replaceMessageId);
    } else if (pendingRetry.selectedMonth) {
      void handleDreamCommand(activeSession, pendingRetry.selectedMonth, undefined, pendingRetry.options);
    } else {
      void handleSend(pendingRetry.input, pendingRetry.options);
    }
  }, [activeSession, handleDailyNewspaperRetry, handleDreamCommand, handleSend, pendingRetry, retryingMessageIdRef]);

  const enqueueRetry = (request: PendingRetry) => {
    pendingRetryRef.current = request;
    setPendingRetry(request);
  };

    const handleRetryMessage = (message: any) => {
      if ((!message.retryInput && !message.dailyNewspaperRetry) || isLoading || retryingMessageIdRef.current) {
        return;
      }
      if (message.retryInput === 'dream') {
        addToast('info', '旧 Dream 已停用，请使用「整理记忆」。');
        return;
      }
  
      if (message.role !== 'assistant' || !activeSession) {
        return;
      }
  
      retryingMessageIdRef.current = message.id;
      resetAssistantPartRevealState(message.id);
  
      try {
        if (message.remindersBefore) {
          assistantReminderQueueService.saveReminders(message.remindersBefore);
        }
        // Legacy whole-library snapshots are read-only history. Replaying one would
        // resurrect facts the user edited/deleted after this message.
        // Successful memory writes survive a reply retry. The original user-message
        // operation ID prevents a second write, including paraphrased recreation.
        if (message.remindersBefore || message.memoryBefore) {
          refreshAssistantReminderSnapshot();
          refreshAssistantMemorySnapshot();
        }
  
        if (message.appliedActions?.some((action) => action.status === 'applied')) {
          const rollbackResult = rollbackAppliedChatActions(message.appliedActions, logs, todos, nodes);
          updateNodeRecords(() => ({ nodes: rollbackResult.nodes, logs: rollbackResult.logs }));
          setTodos(rollbackResult.todos);
          rollbackResult.undoneActionIds.forEach((actionId) => {
            updateAppliedActionStatus(activeSession.id, message.id, actionId, 'undone');
          });
        }
      } catch (error) {
        console.error('[AIBackfillChatModal] Failed to rollback assistant actions before retry', error);
        addToast('error', '撤销本次 AI 操作失败，未重新发送。');
        retryingMessageIdRef.current = null;
        return;
      }
  
      const retryOptions = {
        replaceMessageId: message.id,
        retrySourceUserMessageId: resolveRetrySourceUserMessageId(message)
      };

      if (message.dailyNewspaperRetry) {
        enqueueRetry({
          input: 'daily-newspaper',
          options: retryOptions,
          dailyNewspaperRetry: message.dailyNewspaperRetry
        });
        return;
      }
  
      if (message.retryInput === 'memory-organize' && message.dreamRetryYearMonth && activeSession) {
        const selectedMonth = parseDreamMonthSelection(message.dreamRetryYearMonth, getLocalDateStr);
        if (!selectedMonth) {
          retryingMessageIdRef.current = null;
          addToast('info', '这次 Dream 重试缺少可用的年月。');
          return;
        }
  
        enqueueRetry({ input: message.retryInput, selectedMonth, options: retryOptions });
        return;
      }
  
      enqueueRetry({ input: message.retryInput, options: retryOptions });
    };

  return handleRetryMessage;
}

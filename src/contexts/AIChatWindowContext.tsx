/**
 * @file AIChatWindowContext.tsx
 * @updated 2026-11-12: Reuses the context object across Vite Fast Refresh so provider and consumers cannot diverge during hot updates.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @updated 2026-11-04: Carries explicit composer-focus requests through shortcut navigation and repeated opens.
 * @description Keeps the shared AI chat window mounted at the app level so closing the modal only hides UI and does not interrupt in-flight AI execution.
 * @updated 2026-04-30: Added a shared hardware-back bridge so Android back presses can unwind AI subpages before closing the root chat window.
 * @updated 2026-04-26: Added session/message navigation targets so Android assistant notifications can reopen the shared chat at the exact background message.
 * @updated 2026-09-25: Keeps the latest unread assistant message target so AI entry buttons open that message directly.
 * @updated 2026-09-20: Added a one-shot return intent for review detail pages opened from the AI workspace.
 * @updated 2026-10-10: Opens unread conversations at the latest message while preserving explicit notification message targets.
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AIBackfillChatModal } from '../components/AIBackfillChatModal';
import { useData } from './DataContext';
import { useAssistantMemoryMaintenance } from '../hooks/useAssistantMemoryMaintenance';

interface OpenAIChatOptions {
  focusInput?: boolean;
  targetDate?: Date;
  targetSessionId?: string;
  targetMessageId?: string;
  initialInputText?: string;
}

export interface AIChatUnreadTarget {
  targetSessionId: string;
  targetMessageId?: string;
}

interface AIChatWindowContextValue {
  isAIChatOpen: boolean;
  unreadCount: number;
  targetDate?: Date;
  targetSessionId?: string;
  targetMessageId?: string;
  initialInputText?: string;
  openAIChat: (options?: OpenAIChatOptions) => void;
  closeAIChat: () => void;
  handleAIChatBack: () => boolean;
  incrementUnreadCount: (count?: number, target?: AIChatUnreadTarget) => void;
  markAIChatRead: () => void;
  shouldReturnToAIChat: boolean;
  requestAIChatReturn: () => void;
  consumeAIChatReturn: () => boolean;
}

const AI_CHAT_WINDOW_CONTEXT_KEY = '__lumostimeAIChatWindowContext__';
const contextGlobal = globalThis as typeof globalThis & {
  [AI_CHAT_WINDOW_CONTEXT_KEY]?: React.Context<AIChatWindowContextValue | undefined>;
};
const AIChatWindowContext = contextGlobal[AI_CHAT_WINDOW_CONTEXT_KEY]
  || (contextGlobal[AI_CHAT_WINDOW_CONTEXT_KEY] = createContext<AIChatWindowContextValue | undefined>(undefined));

export const useAIChatWindow = (): AIChatWindowContextValue => {
  const context = useContext(AIChatWindowContext);
  if (!context) {
    throw new Error('useAIChatWindow must be used within an AIChatWindowProvider');
  }
  return context;
};

export const AIChatWindowProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { isReady } = useData();
  useAssistantMemoryMaintenance(isReady);
  const [isAIChatOpen, setIsAIChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [targetDate, setTargetDate] = useState<Date | undefined>(undefined);
  const [targetSessionId, setTargetSessionId] = useState<string | undefined>(undefined);
  const [targetMessageId, setTargetMessageId] = useState<string | undefined>(undefined);
  const [initialInputText, setInitialInputText] = useState<string | undefined>(undefined);
  const [inputFocusRequest, setInputFocusRequest] = useState(0);
  const [unreadTarget, setUnreadTarget] = useState<AIChatUnreadTarget | undefined>(undefined);
  const [shouldReturnToAIChat, setShouldReturnToAIChat] = useState(false);
  const shouldReturnToAIChatRef = useRef(false);
  const aiChatBackHandlerRef = useRef<(() => boolean) | null>(null);

  const openAIChat = useCallback((options?: OpenAIChatOptions) => {
    setInputFocusRequest(previous => options?.focusInput ? previous + 1 : 0);
    const explicitSessionId = options?.targetSessionId?.trim() || undefined;
    const explicitMessageId = options?.targetMessageId?.trim() || undefined;
    const hasUnreadTarget = !explicitSessionId && !explicitMessageId
      && unreadCount > 0 && Boolean(unreadTarget?.targetSessionId);
    setTargetDate(hasUnreadTarget ? undefined : options?.targetDate ? new Date(options.targetDate) : undefined);
    setTargetSessionId(hasUnreadTarget ? unreadTarget?.targetSessionId : explicitSessionId);
    // Unread badges select a conversation, whose latest content must remain visible
    // through reply expansion and keyboard resizing. Only explicit links pin a message.
    setTargetMessageId(explicitMessageId);
    setInitialInputText(hasUnreadTarget ? undefined : options?.initialInputText?.trim() || undefined);
    setUnreadCount(0);
    setUnreadTarget(undefined);
    setIsAIChatOpen(true);
  }, [unreadCount, unreadTarget]);

  const closeAIChat = useCallback(() => {
    setInputFocusRequest(0);
    setIsAIChatOpen(false);
    setTargetDate(undefined);
    setTargetSessionId(undefined);
    setTargetMessageId(undefined);
    setInitialInputText(undefined);
  }, []);

  const requestAIChatReturn = useCallback(() => {
    shouldReturnToAIChatRef.current = true;
    setShouldReturnToAIChat(true);
  }, []);

  const consumeAIChatReturn = useCallback(() => {
    const shouldReturn = shouldReturnToAIChatRef.current;
    shouldReturnToAIChatRef.current = false;
    if (shouldReturn) {
      setShouldReturnToAIChat(false);
    }
    return shouldReturn;
  }, []);

  const registerAIChatBackHandler = useCallback((handler: (() => boolean) | null) => {
    aiChatBackHandlerRef.current = handler;
  }, []);

  const handleAIChatBack = useCallback(() => {
    if (!isAIChatOpen) {
      return false;
    }

    if (aiChatBackHandlerRef.current) {
      return aiChatBackHandlerRef.current();
    }

    closeAIChat();
    return true;
  }, [closeAIChat, isAIChatOpen]);

  const incrementUnreadCount = useCallback((count = 1, target?: AIChatUnreadTarget) => {
    if (count <= 0) {
      return;
    }

    setUnreadCount((previous) => previous + count);
    if (target?.targetSessionId?.trim()) {
      setUnreadTarget({
        targetSessionId: target.targetSessionId.trim(),
        ...(target.targetMessageId?.trim() ? { targetMessageId: target.targetMessageId.trim() } : {})
      });
    }
  }, []);

  const markAIChatRead = useCallback(() => {
    setUnreadCount(0);
    setUnreadTarget(undefined);
  }, []);

  const value = useMemo<AIChatWindowContextValue>(() => ({
    isAIChatOpen,
    unreadCount,
    targetDate,
    targetSessionId,
    targetMessageId,
    initialInputText,
    openAIChat,
    closeAIChat,
    handleAIChatBack,
    incrementUnreadCount,
    markAIChatRead,
    shouldReturnToAIChat,
    requestAIChatReturn,
    consumeAIChatReturn
  }), [
    closeAIChat,
    handleAIChatBack,
    incrementUnreadCount,
    isAIChatOpen,
    initialInputText,
    markAIChatRead,
    consumeAIChatReturn,
    openAIChat,
    requestAIChatReturn,
    shouldReturnToAIChat,
    targetDate,
    targetMessageId,
    targetSessionId,
    unreadCount
  ]);

  return (
    <AIChatWindowContext.Provider value={value}>
      {children}
      <AIBackfillChatModal
        isOpen={isAIChatOpen}
        onClose={closeAIChat}
        targetDate={targetDate}
        targetSessionId={targetSessionId}
        targetMessageId={targetMessageId}
        initialInputText={initialInputText}
        inputFocusRequest={inputFocusRequest}
        registerBackHandler={registerAIChatBackHandler}
        onUnreadAssistantMessage={incrementUnreadCount}
        onMarkRead={markAIChatRead}
        onRequestReturnToAI={requestAIChatReturn}
      />
    </AIChatWindowContext.Provider>
  );
};

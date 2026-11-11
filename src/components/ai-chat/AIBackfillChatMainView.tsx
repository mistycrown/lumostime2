/**
 * @file AIBackfillChatMainView.tsx
 * @updated 2026-11-11: Forwards goal and achievement rule commands to the conversation.
 * @updated 2026-11-09: Passes explicit scene confirmation commands to the conversation pane.
 * @updated 2026-11-08: Forwards confirmed activity-system commands to persisted proposal previews.
 * @updated 2026-11-04: Connects full and Plan-only reply rollback controls.
 * @updated 2026-10-09: Hides the home composer whenever a chat overlay is open.
 * @input Chat home and conversation-pane props
 * @output Main AI chat view
 * @pos Component Support (AI Integration)
 * @description Keeps home and conversation view composition out of the modal coordinator.
 * @updated 2026-09-22: Extracted main chat view composition.
 * @updated 2026-09-30: Wires conversation scroll tracking for keyboard-safe bottom following.
 * @updated 2026-09-30: Transfers the AI homepage composer draft into the latest focused conversation on focus.
 */

import { AIChatHome } from './AIChatHome';
import { AIBackfillChatConversationPane } from './AIBackfillChatConversationPane';

export function AIBackfillChatMainView(props: Record<string, any>) {
  const {
    AI_CHAT_THEME,
    CHAT_MARKDOWN_COMPONENTS,
    QUICK_ADD_BACKFILL_PREFIX,
    QUICK_ADD_NOTE_PREFIX,
    QUICK_ADD_TODO_PREFIX,
    accentMix,
    activePersona,
    activeSession,
    activitySetupCommands,
    sceneSetupCommands,
    goalSetupCommands,
    achievementSetupCommands,
    assistantLetterSnapshot,
    assistantMemorySnapshot,
    assistantNewspaperSnapshot,
    assistantReminderSnapshot,
    createDefaultSession,
    emptyPromptExampleGroups,
    emptyStateMaxWidthClassName,
    expandedDreamUpdateMessageIds,
    expandedLocalQueryMessageIds,
    expandedMemoryUpdateMessageIds,
    expandedReasoningMessageIds,
    expandedReminderUpdateMessageIds,
    focusComposerAtEnd,
    formatAssistantDateTimeForDisplay,
    formatConversationTime,
    handleMessageElementRef,
    handleOpenAssistantLetterDetail,
    handleOpenAssistantLetterHistoryViewer,
    handleOpenChatView,
    handleOpenDailyNewspaper,
    handleOpenDailyReviewNarrative,
    handleOpenMonthlyNewspaper,
    handleOpenMonthlyReviewNarrative,
    handleOpenNewspaperHistoryViewer,
    handleOpenAssistantMemoryViewer,
    handleOpenWeeklyNewspaper,
    handleOpenWeeklyReviewNarrative,
    handleRetryMessage,
    handleUndoPlannedArrangement,
    handleUndoAllActions,
    plannedLogIds,
    isHomeView,
    isLoading,
    isOverlayOpen,
    messagesEndRef,
    messagesScrollContainerRef,
    handleConversationScroll,
    onOpenAssistantLetter,
    onOpenDailyNewspaper,
    onOpenDailyReviewNarrative,
    onOpenMonthlyNewspaper,
    onOpenMonthlyReviewNarrative,
    onOpenWeeklyNewspaper,
    onOpenWeeklyReviewNarrative,
    renderAppliedAction,
    revealedAssistantPartCounts,
    resolveMessageDebugViewer,
    resolveSessionPersona,
    setActiveSessionId,
    setDebugViewer,
    setInputText,
    setIsHistoryPanelOpen,
    setIsHomeView,
    setIsPersonaPanelOpen,
    setIsShortcutSettingsOpen,
    setLocalQueryExpansion,
    setMemoryUpdateExpansion,
    setReasoningExpansion,
    setReminderUpdateExpansion,
    setDreamUpdateExpansion,
    setSessions,
    pendingHomeMessageRef,
    shortcuts,
    sortedSessions,
    theme,
    toggleDreamUpdateExpansion,
    toggleLocalQueryExpansion,
    toggleMemoryUpdateExpansion,
    toggleReasoningExpansion,
    toggleReminderUpdateExpansion,
    userProfile,
    conversationMaxWidthClassName
  } = props;
  return (
    isHomeView ? (
            <AIChatHome
              assistantMemory={assistantMemorySnapshot}
              assistantReminders={assistantReminderSnapshot}
              assistantLetters={assistantLetterSnapshot}
              newspapers={assistantNewspaperSnapshot}
              shortcuts={shortcuts}
              sortedSessions={sortedSessions}
              theme={AI_CHAT_THEME}
              isLoading={isLoading}
              isOverlayOpen={isOverlayOpen}
              formatConversationTime={formatConversationTime}
              getSessionPersona={resolveSessionPersona}
              onOpenChat={handleOpenChatView}
              onOpenLetters={handleOpenAssistantLetterHistoryViewer}
              onOpenNewspapers={handleOpenNewspaperHistoryViewer}
              onOpenLetter={handleOpenAssistantLetterDetail}
              onOpenNewspaper={(item) => {
                if (item.period === 'daily') {
                  handleOpenDailyNewspaper(item.startDate);
                } else if (item.period === 'weekly' && item.endDate) {
                  handleOpenWeeklyNewspaper(item.startDate, item.endDate);
                } else if (item.period === 'monthly' && item.endDate) {
                  handleOpenMonthlyNewspaper(item.startDate, item.endDate);
                }
              }}
              onOpenMemory={handleOpenAssistantMemoryViewer}
              onOpenHistory={() => setIsHistoryPanelOpen(true)}
              onOpenSettings={() => setIsShortcutSettingsOpen(true)}
              onFocusChat={(text) => {
                const latestSession = sortedSessions[0] || activeSession;
                if (latestSession) {
                  setActiveSessionId(latestSession.id);
                }
                setInputText(text);
                setIsHomeView(false);
                focusComposerAtEnd();
              }}
              onQuickAddTodo={() => {
                if (activeSession?.templateMeta) {
                  const nextSession = createDefaultSession(activeSession.personaId);
                  setSessions((prev) => [...prev, nextSession]);
                  setActiveSessionId(nextSession.id);
                }
                setIsHomeView(false);
                setInputText(QUICK_ADD_TODO_PREFIX);
                focusComposerAtEnd();
              }}
              onQuickAddNote={() => {
                if (activeSession?.templateMeta) {
                  const nextSession = createDefaultSession(activeSession.personaId);
                  setSessions((prev) => [...prev, nextSession]);
                  setActiveSessionId(nextSession.id);
                }
                setIsHomeView(false);
                setInputText(QUICK_ADD_NOTE_PREFIX);
                focusComposerAtEnd();
              }}
              onQuickAddBackfill={() => {
                if (activeSession?.templateMeta) {
                  const nextSession = createDefaultSession(activeSession.personaId);
                  setSessions((prev) => [...prev, nextSession]);
                  setActiveSessionId(nextSession.id);
                }
                setIsHomeView(false);
                setInputText(QUICK_ADD_BACKFILL_PREFIX);
                focusComposerAtEnd();
              }}
              onSendShortcut={(text) => {
                const latestSession = sortedSessions[0] || activeSession;
                if (!latestSession) return;
                pendingHomeMessageRef.current = text;
                setActiveSessionId(latestSession.id);
                setIsHomeView(false);
              }}
            />
          ) : (
            <AIBackfillChatConversationPane
            accentMix={accentMix}
            activePersona={activePersona}
            activeSession={activeSession}
            activitySetupCommands={activitySetupCommands}
            sceneSetupCommands={sceneSetupCommands}
            goalSetupCommands={goalSetupCommands}
            achievementSetupCommands={achievementSetupCommands}
            conversationMaxWidthClassName={conversationMaxWidthClassName}
            emptyPromptExampleGroups={emptyPromptExampleGroups}
            emptyStateMaxWidthClassName={emptyStateMaxWidthClassName}
            expandedDreamUpdateMessageIds={expandedDreamUpdateMessageIds}
            expandedLocalQueryMessageIds={expandedLocalQueryMessageIds}
            expandedMemoryUpdateMessageIds={expandedMemoryUpdateMessageIds}
            expandedReasoningMessageIds={expandedReasoningMessageIds}
            expandedReminderUpdateMessageIds={expandedReminderUpdateMessageIds}
            formatAssistantDateTimeForDisplay={formatAssistantDateTimeForDisplay}
            formatConversationTime={formatConversationTime}
            getMessageDebugViewer={resolveMessageDebugViewer}
            isLoading={isLoading}
            markdownComponents={CHAT_MARKDOWN_COMPONENTS}
            messagesEndRef={messagesEndRef}
            messagesScrollContainerRef={messagesScrollContainerRef}
            onConversationScroll={handleConversationScroll}
            onMessageRef={handleMessageElementRef}
            onOpenDailyNewspaper={handleOpenDailyNewspaper}
            onOpenDailyReviewNarrative={handleOpenDailyReviewNarrative}
            onOpenAssistantLetter={handleOpenAssistantLetterDetail}
            onOpenDebugViewer={setDebugViewer}
            onOpenMonthlyNewspaper={handleOpenMonthlyNewspaper}
            onOpenMonthlyReviewNarrative={handleOpenMonthlyReviewNarrative}
            onOpenWeeklyNewspaper={handleOpenWeeklyNewspaper}
            onOpenWeeklyReviewNarrative={handleOpenWeeklyReviewNarrative}
            onRetryMessage={handleRetryMessage}
            onUndoPlannedArrangement={handleUndoPlannedArrangement}
            onUndoAllActions={handleUndoAllActions}
            plannedLogIds={plannedLogIds}
            renderAppliedAction={renderAppliedAction}
            revealedAssistantPartCounts={revealedAssistantPartCounts}
            setDreamUpdateExpansion={toggleDreamUpdateExpansion}
            setLocalQueryExpansion={toggleLocalQueryExpansion}
            setMemoryUpdateExpansion={toggleMemoryUpdateExpansion}
            setReasoningExpansion={toggleReasoningExpansion}
            setReminderUpdateExpansion={toggleReminderUpdateExpansion}
            theme={AI_CHAT_THEME}
            userProfile={userProfile}
            />
          )
  );
}

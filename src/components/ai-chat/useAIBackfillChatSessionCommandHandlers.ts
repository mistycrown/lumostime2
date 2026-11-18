/**
 * @file useAIBackfillChatSessionCommandHandlers.ts
 * @updated 2026-11-18: Explains concrete instructions, required details and preview confirmation in the greeting.
 * @updated 2026-11-09: Includes time-block scenes in the guided setup greeting.
 * @updated 2026-11-09: Introduces guided activity-system setup in the template greeting.
 * @updated 2026-11-08: Adds creation of a persistent settings-assistant template session.
 * @input Session state, session persistence callbacks, and composer controls
 * @output New-session, history, rename/delete, and review-command fill handlers
 * @pos Component Support (AI Integration)
 * @description Keeps session list commands and composer shortcuts out of the main chat modal.
 * @updated 2026-09-22: Extracted session command handlers from AIBackfillChatModal.
 */
import type { MutableRefObject, Dispatch, SetStateAction } from 'react';
import type { AIChatSession } from './AIBackfillChatShared';
import {
  createMonthlyReviewTemplateSession,
  createWeeklyReviewTemplateSession
} from './AIBackfillChatTemplateFlow';
import { createDefaultSession } from './AIBackfillChatInitialization';
import { createDefaultChatSession } from './AIBackfillChatSessionHelpers';

export interface AIBackfillChatSessionCommandHandlerOptions {
  activeRequestRef: MutableRefObject<{ sessionId: string } | null>;
  activeSession: AIChatSession | null;
  activeSessionId: string;
  addToast: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
  composerTextareaRef: MutableRefObject<HTMLTextAreaElement | null>;
  editingSessionId: string | null;
  editingSessionTitle: string;
  isLoading: boolean;
  mutateSession: (sessionId: string, updater: (session: AIChatSession) => AIChatSession) => void;
  sessions: AIChatSession[];
  sortedSessions: AIChatSession[];
  setActiveSessionId: Dispatch<SetStateAction<string>>;
  setDeleteConfirmPersonaId: Dispatch<SetStateAction<string | null>>;
  setDeleteConfirmSessionId: Dispatch<SetStateAction<string | null>>;
  setEditingSessionId: Dispatch<SetStateAction<string | null>>;
  setEditingSessionTitle: Dispatch<SetStateAction<string>>;
  setInputText: Dispatch<SetStateAction<string>>;
  setIsHistoryPanelOpen: Dispatch<SetStateAction<boolean>>;
  setIsHomeView: Dispatch<SetStateAction<boolean>>;
  setIsNewSessionDialogOpen: Dispatch<SetStateAction<boolean>>;
  setSessions: Dispatch<SetStateAction<AIChatSession[]>>;
}

export const useAIBackfillChatSessionCommandHandlers = ({
  activeRequestRef,
  activeSession,
  activeSessionId,
  addToast,
  composerTextareaRef,
  editingSessionId,
  editingSessionTitle,
  isLoading,
  mutateSession,
  sessions,
  sortedSessions,
  setActiveSessionId,
  setDeleteConfirmPersonaId,
  setDeleteConfirmSessionId,
  setEditingSessionId,
  setEditingSessionTitle,
  setInputText,
  setIsHistoryPanelOpen,
  setIsHomeView,
  setIsNewSessionDialogOpen,
  setSessions
}: AIBackfillChatSessionCommandHandlerOptions) => {
    const handleCloseNewSessionDialog = () => {
      setIsNewSessionDialogOpen(false);
    };
  
    const handleOpenNewSessionDialog = () => {
      if (!activeSession) {
        return;
      }
  
      setEditingSessionId(null);
      setEditingSessionTitle('');
      setDeleteConfirmSessionId(null);
      setIsNewSessionDialogOpen(true);
    };
  
    const handleCreateGenericSession = () => {
      if (!activeSession) {
        return;
      }
  
      const nextSession = createDefaultSession(activeSession.personaId);
      setSessions((prev) => [nextSession, ...prev]);
      setActiveSessionId(nextSession.id);
      handleCloseNewSessionDialog();
      setIsHistoryPanelOpen(false);
      setIsHomeView(false);
    };
  
    const handleCreateSessionWithPersona = (personaId: string) => {
      const nextSession = createDefaultSession(personaId);
      setSessions((prev) => [nextSession, ...prev]);
      setActiveSessionId(nextSession.id);
      handleCloseNewSessionDialog();
      setEditingSessionId(null);
      setEditingSessionTitle('');
      setDeleteConfirmSessionId(null);
      setDeleteConfirmPersonaId(null);
      setIsHistoryPanelOpen(false);
      setIsHomeView(false);
    };
  
    const handleOpenWeeklyReviewTemplateSelection = () => {
      if (!activeSession) {
        return;
      }
  
      const templateSession = createWeeklyReviewTemplateSession(activeSession.personaId);
  
      setSessions((prev) => [templateSession, ...prev]);
      setActiveSessionId(templateSession.id);
      handleCloseNewSessionDialog();
      setIsHistoryPanelOpen(false);
      setInputText('');
      setIsHomeView(false);
    };
  
    const handleOpenMonthlyReviewTemplateSelection = () => {
      if (!activeSession) {
        return;
      }
  
      const templateSession = createMonthlyReviewTemplateSession(activeSession.personaId);
  
      setSessions((prev) => [templateSession, ...prev]);
      setActiveSessionId(templateSession.id);
      handleCloseNewSessionDialog();
      setIsHistoryPanelOpen(false);
      setInputText('');
      setIsHomeView(false);
    };

    const handleCreateSettingsAssistantSession = () => {
      if (!activeSession || isLoading) return;
      const session = createDefaultChatSession(activeSession.personaId, {
        title: '设置助手',
        templateMeta: { templateType: 'settings_assistant', stage: 'ready' },
        messages: [{
          id: crypto.randomUUID(), role: 'assistant', createdAt: Date.now(),
          content: '你好，我是 LumosTime 设置助手。你可以查询当前配置、询问功能用法，或直接告诉我要改什么。\n\n请明确说明对象和具体内容，例如：\n- 在“生活”分类下新增活动“跑步”。\n- 新建领域“健康”，把“跑步”关联到“健康”。\n- 在“生活事务”下新增待办“预约体检”。\n- 把“工作日”场景的“上午专注”改为 0900—1130。\n- 把目标“每周阅读”的目标值改为 5 小时。\n- 把“阅读奖励”改为每 30 分钟获得 2 光点。\n\n标签、领域、待办、场景、目标系列/子目标及成就规则都按你的明确指令调整。我不会根据身份或泛泛讨论自动设计体系、安排日程或拆解目标；缺少必要信息会先询问。图标可自动补齐，具体待办无需图标。方案预览确认后设置；涉及历史迁移时需手动勾选确认。\n\n首次发送时，如果检测到默认标签和初始数据，系统会先询问是否清空示例，选择后再继续。'
        }]
      });
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      handleCloseNewSessionDialog();
      setIsHistoryPanelOpen(false);
      setInputText('');
      setIsHomeView(false);
    };
  
    const handleFillWriteWeeklyNarrativeCommand = () => {
      setInputText('写入 AI 叙事');
      window.requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
      });
    };
  
    const handleFillWriteMonthlyNarrativeCommand = () => {
      setInputText('写入 AI 叙事');
      window.requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
      });
    };
  
    const handleFillDailyNarrativeCommand = () => {
      setInputText('叙事');
      window.requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
      });
    };
  
    const handleFillDailyNewspaperCommand = () => {
      setInputText('小报');
      window.requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
      });
    };
  
    const handleStartRenameSession = (session: AIChatSession) => {
      setDeleteConfirmSessionId(null);
      setEditingSessionId(session.id);
      setEditingSessionTitle(session.title);
    };
  
    const handleCancelRenameSession = () => {
      setEditingSessionId(null);
      setEditingSessionTitle('');
    };
  
    const handleSelectSessionFromHistory = (sessionId: string) => {
      setActiveSessionId(sessionId);
      setIsHistoryPanelOpen(false);
      setIsHomeView(false);
    };
  
    const handleToggleDeleteSession = (sessionId: string) => {
      setEditingSessionId(null);
      setEditingSessionTitle('');
      setDeleteConfirmSessionId((current) => (current === sessionId ? null : sessionId));
    };
  
    const handleCommitRenameSession = (sessionId: string) => {
      const nextTitle = editingSessionTitle.trim() || '新对话';
      mutateSession(sessionId, (session) => ({
        ...session,
        title: nextTitle
      }));
      setEditingSessionId(null);
      setEditingSessionTitle('');
      addToast('success', '已重命名对话');
    };
  
    const handleDeleteSession = (sessionId: string) => {
      const targetSession = sessions.find((session) => session.id === sessionId);
      if (!targetSession) {
        return;
      }
  
      if (isLoading && activeRequestRef.current?.sessionId === sessionId) {
        addToast('warning', '当前对话正在请求中，请先停止再删除。');
        return;
      }
  
      const remainingSessions = sortedSessions.filter((session) => session.id !== sessionId);
  
      if (remainingSessions.length === 0) {
        const fallbackSession = createDefaultSession(targetSession.personaId);
        setSessions([fallbackSession]);
        setActiveSessionId(fallbackSession.id);
      } else {
        setSessions((prev) => prev.filter((session) => session.id !== sessionId));
        if (activeSessionId === sessionId) {
          setActiveSessionId(remainingSessions[0].id);
        }
      }
  
      if (editingSessionId === sessionId) {
        handleCancelRenameSession();
      }
      setDeleteConfirmSessionId(null);
      addToast('success', '已删除对话');
    };
  return {
    handleCancelRenameSession,
    handleCloseNewSessionDialog,
    handleCommitRenameSession,
    handleCreateGenericSession,
    handleCreateSettingsAssistantSession,
    handleCreateSessionWithPersona,
    handleDeleteSession,
    handleFillDailyNarrativeCommand,
    handleFillDailyNewspaperCommand,
    handleFillWriteMonthlyNarrativeCommand,
    handleFillWriteWeeklyNarrativeCommand,
    handleOpenMonthlyReviewTemplateSelection,
    handleOpenNewSessionDialog,
    handleOpenWeeklyReviewTemplateSelection,
    handleSelectSessionFromHistory,
    handleStartRenameSession,
    handleToggleDeleteSession
  };
};

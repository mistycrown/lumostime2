/**
 * @updated 2026-11-16: Includes self-belief groups in exports and manual sync snapshots.
 * @updated 2026-11-10: Keeps the wide-screen custom-filter surface offset from the persistent navigation rail.
 * @updated 2026-10-04: Key focus editors by session identity to commit and reset note drafts.
 * @file App.tsx
 * @updated 2026-11-24: Includes migrated goals in backups, resets and clearing.
 * @updated 2026-11-22: Hides bottom navigation while the todo schedule assignment modal is open.
 * @updated 2026-11-12: Routes mobile Timeline reselection directly through the shared three-layout cycle.
 * @updated 2026-11-10: Includes multi-day view in the repeated Timeline navigation cycle.
 * @updated 2026-11-09: Wires explicit desktop timeline layout selection through existing app state.
 * @updated 2026-11-08: Connects desktop primary navigation and scopes settings overlays to the desktop workspace.
 * @updated 2026-11-04: Persists quick-created tasks from log and active-session association pickers.
 * @updated 2026-11-04: AI shortcut entry explicitly requests composer focus instead of stopping at the AI homepage.
 * @updated 2026-11-03: Routes the floating-menu open-timer shortcut to the record page without changing active sessions.
 * @updated 2026-11-01: Registers automatic switch log persistence and clears Routine state when its timer is replaced.
 * @updated 2026-11-01: Appends asynchronous timer photos to the latest session even after closing the detail view.
 * @updated 2026-10-30: Keeps cloud transfer stage and image counts visible across views.
 * @updated 2026-10-18: Includes principle groups in manual backups.
 * @updated 2026-10-17: Reconciles local reminders on resume and opens todos from reminder notifications.
 * @updated 2026-10-16: Keeps the selected occurrence date when handling desktop widget completion actions.
 * @updated 2026-10-16: Supplies parent-child migration targets when deleting todos.
 * @updated 2026-10-13: Uses native widget restore with legacy migration and live preference mirroring.
 * @updated 2026-10-07: Includes node categories in exports and data reset flows.
 * @updated 2026-10-06: Mounts node navigation and includes metadata in backup and reset flows.
 * @updated 2026-10-03: Runs Feishu synchronization in the main app and marks dataset resets as replacements.
 * @updated 2026-10-02: Routes settings transfers through the shared sync coordinator and blocks editing during cloud application.
 * @input localStorage (logs, todos, user preferences), Capacitor Plugins (AppUsage, FocusNotification), Services (webdav, ai, nfc)
 * @output Main UI Render, State Management, Data Persistence (JSON in localStorage)
 * @pos Root Component, Application Entry Point (Logic Hub)
 * @description The main component that holds the global state (logs, todos, active sessions) and handles routing between views and overlays, including preserving standalone return paths for search and custom filters while keeping export/import, NFC stop confirmation, and reset flows aligned with repository-backed data.
 * @updated 2026-10-01: Hides the global bottom navigation while the full-screen gallery overlay is open.
 * @updated 2026-09-27: Recovers once from stale Vite dependencies when loading the focus detail overlay.
 * @updated 2026-09-27: Hides the bottom navigation while any AI newspaper detail is open.
 * @updated 2026-09-20: Restores the AI workspace after review newspaper details opened from the AI homepage are closed.
 * @updated 2026-08-26: Makes Routine transitions wait for each stopped step to enter the shared log-save path.
 * @updated 2026-08-27: Keeps Routine starts on the Record page by bypassing timer auto-jump preferences.
 * @updated 2026-09-12: Resolves Routine activities across categories when legacy or moved steps retain stale category IDs.
 * @updated 2026-09-14: Honors per-step checklist note inclusion settings during Routine runs.
 * @updated 2026-06-21: Centralized active-session stop persistence so floating-ball stops and app-awareness finishes always submit logs through the same path.
 * @updated 2026-08-10: Excluded timeline Plan blocks from default backfill time inference.
 * @updated 2026-08-10: Adds temporary focus-detail ownership diagnostics for Android immersive-mode investigation.
 * @updated 2026-07-30: Mounted recurring auto-Plan creation so Repeat todo plan blocks are replenished once per day and after planning config edits.
 * @updated 2026-07-06: Included self-belief library data in user backup/export payloads and reset clearing so AI-created self-beliefs participate in cloud sync.
 * @updated 2026-06-15: Added a sync conflict confirmation modal so timestamp-vs-size contradictions during cloud sync now pause before a smaller JSON can overwrite a larger one.
 * @updated 2026-05-21: Localized the todo deletion confirmation modal into Chinese so the warning copy and action labels match the rest of the app.
 * @updated 2026-05-18: Added a desktop AI widget shell route that reuses the full app provider tree but swaps the normal layout for a compact always-on-top quick-chat window.
 * @updated 2026-05-18: Added bootstrap readiness timing logs so slow Electron startup can be traced to the async hydration gate.
 * @updated 2026-05-17: 在 Electron 主应用启动时自动恢复已启用的 PC 端小组件，并与设置页共享桌面小组件启动偏好读取逻辑。
 * @updated 2026-05-17: 增加 Electron 桌面小组件动作处理逻辑，支持 toggle_todo, open_todo 和 'start_focus' 快捷开始任务专注。
 * @updated 2026-08-25: Passes Activity updates and full log history into custom attribute controls for quick option creation and usage ordering.
 * @updated 2026-05-13: Normalized reserved todo categories before passing them into UI editors and pickers so the system `未来` bucket behaves like a first-class category even when older saved data has not persisted it yet.
 * @updated 2026-06-13: Included data collections and collection entries in JSON backup export payloads so themed collections travel with user data backups.
 * @updated 2026-05-18: Included the full achievement bottle backup block in JSON export payloads so synced exports now carry achievement progress too.
 * @updated 2026-05-18: Included the persisted custom color group in JSON export payloads so user-defined palette swatches travel with backup data.
 * @updated 2026-05-17: Added unified AI backup payload export so chat sessions, prompts, assistant memory, Dream state, and sanitized AI presets now travel inside the main JSON backup together with the rest of the app data.
 * @updated 2026-08-10: Included Android widget templates plus unified appearance and TimePal settings in JSON export payloads so configured widgets and visual preferences can be restored after reinstalling the app.
 * @updated 2026-08-11: Routes imported JSON through the explicit local-edit path so it is retained for the next cloud upload.
 * @updated 2026-05-10: Upgraded the post-start timer auto-jump flow to support none, focus-detail, and immersive entry modes while preserving scene-card immersive overrides.
 * @updated 2026-05-10: Made the widget supplement-log shortcut snap the timeline date back to today before opening the backfill modal.
 * @updated 2026-04-27: Passed todo delete callbacks into the shared quick-actions sheet path so list and week todo action bars can trigger task removal.
 * @updated 2026-04-22: Mounted the shared AI chat window at the app level so it can keep running in the background after the modal UI is closed.
 * @updated 2026-04-25: Added AI assistant widget shortcut handling so Android widget shortcut slots can open the shared AI chat window.
 * @updated 2026-04-26: Added Android assistant notification navigation consumption so tapping a background AI alert reopens the shared chat at the exact target message.
 * @updated 2026-07-31: Added a temporary active Chronicle layout state so tapping the active Timeline nav item toggles layouts without changing the settings default.
 * @updated 2026-10-25: Opens shared copyable report receipts for startup, hydration and imported-file failures.
 * @updated 2026-08-26: Added Routine configuration state and sequential session orchestration.
 * @updated 2026-09-22: Included Memoir filters and persisted user preferences in export/sync payloads.
 *
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Buffer } from 'buffer';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { AppView } from './types';
import type { ActiveRoutineRun, ActiveSession, AppAwarenessSessionMeta, Log, Routine, RoutineStep, TodoItem } from './types';
import { resetRoutineChecklist, toggleRoutineChecklistItem } from './utils/routineChecklist';
import AssistantAgent from './plugins/AssistantAgentPlugin';

import { ToastProvider, useToast } from './contexts/ToastContext';
import { DataProvider, useData } from './contexts/DataContext';
import { NodeProvider } from './contexts/NodeContext';
import { NodeDetailOverlay } from './components/NodeDetailOverlay';
import { SettingsProvider, useSettings } from './contexts/SettingsContext';
import { ReviewProvider, useReview } from './contexts/ReviewContext';
import { SessionProvider, useSession } from './contexts/SessionContext';
import { NavigationProvider, useNavigation } from './contexts/NavigationContext';
import { CategoryScopeProvider, useCategoryScope } from './contexts/CategoryScopeContext';
import { AchievementProvider, useAchievement } from './contexts/AchievementContext';
import { PrivacyProvider } from './contexts/PrivacyContext';
import { AIChatWindowProvider } from './contexts/AIChatWindowContext';
import { useAIChatWindow } from './contexts/AIChatWindowContext';

import { MainLayout } from './components/MainLayout';
import { AppRoutes } from './components/AppRoutes';
import { TimerFloating } from './components/TimerFloating';
import { AddLogModal } from './components/AddLogModal';
import { TodoDetailModal } from './components/TodoDetailModal';
import { GoalEditor } from './components/GoalEditor';
import { createGoalExamples } from './constants/goalExamples';
import { ConfirmModal } from './components/ConfirmModal';
import { ReferenceDeleteModal } from './components/ReferenceDeleteModal';
import { getTodoReferenceDeleteTargets } from './utils/referenceDeleteTargets';
import { SyncConflictModal } from './components/SyncConflictModal';
import { SyncDirectionModal } from './components/SyncDirectionModal';
import { SyncProgress } from './components/SyncProgress';
import { BottomNavigation } from './components/BottomNavigation';
import { LazyViewRecoveryBoundary } from './components/LazyViewRecoveryBoundary';

import { useLogManager } from './hooks/useLogManager';
import { useTodoManager } from './hooks/useTodoManager';
import { useTodoReminderNavigation } from './hooks/useTodoReminderNavigation';
import { useGoalManager } from './hooks/useGoalManager';
import { useReviewManager } from './hooks/useReviewManager';
import { useSyncManager } from './hooks/useSyncManager';
import { useFeishuAutoSync } from './hooks/useFeishuAutoSync';
import { markFeishuLogReplacement } from './services/feishuAutoSyncStore';
import { useAppInitialization } from './hooks/useAppInitialization';
import { useSearchManager } from './hooks/useSearchManager';
import { useDeepLink } from './hooks/useDeepLink';
import { useFloatingWindow } from './hooks/useFloatingWindow';
import { useAppDetection } from './hooks/useAppDetection';
import { useAppAwarenessRuntime } from './hooks/useAppAwarenessRuntime';
import { useHardwareBackButton } from './hooks/useHardwareBackButton';
import { useAppLifecycle } from './hooks/useAppLifecycle';
import { useWidgetBridgeSync } from './hooks/useWidgetBridgeSync';
import { useFloatingWindowSync } from './hooks/useFloatingWindowSync';
import {
  completeStartupDiagnostics,
  markStartupStage,
  STARTUP_TIMEOUT_EVENT,
  type StartupTimeoutDetail
} from './services/startupDiagnostics';
import {
  CRITICAL_DATA_ERROR_EVENT,
  getLatestCriticalDataError,
  reportException,
  type CriticalDataErrorDetail,
  withErrorReference
} from './services/errorReporting';
import { useRecurringPlanAutoCreation } from './hooks/useRecurringPlanAutoCreation';
import { assistantBackupService } from './services/assistantBackupService';
import { appearanceBackupService } from './services/appearanceBackupService';
import { preferencesBackupService } from './services/preferencesBackupService';
import { customColorGroupService } from './services/customColorGroupService';
import { DESKTOP_WIDGET_PREFERENCES_CHANGED_EVENT, getDesktopWidgetType, loadEnabledDesktopWidgetTypes, saveEnabledDesktopWidgetTypes, type DesktopWidgetStartupType } from './services/desktopWidgetService';
import { ShortcutWidgetAction } from './services/widgetShortcutService';
import { loadWidgetTemplatesFromStorage } from './services/widgetService';
import { splitLogByDays } from './utils/logUtils';
import { getLatestActualLogEndTime } from './utils/statLogUtils';
import { buildSceneGroupStateFromLegacySlots, getActiveSceneGroup, loadSceneGroupStateFromStorage, saveSceneGroupStateToStorage } from './utils/sceneGroupStorage';
import { getLocalDataTimestamp } from './utils/localDataTimestamp';
import { loadActiveRoutineRun, loadRoutines, saveActiveRoutineRun, saveRoutines } from './utils/routineStorage';
import { validateAndFixData } from './utils/dataValidation';
import { ensureQuickTodoCategory } from './utils/todoQuickCategoryUtils';
import { STORAGE_WRITE_ERROR_EVENT, StorageWriteErrorDetail } from './constants/storageKeys';
import {
  resolveAutoStartTimerJumpMode,
  shouldEnterImmersiveForAutoStartTimerJumpMode,
  shouldOpenFocusDetailForAutoStartTimerJumpMode
} from './utils/autoStartTimerJumpMode';
import {
  AutoLinkViewLazy as AutoLinkView,
  FiltersSettingsViewLazy as FiltersSettingsView,
  FocusDetailViewLazy as FocusDetailView,
  SearchViewLazy as SearchView,
  SettingsViewLazy as SettingsView,
  ShareViewLazy as ShareView,
  startLazyViewPreload
} from './utils/lazyViews';
import { DesktopAIWidgetView } from './views/desktop/DesktopAIWidgetView';

const APP_READY_EVENT = 'lumostime:app-ready';
const getBootstrapTimingNow = (): number => (
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
);

// Polyfill Buffer for webdav library
if (typeof window !== 'undefined') {
  window.Buffer = window.Buffer || Buffer;
}

import { 
  CATEGORIES, 
  SCOPES, 
  MOCK_TODO_CATEGORIES, 
  INITIAL_GOALS, 
  INITIAL_TODOS, 
  INITIAL_LOGS,
  DEFAULT_REVIEW_TEMPLATES,
  DEFAULT_CHECK_TEMPLATES
} from './constants';
import { DEFAULT_PRINCIPLE_PRESETS } from './constants/principlePresets';
import { DEFAULT_SCENE_PRESETS } from './constants/scenePresets';
import { getNextTimelineLayout, type TimelineLayoutMode } from './services/timelineLayoutService';

const OverlayFallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#fdfbf7]">
    <div className="rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-sm">
      <div className="text-sm font-medium text-stone-500">{label}</div>
    </div>
  </div>
);

const AppContent: React.FC = () => {
  // Use Contexts
  const {
    autoLinkRules, setAutoLinkRules,
    autoApplyAutoLinkRules, setAutoApplyAutoLinkRules,
    autoApplyTodoLink, setAutoApplyTodoLink,
    minIdleTimeThreshold, setMinIdleTimeThreshold,
    defaultView, setDefaultView,
    defaultArchiveView, setDefaultArchiveView,
    defaultIndexView, setDefaultIndexView,
    defaultRecordView, setDefaultRecordView,
    navigationModuleVisibility, setNavigationModuleVisibility,
    customNarrativeTemplates, setCustomNarrativeTemplates,
    userPersonalInfo, setUserPersonalInfo,
    customStickerSets, setCustomStickerSets,
    customStickers, setCustomStickers,
    filters, setFilters,
    memoirFilterConfig,
    autoFocusNote, setAutoFocusNote,
    autoStartTimerJumpMode,
    timelineGalleryMode, setTimelineGalleryMode,
    timelineSortOrder, setTimelineSortOrder,
    timelineQuickActions, setTimelineQuickActions,
    timelineLayout: defaultTimelineLayout,
    collapseThreshold, setCollapseThreshold,
    manualSyncMode, setManualSyncMode
  } = useSettings();

  const { addToast } = useToast();
  const {
    openAIChat,
    shouldReturnToAIChat,
    consumeAIChatReturn
  } = useAIChatWindow();
  const [activeTimelineLayout, setActiveTimelineLayout] = useState<TimelineLayoutMode>(defaultTimelineLayout);
  const [isTodoScheduleAssignOpen, setIsTodoScheduleAssignOpen] = useState(false);
  const lastStorageErrorToastRef = useRef<{ signature: string; timestamp: number } | null>(null);
  const hasRestoredDesktopWidgetsRef = useRef(false);
  const desktopWindowType = getDesktopWidgetType();
  const isDesktopAIWidgetWindow = desktopWindowType === 'ai';

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    let cancelled = false;
    let appStateListener: Awaited<ReturnType<typeof CapacitorApp.addListener>> | null = null;

    const consumePendingAssistantNavigation = async () => {
      try {
        const pendingNavigation = await AssistantAgent.consumePendingAssistantNavigation();
        if (cancelled || !pendingNavigation.hasPending) {
          return;
        }

        openAIChat({
          ...(pendingNavigation.targetSessionId ? { targetSessionId: pendingNavigation.targetSessionId } : {}),
          ...(pendingNavigation.targetMessageId ? { targetMessageId: pendingNavigation.targetMessageId } : {})
        });
      } catch (error) {
        if (!cancelled) {
          console.error('[App] Failed to consume pending assistant navigation', error);
        }
      }
    };

    void consumePendingAssistantNavigation();

    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void consumePendingAssistantNavigation();
      }
    }).then((listener) => {
      appStateListener = listener;
    }).catch((error) => {
      console.error('[App] Failed to register assistant navigation listener', error);
    });

    return () => {
      cancelled = true;
      void appStateListener?.remove();
    };
  }, [openAIChat]);

  useEffect(() => {
    const handleStorageWriteError = (event: Event) => {
      const customEvent = event as CustomEvent<StorageWriteErrorDetail>;
      const detail = customEvent.detail;
      if (!detail) {
        return;
      }

      const now = Date.now();
      const signature = `${detail.key}:${detail.isQuotaExceeded}`;
      const lastToast = lastStorageErrorToastRef.current;

      if (lastToast && lastToast.signature === signature && now - lastToast.timestamp < 4000) {
        return;
      }

      lastStorageErrorToastRef.current = { signature, timestamp: now };
      addToast(
        'error',
        detail.isQuotaExceeded
          ? `写入失败：${detail.key}（存储空间不足）`
          : `写入失败：${detail.key}`
      );
    };

    window.addEventListener(STORAGE_WRITE_ERROR_EVENT, handleStorageWriteError as EventListener);
    return () => {
      window.removeEventListener(STORAGE_WRITE_ERROR_EVENT, handleStorageWriteError as EventListener);
    };
  }, [addToast]);

  const {
    isAddModalOpen, setIsAddModalOpen,
    isTodoModalOpen,
    isTodoManaging,
    isGoalEditorOpen,
    isTagsManaging,
    isScopeManaging,
    isAutoLinkOpen, setIsAutoLinkOpen,
    isSettingsOpen, setIsSettingsOpen,
    isSearchOpen, setIsSearchOpen,
    goalV2DetailId, setGoalV2DetailId,
    isFiltersOpen, setIsFiltersOpen,
    activeFilterId, setActiveFilterId,
    isDailyReviewOpen, setIsDailyReviewOpen,
    isDailyNewspaperOpen, setIsDailyNewspaperOpen,
    isWeeklyNewspaperOpen,
    isMonthlyNewspaperOpen,
    setIsWeeklyNewspaperOpen,
    setIsMonthlyNewspaperOpen,
    isOnThisDayOpen, setIsOnThisDayOpen,
    currentReviewDate, setCurrentReviewDate,
    setCurrentDailyNewspaperDate,
    setCurrentWeeklyNewspaperStart,
    setCurrentWeeklyNewspaperEnd,
    setCurrentMonthlyNewspaperStart,
    setCurrentMonthlyNewspaperEnd,
    setCurrentOnThisDayDate,
    isWeeklyReviewOpen,
    isMonthlyReviewOpen,
    isAchievementOpen,
    selectedTagId, setSelectedTagId,
    selectedCategoryId, setSelectedCategoryId,
    selectedScopeId, setSelectedScopeId,
    setIsGoalBatchManaging,
    editingLog,
    editingTodo,
    newTodoDraft,
    editingGoal,
    goalScopeId,
    focusDetailSessionId, setFocusDetailSessionId,
    isShareViewOpen, setIsShareViewOpen,
    sharingLog,
    statsTitle, setStatsTitle,
    currentView, setCurrentView,
    setCurrentDate,
    initialLogTimes,
    setReturnToSearch,
    setIsSearchOpenedFromSettings,
    isGalleryViewOpen,
    setIsGalleryViewOpen
  } = useNavigation();
  const previousMainViewRef = useRef<AppView>(currentView);

  useEffect(() => {
    const handleScheduleAssignOpenChange = (event: Event) => {
      setIsTodoScheduleAssignOpen(Boolean((event as CustomEvent<{ isOpen?: boolean }>).detail?.isOpen));
    };

    window.addEventListener('todo-schedule-assign-open-change', handleScheduleAssignOpenChange);
    return () => window.removeEventListener('todo-schedule-assign-open-change', handleScheduleAssignOpenChange);
  }, []);

  useEffect(() => {
    if (currentView === AppView.TIMELINE && previousMainViewRef.current !== AppView.TIMELINE) {
      setActiveTimelineLayout(defaultTimelineLayout);
    }
    previousMainViewRef.current = currentView;
  }, [currentView, defaultTimelineLayout]);

  const hasReviewNewspaperOpen = isDailyNewspaperOpen
    || isWeeklyNewspaperOpen
    || isMonthlyNewspaperOpen;

  useEffect(() => {
    if (hasReviewNewspaperOpen || !shouldReturnToAIChat || !consumeAIChatReturn()) {
      return;
    }

    openAIChat();
  }, [consumeAIChatReturn, hasReviewNewspaperOpen, openAIChat, shouldReturnToAIChat]);

  const handleTimelineReselect = useCallback(() => setActiveTimelineLayout(getNextTimelineLayout), []);
  const handlePrimaryViewChange = useCallback((view: AppView) => {
    if (view === AppView.TIMELINE) {
      if (currentView === AppView.TIMELINE) {
        handleTimelineReselect();
        return;
      }
      setActiveTimelineLayout(defaultTimelineLayout);
    }

    setCurrentView(view);
  }, [currentView, defaultTimelineLayout, handleTimelineReselect, setCurrentView]);

  const { categories, scopes, goals, goalsV2, setGoalsV2, majorGoals, setCategories, setScopes, setGoals, setMajorGoals, handleUpdateActivity } = useCategoryScope();
  const [routines, setRoutines] = useState<Routine[]>(() => loadRoutines());
  const [activeRoutineRun, setActiveRoutineRun] = useState<ActiveRoutineRun | null>(() => loadActiveRoutineRun());
  const activeRoutineRunRef = useRef<ActiveRoutineRun | null>(activeRoutineRun);
  const routinesRef = useRef<Routine[]>(routines);
  const routinesSnapshotRef = useRef(JSON.stringify(routines));

  useEffect(() => {
    routinesRef.current = routines;
    routinesSnapshotRef.current = JSON.stringify(routines);
    saveRoutines(routines);
  }, [routines]);

  useEffect(() => {
    const handleRoutinesUpdated = () => {
      const nextRoutines = loadRoutines();
      if (JSON.stringify(nextRoutines) !== routinesSnapshotRef.current) {
        setRoutines(nextRoutines);
      }
    };
    window.addEventListener('routinesUpdated', handleRoutinesUpdated);
    return () => window.removeEventListener('routinesUpdated', handleRoutinesUpdated);
  }, []);

  useEffect(() => {
    activeRoutineRunRef.current = activeRoutineRun;
    saveActiveRoutineRun(activeRoutineRun);
  }, [activeRoutineRun]);
  const { buildBackupPayload: buildAchievementBackupPayload } = useAchievement();
  const { startActivity, stopActivity, cancelSession, activeSessions, setActiveSessions, registerAutoStopLogSaver, isSessionPending } = useSession();
  useEffect(() => {
    if (activeRoutineRun && !activeSessions.some((session) => session.id === activeRoutineRun.currentSessionId)
      && !isSessionPending(activeRoutineRun.currentSessionId)) {
      setActiveRoutineRun(null);
    }
  }, [activeRoutineRun, activeSessions, isSessionPending]);
  const {
    logs,
    todos,
    todoCategories,
    usesFallbackSeedData,
    collections,
    collectionEntries,
    nodes, setNodes, nodeCategories, setNodeCategories,
    setLogs,
    setTodos,
    setTodoCategories
  } = useData();
  const normalizedTodoCategories = useMemo(() => ensureQuickTodoCategory(todoCategories), [todoCategories]);
  const {
    dailyReviews, weeklyReviews, monthlyReviews, onThisDayEntries, setDailyReviews, setWeeklyReviews, setMonthlyReviews, setOnThisDayEntries,
    reviewTemplates, setReviewTemplates,
    setReviewOverviewQuestionVisibility,
    checkTemplates, setCheckTemplates,
    dailyReviewTime, setDailyReviewTime,
    weeklyReviewTime, setWeeklyReviewTime,
    monthlyReviewTime, setMonthlyReviewTime,
    autoGenerateDailyReview, setAutoGenerateDailyReview,
    autoGenerateWeeklyReview, setAutoGenerateWeeklyReview,
    autoGenerateMonthlyReview, setAutoGenerateMonthlyReview
  } = useReview();

  // Implement Export/Import
  const handleExportData = async () => {
    // 从 localStorage 读取场景组设置（兼容旧版 sceneTimeSlots）
    const sceneGroupState = loadSceneGroupStateFromStorage();
    const sceneTimeSlots = getActiveSceneGroup(sceneGroupState)?.timeSlots || [];
    
    // 从 localStorage 读取原则库
    const principlesStr = localStorage.getItem('lumostime_principles');
    const principles = principlesStr ? JSON.parse(principlesStr) : [];
    const principleGroups = JSON.parse(localStorage.getItem('lumostime_principle_groups') || '[]');
    const selfBeliefsStr = localStorage.getItem('lumostime_self_beliefs');
    const selfBeliefs = selfBeliefsStr ? JSON.parse(selfBeliefsStr) : [];
    const selfBeliefGroups = JSON.parse(localStorage.getItem('lumostime_self_belief_groups') || '[]');
    const widgetTemplates = loadWidgetTemplatesFromStorage();
    const customColorGroup = customColorGroupService.getGroup();
    
    const data = {
      logs, nodes, nodeCategories, todos, categories, todoCategories, collections, collectionEntries, scopes, goals, goalsV2, goalSchemaVersion: 2, majorGoals,
      autoLinkRules, reviewTemplates, checkTemplates, dailyReviews, weeklyReviews,
      monthlyReviews, onThisDayEntries, customNarrativeTemplates, userPersonalInfo, customStickerSets, customStickers, filters,
      memoirFilterConfig,
      routines,
      customColorGroup,
      achievementData: buildAchievementBackupPayload(),
      aiData: assistantBackupService.buildBackupPayload(),
      appearanceData: appearanceBackupService.buildBackupPayload(),
      preferencesData: preferencesBackupService.buildBackupPayload(),
      widgetTemplates,
      sceneGroupState, // 新版：场景组状态
      sceneTimeSlots, // 添加场景设置
      principles, // 添加原则库
      principleGroups,
      selfBeliefs, // 添加自我认知库
      selfBeliefGroups,
      version: '1.0.0',
      timestamp: getLocalDataTimestamp()
    };
    const jsonContent = JSON.stringify(data, null, 2);
    const filename = `lumostime_backup_${new Date().toISOString().split('T')[0]}.json`;

    // Native 端优先写入文件系统，避免 WebView 下载文件不可见或无法找到
    if (Capacitor.isNativePlatform()) {
      try {
        const platform = Capacitor.getPlatform();
        const isAndroid = platform === 'android';
        const relativePath = isAndroid
          ? `Download/LumosTime/${filename}`
          : `LumosTime/${filename}`;

        await Filesystem.writeFile({
          path: relativePath,
          data: jsonContent,
          directory: isAndroid ? Directory.ExternalStorage : Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true
        });

        addToast(
          'success',
          isAndroid
            ? `备份已导出到 Download/LumosTime/${filename}`
            : `备份已导出到 Documents/LumosTime/${filename}`
        );
        return;
      } catch (error) {
        console.error('[Export] Native export failed, fallback to browser download:', error);
      }
    }

    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', '数据备份已下载');
  };

  const handleImportData = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsedData = JSON.parse(content);
        const { data, result } = validateAndFixData(parsedData);
        if (!result.isValid) {
          throw new Error(result.errors.join('; '));
        }

        await syncManager.handleLocalDataUpdate(data);
        addToast('success', 'Data imported successfully');
      } catch (error) {
        console.error('Import failed', error);
        const message = error instanceof Error ? error.message : 'Invalid JSON';
        const sentryEventId = reportException(error, {
          feature: 'data_import',
          operation: 'import_json_backup'
        });
        addToast('error', withErrorReference(`Import failed: ${message}`, sentryEventId));
      }
    };
    reader.readAsText(file);
  };

  // Use Custom Hooks
  useAppInitialization();
  useRecurringPlanAutoCreation();
  const logManager = useLogManager();
  useLayoutEffect(() => registerAutoStopLogSaver((stoppedLogs) => {
    stoppedLogs.forEach((log) => logManager.handleSaveLog(log));
  }));
  const todoManager = useTodoManager();
  useTodoReminderNavigation(todos, todoManager.openEditTodoModal);
  const goalManager = useGoalManager();
  const reviewManager = useReviewManager();
  const syncManager = useSyncManager(); // This handles visibility sync too
  useFeishuAutoSync(!desktopWindowType && !usesFallbackSeedData);
  const searchManager = useSearchManager();
  const { isHeaderScrolled } = useAppLifecycle();
  useHardwareBackButton();

  // 注意：自动生成回顾的逻辑已经集成到 TimelineView 中，不需要单独的 hook


  const [shouldAutoOpenFocus, setShouldAutoOpenFocus] = React.useState(false);
  const [shouldAutoEnterImmersive, setShouldAutoEnterImmersive] = React.useState(false);
  
  // 大目标编辑状态
  const [isMajorGoalEditorOpen, setIsMajorGoalEditorOpen] = React.useState(false);
  const [editingMajorGoal, setEditingMajorGoal] = React.useState<any>(null);
  const [majorGoalScopeId, setMajorGoalScopeId] = React.useState<string>('');
  
  const autoOpenTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  
  // 监听activeSessions变化，自动打开FocusDetailView
  React.useEffect(() => {
    if (shouldAutoOpenFocus && activeSessions.length > 0 && !isSessionPending()) {
      const latestSession = activeSessions[activeSessions.length - 1];
      
      // 清除之前的定时器
      if (autoOpenTimeoutRef.current) {
        clearTimeout(autoOpenTimeoutRef.current);
      }
      
      // 延迟一小段时间，确保 TimerFloating 已经渲染
      autoOpenTimeoutRef.current = setTimeout(() => {
        setFocusDetailSessionId(latestSession.id);
        setShouldAutoOpenFocus(false);
      }, 300);
    }
    
    return () => {
      if (autoOpenTimeoutRef.current) {
        clearTimeout(autoOpenTimeoutRef.current);
      }
    };
  }, [activeSessions, isSessionPending, shouldAutoOpenFocus, setFocusDetailSessionId]);

  React.useEffect(() => {
    if (!focusDetailSessionId) {
      return;
    }

    const hasFocusedSession = activeSessions.some((session) => session.id === focusDetailSessionId);
    if (hasFocusedSession) {
      return;
    }

    setFocusDetailSessionId(null);
    setShouldAutoEnterImmersive(false);
  }, [activeSessions, focusDetailSessionId, setFocusDetailSessionId]);
  
  // Wrappers for Session Actions to match original signature (injecting autoLinkRules)
  const handleStartActivityWrapper = (
    activity: any,
    categoryId: string,
    todoId?: string,
    scopeIdOrIds?: string | string[],
    note?: string,
    autoEnterFocus?: boolean,
    appAwarenessMeta?: AppAwarenessSessionMeta
  ) => {
    const resolvedJumpMode = resolveAutoStartTimerJumpMode(autoStartTimerJumpMode, autoEnterFocus);
    setShouldAutoOpenFocus(shouldOpenFocusDetailForAutoStartTimerJumpMode(resolvedJumpMode));
    setShouldAutoEnterImmersive(shouldEnterImmersiveForAutoStartTimerJumpMode(resolvedJumpMode));

    return startActivity(activity, categoryId, autoLinkRules, todoId, scopeIdOrIds, note, appAwarenessMeta);
  };

  const resolveRoutineStep = useCallback((step: RoutineStep, routineCategoryId?: string) => {
    const linkedTodo = step.linkedTodoId ? todos.find(todo => todo.id === step.linkedTodoId) : undefined;
    const requestedCategoryId = linkedTodo?.linkedCategoryId || step.categoryId || routineCategoryId || '';
    const activityId = linkedTodo?.linkedActivityId || step.activityId;
    const requestedCategory = categories.find(category => category.id === requestedCategoryId);
    const activityInRequestedCategory = requestedCategory?.activities.find(item => item.id === activityId);
    // Older Routine steps can retain a stale/empty category ID after activities
    // are moved. Resolve by activity ID so scope/checklist associations do not
    // make an otherwise valid step fail to launch.
    const activityMatch = activityInRequestedCategory
      ? { activity: activityInRequestedCategory, categoryId: requestedCategoryId }
      : categories.reduce<{ activity: typeof activityInRequestedCategory; categoryId: string } | null>((match, category) => {
        if (match) return match;
        const activity = category.activities.find(item => item.id === activityId);
        return activity ? { activity, categoryId: category.id } : null;
      }, null);
    return {
      linkedTodo,
      activity: activityMatch?.activity,
      categoryId: activityMatch?.categoryId || requestedCategoryId,
      scopeIds: linkedTodo?.defaultScopeIds || step.scopeIds
    };
  }, [categories, todos]);

  const startRoutine = useCallback((routine: Routine) => {
    if (activeRoutineRunRef.current) {
      addToast('info', '已有 Routine 正在运行');
      return;
    }

    const firstStep = routine.steps[0];
    if (!firstStep) {
      addToast('error', 'Routine 至少需要一个步骤');
      return;
    }

    const { activity, categoryId, linkedTodo, scopeIds } = resolveRoutineStep(firstStep, routine.categoryId);
    if (!activity) {
      addToast('error', 'Routine 的每个步骤都必须绑定一个标签，请前往设置检查');
      return;
    }

    const checklistMarkdown = resetRoutineChecklist(firstStep.checklistMarkdown);
    // A Routine remains in its own control card; global timer auto-jump modes apply only to standalone timers.
    setShouldAutoOpenFocus(false);
    setShouldAutoEnterImmersive(false);
    const sessionId = startActivity(activity, categoryId, autoLinkRules, linkedTodo?.id, scopeIds);
    setActiveRoutineRun({
      routineId: routine.id,
      currentStepIndex: 0,
      routineStartedAt: Date.now(),
      currentSessionId: sessionId,
      checklistMarkdown,
      includeChecklistInNote: firstStep.includeChecklistInNote !== false
    });
  }, [addToast, autoLinkRules, resolveRoutineStep, startActivity]);

  const advanceRoutine = () => {
    const run = activeRoutineRunRef.current;
    if (!run) return;
    handleStopActivityWrapper(
      run.currentSessionId,
      run.includeChecklistInNote !== false && run.checklistMarkdown
        ? { note: run.checklistMarkdown }
        : undefined
    );
  };

  const toggleRoutineChecklist = useCallback((index: number) => {
    setActiveRoutineRun(current => {
      if (!current) return current;
      const routine = routinesRef.current.find(item => item.id === current.routineId);
      const step = routine?.steps[current.currentStepIndex];
      const next = {
        ...current,
        checklistMarkdown: toggleRoutineChecklistItem(current.checklistMarkdown ?? step?.checklistMarkdown, index)
      };
      activeRoutineRunRef.current = next;
      return next;
    });
  }, []);

  const exitRoutine = useCallback(() => {
    const run = activeRoutineRunRef.current;
    if (run) {
      cancelSession(run.currentSessionId);
    }
    setActiveRoutineRun(null);
  }, [cancelSession]);
  
  const handleStartTodoFocusWrapper = (todo: TodoItem, autoEnterFocus?: boolean) => {
    const resolvedJumpMode = resolveAutoStartTimerJumpMode(autoStartTimerJumpMode, autoEnterFocus);
    setShouldAutoOpenFocus(shouldOpenFocusDetailForAutoStartTimerJumpMode(resolvedJumpMode));
    setShouldAutoEnterImmersive(shouldEnterImmersiveForAutoStartTimerJumpMode(resolvedJumpMode));

    todoManager.handleStartTodoFocus(todo);
  };

  const persistStoppedSessionLogs = (stoppedLogs: Log[]) => {
    stoppedLogs.forEach((log) => logManager.handleSaveLog(log));
  };

  const handleStopActivityWrapper = (sessionId: string, finalSessionData?: Partial<ActiveSession>) => {
    const routineRun = activeRoutineRunRef.current;
    stopActivity(
      sessionId,
      finalSessionData,
      stoppedLogs => {
        persistStoppedSessionLogs(stoppedLogs);

        if (routineRun?.currentSessionId !== sessionId) {
          return;
        }

        const routine = routinesRef.current.find(item => item.id === routineRun.routineId);
        const nextIndex = routineRun.currentStepIndex + 1;
        const nextStep = routine?.steps[nextIndex];
        if (!routine || !nextStep) {
          setActiveRoutineRun(null);
          return;
        }

        const { activity: nextActivity, categoryId: nextCategoryId, linkedTodo: nextTodo, scopeIds: nextScopeIds } = resolveRoutineStep(nextStep, routine.categoryId);
        if (!nextActivity) {
          setActiveRoutineRun(null);
          addToast('error', 'Routine 的每个步骤都必须绑定一个标签，请前往设置检查');
          return;
        }

        const nextSessionChecklistMarkdown = resetRoutineChecklist(nextStep.checklistMarkdown);
        const nextSessionId = startActivity(nextActivity, nextCategoryId, autoLinkRules, nextTodo?.id, nextScopeIds);
        setActiveRoutineRun({
          ...routineRun,
          currentStepIndex: nextIndex,
          currentSessionId: nextSessionId,
          checklistMarkdown: nextSessionChecklistMarkdown,
          includeChecklistInNote: nextStep.includeChecklistInNote !== false
        });
      }
    );
  };

  const handleCancelSessionWrapper = (sessionId: string) => {
    cancelSession(sessionId);
    if (activeRoutineRunRef.current?.currentSessionId === sessionId) {
      setActiveRoutineRun(null);
    }
  };

  const handleRequestStopActivityWrapper = (sessionId: string) => {
    handleStopActivityWrapper(sessionId);
  };

  const handleSelectDailyReviewWrapper = (dateStr: string) => {
    setReturnToSearch(true);
    setIsSearchOpen(false);
    reviewManager.handleOpenDailyReview(new Date(dateStr));
  };
  const handleSelectWeeklyReviewWrapper = (id: string) => {
    setReturnToSearch(true);
    setIsSearchOpen(false);
    const r = weeklyReviews.find(r => r.id === id);
    if (r) reviewManager.handleOpenWeeklyReview(new Date(r.weekStartDate), new Date(r.weekEndDate));
  };
  const handleSelectMonthlyReviewWrapper = (id: string) => {
    setReturnToSearch(true);
    setIsSearchOpen(false);
    const r = monthlyReviews.find(r => r.id === id);
    if (r) reviewManager.handleOpenMonthlyReview(new Date(r.monthStartDate), new Date(r.monthEndDate));
  };

  const closeFiltersOverlay = () => {
    setActiveFilterId(null);
    setIsFiltersOpen(false);
  };

  const handleWidgetShortcutAction = React.useCallback((action: ShortcutWidgetAction) => {
    closeFiltersOverlay();
    setIsSettingsOpen(false);
    setIsAutoLinkOpen(false);
    setIsSearchOpenedFromSettings(false);

    switch (action) {
      case 'open_timer':
        setCurrentView(AppView.RECORD);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(false);
        break;
      case 'open_supplement_log': {
        const today = new Date();
        setCurrentView(AppView.TIMELINE);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(false);
        setCurrentDate(today);
        logManager.openAddModal(undefined, undefined, undefined, today);
        break;
      }
      case 'quick_punch':
        setCurrentView(AppView.TIMELINE);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(false);
        logManager.handleQuickPunch();
        break;
      case 'open_today_review':
        setCurrentView(AppView.TIMELINE);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(false);
        reviewManager.handleOpenDailyReview(new Date());
        break;
      case 'open_search':
        setCurrentView(AppView.TIMELINE);
        setIsGalleryViewOpen(false);
        setIsSearchOpen(true);
        break;
      case 'open_gallery':
        setCurrentView(AppView.TIMELINE);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(true);
        break;
      case 'open_ai_assistant':
        setCurrentView(AppView.TIMELINE);
        setIsSearchOpen(false);
        setIsGalleryViewOpen(false);
        openAIChat({ focusInput: true });
        break;
    }
  }, [
    closeFiltersOverlay,
    logManager,
    openAIChat,
    reviewManager,
    setCurrentView,
    setCurrentDate,
    setIsAutoLinkOpen,
    setIsGalleryViewOpen,
    setIsSearchOpen,
    setIsSearchOpenedFromSettings,
    setIsSettingsOpen
  ]);

  const handleOpenQuickTodoAdd = React.useCallback(() => {
    setCurrentView(AppView.TODO);
    window.dispatchEvent(new Event('lumostime:open-quick-todo-add'));
  }, [setCurrentView]);

  const handleDesktopWidgetAction = React.useCallback((action: DesktopWidgetBridgeAction) => {
    closeFiltersOverlay();
    setIsSettingsOpen(false);
    setIsAutoLinkOpen(false);
    setIsSearchOpen(false);
    setIsSearchOpenedFromSettings(false);
    setIsGalleryViewOpen(false);

    if (action.type === 'stop_active_session_and_save') {
      handleStopActivityWrapper(action.sessionId);
      return;
    }

    if (action.type === 'add_quick_todo') {
      const newTodo = {
        id: crypto.randomUUID(),
        categoryId: '__virtual_quick__',
        kind: 'quick' as const,
        title: action.title,
        isCompleted: false,
        pin: false,
        completedUnits: 0
      };
      todoManager.handleSaveTodo(newTodo);
      return;
    }

    if (action.type === 'toggle_todo') {
      if (todos.some((todo) => todo.id === action.todoId)) {
        todoManager.handleToggleTodo(action.todoId, action.occurrenceDateKey);
      }
      return;
    }

    const liveTodo = todos.find((todo) => todo.id === action.todoId);
    if (!liveTodo) return;

    if (action.type === 'start_focus') {
      handleStartTodoFocusWrapper(liveTodo, true);
      return;
    }

    setCurrentView(AppView.TODO);
    todoManager.openEditTodoModal(liveTodo);
  }, [
    closeFiltersOverlay,
    setCurrentView,
    setIsAutoLinkOpen,
    setIsGalleryViewOpen,
    setIsSearchOpen,
    setIsSearchOpenedFromSettings,
    setIsSettingsOpen,
    todoManager,
    todos,
    handleStartTodoFocusWrapper
  ]);

  useEffect(() => {
    if (!window.desktopWidget || desktopWindowType !== null) {
      return;
    }

    const mirrorPreferences = (types: DesktopWidgetStartupType[]) => {
      saveEnabledDesktopWidgetTypes(types, localStorage);
      window.dispatchEvent(new Event(DESKTOP_WIDGET_PREFERENCES_CHANGED_EVENT));
    };
    const unsubscribe = window.desktopWidget.onStartupTypesChanged(mirrorPreferences);
    if (!hasRestoredDesktopWidgetsRef.current) {
      hasRestoredDesktopWidgetsRef.current = true;
      window.desktopWidget.restore(loadEnabledDesktopWidgetTypes(localStorage))
        .then(mirrorPreferences)
        .catch((error) => console.error('[DesktopWidget] Failed to restore native widgets', error));
    }
    return unsubscribe;
  }, [desktopWindowType]);

  useEffect(() => {
    if (!window.desktopWidget || desktopWindowType !== null) {
      return;
    }

    const unsubscribe = window.desktopWidget.onMainAction(handleDesktopWidgetAction);
    window.desktopWidget.notifyMainReady();

    return () => {
      unsubscribe();
    };
  }, [desktopWindowType, handleDesktopWidgetAction]);

  useDeepLink(
    logManager.handleQuickPunch,
    handleStartActivityWrapper,
    handleStopActivityWrapper,
    handleRequestStopActivityWrapper,
    handleWidgetShortcutAction,
    handleOpenQuickTodoAdd
  );
  useFloatingWindow(handleStopActivityWrapper);
  useAppDetection(handleStartActivityWrapper);
  useAppAwarenessRuntime({
    handleStartActivity: handleStartActivityWrapper,
    handleStopActivity: handleStopActivityWrapper,
    todos,
    scopes
  });
  useWidgetBridgeSync();
  useFloatingWindowSync();

  React.useEffect(() => {
    const cleanup = startLazyViewPreload();
    return cleanup;
  }, []);

  if (isDesktopAIWidgetWindow) {
    return <DesktopAIWidgetView />;
  }

  // Calculate lastLogEndTime for AddLogModal
  const lastLogEndTime = React.useMemo(() => {
    return getLatestActualLogEndTime(logs);
  }, [logs]);
  const showTodoDetailPage = currentView === AppView.TODO && isTodoModalOpen;
  const resetPrinciplesToDefaults = () => {
    localStorage.setItem('lumostime_principles', JSON.stringify(DEFAULT_PRINCIPLE_PRESETS));
    window.dispatchEvent(new Event('principleLibraryChanged'));
  };

  const clearPrinciples = () => {
    localStorage.setItem('lumostime_principle_groups', JSON.stringify([]));
    localStorage.setItem('lumostime_principles', JSON.stringify([]));
    localStorage.setItem('lumostime_self_belief_groups', JSON.stringify([]));
    localStorage.setItem('lumostime_self_beliefs', JSON.stringify([]));
    window.dispatchEvent(new Event('principleLibraryChanged'));
    window.dispatchEvent(new Event('selfBeliefLibraryChanged'));
  };

  const resetSceneGroupsToDefaults = () => {
    saveSceneGroupStateToStorage(buildSceneGroupStateFromLegacySlots(DEFAULT_SCENE_PRESETS));
    window.dispatchEvent(new Event('sceneGroupsUpdated'));
    window.dispatchEvent(new Event('sceneTimeSlotsUpdated'));
  };

  const todoDetailModalNode = isTodoModalOpen ? (
    <TodoDetailModal
      key={editingTodo?.id || `draft-${newTodoDraft?.parentTodoId || 'root'}-${newTodoDraft?.childOrder || 'new'}-${todoManager.todoCategoryToAdd || 'category'}`}
      initialTodo={editingTodo}
      initialDraft={editingTodo ? null : newTodoDraft}
      currentCategory={normalizedTodoCategories.find(c => c.id === todoManager.todoCategoryToAdd) || normalizedTodoCategories[0]}
      displayMode={showTodoDetailPage ? 'page' : 'overlay'}
      onClose={todoManager.closeTodoModal}
      onSave={todoManager.handleSaveTodo}
      onDelete={todoManager.handleDeleteTodo}
      onOpenTodo={todoManager.openEditTodoModal}
      onAddSubtask={todoManager.openAddSubtaskModal}
      logs={logs}
      onLogUpdate={logManager.handleSaveLog}
      onEditLog={logManager.openEditModal}
      todoCategories={normalizedTodoCategories}
      categories={categories}
      scopes={scopes}
      todos={todos}
    />
  ) : null;

  return (
    <MainLayout
      onPrimaryViewChange={handlePrimaryViewChange}
      isHeaderScrolled={isHeaderScrolled}
      isSyncing={syncManager.isSyncing}
      onQuickSync={syncManager.handleQuickSync}
      handleBackFromTag={() => {
        setSelectedTagId(null);
        setSelectedCategoryId(null);
      }}
      handleBackFromScope={() => {
        setIsGoalBatchManaging(false);
        setSelectedScopeId(null);
      }}
      handleCloseDailyNewspaper={() => {
        setIsDailyNewspaperOpen(false);
        setCurrentDailyNewspaperDate(null);
      }}
      handleCloseWeeklyNewspaper={() => {
        setIsWeeklyNewspaperOpen(false);
        setCurrentWeeklyNewspaperStart(null);
        setCurrentWeeklyNewspaperEnd(null);
      }}
      handleCloseMonthlyNewspaper={() => {
        setIsMonthlyNewspaperOpen(false);
        setCurrentMonthlyNewspaperStart(null);
        setCurrentMonthlyNewspaperEnd(null);
      }}
      handleCloseDailyReview={() => {
        setIsDailyReviewOpen(false);
        setCurrentReviewDate(null);
      }}
      handleCloseOnThisDay={() => {
        setIsOnThisDayOpen(false);
        setCurrentOnThisDayDate(null);
      }}
      handleCloseWeeklyReview={reviewManager.handleCloseWeeklyReview}
      handleCloseMonthlyReview={reviewManager.handleCloseMonthlyReview}
      statsTitle={statsTitle}
    >
      <div className={showTodoDetailPage ? 'hidden' : 'h-full'}>
        <AppRoutes
        routines={routines}
        activeRoutineRun={activeRoutineRun}
        onStartRoutine={startRoutine}
        onAdvanceRoutine={advanceRoutine}
        onToggleRoutineChecklist={toggleRoutineChecklist}
        onExitRoutine={exitRoutine}
        // Activity Handlers
        handleStartActivity={handleStartActivityWrapper}

        // Log Handlers
        openAddModal={logManager.openAddModal}
        openEditModal={logManager.openEditModal}
        handleBatchAddLogs={logManager.handleBatchAddLogs}
        handleQuickPunch={logManager.handleQuickPunch}

        // Todo Handlers
        openEditTodoModal={todoManager.openEditTodoModal}
        openAddTodoModal={todoManager.openAddTodoModal}
        handleToggleTodo={todoManager.handleToggleTodo}
        handleStartTodoFocus={handleStartTodoFocusWrapper}
        handleBatchAddTodos={todoManager.handleBatchAddTodos}
        handleDuplicateTodo={todoManager.handleDuplicateTodo}
        handleSaveTodo={todoManager.handleSaveTodo}
        handleDeleteTodo={todoManager.handleDeleteTodo}
        handleUpdateTodoData={todoManager.handleUpdateTodoData}

        // 大目标处理
        onOpenMajorGoalEditor={(scopeId, majorGoal) => {
          setMajorGoalScopeId(scopeId);
          setEditingMajorGoal(majorGoal || null);
          setIsMajorGoalEditorOpen(true);
        }}

        // Misc
        activeTimelineLayout={activeTimelineLayout}
        onTimelineLayoutChange={setActiveTimelineLayout}
        refreshKey={syncManager.refreshKey}
        isSyncing={syncManager.isSyncing}
        handleQuickSync={syncManager.handleQuickSync}
        setStatsTitle={setStatsTitle}
        />
      </div>
      {showTodoDetailPage && todoDetailModalNode}
      <BottomNavigation
        currentView={currentView}
        onViewChange={handlePrimaryViewChange}
        onTimelineReselect={handleTimelineReselect}
        timelineLayoutMode={activeTimelineLayout}
        isVisible={
          !isTodoScheduleAssignOpen &&
          !focusDetailSessionId &&
          !isTodoModalOpen &&
          !hasReviewNewspaperOpen &&
          !isDailyReviewOpen &&
          !isOnThisDayOpen &&
          !isWeeklyReviewOpen &&
          !isMonthlyReviewOpen &&
          !isAchievementOpen &&
          !selectedTagId &&
          !selectedCategoryId &&
          !selectedScopeId &&
          !(currentView === AppView.SCOPE && goalV2DetailId) &&
          currentView !== 'STATS' &&
          currentView !== AppView.DAILY_CHECKS &&
          currentView !== AppView.DAILY_CHECK_DETAIL &&
          !isTodoManaging &&
          !isTagsManaging &&
          !isScopeManaging &&
          !isGalleryViewOpen &&
          !isSettingsOpen
        }
      />

      {/* Modals */}


      {isAddModalOpen && (
        <AddLogModal
          initialLog={editingLog}
          initialStartTime={initialLogTimes?.start}
          initialEndTime={initialLogTimes?.end}
          prefilledData={initialLogTimes?.prefilledData}
          lastLogEndTime={lastLogEndTime}
          onClose={logManager.closeModal}
          onSave={logManager.handleSaveLog}
          onCompleteLinkedTodo={todoManager.handleCompleteTodo}
          onCreateTodo={todoManager.handleSaveTodo}
          onDelete={logManager.handleDeleteLog}
          onImageRemove={logManager.handleLogImageRemove}
          categories={categories}
          onUpdateActivity={handleUpdateActivity}
          todos={todos}
          todoCategories={normalizedTodoCategories}
          scopes={scopes}
          autoLinkRules={autoLinkRules}
          autoApplyAutoLinkRules={autoApplyAutoLinkRules}
          autoApplyTodoLink={autoApplyTodoLink}
          autoFocusNote={autoFocusNote}
          allLogs={logs}
          onSplit={logManager.handleSplitLog}
          onMerge={logManager.handleMergeLog}
        />
      )}

      {!showTodoDetailPage && todoDetailModalNode}

      {/* Delete Todo Confirmation */}
      <ReferenceDeleteModal
        key={todoManager.todoToDeleteId || 'todo-delete'}
        isOpen={todoManager.isDeleteTodoConfirmOpen}
        title="删除待办并处理关联"
        description={todoManager.todoDeleteChildCount > 0
          ? `该待办包含 ${todoManager.todoDeleteChildCount} 个子任务。请先选择历史记录和当前计时的处理方式。`
          : '请先选择历史记录和当前计时的处理方式。'}
        sourceName={todos.find((todo) => todo.id === todoManager.todoToDeleteId)?.title || '待办'}
        targetLabel="待办"
        impact={todoManager.todoDeleteReferenceImpact}
        targets={getTodoReferenceDeleteTargets(todos, todoManager.todoDeleteTargetIds, normalizedTodoCategories)}
        onConfirm={todoManager.handleConfirmDeleteTodo}
        onClose={() => todoManager.setIsDeleteTodoConfirmOpen(false)}
      />

      {isGoalEditorOpen && (
        <GoalEditor
          onClose={goalManager.closeGoalEditor}
          onSave={goalManager.handleSaveGoal}
          onDelete={goalManager.handleDeleteGoal}
          goal={editingGoal || undefined}
          scopeId={goalScopeId || ''}
          categories={categories}
          todoCategories={normalizedTodoCategories}
          scopes={scopes}
          todos={todos}
          filters={filters}
          mode="independent"
          majorGoals={majorGoals}
        />
      )}

      {/* 大目标编辑器 */}
      {isMajorGoalEditorOpen && (
        <GoalEditor
          onSave={() => undefined}
          onClose={() => {
            setIsMajorGoalEditorOpen(false);
            setEditingMajorGoal(null);
            setMajorGoalScopeId('');
          }}
          onSaveMajorGoal={(majorGoal) => {
            if (editingMajorGoal) {
              // 更新现有大目标
              setMajorGoals(prev => prev.map(mg => 
                mg.id === majorGoal.id ? { ...majorGoal, updatedAt: new Date().toISOString() } : mg
              ));
            } else {
              // 创建新大目标
              setMajorGoals(prev => [...prev, majorGoal]);
            }
            setIsMajorGoalEditorOpen(false);
            setEditingMajorGoal(null);
            setMajorGoalScopeId('');
          }}
          scopeId={majorGoalScopeId}
          categories={categories}
          todoCategories={normalizedTodoCategories}
          scopes={scopes}
          todos={todos}
          filters={filters}
          mode="majorGoal"
          majorGoal={editingMajorGoal || undefined}
        />
      )}

      {/* Focus Detail Overlay */}
      {focusDetailSessionId && (() => {
        const session = activeSessions.find(s => s.id === focusDetailSessionId);
        if (!session) return null;
        
        return (
          <LazyViewRecoveryBoundary fallback={<OverlayFallback label="专注详情加载失败，请刷新后重试" />}>
            <React.Suspense fallback={<OverlayFallback label="正在加载专注详情..." />}>
              <FocusDetailView
                key={session.id}
                session={session}
                todos={todos}
                categories={categories}
                todoCategories={normalizedTodoCategories}
                scopes={scopes}
                logs={logs}
                autoLinkRules={autoLinkRules}
                autoApplyAutoLinkRules={autoApplyAutoLinkRules}
                autoApplyTodoLink={autoApplyTodoLink}
                autoEnterImmersive={shouldAutoEnterImmersive}
                onClose={() => {
                  setFocusDetailSessionId(null);
                  setShouldAutoEnterImmersive(false);
                }}
                onCancel={cancelSession}
                onComplete={(finalSession) => {
                  handleStopActivityWrapper(finalSession.id, finalSession);
                  setFocusDetailSessionId(null);
                  setShouldAutoEnterImmersive(false);
                }}
                onCompleteLinkedTodo={todoManager.handleCompleteTodo}
                onCreateTodo={todoManager.handleSaveTodo}
                onUpdate={(updated) => {
                  setActiveSessions(prev => prev.map(s =>
                    s.id === updated.id ? updated : s
                  ));
                }}
                onUpdateActivity={handleUpdateActivity}
                autoFocusNote={autoFocusNote}
                onImagesChange={(update) => {
                  setActiveSessions(prev => prev.map(current => current.id === session.id
                    ? { ...current, images: typeof update === 'function' ? update(current.images || []) : update }
                    : current));
                }}
              />
            </React.Suspense>
          </LazyViewRecoveryBoundary>
        );
      })()}

      {/* Search Overlay */}
      {isSearchOpen && (
        <React.Suspense fallback={<OverlayFallback label="正在加载搜索..." />}>
          <SearchView
            logs={logs}
            categories={categories}
            todos={todos}
            todoCategories={normalizedTodoCategories}
            scopes={scopes}
            goals={goals}
            goalsV2={goalsV2}
            dailyReviews={dailyReviews}
            weeklyReviews={weeklyReviews}
            monthlyReviews={monthlyReviews}
            onClose={searchManager.handleCloseSearch}
            onSelectLog={(log) => searchManager.handleSelectSearchLogWrapper(log, logManager.openEditModal)}
            onSelectTodo={(todo) => searchManager.handleSelectSearchTodoWrapper(todo, todoManager.openEditTodoModal)}
            onSelectScope={searchManager.handleSelectSearchScope}
            onSelectCategory={searchManager.handleSelectSearchCategory}
            onSelectActivity={(act, catId) => searchManager.handleSelectSearchActivity(act, catId)}
            onSelectDailyReview={handleSelectDailyReviewWrapper}
            onSelectWeeklyReview={handleSelectWeeklyReviewWrapper}
            onSelectMonthlyReview={handleSelectMonthlyReviewWrapper}
            onSelectGoal={(goal) => {
              searchManager.handleCloseSearch();
              setGoalV2DetailId(goal.id);
              setCurrentView(AppView.SCOPE);
            }}
          />
        </React.Suspense>
      )}

      {/* Custom Filters Overlay */}
      {isFiltersOpen && (
        <div className="desktop-filters-host">
        <React.Suspense fallback={<OverlayFallback label="正在加载自定义筛选器..." />}>
          <FiltersSettingsView
            onBack={closeFiltersOverlay}
            onToast={addToast}
            filters={filters}
            onUpdateFilters={setFilters}
            logs={logs}
            categories={categories}
            scopes={scopes}
            todos={todos}
            todoCategories={normalizedTodoCategories}
            onEditLog={logManager.openEditModal}
            selectedFilterId={activeFilterId}
            onSelectedFilterIdChange={setActiveFilterId}
          />
        </React.Suspense>
        </div>
      )}

      {/* Share View Overlay */}
      {isShareViewOpen && sharingLog && (
        <React.Suspense fallback={<OverlayFallback label="正在加载分享..." />}>
          <ShareView
            log={sharingLog}
            scopes={scopes}
            onBack={() => setIsShareViewOpen(false)}
            onToast={addToast}
          />
        </React.Suspense>
      )}

      {/* Full Screen Settings Overlay */}
      {isSettingsOpen && (
        <div className="desktop-settings-host">
        <React.Suspense fallback={<OverlayFallback label="正在加载设置..." />}>
          <SettingsView
            onClose={() => setIsSettingsOpen(false)}
            onReset={() => {
              markFeishuLogReplacement(INITIAL_LOGS);
              setLogs(INITIAL_LOGS);
              setNodes([]);
              setNodeCategories([]);
              setTodos(INITIAL_TODOS);
              setCategories(CATEGORIES);
              setScopes(SCOPES);
              setTodoCategories(MOCK_TODO_CATEGORIES);
              setGoalsV2(createGoalExamples());
              setGoals(INITIAL_GOALS);
              setMajorGoals([]);
              setReviewTemplates(DEFAULT_REVIEW_TEMPLATES);
              setReviewOverviewQuestionVisibility({});
              setCheckTemplates(DEFAULT_CHECK_TEMPLATES);
              setDailyReviews([]);
              setWeeklyReviews([]);
              setMonthlyReviews([]);
              setOnThisDayEntries([]);
              setAutoLinkRules([]);
              setCustomNarrativeTemplates([]);
              setUserPersonalInfo('');
              setCustomStickerSets([]);
              setCustomStickers([]);
              setFilters([]);
              setRoutines([]);
              setActiveRoutineRun(null);
              resetPrinciplesToDefaults();
              resetSceneGroupsToDefaults();
              addToast('success', 'Data reset to defaults');
              setIsSettingsOpen(false);
            }}
            onClearData={() => {
              const clearedLogs: Log[] = [];
              markFeishuLogReplacement(clearedLogs);
              setLogs(clearedLogs);
              setNodes([]);
              setNodeCategories([]);
              setTodos([]);
              setGoalsV2([]);
              setGoals([]);
              setMajorGoals([]);
              setScopes([]);
              setReviewTemplates([]);
              setReviewOverviewQuestionVisibility({});
              setCheckTemplates([]);
              setDailyReviews([]);
              setWeeklyReviews([]);
              setMonthlyReviews([]);
              setOnThisDayEntries([]);
              setAutoLinkRules([]);
              setCustomNarrativeTemplates([]);
              setUserPersonalInfo('');
              setCustomStickerSets([]);
              setCustomStickers([]);
              setFilters([]);
              setRoutines([]);
              setActiveRoutineRun(null);
              clearPrinciples();
              resetSceneGroupsToDefaults();
              addToast('success', 'Core data cleared; default categories were retained');
              setIsSettingsOpen(false);
            }}
            // Handler Props
            onExport={handleExportData}
            onImport={handleImportData}
            onToast={addToast}
            onSyncUpdate={syncManager.handleSyncDataUpdate}
            onCloudSync={syncManager.handleServiceSync}
            onLocalDataUpdate={syncManager.handleLocalDataUpdate}

            // Data Props
            logs={logs}
            todos={todos}
            categoriesData={categories}
            todoCategories={normalizedTodoCategories}
            scopes={scopes}
            dailyReviews={dailyReviews}
            weeklyReviews={weeklyReviews}
            monthlyReviews={monthlyReviews}
            nodes={nodes}
            nodeCategories={nodeCategories}
            collections={collections}
            collectionEntries={collectionEntries}
            currentDate={new Date()}
            syncData={{
              logs,
              todos,
              categories,
              todoCategories,
              collections,
              collectionEntries,
              nodes,
              nodeCategories,
              scopes,
              goals,
              goalsV2,
              majorGoals,
              autoLinkRules,
              reviewTemplates,
              checkTemplates,
              dailyReviews,
              weeklyReviews,
              monthlyReviews,
              onThisDayEntries,
              customNarrativeTemplates,
              userPersonalInfo,
              customStickerSets,
              customStickers,
              filters,
              memoirFilterConfig,
              routines,
              customColorGroup: customColorGroupService.getGroup(),
              achievementData: buildAchievementBackupPayload(),
              aiData: assistantBackupService.buildBackupPayload(),
              appearanceData: appearanceBackupService.buildBackupPayload(),
              preferencesData: preferencesBackupService.buildBackupPayload(),
              widgetTemplates: loadWidgetTemplatesFromStorage(),
              selfBeliefs: JSON.parse(localStorage.getItem('lumostime_self_beliefs') || '[]'),
              selfBeliefGroups: JSON.parse(localStorage.getItem('lumostime_self_belief_groups') || '[]')
            }}
            onEditTodo={todoManager.openEditTodoModal}

            // Settings Props
            onOpenAutoLink={() => setIsAutoLinkOpen(true)}

            minIdleTimeThreshold={minIdleTimeThreshold}
            onSetMinIdleTimeThreshold={setMinIdleTimeThreshold}

            defaultView={defaultView}
            onSetDefaultView={setDefaultView}

            defaultArchiveView={defaultArchiveView}
            onSetDefaultArchiveView={setDefaultArchiveView}

            defaultIndexView={defaultIndexView}
            onSetDefaultIndexView={setDefaultIndexView}

            defaultRecordView={defaultRecordView}
            onSetDefaultRecordView={setDefaultRecordView}
            navigationModuleVisibility={navigationModuleVisibility}
            onSetNavigationModuleVisibility={setNavigationModuleVisibility}

            onOpenSearch={() => {
              setIsSearchOpenedFromSettings(true);
              setIsSearchOpen(true);
              setIsSettingsOpen(false);
            }}

            autoFocusNote={autoFocusNote}
            onToggleAutoFocusNote={() => setAutoFocusNote(!autoFocusNote)}

            timelineGalleryMode={timelineGalleryMode}
            onToggleTimelineGalleryMode={() => setTimelineGalleryMode(!timelineGalleryMode)}
            timelineSortOrder={timelineSortOrder}
            onSetTimelineSortOrder={setTimelineSortOrder}
            timelineQuickActions={timelineQuickActions}
            onSetTimelineQuickActions={setTimelineQuickActions}

            collapseThreshold={collapseThreshold}
            onSetCollapseThreshold={setCollapseThreshold}

            // Review Props
            reviewTemplates={reviewTemplates}
            onUpdateReviewTemplates={setReviewTemplates}

            checkTemplates={checkTemplates}
            onUpdateCheckTemplates={setCheckTemplates}

            onUpdateDailyReviews={setDailyReviews}

            dailyReviewTime={dailyReviewTime}
            onSetDailyReviewTime={setDailyReviewTime}

            weeklyReviewTime={weeklyReviewTime}
            onSetWeeklyReviewTime={setWeeklyReviewTime}

            monthlyReviewTime={monthlyReviewTime}
            onSetMonthlyReviewTime={setMonthlyReviewTime}

            autoGenerateDailyReview={autoGenerateDailyReview}
            onToggleAutoGenerateDailyReview={() => setAutoGenerateDailyReview(!autoGenerateDailyReview)}

            autoGenerateWeeklyReview={autoGenerateWeeklyReview}
            onToggleAutoGenerateWeeklyReview={() => setAutoGenerateWeeklyReview(!autoGenerateWeeklyReview)}

            autoGenerateMonthlyReview={autoGenerateMonthlyReview}
            onToggleAutoGenerateMonthlyReview={() => setAutoGenerateMonthlyReview(!autoGenerateMonthlyReview)}

            customNarrativeTemplates={customNarrativeTemplates}
            onUpdateCustomNarrativeTemplates={setCustomNarrativeTemplates}

            userPersonalInfo={userPersonalInfo}
            onSetUserPersonalInfo={setUserPersonalInfo}

            filters={filters}
            onUpdateFilters={setFilters}
            
            manualSyncMode={manualSyncMode}
            onToggleManualSyncMode={() => setManualSyncMode(!manualSyncMode)}

            routines={routines}
            onUpdateRoutines={setRoutines}

            onEditLog={logManager.openEditModal}
          />
        </React.Suspense>
        </div>
      )}

      {/* Auto Link Rules Overlay */}
      {isAutoLinkOpen && (
        <React.Suspense fallback={<OverlayFallback label="正在加载自动关联..." />}>
          <AutoLinkView
            onClose={() => setIsAutoLinkOpen(false)}
            rules={autoLinkRules}
            onUpdateRules={setAutoLinkRules}
            categories={categories}
            scopes={scopes}
          />
        </React.Suspense>
      )}

      {/* Floating Timer Bubble */}
      <TimerFloating
        sessions={activeSessions}
        todos={todos}
        scopes={scopes}
        onStop={handleStopActivityWrapper}
        onCancel={handleCancelSessionWrapper}
        onClick={(session) => setFocusDetailSessionId(session.id)}
      />
      
      {/* Sync Direction Modal */}
      <SyncProgress progress={syncManager.syncProgress} />
      {syncManager.isApplyingCloud && (
        <div className="fixed inset-0 z-[12000] flex items-center justify-center bg-black/20" role="status" aria-live="polite">
          <span className="rounded-xl bg-white px-5 py-3 text-sm text-stone-700">正在应用云端数据…</span>
        </div>
      )}
      <SyncDirectionModal
        isOpen={syncManager.isSyncDirectionModalOpen}
        onClose={() => syncManager.setIsSyncDirectionModalOpen(false)}
        onUpload={syncManager.handleManualUpload}
        onDownload={syncManager.handleManualDownload}
      />

      <SyncConflictModal
        isOpen={syncManager.syncConflictModalState.isOpen}
        title="同步方向冲突"
        description={syncManager.syncConflictModalState.decision
          ? syncManager.buildSyncConflictDescription(
            syncManager.syncConflictModalState.mode,
            syncManager.syncConflictModalState.localTimestamp,
            syncManager.syncConflictModalState.cloudTimestamp,
            syncManager.syncConflictModalState.decision
          )
          : ''}
        onClose={syncManager.closeSyncConflictModal}
        onUpload={syncManager.handleConflictUpload}
        onDownload={syncManager.handleConflictDownload}
      />

      <NodeDetailOverlay />
    </MainLayout>
  );
};

const App: React.FC = () => {
  return (
    <ToastProvider>
      <DataProvider>
        <SettingsProvider>
          <ReviewProvider>
            <SessionProvider splitLogByDays={splitLogByDays}>
              <CategoryScopeProviderWithData>
                <AchievementProviderWithData>
                  <NavigationProvider>
                    <AIChatWindowProvider>
                      <PrivacyProvider>
                        <AppBootstrapGate>
                          <NodeProvider>
                            <AppContent />
                          </NodeProvider>
                        </AppBootstrapGate>
                      </PrivacyProvider>
                    </AIChatWindowProvider>
                  </NavigationProvider>
                </AchievementProviderWithData>
              </CategoryScopeProviderWithData>
            </SessionProvider>
          </ReviewProvider>
        </SettingsProvider>
      </DataProvider>
    </ToastProvider>
  );
};

const AppBootstrapGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { addToast } = useToast();
  const { isReady: isDataReady } = useData();
  const { isReady: isReviewReady } = useReview();
  const { isReady: isCategoryScopeReady } = useCategoryScope();
  const { isReady: isAchievementReady } = useAchievement();
  const isStartupTimeoutSimulation = import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('simulate-startup-timeout');
  const isAppReady = isDataReady &&
    isReviewReady &&
    isCategoryScopeReady &&
    isAchievementReady &&
    !isStartupTimeoutSimulation;
  const bootstrapStartedAtRef = useRef(getBootstrapTimingNow());
  const lastLoggedStateRef = useRef<string | null>(null);
  const [startupTimeoutEventId, setStartupTimeoutEventId] = useState<string | null | undefined>(undefined);
  const [criticalDataError, setCriticalDataError] = useState<CriticalDataErrorDetail | null>(
    getLatestCriticalDataError
  );

  useEffect(() => {
    const eventId = criticalDataError?.sentryEventId ?? startupTimeoutEventId;
    if (eventId) addToast('error', withErrorReference(criticalDataError?.message || '加载本地数据超时', eventId));
  }, [addToast, criticalDataError, startupTimeoutEventId]);

  useEffect(() => {
    const handleStartupTimeout = (event: Event) => {
      const detail = (event as CustomEvent<StartupTimeoutDetail>).detail;
      setStartupTimeoutEventId(detail?.sentryEventId ?? null);
    };
    window.addEventListener(STARTUP_TIMEOUT_EVENT, handleStartupTimeout);
    return () => window.removeEventListener(STARTUP_TIMEOUT_EVENT, handleStartupTimeout);
  }, []);

  useEffect(() => {
    const handleCriticalDataError = (event: Event) => {
      const detail = (event as CustomEvent<CriticalDataErrorDetail>).detail;
      if (!detail) {
        return;
      }

      setCriticalDataError((current) => current || detail);
    };

    window.addEventListener(CRITICAL_DATA_ERROR_EVENT, handleCriticalDataError);
    return () => window.removeEventListener(CRITICAL_DATA_ERROR_EVENT, handleCriticalDataError);
  }, []);

  useEffect(() => {
    const readinessState = JSON.stringify({
      isDataReady,
      isReviewReady,
      isCategoryScopeReady,
      isAchievementReady
    });

    if (lastLoggedStateRef.current === readinessState) {
      return;
    }

    lastLoggedStateRef.current = readinessState;
    console.info('[AppBootstrapGate] readiness changed', JSON.parse(readinessState));
    markStartupStage(
      isStartupTimeoutSimulation ? 'startup_timeout_simulation' : 'provider_hydration',
      JSON.parse(readinessState)
    );
  }, [isAchievementReady, isCategoryScopeReady, isDataReady, isReviewReady, isStartupTimeoutSimulation]);

  useEffect(() => {
    if (!isAppReady) {
      return;
    }

    console.info(
      `[AppBootstrapGate] app ready after ${(getBootstrapTimingNow() - bootstrapStartedAtRef.current).toFixed(1)}ms`
    );
    completeStartupDiagnostics();
    window.dispatchEvent(new Event(APP_READY_EVENT));
  }, [isAppReady]);

  if (criticalDataError || !isAppReady) {
    const errorMessage = criticalDataError?.message || '加载本地数据超时';
    const sentryEventId = criticalDataError?.sentryEventId ?? startupTimeoutEventId;

    if (criticalDataError || startupTimeoutEventId !== undefined) {
      return (
        <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-5 px-6 text-center font-serif">
          <div className="text-base text-stone-700">{errorMessage}</div>
          {sentryEventId ? (
            <button
              type="button"
              className="text-sm text-stone-700 underline"
              onClick={() => addToast('error', withErrorReference(errorMessage, sentryEventId))}
            >
              查看错误报告
            </button>
          ) : (
            <div className="text-xs text-stone-500">诊断上报未启用</div>
          )}
          <button
            type="button"
            className="border border-stone-300 px-4 py-2 text-sm text-stone-700"
            onClick={() => window.location.reload()}
          >
            重试
          </button>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#fafaf9] flex items-center justify-center text-sm text-stone-500 font-serif">
        正在加载本地数据...
      </div>
    );
  }

  return <>{children}</>;
};

// Wrapper to inject data into CategoryScopeProvider
const CategoryScopeProviderWithData: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeSessions, setActiveSessions } = useSession();
  const { logs, setLogs } = useData();

  return (
    <CategoryScopeProvider
      activeSessions={activeSessions}
      setActiveSessions={setActiveSessions as any}
      logs={logs}
      setLogs={setLogs}
    >
      {children}
    </CategoryScopeProvider>
  );
};

const AchievementProviderWithData: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AchievementProvider>
      {children}
    </AchievementProvider>
  );
};

export default App;

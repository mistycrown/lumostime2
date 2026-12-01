/**
 * @updated 2026-12-01: Saves quick-todo completion from timeline and multi-day plans.
 * @updated 2026-11-30: Persists new goals created from the domain details.
 * @updated 2026-11-25: Opens the selected week's focus tab from the bento planner.
 * @updated 2026-11-25: Starts floating timers from timeline-launched todo quick actions.
 * @updated 2026-11-23: Routes the v2 goal overview as an independent application view.
 * @updated 2026-10-04: Key review editors by identity so changing review dates commits and resets drafts.
 * @file AppRoutes.tsx
 * @updated 2026-11-24: Uses the original scope route for goals and moves scope data into Tags.
 * @updated 2026-11-24: Routes scope goal management exclusively to the migrated workspace.
 * @updated 2026-11-27: Routes legacy timeline goal links to their migrated v2 containers.
 * @updated 2026-11-15: Passes share feedback to individual daily-check details.
 * @updated 2026-11-15: Preserves independent recurring occurrence identities across schedule actions.
 * @updated 2026-11-12: Routes the multi-day workspace through Todo with shared record, plan and review actions.
 * @updated 2026-11-12: Saves multi-day schedule drops through the shared live-todo update pipeline.
 * @updated 2026-11-12: Opens multi-day todo actions for the clicked column's occurrence date.
 * @updated 2026-11-10: Completes recurring tasks for the explicit multi-day column date.
 * @updated 2026-11-09: Wires desktop todo-menu management to the existing category editor.
 * @updated 2026-11-09: Passes explicit desktop timeline layout selection to the current timeline page.
 * @updated 2026-11-04: Exposes independent subtask promotion in timeline quick actions.
 * @updated 2026-11-03: Saves direct tag deletion without migration side effects or a misleading migration toast.
 * @updated 2026-10-29: Enables execution label quick editing for timeline-launched task shortcuts.
 * @updated 2026-10-27: Persists date-created plan blocks from both todo and timeline quick actions.
 * @updated 2026-10-18: Wires abandonment into shared quick actions outside the todo view.
 * @updated 2026-10-18: Enables reminder editing from timeline-launched todo quick actions.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @updated 2026-10-16: Keeps fallback weekly/monthly draft identities stable across unrelated route renders.
 * @updated 2026-10-11: Wires arrange/due date selection for route-level todo quick actions.
 * @updated 2026-08-28: Refreshes daily-check auto states whenever logs or filter context changes.
 * @input Application view state, shared data contexts, and route-level handlers
 * @output Active page view rendering for the main application shell
 * @pos Component (Routing)
 * @description Resolves top-level views and modal-like screens from navigation state.
 * @updated 2026-08-25: Wires Activity attribute deletion cleanup through the log update handler.
 * @updated 2026-08-26: Adds full activity-reference migration to tag deletion management.
 * @updated 2026-08-09: Added daily-check overview and detail routes.
 * @updated 2026-08-10: Routes daily-check overview back to its explicit Settings or Timeline launch source.
 * @updated 2026-08-09: Lets settings-launched review pages render above Settings with their own detail back layer.
 * @updated 2026-08-10: Keeps daily-check overview and detail pinned to the current day instead of the global selected date.
 * @updated 2026-08-26: Passes Routine launch and active-run controls into the Record route.
 * @updated 2026-08-26: Applies scope and todo deletion reference decisions together with batch changes.
 * @updated 2026-09-08: Preserves the daily-check overview scroll position across detail navigation.
 */
import { setTodoCompletion, toggleTodoCompletion } from '../utils/todoOccurrenceUtils';
import { getDefaultTodoOccurrenceDateKey } from '../utils/todoScheduleUtils';
import { getTimelineReviewPeriod } from '../utils/timelineMultiDayLayout';
import React from 'react';
import { ChevronLeft, SlidersHorizontal } from 'lucide-react';
import { AppView, Category, DailyReview, WeeklyReview, MonthlyReview, Log, TodoItem, TodoCategory, TodoDuplicateOptions, ActiveRoutineRun, Routine } from '../types';
import { useNavigation } from '../contexts/NavigationContext';
import { useData } from '../contexts/DataContext';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useReview } from '../contexts/ReviewContext';
import { useAchievement } from '../contexts/AchievementContext';
import { useSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import { useSession } from '../contexts/SessionContext';
import { useReviewManager } from '../hooks/useReviewManager';
import { useTodoQuickActions } from '../hooks/useTodoQuickActions';
import { aiService } from '../services/aiService';
import { dailyNewspaperService } from '../services/dailyNewspaperService';
import { getLocalDateStr } from '../utils/dateUtils';
import { hasAutoCheckItemCompletionChanges, updateAutoCheckItems } from '../utils/autoCheckUtils';
import { ensureDailyReviewForDate, recalculateDailyReviewAutoCheck, upsertDailyReview } from '../utils/dailyCheckUtils';
import { ACTIVE_SESSION_KEY, CHAT_PERSONAS_KEY, CHAT_SESSIONS_KEY, DEFAULT_AI_PERSONAS } from './ai-chat/AIBackfillChatInitialization';
import type { AIChatPersona, AIChatSession } from './ai-chat/AIBackfillChatShared';
import { TodoQuickActionsModal } from './TodoQuickActionsModal';
import { isQuickTodo } from '../utils/todoKindUtils';
import { getRealTodoCategories } from '../utils/todoQuickCategoryUtils';
import { buildTimelinePlannedLog, isAutoRecurringPlanDeleteLocked } from '../utils/todoRecurringPlanUtils';
import type { TimelineQuickColorActivity } from './TimelineScheduleCanvas';
import type { TimelineLayoutMode } from '../services/timelineLayoutService';
import { getActivityMigrationImpact, migrateActivityReferences, type ActivityMigrationImpact, type ActivityReferenceMigrationInput } from '../utils/activityReferenceMigration';
import { loadSceneGroupStateFromStorage, saveSceneGroupStateToStorage } from '../utils/sceneGroupStorage';
import { loadWidgetTemplatesFromStorage, saveWidgetTemplatesToStorage } from '../services/widgetService';
import WidgetBridge from '../plugins/WidgetBridgePlugin';
import AppUsage from '../plugins/AppUsagePlugin';
import { TIMEPAL_KEYS, storage } from '../constants/storageKeys';

// Views
import { DailyReviewView } from '../views/DailyReviewView';
import { DailyNewspaperView } from '../views/DailyNewspaperView';
import { WeeklyNewspaperView } from '../views/WeeklyNewspaperView';
import { WeeklyReviewView } from '../views/WeeklyReviewView';
import { MonthlyNewspaperView } from '../views/MonthlyNewspaperView';
import { MonthlyReviewView } from '../views/MonthlyReviewView';
import { OnThisDayView } from '../views/OnThisDayView';
import { AchievementView } from '../views/AchievementView';
import { RecordViewContainer } from '../views/RecordViewContainer';
import { TimelineView } from '../views/TimelineView';
import { JournalView } from '../views/JournalView';
import { ReviewHubView } from '../views/ReviewHubView';
import { TagDetailView } from '../views/TagDetailView';
import { CategoryDetailView } from '../views/CategoryDetailView';
import { TagsView } from '../views/TagsView';
import { GoalOverviewView } from '../views/GoalOverviewView';
import { TodoBatchManageView } from '../views/TodoBatchManageView';
import { TodoView } from '../views/TodoView';
import { ScopeDetailView } from '../views/ScopeDetailView';
import { ScopeManageView } from '../views/ScopeManageView';
import { applyScopeReferenceDecision, applyTodoReferenceDecision, getDeletedTodoIds, type ReferenceDeleteDecision } from '../utils/referenceDeletion';
import { ScopeView } from '../views/ScopeView';
import { DailyCheckOverviewView } from '../views/DailyCheckOverviewView';
import { DailyCheckDetailView } from '../views/DailyCheckDetailView';
import { StatsViewLazy as StatsView } from '../utils/lazyViews';

const RouteFallback: React.FC<{ label: string }> = ({ label }) => (
    <div className="flex h-full w-full items-center justify-center bg-[#faf9f6]">
        <div className="rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-sm">
            <div className="text-sm font-medium text-stone-500">{label}</div>
        </div>
    </div>
);

const resolveNewspaperAssistantName = (): string => {
    const fallbackPersona = DEFAULT_AI_PERSONAS[0];

    try {
        const storedPersonas = JSON.parse(localStorage.getItem(CHAT_PERSONAS_KEY) || '[]') as Partial<AIChatPersona>[];
        const personas = Array.isArray(storedPersonas) && storedPersonas.length > 0
            ? storedPersonas
            : DEFAULT_AI_PERSONAS;
        const storedSessions = JSON.parse(localStorage.getItem(CHAT_SESSIONS_KEY) || '[]') as Partial<AIChatSession>[];
        const activeSessionId = localStorage.getItem(ACTIVE_SESSION_KEY) || '';
        const activeSession = Array.isArray(storedSessions)
            ? storedSessions.find((session) => session.id === activeSessionId) || storedSessions[0]
            : undefined;
        const persona = personas.find((item) => item.id === activeSession?.personaId)
            || personas[0]
            || fallbackPersona;
        return persona.assistantSelfName?.trim()
            || persona.name?.trim()
            || fallbackPersona.assistantSelfName?.trim()
            || '小报';
    } catch {
        return fallbackPersona.assistantSelfName?.trim() || fallbackPersona.name || '小报';
    }
};

// Props Interface to receive all handlers
// @updated 2026-08-26: Passes Routine checklist toggle actions into the Record view.
// Minimized Props Interface
interface AppRoutesProps {
    routines: Routine[];
    activeRoutineRun: ActiveRoutineRun | null;
    onStartRoutine: (routine: Routine) => void;
    onAdvanceRoutine: () => void;
    onToggleRoutineChecklist: (index: number) => void;
    onExitRoutine: () => void;
    activeTimelineLayout: TimelineLayoutMode;
    onTimelineLayoutChange?: (mode: TimelineLayoutMode) => void;
    refreshKey: number;
    isSyncing: boolean;
    handleQuickSync: (e: any) => void;
    setStatsTitle: (title: string) => void;

    // Log/Todo specific handlers that might not be in managers yet or need app-level state
    // Actually, TodoManager and LogManager should be here or in Context?
    // For now, let's assume we still pass the high-level log/todo handlers from App.tsx 
    // IF specific Custom Hooks are not instantiated here. 
    // But wait, App.tsx has useTodoManager, useLogManager.
    // We should move those here too? 
    // If we move ALL managers here, AppRoutes becomes the "Controller".
    // Let's stick to moving Goal/Review first.

    // Keeping core Log/Todo handlers for now to avoid breaking too much at once
    handleStartActivity: (activity: any, categoryId: string, todoId?: string, scopeIdOrIds?: string | string[], note?: string, autoEnterFocus?: boolean) => void;
    openAddModal: (start?: number, end?: number) => void;
    openEditModal: (log: Log) => void;
    handleBatchAddLogs: (entries: any[]) => void;
    handleQuickPunch: () => void;

    openEditTodoModal: (todo: TodoItem) => void;
    openAddTodoModal: (catId: string, draft?: Partial<TodoItem>) => void;
    handleToggleTodo: (id: string) => void;
    handleStartTodoFocus: (todo: TodoItem, autoEnterFocus?: boolean) => void;
    handleBatchAddTodos: (todos: Partial<TodoItem>[]) => void;
    handleDuplicateTodo: (todo: TodoItem, options: TodoDuplicateOptions) => void;
    handleSaveTodo: (todo: TodoItem) => void;
    handleDeleteTodo: (id: string) => void;
    handleUpdateTodoData: (cats: TodoCategory[], todos: TodoItem[]) => void;

    // 大目标处理函数
    onOpenMajorGoalEditor: (scopeId: string, majorGoal?: any) => void;

    // We can remove Goal/Review/Tag/Category handlers as they will be handled internally
}

export const AppRoutes: React.FC<AppRoutesProps> = ({
    routines,
    activeRoutineRun,
    onStartRoutine,
    onAdvanceRoutine,
    onToggleRoutineChecklist,
    onExitRoutine,
    activeTimelineLayout,
    onTimelineLayoutChange,
    handleStartActivity,
    openAddModal, openEditModal, handleBatchAddLogs, handleQuickPunch,
    openEditTodoModal, openAddTodoModal, handleToggleTodo, handleStartTodoFocus, handleBatchAddTodos, handleDuplicateTodo, handleSaveTodo, handleDeleteTodo, handleUpdateTodoData,
    refreshKey, isSyncing, handleQuickSync,
    setStatsTitle,
    onOpenMajorGoalEditor
}) => {
    const {
        currentView, setCurrentView,
        isSettingsOpen, setIsSettingsOpen,
        isDailyReviewOpen, setIsDailyReviewOpen,
        isDailyNewspaperOpen, setIsDailyNewspaperOpen,
        isWeeklyNewspaperOpen, setIsWeeklyNewspaperOpen,
        isMonthlyNewspaperOpen, setIsMonthlyNewspaperOpen,
        isOnThisDayOpen, setIsOnThisDayOpen,
        currentReviewDate, setCurrentReviewDate,
        currentDailyNewspaperDate, setCurrentDailyNewspaperDate,
        currentWeeklyNewspaperStart, setCurrentWeeklyNewspaperStart,
        currentWeeklyNewspaperEnd, setCurrentWeeklyNewspaperEnd,
        currentDailyReviewInitialTab, setCurrentDailyReviewInitialTab,
        currentOnThisDayDate, setCurrentOnThisDayDate,
        isWeeklyReviewOpen, setIsWeeklyReviewOpen,
        currentWeeklyReviewStart, setCurrentWeeklyReviewStart,
        currentWeeklyReviewEnd, setCurrentWeeklyReviewEnd,
        currentWeeklyReviewInitialTab, setCurrentWeeklyReviewInitialTab,
        currentMonthlyReviewInitialTab, setCurrentMonthlyReviewInitialTab,
        isMonthlyReviewOpen, setIsMonthlyReviewOpen,
        currentMonthlyReviewStart, setCurrentMonthlyReviewStart,
        currentMonthlyReviewEnd, setCurrentMonthlyReviewEnd,
        currentMonthlyNewspaperStart, setCurrentMonthlyNewspaperStart,
        currentMonthlyNewspaperEnd, setCurrentMonthlyNewspaperEnd,
        isAchievementOpen,
        isStatsFullScreen, setIsStatsFullScreen,
        isTodoManaging, setIsTodoManaging,
        isTagsManaging, setIsTagsManaging,
        isScopeManaging, setIsScopeManaging,
        selectedTagId, selectedCategoryId, selectedScopeId, setSelectedScopeId,
        isJournalMode,
        currentDate, setCurrentDate,
        statsRange, setStatsRange,
        dailyCheckDetailId, setDailyCheckDetailId,
        previousView, setPreviousView,
        dailyChecksReturnTarget, setDailyChecksReturnTarget,
        setGoalV2DetailId
    } = useNavigation();


    const { logs, todos, todoCategories, setLogs, setTodos, setTodoCategories } = useData(); // Added setters
    const { categories, scopes, goals, goalsV2, majorGoals, setScopes, setGoals, setGoalsV2, setMajorGoals, handleUpdateActivity, handleCategoryChange, handleUpdateCategory, handleUpdateCategories } = useCategoryScope();
    const { dailyReviews, weeklyReviews, monthlyReviews, onThisDayEntries, setDailyReviews, setWeeklyReviews, setMonthlyReviews, setOnThisDayEntries, reviewTemplates, checkTemplates, dailyReviewTime, weeklyReviewTime, monthlyReviewTime, autoGenerateDailyReview, autoGenerateWeeklyReview, autoGenerateMonthlyReview } = useReview();
    const { userPersonalInfo, autoLinkRules, setAutoLinkRules, appRules, setAppRules, appAwarenessTemplates, setAppAwarenessTemplates, appAwarenessActiveRun, setAppAwarenessActiveRun, filters, setFilters, memoirFilterConfig, setMemoirFilterConfig, customNarrativeTemplates, minIdleTimeThreshold, timelineGalleryMode, collapseThreshold } = useSettings();
    const { addToast } = useToast();
    const dailyCheckToday = React.useMemo(() => new Date(), [currentView]);
    const dailyCheckOverviewScrollTopRef = React.useRef(0);
    const { activeSessions, setActiveSessions } = useSession();
    const { rules: achievementRules, replaceRules: replaceAchievementRules } = useAchievement();

    const buildActivityMigrationInput = React.useCallback((): ActivityReferenceMigrationInput => ({
        logs,
        todos,
        activeSessions,
        autoLinkRules,
        appRules,
        appAwarenessTemplates,
        appAwarenessActiveRun,
        achievementRules,
        sceneState: loadSceneGroupStateFromStorage(),
        widgetTemplates: loadWidgetTemplatesFromStorage(),
        memoirFilterConfig,
        filters,
        goals,
        majorGoals,
        timePalFilterActivityIds: storage.getJSON<string[]>(TIMEPAL_KEYS.FILTER_ACTIVITIES, [])
    }), [activeSessions, appAwarenessActiveRun, appAwarenessTemplates, appRules, autoLinkRules, achievementRules, filters, goals, majorGoals, logs, memoirFilterConfig, todos]);

    const previewActivityMigration = React.useCallback((sourceActivityId: string) => (
        getActivityMigrationImpact(buildActivityMigrationInput(), sourceActivityId)
    ), [buildActivityMigrationInput]);

    const applyScopeBatchChanges = React.useCallback((nextScopes: typeof scopes, decisions: Record<string, ReferenceDeleteDecision>) => {
        let migrated = { logs, activeSessions };
        Object.entries(decisions).forEach(([scopeId, decision]) => {
            migrated = applyScopeReferenceDecision(migrated.logs, migrated.activeSessions, scopeId, decision);
        });
        setLogs(migrated.logs);
        setActiveSessions(migrated.activeSessions);
        setScopes(nextScopes);
    }, [activeSessions, logs, setActiveSessions, setLogs, setScopes]);

    const applyTodoBatchChanges = React.useCallback((
        nextCategories: TodoCategory[],
        nextTodos: TodoItem[],
        decisions: Record<string, ReferenceDeleteDecision>
    ) => {
        const deletedTodoIds = new Set(getDeletedTodoIds(todos, nextTodos));
        let migrated = { logs, activeSessions };
        Object.entries(decisions).forEach(([todoId, decision]) => {
            if (deletedTodoIds.has(todoId)) {
                migrated = applyTodoReferenceDecision(migrated.logs, migrated.activeSessions, [todoId], decision);
            }
        });
        setLogs(migrated.logs);
        setActiveSessions(migrated.activeSessions);
        handleUpdateTodoData(nextCategories, nextTodos);
    }, [activeSessions, handleUpdateTodoData, logs, setActiveSessions, setLogs, todos]);

    const applyTagBatchChanges = React.useCallback(async (
        nextCategories: typeof categories,
        migrations: Array<{ sourceActivityId: string; targetActivityId: string }>
    ): Promise<ActivityMigrationImpact[]> => {
        if (migrations.length === 0) {
            handleUpdateCategories(nextCategories);
            addToast('success', '已应用批量修改');
            return [];
        }
        const sourceActivities = new Map(categories.flatMap((category) => category.activities).map((activity) => [activity.id, activity]));
        const targetActivities = new Map(nextCategories.flatMap((category) => category.activities).map((activity) => [activity.id, activity]));
        let migrated = buildActivityMigrationInput();
        const impacts: ActivityMigrationImpact[] = [];

        migrations.forEach(({ sourceActivityId, targetActivityId }) => {
            const source = sourceActivities.get(sourceActivityId);
            const target = targetActivities.get(targetActivityId);
            const targetCategory = nextCategories.find((category) => category.activities.some((activity) => activity.id === targetActivityId));
            if (!source || !target || !targetCategory || targetCategory.isArchived === true || target.isArchived === true || sourceActivityId === targetActivityId || !sourceActivities.has(targetActivityId)) {
                throw new Error('标签迁移目标无效，请重新选择未归档标签。');
            }
            const result = migrateActivityReferences(migrated, sourceActivityId, targetActivityId, targetCategory.id, source.name, target.name);
            migrated = result;
            impacts.push(result.impact);
        });

        setLogs(migrated.logs);
        setTodos(migrated.todos);
        setActiveSessions(migrated.activeSessions.map((session) => {
            const target = targetActivities.get(session.activityId);
            return target
                ? { ...session, activityName: target.name, activityIcon: target.icon, activityUiIcon: target.uiIcon }
                : session;
        }));
        setAutoLinkRules(migrated.autoLinkRules);
        setAppRules(migrated.appRules);
        setAppAwarenessTemplates(migrated.appAwarenessTemplates);
        setAppAwarenessActiveRun(migrated.appAwarenessActiveRun);
        setFilters(migrated.filters);
        setMemoirFilterConfig(migrated.memoirFilterConfig);
        setGoals(migrated.goals);
        setMajorGoals(migrated.majorGoals);
        if (migrated.timePalFilterActivityIds) {
            storage.setJSON(TIMEPAL_KEYS.FILTER_ACTIVITIES, migrated.timePalFilterActivityIds);
            storage.setBoolean(TIMEPAL_KEYS.FILTER_ENABLED, migrated.timePalFilterActivityIds.length > 0);
            window.dispatchEvent(new Event('timepal-filter-changed'));
        }
        await Promise.all(Object.entries(buildActivityMigrationInput().appRules)
            .filter(([, activityId]) => migrations.some((migration) => migration.sourceActivityId === activityId))
            .map(([packageName]) => AppUsage.removeAppRule({ packageName }).catch((error) => {
                console.error('[AppRoutes] Failed to remove stale native app rule after batch activity migration', error);
            })));
        await Promise.all(Object.entries(migrated.appRules).map(([packageName, activityId]) => {
            const target = targetActivities.get(activityId);
            if (!target) return Promise.resolve();
            return AppUsage.saveAppRule({ packageName, activityId, activityName: target.name }).catch((error) => {
                console.error('[AppRoutes] Failed to refresh native app rule after batch activity migration', error);
            });
        }));
        replaceAchievementRules(migrated.achievementRules);
        if (migrated.sceneState) {
            saveSceneGroupStateToStorage(migrated.sceneState);
            window.dispatchEvent(new Event('sceneGroupsUpdated'));
            window.dispatchEvent(new Event('sceneTimeSlotsUpdated'));
        }
        if (migrated.widgetTemplates) {
            saveWidgetTemplatesToStorage(migrated.widgetTemplates);
            try {
                await WidgetBridge.saveTemplates({ templates: migrated.widgetTemplates });
            } catch (error) {
                console.error('[AppRoutes] Failed to refresh native widget templates after batch activity migration', error);
            }
        }
        handleUpdateCategories(nextCategories);
        const migratedReferenceCount = impacts.reduce((total, impact) => total + impact.logs + impact.todos, 0);
        addToast('success', `已应用批量修改，并迁移 ${migratedReferenceCount} 条历史记录与待办引用`);
        return impacts;
    }, [addToast, buildActivityMigrationInput, categories, handleUpdateCategories, replaceAchievementRules, setActiveSessions, setAppAwarenessActiveRun, setAppAwarenessTemplates, setAppRules, setAutoLinkRules, setFilters, setGoals, setLogs, setMajorGoals, setMemoirFilterConfig, setTodos]);
    // Import hooks

    // We need to instantiate ReviewManager here.
    // Note: useReviewManager requires many args.
    const {
        handleDeleteReview, handleUpdateReview, handleGenerateNarrative,
        handleDeleteWeeklyReview, handleUpdateWeeklyReview, handleGenerateWeeklyNarrative,
        handleDeleteMonthlyReview, handleUpdateMonthlyReview, handleGenerateMonthlyNarrative,
        handleOpenDailyReview, handleCreateDailyReviewSilently, handleOpenWeeklyReview, handleOpenMonthlyReview,
        handleCloseWeeklyReview, handleCloseMonthlyReview
    } = useReviewManager();

    const { setSelectedTagId, setSelectedCategoryId } = useNavigation();
    const handleSelectTag = (id: string) => setSelectedTagId(id);
    const handleCloseDailyChecks = () => {
        setDailyCheckDetailId(null);
        dailyCheckOverviewScrollTopRef.current = 0;
        if (dailyChecksReturnTarget === 'settings') {
            setCurrentView(previousView || AppView.TIMELINE);
            setIsSettingsOpen(true);
        } else {
            setCurrentView(AppView.TIMELINE);
        }
        setDailyChecksReturnTarget('timeline');
        setPreviousView(null);
    };

    const handleRecalculateDailyCheck = React.useCallback((checkItemId: string) => {
        setDailyReviews((previousReviews) => recalculateDailyReviewAutoCheck(
            previousReviews,
            checkTemplates,
            logs,
            { categories, scopes, todos, todoCategories },
            checkItemId
        ));
        addToast('success', '已按当前规则重算此自动日课的历史日报');
    }, [addToast, categories, checkTemplates, logs, scopes, setDailyReviews, todoCategories, todos]);

    React.useEffect(() => {
        if (currentView !== AppView.DAILY_CHECKS) {
            return;
        }

        const dateStr = getLocalDateStr(dailyCheckToday);
        const ensured = ensureDailyReviewForDate({
            dateStr,
            dailyReviews,
            checkTemplates,
            reviewTemplates
        });
        const existingItems = ensured.review.checkItems || [];
        const nextItems = updateAutoCheckItems(existingItems, logs, {
            categories,
            scopes,
            todos,
            todoCategories
        }, dailyCheckToday);
        const shouldPersist = Boolean(ensured.updatedReviews)
            || hasAutoCheckItemCompletionChanges(existingItems, nextItems);

        if (!shouldPersist) {
            return;
        }

        setDailyReviews((previousReviews) => upsertDailyReview(previousReviews, {
            ...ensured.review,
            checkItems: nextItems,
            updatedAt: Date.now()
        }));
    }, [categories, checkTemplates, currentView, dailyCheckToday, dailyReviews, logs, reviewTemplates, scopes, todoCategories, todos, setDailyReviews]);

    const {
        quickActionTodo,
        quickActionOccurrenceDateKey,
        quickActionOpenedAt,
        openQuickActions,
        closeQuickActions,
        handleQuickActionMove,
        handleQuickActionSelectDate,
        handleQuickActionOpenDetail,
        handleQuickActionComplete,
        handleQuickActionUndoComplete,
        handleQuickActionToggleAbandon,
        handleQuickActionClearDate,
        handleQuickActionTogglePin,
        handleQuickActionMaybeDates,
        handleQuickActionSkipNextRecurrence,
        handleQuickActionRescheduleOccurrence,
        handleQuickActionMoveCategory,
        handleQuickActionUpgradeToProject,
        handleQuickActionDelete,
        handleQuickActionUpdateTitle,
        handleQuickActionUpdateNote,
        handleQuickActionUpdateReminder,
        handleQuickActionSaveTodo,
        handleQuickActionUnlinkParent
    } = useTodoQuickActions({
        todos,
        onSaveTodo: handleSaveTodo,
        onEditTodo: openEditTodoModal,
        onDeleteTodo: handleDeleteTodo
    });

    const handleUpdateLog = (updatedLog: Log) => {
        setLogs(prev => prev.map(l => l.id === updatedLog.id ? updatedLog : l));
    };

    const handleCreatePlannedLog = (todo: TodoItem, startTime: number, endTime: number): Log => {
        const plannedLog = buildTimelinePlannedLog(todo, startTime, endTime);
        if (!plannedLog) {
            throw new Error('Invalid planned log time range.');
        }
        setLogs((previous) => [...previous, plannedLog]);
        return plannedLog;
    };

    const handleCreateQuickColorLog = (target: TimelineQuickColorActivity, startTime: number, endTime: number): Log => {
        const quickColorLog: Log = {
            id: crypto.randomUUID(),
            categoryId: target.categoryId,
            activityId: target.activityId,
            startTime,
            endTime,
            duration: Math.max(0, Math.round((endTime - startTime) / 1000))
        };
        setLogs((previous) => [...previous, quickColorLog]);
        return quickColorLog;
    };

    const handleToggleTimelineTodoCompletion = (todo: TodoItem, dateKey?: string) => {
        const liveTodo = todos.find((item) => item.id === todo.id) || todo;
        handleSaveTodo(toggleTodoCompletion(liveTodo, liveTodo.recurrenceRule
            ? dateKey || getDefaultTodoOccurrenceDateKey(liveTodo, getLocalDateStr(currentDate)) || getLocalDateStr(currentDate) : undefined));
    };

    const handleCompletePlannedTodo = (todo: TodoItem, occurrenceDateKey?: string) => {
        const liveTodo = todos.find((item) => item.id === todo.id);
        if (!liveTodo || !isQuickTodo(liveTodo) || liveTodo.abandonedAt || (liveTodo.recurrenceRule && !occurrenceDateKey)) return;

        const completedTodo = setTodoCompletion(liveTodo, true, occurrenceDateKey);
        if (completedTodo !== liveTodo) handleSaveTodo(completedTodo);
    };

    const handleDeleteTimelinePlannedLog = (log: Log) => {
        if (!log.isPlanned) return;
        const linkedTodo = log.linkedTodoId
            ? todos.find((todo) => todo.id === log.linkedTodoId)
            : null;
        if (isAutoRecurringPlanDeleteLocked(log, linkedTodo)) {
            addToast('info', '该循环计划已锁定，取消自动生成后可删除。');
            return;
        }
        setLogs((previous) => previous.filter((entry) => entry.id !== log.id));
    };

    const closeDailyReview = () => {
        setIsDailyReviewOpen(false);
        setCurrentReviewDate(null);
        setCurrentDailyReviewInitialTab(null);
    };

    const closeDailyNewspaper = () => {
        setIsDailyNewspaperOpen(false);
        setCurrentDailyNewspaperDate(null);
    };

    const closeWeeklyNewspaper = () => {
        setIsWeeklyNewspaperOpen(false);
        setCurrentWeeklyNewspaperStart(null);
        setCurrentWeeklyNewspaperEnd(null);
    };

    const closeMonthlyNewspaper = () => {
        setIsMonthlyNewspaperOpen(false);
        setCurrentMonthlyNewspaperStart(null);
        setCurrentMonthlyNewspaperEnd(null);
    };

    const closeWeeklyReview = () => {
        setIsWeeklyReviewOpen(false);
        setCurrentWeeklyReviewStart(null);
        setCurrentWeeklyReviewEnd(null);
        setCurrentWeeklyReviewInitialTab(null);
    };

    const closeMonthlyReview = () => {
        setIsMonthlyReviewOpen(false);
        setCurrentMonthlyReviewStart(null);
        setCurrentMonthlyReviewEnd(null);
        setCurrentMonthlyReviewInitialTab(null);
    };

    const renderSettingsLaunchedReview = (content: React.ReactNode, onBack: () => void) => {
        if (!isSettingsOpen) {
            return content;
        }

        return (
            <div className="fixed inset-0 z-[90] flex flex-col bg-[#faf9f6] pb-[env(safe-area-inset-bottom)] pt-[var(--app-safe-area-top)] font-serif text-stone-900 animate-in slide-in-from-right duration-300">
                <header className="sticky top-0 z-20 grid h-14 shrink-0 grid-cols-[1.5rem_1fr_1.5rem] items-center border-b border-stone-100 bg-[#faf9f6]/92 px-4 backdrop-blur-md">
                    <button
                        type="button"
                        onClick={onBack}
                        className="p-1 text-stone-400 transition-colors hover:text-stone-700"
                        title="返回回答详情"
                        aria-label="返回回答详情"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <span className="text-center text-lg font-bold text-stone-800">详情</span>
                    <span aria-hidden="true" />
                </header>
                <div className="min-h-0 flex-1 overflow-hidden">
                    {content}
                </div>
            </div>
        );
    };

    // Helper to get local YYYY-MM-DD string (now imported from utils)
    // const getLocalDateStr = (d: Date) => { ... } // Removed - using utils version

    const isSettingsLaunchedReviewOpen = isDailyNewspaperOpen
        || isWeeklyNewspaperOpen
        || isMonthlyNewspaperOpen
        || isDailyReviewOpen
        || isWeeklyReviewOpen
        || isMonthlyReviewOpen;

    if (isSettingsOpen && !isSettingsLaunchedReviewOpen) return null;

    if (isDailyNewspaperOpen && currentDailyNewspaperDate) {
        const dateStr = getLocalDateStr(currentDailyNewspaperDate);
        const review = dailyReviews.find(r => r.date === dateStr);
        if (!review) return null;

        const handleSubmitDailyNewspaperReply = async (logId: string, content: string) => {
            if (!review.aiNewspaper) {
                return;
            }

            const targetAnnotation = review.aiNewspaper.annotations.find((item) => item.logId === logId);
            if (!targetAnnotation) {
                return;
            }

            const threadMessages = review.aiNewspaper.commentThreads?.find((thread) => thread.logId === logId)?.messages || [];
            try {
                const { systemPrompt, userPrompt } = await dailyNewspaperService.buildCommentReplyPrompts({
                    date: review.date,
                    dayDataText: dailyNewspaperService.buildDayDataText({
                        date: review.date,
                        logs,
                        categories,
                        todos,
                        todoCategories,
                        scopes,
                        dailyReview: review
                    }),
                    newspaper: review.aiNewspaper,
                    annotation: targetAnnotation,
                    threadMessages,
                    userReply: content,
                    personaPrompt: userPersonalInfo || ''
                });
                const response = await aiService.requestStructuredJsonWithDebug({
                    systemPrompt,
                    userPrompt,
                    cacheHint: {
                        keySeed: `daily_newspaper_comment:${review.date}:${logId}`,
                        scope: 'daily_newspaper_comment'
                    },
                    normalizeResult: (rawValue) => dailyNewspaperService.parseCommentReplyResponse(rawValue)
                });
                setDailyReviews((previousReviews) => (
                  dailyNewspaperService.appendDailyNewspaperCommentTurn(
                    previousReviews,
                    review.id,
                    logId,
                    content,
                    response.result.assistantReply,
                    Date.now()
                  )
                ));
                addToast('success', 'AI 已回复小报评论');
            } catch (error) {
                const message = error instanceof Error ? error.message : 'AI 评论回复失败';
                addToast('error', message);
                throw error;
            }
        };

        const view = (
            <DailyNewspaperView
                review={review}
                date={currentDailyNewspaperDate}
                logs={logs}
                categories={categories}
                todos={todos}
                scopes={scopes}
                assistantDisplayName={resolveNewspaperAssistantName()}
                onSubmitAnnotationReply={handleSubmitDailyNewspaperReply}
            />
        );

        return renderSettingsLaunchedReview(view, closeDailyNewspaper);
    }

    if (isWeeklyNewspaperOpen && currentWeeklyNewspaperStart && currentWeeklyNewspaperEnd) {
        const weekStartStr = getLocalDateStr(currentWeeklyNewspaperStart);
        const weekEndStr = getLocalDateStr(currentWeeklyNewspaperEnd);
        const review = weeklyReviews.find(r => r.weekStartDate === weekStartStr && r.weekEndDate === weekEndStr);
        if (!review) return null;

        const view = (
            <WeeklyNewspaperView
                review={review}
                weekStartDate={currentWeeklyNewspaperStart}
                weekEndDate={currentWeeklyNewspaperEnd}
            />
        );

        return renderSettingsLaunchedReview(view, closeWeeklyNewspaper);
    }

    if (isMonthlyNewspaperOpen && currentMonthlyNewspaperStart && currentMonthlyNewspaperEnd) {
        const monthStartStr = getLocalDateStr(currentMonthlyNewspaperStart);
        const monthEndStr = getLocalDateStr(currentMonthlyNewspaperEnd);
        const review = monthlyReviews.find(r => r.monthStartDate === monthStartStr && r.monthEndDate === monthEndStr);
        if (!review) return null;

        const view = (
            <MonthlyNewspaperView
                review={review}
                monthStartDate={currentMonthlyNewspaperStart}
                monthEndDate={currentMonthlyNewspaperEnd}
            />
        );

        return renderSettingsLaunchedReview(view, closeMonthlyNewspaper);
    }

    // Daily Review has priority
    if (isDailyReviewOpen && currentReviewDate) {
        const dateStr = getLocalDateStr(currentReviewDate);
        const review = dailyReviews.find(r => r.date === dateStr);
        // During creation, it might be added to state asynchronously, but handleOpenDailyReview adds it synchronously usually.
        // If undefined, return null or spinner
        if (!review) return null;

        const view = (
            <DailyReviewView
                key={review.id}
                review={review}
                date={currentReviewDate}
                templates={reviewTemplates}
                categories={categories}
                logs={logs}
                todos={todos}
                todoCategories={todoCategories}
                scopes={scopes}
                dailyReviews={dailyReviews}
                customNarrativeTemplates={customNarrativeTemplates}
                onDelete={handleDeleteReview}
                onUpdateReview={handleUpdateReview}
                onGenerateNarrative={handleGenerateNarrative}
                addToast={addToast}
                checkTemplates={checkTemplates}
                initialTab={currentDailyReviewInitialTab || undefined}
                onOpenNewspaper={(targetDate) => {
                    setCurrentDate(targetDate);
                }}
            />
        );

        return renderSettingsLaunchedReview(view, closeDailyReview);
    }

    if (isOnThisDayOpen && currentOnThisDayDate) {
        return (
            <OnThisDayView
                date={currentOnThisDayDate}
                logs={logs}
                dailyReviews={dailyReviews}
                categories={categories}
                scopes={scopes}
                todos={todos}
                onThisDayEntries={onThisDayEntries}
                onUpdateOnThisDayEntries={setOnThisDayEntries}
            />
        );
    }

    if (isAchievementOpen) {
        return <AchievementView />;
    }

    // Weekly Review
    if (isWeeklyReviewOpen && currentWeeklyReviewStart && currentWeeklyReviewEnd) {
        const weekStartStr = getLocalDateStr(currentWeeklyReviewStart);
        const weekEndStr = getLocalDateStr(currentWeeklyReviewEnd);
        let review = weeklyReviews.find(r => r.weekStartDate === weekStartStr && r.weekEndDate === weekEndStr);
        
        // 如果找不到review，创建一个临时的（这种情况通常发生在状态更新的时序问题）
        if (!review) {
            const templateSnapshot = reviewTemplates
                .filter(t => t.isWeeklyTemplate)
                .sort((a, b) => a.order - b.order)
                .map(t => ({
                    id: t.id,
                    title: t.title,
                    questions: t.questions,
                    order: t.order,
                    syncToTimeline: t.syncToTimeline
                }));

            review = {
                id: `weekly-${weekStartStr}-${weekEndStr}`,
                weekStartDate: weekStartStr,
                weekEndDate: weekEndStr,
                createdAt: Date.now(),
                updatedAt: Date.now(),
                answers: [],
                templateSnapshot
            };
        }

        const view = (
            <WeeklyReviewView
                key={review.id}
                review={review}
                weekStartDate={currentWeeklyReviewStart}
                weekEndDate={currentWeeklyReviewEnd}
                initialTab={currentWeeklyReviewInitialTab || undefined}
                templates={reviewTemplates}
                categories={categories}
                logs={logs}
                todos={todos}
                todoCategories={todoCategories}
                scopes={scopes}
                dailyReviews={dailyReviews}
                customNarrativeTemplates={customNarrativeTemplates}
                onDelete={handleDeleteWeeklyReview}
                onUpdateReview={handleUpdateWeeklyReview}
                onGenerateNarrative={handleGenerateWeeklyNarrative}
                onClose={handleCloseWeeklyReview}
                addToast={addToast}
            />
        );

        return renderSettingsLaunchedReview(view, closeWeeklyReview);
    }

    // Monthly Review
    if (isMonthlyReviewOpen && currentMonthlyReviewStart && currentMonthlyReviewEnd) {
        const monthStartStr = getLocalDateStr(currentMonthlyReviewStart);
        const monthEndStr = getLocalDateStr(currentMonthlyReviewEnd);
        let review = monthlyReviews.find(r => r.monthStartDate === monthStartStr && r.monthEndDate === monthEndStr);
        
        // 如果找不到review，创建一个临时的（这种情况通常发生在状态更新的时序问题）
        if (!review) {
            const templateSnapshot = reviewTemplates
                .filter(t => t.isMonthlyTemplate)
                .sort((a, b) => a.order - b.order)
                .map(t => ({
                    id: t.id,
                    title: t.title,
                    questions: t.questions,
                    order: t.order,
                    syncToTimeline: t.syncToTimeline
                }));

            review = {
                id: `monthly-${monthStartStr}-${monthEndStr}`,
                monthStartDate: monthStartStr,
                monthEndDate: monthEndStr,
                createdAt: Date.now(),
                updatedAt: Date.now(),
                answers: [],
                templateSnapshot
            };
        }

        const view = (
            <MonthlyReviewView
                key={review.id}
                review={review}
                monthStartDate={currentMonthlyReviewStart}
                monthEndDate={currentMonthlyReviewEnd}
                initialTab={currentMonthlyReviewInitialTab || undefined}
                templates={reviewTemplates}
                categories={categories}
                logs={logs}
                todos={todos}
                todoCategories={todoCategories}
                scopes={scopes}
                dailyReviews={dailyReviews}
                customNarrativeTemplates={customNarrativeTemplates}
                onDelete={handleDeleteMonthlyReview}
                onUpdateReview={handleUpdateMonthlyReview}
                onGenerateNarrative={handleGenerateMonthlyNarrative}
                addToast={addToast}
                onClose={handleCloseMonthlyReview}
            />
        );

        return renderSettingsLaunchedReview(view, closeMonthlyReview);
    }

    if (isSettingsOpen) return null;

    switch (currentView) {
        case AppView.RECORD:
            return <RecordViewContainer 
                onStartActivity={(activity, categoryId, autoEnterFocus) => 
                    handleStartActivity(activity, categoryId, undefined, undefined, undefined, autoEnterFocus)
                } 
                onStartTodoFocus={handleStartTodoFocus}
                onAddLog={openAddModal}
                categories={categories}
                todos={todos}
                scopes={scopes}
                routines={routines}
                activeRoutineRun={activeRoutineRun}
                onStartRoutine={onStartRoutine}
                onAdvanceRoutine={onAdvanceRoutine}
                onToggleRoutineChecklist={onToggleRoutineChecklist}
                onExitRoutine={onExitRoutine}
            />;
        case AppView.TIMELINE:
            return (
                <>
                <TimelineView
                    key={`timeline-${refreshKey}`}
                    timelineLayoutMode={activeTimelineLayout}
                    onLayoutChange={onTimelineLayoutChange}
                    refreshKey={refreshKey}
                    logs={logs}
                    todos={todos}
                    categories={categories}
                    todoCategories={todoCategories}
                    goals={goals}
                    goalsV2={goalsV2}
                    onAddLog={openAddModal}
                    onEditLog={openEditModal}
                    onUpdateLog={handleUpdateLog}
                    onCreatePlannedLog={handleCreatePlannedLog}
                    onCreateQuickColorLog={handleCreateQuickColorLog}
                    onStartTodoFocus={handleStartTodoFocus}
                    onCompletePlannedTodo={handleCompletePlannedTodo}
                    onDeletePlannedLog={handleDeleteTimelinePlannedLog}
                    currentDate={currentDate}
                    onDateChange={setCurrentDate}
                    onShowStats={() => setCurrentView(AppView.STATS)}
                    onBatchAddLogs={handleBatchAddLogs}
                    onSync={handleQuickSync}
                    isSyncing={isSyncing}
                    onToast={addToast}
                    autoLinkRules={autoLinkRules}
                    scopes={scopes}
                    minIdleTimeThreshold={minIdleTimeThreshold}
                    onQuickPunch={handleQuickPunch}
                    activeSessions={activeSessions}
                    onNavigateToTodo={(todo, dateKey) => {
                        // Reuse the Todo page quick-actions sheet from the Chronicle sidebar.
                        openQuickActions(todo, dateKey || getDefaultTodoOccurrenceDateKey(todo, getLocalDateStr(currentDate)) || getLocalDateStr(currentDate));
                    }}
                    onToggleTodoCompletion={handleToggleTimelineTodoCompletion}
                    onNavigateToGoal={(goal) => {
                        const goalId = `v2-goal-${encodeURIComponent(goal.majorGoalId || goal.id)}`;
                        if (goalsV2.some((candidate) => candidate.id === goalId)) {
                            setGoalV2DetailId(goalId);
                            setCurrentView(AppView.SCOPE);
                        }
                    }}
                    onNavigateToGoalV2={(goal) => {
                        setGoalV2DetailId(goal.id);
                        setCurrentView(AppView.SCOPE);
                    }}
                    dailyReview={dailyReviews.find(r => r.date === getLocalDateStr(currentDate))}
                    dailyReviews={dailyReviews}
                    checkTemplates={checkTemplates}
                    onUpdateDailyReview={handleUpdateReview}
                    onOpenDailyReview={handleOpenDailyReview}
                    onCreateDailyReviewSilently={handleCreateDailyReviewSilently}
                    templates={reviewTemplates}
                    dailyReviewTime={dailyReviewTime}
                    autoGenerateDailyReview={autoGenerateDailyReview}
                    onOpenOnThisDay={(date) => {
                        setCurrentOnThisDayDate(date);
                        setIsOnThisDayOpen(true);
                    }}
                    weeklyReviews={weeklyReviews}
                    onOpenWeeklyReview={handleOpenWeeklyReview}
                    weeklyReviewTime={weeklyReviewTime}
                    autoGenerateWeeklyReview={autoGenerateWeeklyReview}
                    monthlyReviews={monthlyReviews}
                    onOpenMonthlyReview={handleOpenMonthlyReview}
                    monthlyReviewTime={monthlyReviewTime}
                    autoGenerateMonthlyReview={autoGenerateMonthlyReview}
                    timelineGalleryMode={timelineGalleryMode}
                    collapseThreshold={collapseThreshold}
                />
                <TodoQuickActionsModal
                    isOpen={quickActionTodo !== null}
                    todo={quickActionTodo}
                    todos={todos}
                    onSaveTodo={handleQuickActionSaveTodo}
                    onUnlinkParent={handleQuickActionUnlinkParent}
                    occurrenceDateKey={quickActionOccurrenceDateKey}
                    todoCategories={getRealTodoCategories(todoCategories)}
                    onMoveDate={handleQuickActionMove}
                    onSelectDate={handleQuickActionSelectDate}
                    onSavePlan={(log) => setLogs((previous) => [...previous, log])}
                    onClearDate={handleQuickActionClearDate}
                    onOpenDetail={handleQuickActionOpenDetail}
                    onStartTimer={(todo) => handleStartTodoFocus(todo, false)}
                    onComplete={handleQuickActionComplete}
                    onUndoComplete={handleQuickActionUndoComplete}
                    onToggleAbandon={handleQuickActionToggleAbandon}
                    onTogglePin={handleQuickActionTogglePin}
                    onEditMaybeDates={handleQuickActionMaybeDates}
                    onSkipNextRecurrence={handleQuickActionSkipNextRecurrence}
                    onRescheduleOccurrence={handleQuickActionRescheduleOccurrence}
                    onMoveCategory={handleQuickActionMoveCategory}
                    onUpgradeToProject={handleQuickActionUpgradeToProject}
                    onDelete={handleQuickActionDelete}
                    onClose={closeQuickActions}
                    onForceClose={() => closeQuickActions(true)}
                    openedAt={quickActionOpenedAt}
                    showUpgradeToProject={Boolean(quickActionTodo && isQuickTodo(quickActionTodo))}
                    onUpdateTitle={handleQuickActionUpdateTitle}
                    onUpdateNote={handleQuickActionUpdateNote}
                    onUpdateReminder={handleQuickActionUpdateReminder}
                />
                </>
            );
        case AppView.STATS:
            return (
                <React.Suspense fallback={<RouteFallback label="正在加载统计..." />}>
                    <StatsView
                        logs={logs}
                        categories={categories}
                        currentDate={currentDate}
                        onBack={() => {
                            // Clear stats range when going back
                            setStatsRange(null);
                            setCurrentView(AppView.TIMELINE);
                        }}
                        onDateChange={setCurrentDate}
                        isFullScreen={isStatsFullScreen}
                        onToggleFullScreen={() => setIsStatsFullScreen(!isStatsFullScreen)}
                        onToast={addToast}
                        onTitleChange={setStatsTitle}
                        todos={todos}
                        todoCategories={todoCategories}
                        scopes={scopes}
                        dailyReviews={dailyReviews}
                        checkTemplates={checkTemplates}
                        forcedRange={statsRange || undefined}
                    />
                </React.Suspense>
            );
        case AppView.DAILY_CHECKS:
            return (
                <DailyCheckOverviewView
                    checkTemplates={checkTemplates}
                    dailyReviews={dailyReviews}
                    logs={logs}
                    categories={categories}
                    scopes={scopes}
                    todos={todos}
                    todoCategories={todoCategories}
                    currentDate={dailyCheckToday}
                    initialScrollTop={dailyCheckOverviewScrollTopRef.current}
                    onScrollPositionChange={(scrollTop) => {
                        dailyCheckOverviewScrollTopRef.current = scrollTop;
                    }}
                    onOpenDetail={(itemId) => {
                        setDailyCheckDetailId(itemId);
                        setCurrentView(AppView.DAILY_CHECK_DETAIL);
                    }}
                    onBack={handleCloseDailyChecks}
                />
            );
        case AppView.DAILY_CHECK_DETAIL:
            return (
                <DailyCheckDetailView
                    onToast={addToast}
                    itemId={dailyCheckDetailId}
                    checkTemplates={checkTemplates}
                    reviewTemplates={reviewTemplates}
                    dailyReviews={dailyReviews}
                    logs={logs}
                    categories={categories}
                    scopes={scopes}
                    todos={todos}
                    todoCategories={todoCategories}
                    currentDate={dailyCheckToday}
                    onUpdateDailyReview={handleUpdateReview}
                    onRecalculate={handleRecalculateDailyCheck}
                    onBack={() => {
                        setDailyCheckDetailId(null);
                        setCurrentView(AppView.DAILY_CHECKS);
                    }}
                />
            );
        case AppView.REVIEW:
            return isJournalMode ? (
                <JournalView
                    dailyReviews={dailyReviews}
                    weeklyReviews={weeklyReviews}
                    monthlyReviews={monthlyReviews}
                    logs={logs}
                    todos={todos}
                    scopes={scopes}
                    onOpenDailyReview={handleOpenDailyReview}
                    onUpdateDailyReview={handleUpdateReview}
                    onCreateDailyReviewSilently={handleCreateDailyReviewSilently}
                    onEditLog={openEditModal}
                    onOpenWeeklyReview={handleOpenWeeklyReview}
                    onOpenMonthlyReview={handleOpenMonthlyReview}
                    collapseThreshold={collapseThreshold}
                />
            ) : (
                <ReviewHubView
                    logs={logs}
                    dailyReviews={dailyReviews}
                    weeklyReviews={weeklyReviews}
                    monthlyReviews={monthlyReviews}
                    onOpenDailyReview={handleOpenDailyReview}
                    onOpenWeeklyReview={handleOpenWeeklyReview}
                    onOpenMonthlyReview={handleOpenMonthlyReview}
                />
            );
        case AppView.TAGS:
            if (selectedScopeId) {
                const selectedScope = scopes.find(s => s.id === selectedScopeId);
                if (!selectedScope) return null;
                return (
                    <ScopeDetailView
                        key={selectedScope.id}
                        scope={selectedScope}
                        logs={logs}
                        categories={categories}
                        todos={todos}
                        onCreateGoal={(goal) => setGoalsV2((previous) => [...previous, goal])}
                        dailyReviews={dailyReviews}
                        checkTemplates={checkTemplates}
                        goalsV2={goalsV2}
                        scopes={scopes}
                        todoCategories={todoCategories}
                        onBack={() => setSelectedScopeId(null)}
                        onUpdate={(updatedScope) => {
                            setScopes(prev => prev.map(s => s.id === updatedScope.id ? updatedScope : s));
                        }}
                        onEditLog={openEditModal}
                        onOpenGoalV2={(goal) => {
                            setGoalV2DetailId(goal.id);
                            setCurrentView(AppView.SCOPE);
                        }}
                        onEditTodo={openEditTodoModal}
                        onToggleTodo={handleToggleTodo}
                    />
                );
            }
            if (isScopeManaging) {
                return (
                    <ScopeManageView
                        scopes={scopes}
                        logs={logs}
                        activeSessions={activeSessions}
                        onUpdate={(updatedScopes) => setScopes(updatedScopes)}
                        onApplyScopeChanges={applyScopeBatchChanges}
                        onBack={() => setIsScopeManaging(false)}
                    />
                );
            }
            if (selectedTagId) {
                return (
                    <TagDetailView
                        tagId={selectedTagId}
                        logs={logs}
                        todos={todos}
                        onToggleTodo={handleToggleTodo}
                        categories={categories}
                        onUpdateActivity={handleUpdateActivity}
                        onCategoryChange={handleCategoryChange}
                        onEditLog={openEditModal}
                        onUpdateLog={handleUpdateLog}
                        onEditTodo={openEditTodoModal}
                        scopes={scopes}
                    />
                );
            }
            if (selectedCategoryId) {
                return (
                    <CategoryDetailView
                        categoryId={selectedCategoryId}
                        logs={logs}
                        categories={categories}
                        todos={todos}
                        onUpdateCategory={handleUpdateCategory}
                        onEditLog={openEditModal}
                        onEditTodo={openEditTodoModal}
                        onToggleTodo={handleToggleTodo}
                        scopes={scopes}
                    />
                );
            }
            return (
                <TagsView
                    logs={logs}
                    onSelectTag={setSelectedTagId}
                    onSelectCategory={setSelectedCategoryId}
                    categories={categories}
                    onUpdateCategories={handleUpdateCategories}
                    onPreviewActivityMigration={previewActivityMigration}
                    onApplyTagBatchChanges={applyTagBatchChanges}
                    isManaging={isTagsManaging}
                    onStartManaging={() => setIsTagsManaging(true)}
                    onStopManaging={() => setIsTagsManaging(false)}
                    scopeContent={<>
                        <div className="mb-4 flex items-center justify-between px-2"><h2 className="text-[10px] font-bold tracking-widest text-stone-400">领域数据</h2><button type="button" onClick={() => setIsScopeManaging(true)} aria-label="批量管理领域" title="批量管理领域" className="p-1 text-stone-400 hover:text-stone-700"><SlidersHorizontal size={16} /></button></div>
                        <ScopeView embedded scopes={scopes} logs={logs} todos={todos} onScopeClick={setSelectedScopeId} onManageClick={() => setIsScopeManaging(true)} />
                    </>}
                />
            );
        case AppView.TODO:
            if (isTodoManaging) {
                return (
                    <TodoBatchManageView
                        onBack={() => setIsTodoManaging(false)}
                        categories={todoCategories}
                        todos={todos}
                        logs={logs}
                        activeSessions={activeSessions}
                        onSave={handleUpdateTodoData}
                        onSaveWithTodoReferences={applyTodoBatchChanges}
                    />
                );
            }
            return (
                <TodoView
                    onManageCategories={() => setIsTodoManaging(true)}
                    todos={todos}
                    logs={logs}
                    categories={todoCategories}
                    activityCategories={categories}
                    scopes={scopes}
                    weeklyReviews={weeklyReviews}
                    onOpenWeeklyFocus={(weekStart) => {
                        const { start, end } = getTimelineReviewPeriod(weekStart, 'weekly');
                        handleOpenWeeklyReview(start, end, 'focus');
                    }}
                    goalsV2={goalsV2}
                    onOpenGoalV2={(goalId) => {
                        setGoalV2DetailId(goalId);
                        setCurrentView(AppView.SCOPE);
                    }}
                    onToggleTodo={handleToggleTodo}
                    onEditTodo={openEditTodoModal}
                    onAddTodo={openAddTodoModal}
                    onStartFocus={handleStartTodoFocus}
                    onDuplicateTodo={handleDuplicateTodo}
                    onSaveTodo={handleSaveTodo}
                    multiDayActions={{
                        currentDate, onDateChange: setCurrentDate, minIdleTimeThreshold,
                        onAddLog: openAddModal, onEditLog: openEditModal, onUpdateLog: handleUpdateLog,
                        onCreatePlannedLog: handleCreatePlannedLog, onCreateQuickColorLog: handleCreateQuickColorLog,
                        onStartPlannedTodo: handleStartTodoFocus, onCompletePlannedTodo: handleCompletePlannedTodo,
                        onDeletePlannedLog: handleDeleteTimelinePlannedLog,
                        dailyReviews, weeklyReviews, monthlyReviews,
                        onOpenReview: (kind, date) => {
                            if (kind === 'daily') { handleOpenDailyReview(date); return; }
                            const { start, end } = getTimelineReviewPeriod(date, kind);
                            if (kind === 'weekly') handleOpenWeeklyReview(start, end);
                            else handleOpenMonthlyReview(start, end);
                        }
                    }}
                    onSavePlan={(log) => setLogs((previous) => [...previous, log])}
                    onDeleteTodo={handleDeleteTodo}
                    autoLinkRules={autoLinkRules}
                />
            );
        case AppView.SCOPE:
            return <GoalOverviewView />;
        default:
            return null;
    }
};

/**
 * @file NavigationContext.tsx
 * @updated 2026-11-24: Clears tag-index detail state when entering the reused goal route.
 * @updated 2026-10-09: Adds the personal dictionary settings submenu.
 * @updated 2026-10-06: Added the node directory settings submenu.
 * @updated 2026-10-02: Added the Feishu calendar test settings submenu.
 * @updated 2026-05-12: Added nested todo-detail history state so detail-to-detail navigation can unwind back to the previous task page instead of closing straight to the root view.
 * @updated 2026-08-09: Added daily-check overview/detail navigation state.
 * @updated 2026-08-10: Added an explicit return target for daily-check overview launches from Settings or Timeline.
 * @updated 2026-11-25: Supports opening weekly reviews directly on the focus tab.
 * @updated 2026-08-09: Added the review-overview settings submenu.
 * @description 统一管理应用的所有导航和模态状态（含设置子页层级）
 */
import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { AppView, Log, TodoItem, Goal, SearchType } from '../types';
import { useSettings } from './SettingsContext';
import { popTodoDetailHistory } from '../utils/todoDetailNavigation';

export type SettingsSubmenu =
    | 'main'
    | 'data'
    | 'cloud'
    | 's3'
    | 'feishu'
    | 'ai'
    | 'preferences'
    | 'guide'
    | 'nfc'
    | 'templates'
    | 'check_templates'
    | 'narrative_prompt'
    | 'auto_record'
    | 'app_awareness'
    | 'autolink'
    | 'obsidian_export'
    | 'filters'
    | 'memoir_filter'
    | 'batch_manage'
    | 'collections'
    | 'nodes'
    | 'personal_dictionary'
    | 'sponsorship_preview'
    | 'scene'
    | 'routine'
    | 'emoji'
    | 'principle'
    | 'review_overview'
    | 'widget'
    | 'desktop_widget';

export type DailyChecksReturnTarget = 'settings' | 'timeline';

interface NavigationContextType {
    // 主视图
    currentView: AppView;
    setCurrentView: (view: AppView) => void;

    // 模态框状态
    isSettingsOpen: boolean;
    setIsSettingsOpen: (open: boolean) => void;
    settingsSubmenu: SettingsSubmenu;
    setSettingsSubmenu: (submenu: SettingsSubmenu) => void;
    settingsSubmenuBackCloses: boolean;
    setSettingsSubmenuBackCloses: (value: boolean) => void;
    isAutoLinkOpen: boolean;
    setIsAutoLinkOpen: (open: boolean) => void;
    isSearchOpen: boolean;
    setIsSearchOpen: (open: boolean) => void;
    isFiltersOpen: boolean;
    setIsFiltersOpen: (open: boolean) => void;
    activeFilterId: string | null;
    setActiveFilterId: (id: string | null) => void;

    // Search Persistence
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    searchMode: 'all' | 'partial';
    setSearchMode: (mode: 'all' | 'partial') => void;
    selectedSearchTypes: SearchType[];
    setSelectedSearchTypes: (types: SearchType[]) => void;

    isStatsFullScreen: boolean;
    setIsStatsFullScreen: (open: boolean) => void;
    isAddModalOpen: boolean;
    setIsAddModalOpen: (open: boolean) => void;
    isTodoModalOpen: boolean;
    setIsTodoModalOpen: (open: boolean) => void;
    todoDetailHistory: TodoItem[];
    setTodoDetailHistory: React.Dispatch<React.SetStateAction<TodoItem[]>>;
    closeTodoDetail: () => void;
    isTodoManaging: boolean;
    setIsTodoManaging: (managing: boolean) => void;

    // Goal Batch Manage (Scope > Goals)
    isGoalBatchManaging: boolean;
    setIsGoalBatchManaging: (managing: boolean) => void;
    isGoalEditorOpen: boolean;
    setIsGoalEditorOpen: (open: boolean) => void;
    isTagsManaging: boolean;
    setIsTagsManaging: (managing: boolean) => void;
    isScopeManaging: boolean;
    setIsScopeManaging: (managing: boolean) => void;

    // Review 模态框
    isDailyReviewOpen: boolean;
    setIsDailyReviewOpen: (open: boolean) => void;
    isDailyNewspaperOpen: boolean;
    setIsDailyNewspaperOpen: (open: boolean) => void;
    isWeeklyNewspaperOpen: boolean;
    setIsWeeklyNewspaperOpen: (open: boolean) => void;
    isMonthlyNewspaperOpen: boolean;
    setIsMonthlyNewspaperOpen: (open: boolean) => void;
    isOnThisDayOpen: boolean;
    setIsOnThisDayOpen: (open: boolean) => void;
    isWeeklyReviewOpen: boolean;
    setIsWeeklyReviewOpen: (open: boolean) => void;
    isMonthlyReviewOpen: boolean;
    setIsMonthlyReviewOpen: (open: boolean) => void;
    isAchievementOpen: boolean;
    setIsAchievementOpen: (open: boolean) => void;

    // 档案页面模式切换
    isJournalMode: boolean;
    setIsJournalMode: (mode: boolean) => void;

    // 导航选择状态
    selectedTagId: string | null;
    setSelectedTagId: (id: string | null) => void;
    selectedCategoryId: string | null;
    setSelectedCategoryId: (id: string | null) => void;
    selectedScopeId: string | null;
    setSelectedScopeId: (id: string | null) => void;
    goalV2DetailId: string | null;
    setGoalV2DetailId: (id: string | null) => void;

    // 编辑状态
    editingLog: Log | null;
    setEditingLog: (log: Log | null) => void;
    editingTodo: TodoItem | null;
    setEditingTodo: (todo: TodoItem | null) => void;
    editingGoal: Goal | null;
    setEditingGoal: (goal: Goal | null) => void;

    // Review 编辑状态
    currentReviewDate: Date | null;
    setCurrentReviewDate: (date: Date | null) => void;
    currentDailyNewspaperDate: Date | null;
    setCurrentDailyNewspaperDate: (date: Date | null) => void;
    currentWeeklyNewspaperStart: Date | null;
    setCurrentWeeklyNewspaperStart: (date: Date | null) => void;
    currentWeeklyNewspaperEnd: Date | null;
    setCurrentWeeklyNewspaperEnd: (date: Date | null) => void;
    currentMonthlyNewspaperStart: Date | null;
    setCurrentMonthlyNewspaperStart: (date: Date | null) => void;
    currentMonthlyNewspaperEnd: Date | null;
    setCurrentMonthlyNewspaperEnd: (date: Date | null) => void;
    currentDailyReviewInitialTab: 'check' | 'data' | 'guide' | 'narrative' | null;
    setCurrentDailyReviewInitialTab: (tab: 'check' | 'data' | 'guide' | 'narrative' | null) => void;
    currentOnThisDayDate: Date | null;
    setCurrentOnThisDayDate: (date: Date | null) => void;
    currentWeeklyReviewStart: Date | null;
    setCurrentWeeklyReviewStart: (date: Date | null) => void;
    currentWeeklyReviewEnd: Date | null;
    setCurrentWeeklyReviewEnd: (date: Date | null) => void;
    currentWeeklyReviewInitialTab: 'data' | 'guide' | 'narrative' | 'focus' | null;
    setCurrentWeeklyReviewInitialTab: (tab: 'data' | 'guide' | 'narrative' | 'focus' | null) => void;
    currentMonthlyReviewStart: Date | null;
    setCurrentMonthlyReviewStart: (date: Date | null) => void;
    currentMonthlyReviewEnd: Date | null;
    setCurrentMonthlyReviewEnd: (date: Date | null) => void;
    currentMonthlyReviewInitialTab: 'data' | 'guide' | 'narrative' | 'cite' | null;
    setCurrentMonthlyReviewInitialTab: (tab: 'data' | 'guide' | 'narrative' | 'cite' | null) => void;

    // 其他导航状态
    returnToSearch: boolean;
    setReturnToSearch: (value: boolean) => void;
    isOpenedFromSearch: boolean;
    setIsOpenedFromSearch: (value: boolean) => void;
    isSearchOpenedFromSettings: boolean;
    setIsSearchOpenedFromSettings: (value: boolean) => void;
    statsTitle: string;
    setStatsTitle: (title: string) => void;
    statsRange: 'day' | 'week' | 'month' | 'year' | null;
    setStatsRange: (range: 'day' | 'week' | 'month' | 'year' | null) => void;
    todoCategoryToAdd: string;
    setTodoCategoryToAdd: (id: string) => void;
    newTodoDraft: Partial<TodoItem> | null;
    setNewTodoDraft: (draft: Partial<TodoItem> | null) => void;
    goalScopeId: string;
    setGoalScopeId: (id: string) => void;
    initialLogTimes: { start?: number; end?: number; prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string } } | null;
    setInitialLogTimes: (times: { start?: number; end?: number; prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string } } | null) => void;

    // Session Focus Detail
    focusDetailSessionId: string | null;
    setFocusDetailSessionId: (id: string | null) => void;

    // Share View
    isShareViewOpen: boolean;
    setIsShareViewOpen: (open: boolean) => void;
    sharingLog: Log | null;
    setSharingLog: (log: Log | null) => void;

    // Gallery View
    isGalleryViewOpen: boolean;
    setIsGalleryViewOpen: (open: boolean) => void;

    // Export Views (ChronoPrint, EmojiExport, etc.)
    isExportViewOpen: boolean;
    setIsExportViewOpen: (open: boolean) => void;

    // Global Date State
    currentDate: Date;
    setCurrentDate: (date: Date) => void;

    // Daily Check Detail
    dailyCheckDetailId: string | null;
    setDailyCheckDetailId: (id: string | null) => void;
    dailyChecksReturnTarget: DailyChecksReturnTarget;
    setDailyChecksReturnTarget: (target: DailyChecksReturnTarget) => void;

    // Navigation History
    previousView: AppView | null;
    setPreviousView: (view: AppView | null) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const useNavigation = () => {
    const context = useContext(NavigationContext);
    if (!context) {
        throw new Error('useNavigation must be used within a NavigationProvider');
    }
    return context;
};

interface NavigationProviderProps {
    children: ReactNode;
    initialView?: AppView;
    initialTodoCategory?: string;
}

export const NavigationProvider: React.FC<NavigationProviderProps> = ({
    children,
    initialView,
    initialTodoCategory
}) => {
    // 主视图
    const [currentView, setCurrentView] = useState<AppView>(() => {
        const saved = localStorage.getItem('lumos_default_view');
        return initialView || (saved as AppView) || AppView.RECORD;
    });

    const { defaultArchiveView, defaultIndexView } = useSettings();

    // Wrapper for setting view to handle default preferences
    const handleSetCurrentView = (view: AppView) => {
        if (view === AppView.SCOPE) {
            setSelectedScopeId(null);
            setSelectedTagId(null);
            setSelectedCategoryId(null);
            setIsScopeManaging(false);
            setIsTagsManaging(false);
        }
        // Handle Archive Page Preference (Reset to default on entry)
        if (view === AppView.REVIEW) {
            setIsJournalMode(defaultArchiveView === 'MEMOIR');
        }

        setCurrentView(view);
    };

    // 模态框状态
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [settingsSubmenu, setSettingsSubmenu] = useState<SettingsSubmenu>('main');
    const [settingsSubmenuBackCloses, setSettingsSubmenuBackCloses] = useState(false);
    const [isAutoLinkOpen, setIsAutoLinkOpen] = useState(false);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [isFiltersOpen, setIsFiltersOpen] = useState(false);
    const [activeFilterId, setActiveFilterId] = useState<string | null>(null);

    useEffect(() => {
        if (!isSettingsOpen && settingsSubmenu !== 'main') {
            setSettingsSubmenu('main');
        }
    }, [isSettingsOpen, settingsSubmenu]);

    // Search Persistence State
    const [searchQuery, setSearchQuery] = useState('');
    const [searchMode, setSearchMode] = useState<'all' | 'partial'>('all');
    const [selectedSearchTypes, setSelectedSearchTypes] = useState<SearchType[]>([]);

    const [isStatsFullScreen, setIsStatsFullScreen] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isTodoModalOpen, setIsTodoModalOpen] = useState(false);
    const [todoDetailHistory, setTodoDetailHistory] = useState<TodoItem[]>([]);
    const [isTodoManaging, setIsTodoManaging] = useState(false);
    const [isGoalBatchManaging, setIsGoalBatchManaging] = useState(false);
    const [isGoalEditorOpen, setIsGoalEditorOpen] = useState(false);
    const [isTagsManaging, setIsTagsManaging] = useState(false);
    const [isScopeManaging, setIsScopeManaging] = useState(false);

    // Review 模态框
    const [isDailyReviewOpen, setIsDailyReviewOpen] = useState(false);
    const [isDailyNewspaperOpen, setIsDailyNewspaperOpen] = useState(false);
    const [isWeeklyNewspaperOpen, setIsWeeklyNewspaperOpen] = useState(false);
    const [isMonthlyNewspaperOpen, setIsMonthlyNewspaperOpen] = useState(false);
    const [isOnThisDayOpen, setIsOnThisDayOpen] = useState(false);
    const [isWeeklyReviewOpen, setIsWeeklyReviewOpen] = useState(false);
    const [isMonthlyReviewOpen, setIsMonthlyReviewOpen] = useState(false);
    const [isAchievementOpen, setIsAchievementOpen] = useState(false);

    // 档案页面模式切换
    const [isJournalMode, setIsJournalMode] = useState(() => defaultArchiveView === 'MEMOIR');

    // Update isJournalMode if defaultArchiveView changes (optional, but good for immediate feedback if settings changed while in view)
    // Actually, let's NOT auto-switch if user is already looking at it, only on entry (handled above).
    // But we should ensure initial state is correct.

    // 导航选择状态
    const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
    const [selectedScopeId, setSelectedScopeId] = useState<string | null>(null);
    const [goalV2DetailId, setGoalV2DetailId] = useState<string | null>(null);

    useEffect(() => {
        if (!selectedScopeId) {
            setIsGoalBatchManaging(false);
        }
    }, [selectedScopeId]);

    // 编辑状态
    const [editingLog, setEditingLog] = useState<Log | null>(null);
    const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

    // Review 编辑状态
    const [currentReviewDate, setCurrentReviewDate] = useState<Date | null>(null);
    const [currentDailyNewspaperDate, setCurrentDailyNewspaperDate] = useState<Date | null>(null);
    const [currentWeeklyNewspaperStart, setCurrentWeeklyNewspaperStart] = useState<Date | null>(null);
    const [currentWeeklyNewspaperEnd, setCurrentWeeklyNewspaperEnd] = useState<Date | null>(null);
    const [currentMonthlyNewspaperStart, setCurrentMonthlyNewspaperStart] = useState<Date | null>(null);
    const [currentMonthlyNewspaperEnd, setCurrentMonthlyNewspaperEnd] = useState<Date | null>(null);
    const [currentDailyReviewInitialTab, setCurrentDailyReviewInitialTab] = useState<'check' | 'data' | 'guide' | 'narrative' | null>(null);
    const [currentOnThisDayDate, setCurrentOnThisDayDate] = useState<Date | null>(null);
    const [currentWeeklyReviewStart, setCurrentWeeklyReviewStart] = useState<Date | null>(null);
    const [currentWeeklyReviewEnd, setCurrentWeeklyReviewEnd] = useState<Date | null>(null);
    const [currentWeeklyReviewInitialTab, setCurrentWeeklyReviewInitialTab] = useState<'data' | 'guide' | 'narrative' | 'focus' | null>(null);
    const [currentMonthlyReviewStart, setCurrentMonthlyReviewStart] = useState<Date | null>(null);
    const [currentMonthlyReviewEnd, setCurrentMonthlyReviewEnd] = useState<Date | null>(null);
    const [currentMonthlyReviewInitialTab, setCurrentMonthlyReviewInitialTab] = useState<'data' | 'guide' | 'narrative' | 'cite' | null>(null);

    // 其他导航状态
    const [returnToSearch, setReturnToSearch] = useState(false);
    const [isOpenedFromSearch, setIsOpenedFromSearch] = useState(false);
    const [isSearchOpenedFromSettings, setIsSearchOpenedFromSettings] = useState(false);
    const [statsTitle, setStatsTitle] = useState<string>('数据统计');
    const [statsRange, setStatsRange] = useState<'day' | 'week' | 'month' | 'year' | null>(null);
    const [todoCategoryToAdd, setTodoCategoryToAdd] = useState<string>(
        initialTodoCategory || 'work'
    );
    const [newTodoDraft, setNewTodoDraft] = useState<Partial<TodoItem> | null>(null);
    const [goalScopeId, setGoalScopeId] = useState<string>('');
    const [initialLogTimes, setInitialLogTimes] = useState<{ start?: number; end?: number; prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string } } | null>(null);

    const [focusDetailSessionId, setFocusDetailSessionId] = useState<string | null>(null);
    const [isShareViewOpen, setIsShareViewOpen] = useState(false);
    const [sharingLog, setSharingLog] = useState<Log | null>(null);
    const [isGalleryViewOpen, setIsGalleryViewOpen] = useState(false);
    const [isExportViewOpen, setIsExportViewOpen] = useState(false);
    const [currentDate, setCurrentDate] = useState<Date>(new Date());
    const [dailyCheckDetailId, setDailyCheckDetailId] = useState<string | null>(null);
    const [dailyChecksReturnTarget, setDailyChecksReturnTarget] = useState<DailyChecksReturnTarget>('timeline');
    const [previousView, setPreviousView] = useState<AppView | null>(null);

    useEffect(() => {
        if (!isTodoModalOpen && !editingTodo && !newTodoDraft && todoDetailHistory.length > 0) {
            setTodoDetailHistory([]);
        }
    }, [editingTodo, isTodoModalOpen, newTodoDraft, todoDetailHistory.length]);

    const closeTodoDetail = () => {
        const { previousTodo, nextHistory } = popTodoDetailHistory(todoDetailHistory);

        if (previousTodo) {
            setTodoDetailHistory(nextHistory);
            setEditingTodo(previousTodo);
            setNewTodoDraft(null);
            setTodoCategoryToAdd(previousTodo.categoryId);
            setIsTodoModalOpen(true);
            return;
        }

        setTodoDetailHistory([]);
        setIsTodoModalOpen(false);
        setEditingTodo(null);
        setNewTodoDraft(null);
    };

    const handleSetIsSettingsOpen = (open: boolean) => {
        if (open) {
            setSettingsSubmenu('main');
            setSettingsSubmenuBackCloses(false);
        } else {
            setSettingsSubmenuBackCloses(false);
        }
        setIsSettingsOpen(open);
    };

    return (
        <NavigationContext.Provider value={{
            currentView,
            setCurrentView: handleSetCurrentView,
            isSettingsOpen,
            setIsSettingsOpen: handleSetIsSettingsOpen,
            settingsSubmenu,
            setSettingsSubmenu,
            settingsSubmenuBackCloses,
            setSettingsSubmenuBackCloses,
            isAutoLinkOpen,
            setIsAutoLinkOpen,
            isSearchOpen,
            setIsSearchOpen,
            isFiltersOpen,
            setIsFiltersOpen,
            activeFilterId,
            setActiveFilterId,
            searchQuery,
            setSearchQuery,
            searchMode,
            setSearchMode,
            selectedSearchTypes,
            setSelectedSearchTypes,
            isStatsFullScreen,
            setIsStatsFullScreen,
            isAddModalOpen,
            setIsAddModalOpen,
            isTodoModalOpen,
            setIsTodoModalOpen,
            todoDetailHistory,
            setTodoDetailHistory,
            closeTodoDetail,
            isTodoManaging,
            setIsTodoManaging,
            isGoalBatchManaging,
            setIsGoalBatchManaging,
            isGoalEditorOpen,
            setIsGoalEditorOpen,
            isTagsManaging,
            setIsTagsManaging,
            isScopeManaging,
            setIsScopeManaging,
            isDailyReviewOpen,
            setIsDailyReviewOpen,
            isDailyNewspaperOpen,
            setIsDailyNewspaperOpen,
            isWeeklyNewspaperOpen,
            setIsWeeklyNewspaperOpen,
            isMonthlyNewspaperOpen,
            setIsMonthlyNewspaperOpen,
            isOnThisDayOpen,
            setIsOnThisDayOpen,
            isWeeklyReviewOpen,
            setIsWeeklyReviewOpen,
            isMonthlyReviewOpen,
            setIsMonthlyReviewOpen,
            isAchievementOpen,
            setIsAchievementOpen,
            isJournalMode,
            setIsJournalMode,
            selectedTagId,
            setSelectedTagId,
            selectedCategoryId,
            setSelectedCategoryId,
            selectedScopeId,
            setSelectedScopeId,
            goalV2DetailId,
            setGoalV2DetailId,
            editingLog,
            setEditingLog,
            editingTodo,
            setEditingTodo,
            editingGoal,
            setEditingGoal,
            currentReviewDate,
            setCurrentReviewDate,
            currentDailyNewspaperDate,
            setCurrentDailyNewspaperDate,
            currentWeeklyNewspaperStart,
            setCurrentWeeklyNewspaperStart,
            currentWeeklyNewspaperEnd,
            setCurrentWeeklyNewspaperEnd,
            currentMonthlyNewspaperStart,
            setCurrentMonthlyNewspaperStart,
            currentMonthlyNewspaperEnd,
            setCurrentMonthlyNewspaperEnd,
            currentDailyReviewInitialTab,
            setCurrentDailyReviewInitialTab,
            currentOnThisDayDate,
            setCurrentOnThisDayDate,
            currentWeeklyReviewStart,
            setCurrentWeeklyReviewStart,
            currentWeeklyReviewEnd,
            setCurrentWeeklyReviewEnd,
            currentWeeklyReviewInitialTab,
            setCurrentWeeklyReviewInitialTab,
            currentMonthlyReviewStart,
            setCurrentMonthlyReviewStart,
            currentMonthlyReviewEnd,
            setCurrentMonthlyReviewEnd,
            currentMonthlyReviewInitialTab,
            setCurrentMonthlyReviewInitialTab,
            returnToSearch,
            setReturnToSearch,
            isOpenedFromSearch,
            setIsOpenedFromSearch,
            isSearchOpenedFromSettings,
            setIsSearchOpenedFromSettings,
            statsTitle,
            setStatsTitle,
            statsRange,
            setStatsRange,
            todoCategoryToAdd,
            setTodoCategoryToAdd,
            newTodoDraft,
            setNewTodoDraft,
            goalScopeId,
            setGoalScopeId,
            initialLogTimes,
            setInitialLogTimes,
            focusDetailSessionId,
            setFocusDetailSessionId,
            isShareViewOpen,
            setIsShareViewOpen,
            sharingLog,
            setSharingLog,
            isGalleryViewOpen,
            setIsGalleryViewOpen,
            isExportViewOpen,
            setIsExportViewOpen,
            currentDate,
            setCurrentDate,
            dailyCheckDetailId,
            setDailyCheckDetailId,
            dailyChecksReturnTarget,
            setDailyChecksReturnTarget,
            previousView,
            setPreviousView
        }}>
            {children}
        </NavigationContext.Provider>
    );
};

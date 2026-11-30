/**
 * @file MainLayout.tsx
 * @updated 2026-11-30: Uses the standard title bar background on goal details.
 * @updated 2026-11-24: Keeps goals in the original scope slot and management inside each tag-index group.
 * @updated 2026-11-12: Isolates review subpage headers from primary-page transparency and planner header visibility.
 * @updated 2026-11-12: Hides the shared quick-sync button while the achievement bottle is open.
 * @updated 2026-11-09: Hides desktop root headers and moves index management into the rail menu.
 * @updated 2026-11-10: Marks achievement pages so wide-screen title bars stay on the neutral workspace surface.
 * @updated 2026-11-09: Persists compact desktop navigation and places index/archive switches in its menu.
 * @updated 2026-11-08: Adds the responsive desktop rail and workspace stage while preserving mobile layout.
 * @input children, navigation state, handlers
 * @output Main Application Layout
 * @updated 2026-06-07: Added weekly/monthly newspaper overlays to the shared header title and back-navigation handling alongside the existing daily newspaper path.
 * @updated 2026-08-09: Let the daily-check overview and detail views own their compact headers.
 * @updated 2026-04-25: Let floating switch-button fallback icons inherit the button theme color so default UI icons stay visible on accent-theme white buttons.
 * @updated 2026-04-25: Added a `min-h-0` guard on the main content shell so nested scene lists can keep scrolling on mobile WebViews.
 * @updated 2026-09-25: Applies the persisted transparent-navigation setting to supported top title bars while excluding Todo schedule mode.
 * @updated 2026-09-25: Marks transparent-title-bar layouts so page background masks can cover the full viewport without changing normal layout flow.
 * @updated 2026-09-25: Limits transparent title bars to Tags/Scopes index pages and restores the opaque detail-page header.
 * @updated 2026-09-28: Removes the extra index reading overlay so index and archive pages expose themed backgrounds consistently.
 * @updated 2026-09-29: Disables transparent title bars while effective dark mode is active.
 * @updated 2026-09-30: Extends the shared transparent title background to Scene so its title and content use one continuous image.
 * @pos Component (Layout)
 * @description 主应用布局组件 - 包含顶部导航栏、主内容区域和浮动按钮
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useState, useEffect } from 'react';
import { RefreshCw, ChevronLeft, Settings as SettingsIcon, Settings2, Maximize2, Target, Tag, AudioWaveform, BookHeart } from 'lucide-react';
import { AppView } from '../types';
import { VIEW_TITLES, INITIAL_LOGS, INITIAL_TODOS, CATEGORIES, SCOPES, MOCK_TODO_CATEGORIES, DEFAULT_REVIEW_TEMPLATES, DEFAULT_CHECK_TEMPLATES } from '../constants';
import { useNavigation } from '../contexts/NavigationContext';
import { useData } from '../contexts/DataContext';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useReview } from '../contexts/ReviewContext';
import { useSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import { UIIcon } from './UIIcon';
import { FloatingButton } from './FloatingButton';
import { navigationBackgroundService, NAVIGATION_TRANSPARENCY_CHANGE_EVENT } from '../services/navigationBackgroundService';
import { useBackgroundDisplay } from '../hooks/useBackgroundDisplay';
import { useCustomAppearanceEnabled } from '../hooks/useCustomAppearanceEnabled';
import { DesktopNavigation } from './DesktopNavigation';
import { DesktopViewMenu } from './DesktopViewMenu';
import '../styles/desktop.css';

interface MainLayoutProps {
    onPrimaryViewChange: (view: AppView) => void;
    children: React.ReactNode;
    isHeaderScrolled: boolean;
    isSyncing: boolean;
    onQuickSync: (e: React.MouseEvent) => void;

    // Handlers for "Back" button custom logic
    handleBackFromTag: () => void;
    handleBackFromScope: () => void;
    // Review logic
    handleCloseDailyNewspaper: () => void;
    handleCloseWeeklyNewspaper: () => void;
    handleCloseMonthlyNewspaper: () => void;
    handleCloseDailyReview: () => void;
    handleCloseOnThisDay: () => void;
    handleCloseWeeklyReview: () => void;
    handleCloseMonthlyReview: () => void;

    // Stats Title
    statsTitle: string;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
    onPrimaryViewChange,
    children,
    isHeaderScrolled,
    isSyncing,
    onQuickSync,
    handleBackFromTag,
    handleBackFromScope,
    handleCloseDailyNewspaper,
    handleCloseWeeklyNewspaper,
    handleCloseMonthlyNewspaper,
    handleCloseDailyReview,
    handleCloseOnThisDay,
    handleCloseWeeklyReview,
    handleCloseMonthlyReview,
    statsTitle
}) => {
    const customAppearanceEnabled = useCustomAppearanceEnabled();
    const [isDesktopNavCollapsed, setIsDesktopNavCollapsed] = useState(() => {
        try { return localStorage.getItem('lumostime_desktop_nav_collapsed') === 'true'; }
        catch { return false; }
    });
    const toggleDesktopNavigation = () => {
        const next = !isDesktopNavCollapsed;
        setIsDesktopNavCollapsed(next);
        try { localStorage.setItem('lumostime_desktop_nav_collapsed', String(next)); }
        catch { /* Keep the current-window preference when storage is unavailable. */ }
    };
    const [isTodoScheduleMode, setIsTodoScheduleMode] = useState<boolean>(() => localStorage.getItem('todoScreenMode') === 'week');
    const [isTransparentNavigation, setIsTransparentNavigation] = useState(() => navigationBackgroundService.isTransparentNavigationEnabled());
    const { backgroundUrl, backgroundOpacity, hasBackground } = useBackgroundDisplay();
    const {
        currentView, setCurrentView,
        isSettingsOpen, setIsSettingsOpen,
        isDailyReviewOpen, isDailyNewspaperOpen, isWeeklyNewspaperOpen, isMonthlyNewspaperOpen, setIsDailyReviewOpen, setCurrentReviewDate, setCurrentDailyNewspaperDate, setIsDailyNewspaperOpen, isOpenedFromSearch, setIsSearchOpen, setIsOpenedFromSearch,
        isOnThisDayOpen,
        isWeeklyReviewOpen,
        isMonthlyReviewOpen,
        isAchievementOpen, setIsAchievementOpen,
        isStatsFullScreen, setIsStatsFullScreen,
        isTodoModalOpen,
        isTodoManaging, setIsTodoManaging,
        isGoalBatchManaging,
        isTagsManaging, setIsTagsManaging,
        isScopeManaging, setIsScopeManaging,
        selectedTagId, selectedCategoryId, selectedScopeId, goalV2DetailId, setGoalV2DetailId,
        isJournalMode, setIsJournalMode,
        returnToSearch, setReturnToSearch,
        previousView, setPreviousView,
        setStatsRange
    } = useNavigation();

    const {
        setLogs, setTodos, setTodoCategories
    } = useData();
    const {
        setScopes, setGoals, setCategories
    } = useCategoryScope();

    const handleBackFromGoal = () => {
        setGoalV2DetailId(null);
        if (selectedScopeId) {
            setCurrentView(AppView.TAGS);
            return;
        }
        if (returnToSearch) {
            setIsSearchOpen(true);
            setReturnToSearch(false);
        }
    };
    const {
        setReviewTemplates, setCheckTemplates,
        setDailyReviews, setWeeklyReviews, setMonthlyReviews
    } = useReview();
    const {
        setAutoLinkRules, setCustomNarrativeTemplates, setUserPersonalInfo, setFilters
    } = useSettings();
    const { addToast } = useToast();

    useEffect(() => {
        const handleTodoScheduleModeChange = (event: Event) => {
            const customEvent = event as CustomEvent<{ isWeekMode?: boolean }>;
            setIsTodoScheduleMode(Boolean(customEvent.detail?.isWeekMode));
        };

        window.addEventListener('todo-schedule-mode-changed', handleTodoScheduleModeChange as EventListener);
        return () => {
            window.removeEventListener('todo-schedule-mode-changed', handleTodoScheduleModeChange as EventListener);
        };
    }, []);

    useEffect(() => {
        const handleTransparencyChange = (event: Event) => {
            setIsTransparentNavigation((event as CustomEvent<{ enabled: boolean }>).detail.enabled);
        };

        window.addEventListener(NAVIGATION_TRANSPARENCY_CHANGE_EVENT, handleTransparencyChange);
        return () => window.removeEventListener(NAVIGATION_TRANSPARENCY_CHANGE_EVENT, handleTransparencyChange);
    }, []);

    const getHeaderTitle = () => {
        if (isDailyNewspaperOpen) return 'Daily Newspaper';
        if (isWeeklyNewspaperOpen) return 'Weekly Newspaper';
        if (isMonthlyNewspaperOpen) return 'Monthly Newspaper';
        if (isDailyReviewOpen) return 'Daily Review';
        if (isOnThisDayOpen) return 'On This Day';
        if (isWeeklyReviewOpen) return 'Weekly Review';
        if (isMonthlyReviewOpen) return 'Monthly Review';
        if (isAchievementOpen) return '成就瓶';
        if (currentView === AppView.TAGS) {
            if (selectedScopeId) return '领域详情';
            if (selectedTagId) return '标签详情';
            if (selectedCategoryId) return '分类详情';
            return 'Index';
        }
        if (currentView === AppView.REVIEW) {
            return isJournalMode ? 'Memoir' : 'Chronicle';
        }
        if (currentView === AppView.SCOPE) return goalV2DetailId ? '目标详情' : '目标';
        if (currentView === AppView.STATS) {
            return statsTitle;
        }
        return VIEW_TITLES[currentView];
    };

    const hasReviewSubpage = isDailyReviewOpen || isDailyNewspaperOpen || isWeeklyNewspaperOpen
        || isMonthlyNewspaperOpen || isOnThisDayOpen || isWeeklyReviewOpen || isMonthlyReviewOpen || isAchievementOpen;
    const supportsTransparentTitleBar = !hasReviewSubpage && (currentView === AppView.RECORD
        || currentView === AppView.SCENE
        || (currentView === AppView.TODO && !isTodoScheduleMode)
        || currentView === AppView.REVIEW
        || (currentView === AppView.TAGS && !selectedTagId && !selectedCategoryId && !selectedScopeId)
        || (currentView === AppView.SCOPE && !selectedScopeId && !goalV2DetailId));
    const shouldUseTransparentTitleBar = customAppearanceEnabled && isTransparentNavigation && supportsTransparentTitleBar;
    const shouldUseTransparentIndexSurface = shouldUseTransparentTitleBar
        && hasBackground
        && (currentView === AppView.TAGS || currentView === AppView.SCOPE);
    const hideDesktopHeader = !hasReviewSubpage && (
        currentView === AppView.RECORD || currentView === AppView.SCENE || currentView === AppView.TODO
        || (currentView === AppView.TAGS && !selectedTagId && !selectedCategoryId && !selectedScopeId)
    );

    return (
        <div data-view={currentView} data-nav-collapsed={isDesktopNavCollapsed} className={`app-workspace h-screen w-screen flex flex-col text-stone-800 overflow-hidden select-none font-serif relative pb-[env(safe-area-inset-bottom)] ${isAchievementOpen ? 'achievement-page-active' : ''} ${shouldUseTransparentTitleBar ? 'transparent-title-bar-active' : ''} ${shouldUseTransparentIndexSurface ? 'transparent-index-surface' : ''}`}>

            <DesktopNavigation collapsed={isDesktopNavCollapsed} onToggleCollapsed={toggleDesktopNavigation} onViewChange={onPrimaryViewChange} isSyncing={isSyncing} onQuickSync={onQuickSync} />
            <div className="app-workspace-stage flex min-h-0 flex-1 flex-col">

            {shouldUseTransparentTitleBar && hasBackground && (
                <div
                    className="pointer-events-none absolute inset-0 z-0"
                    style={{
                        backgroundImage: `url(${backgroundUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat',
                        opacity: backgroundOpacity
                    }}
                />
            )}

            {/* Top Header Bar */}
            {!isSettingsOpen && currentView !== AppView.DAILY_CHECKS && currentView !== AppView.DAILY_CHECK_DETAIL && (currentView !== AppView.TIMELINE || isDailyReviewOpen || isDailyNewspaperOpen || isWeeklyNewspaperOpen || isMonthlyNewspaperOpen || isOnThisDayOpen || isWeeklyReviewOpen || isMonthlyReviewOpen || isAchievementOpen) && !isStatsFullScreen &&
                !isTodoModalOpen &&
                !(currentView === AppView.TODO && isTodoManaging) &&
                !(currentView === AppView.TODO && isTodoScheduleMode && !hasReviewSubpage) &&
                !(currentView === AppView.TAGS && isTagsManaging) &&
                !(currentView === AppView.TAGS && isScopeManaging) &&
                !(currentView === AppView.SCOPE && isGoalBatchManaging) &&
                // Hide header for REVIEW view (Memoir/Chronicle use their own headers) UNLESS a modal review is open
                (currentView !== AppView.REVIEW || hasReviewSubpage) && (
                    <header
                        className={`${hideDesktopHeader ? 'desktop-root-header' : ''} relative flex items-center justify-between px-5 shrink-0 z-30 transition-all duration-300 pt-[var(--app-safe-area-top)] ${shouldUseTransparentTitleBar ? 'border-transparent bg-transparent' : 'border-b border-stone-100'} ${shouldUseTransparentTitleBar
                            ? isHeaderScrolled
                                ? 'h-[calc(3rem+var(--app-safe-area-top))]'
                                : 'h-[calc(3.5rem+var(--app-safe-area-top))]'
                            : isHeaderScrolled
                                ? 'h-[calc(3rem+var(--app-safe-area-top))] bg-[#faf9f6]/90 backdrop-blur-md shadow-sm'
                                : 'h-[calc(3.5rem+var(--app-safe-area-top))] bg-[#faf9f6]/80 backdrop-blur-sm'
                            }`}
                    >
                        <div className="w-8 flex items-center">
                            {(currentView === AppView.TODO || currentView === AppView.RECORD) && !isDailyReviewOpen && !isDailyNewspaperOpen && !isWeeklyNewspaperOpen && !isMonthlyNewspaperOpen && !isOnThisDayOpen && !isMonthlyReviewOpen && !isWeeklyReviewOpen && !isAchievementOpen && (
                                <button
                                    onClick={onQuickSync}
                                    disabled={isSyncing}
                                    className={`p-2 text-stone-400 hover:text-stone-600 rounded-full transition-all active:scale-95 -ml-2 ${isSyncing ? 'animate-spin text-purple-500' : ''}`}
                                    title="Sync from Cloud"
                                >
                                    <RefreshCw size={18} />
                                </button>
                            )}
                            {/* Show Back button if in Tag Detail, Category Detail, Scope Detail, Stats, or Daily/Weekly/Monthly Review */}
                            {((currentView === AppView.TAGS && (selectedTagId || selectedCategoryId || selectedScopeId)) ||
                                (currentView === AppView.SCOPE && goalV2DetailId) ||
                                currentView === AppView.STATS ||
                                isDailyNewspaperOpen ||
                                isWeeklyNewspaperOpen ||
                                isMonthlyNewspaperOpen ||
                                isDailyReviewOpen ||
                                isOnThisDayOpen ||
                                isWeeklyReviewOpen ||
                                isMonthlyReviewOpen ||
                                isAchievementOpen) && (
                                    <button
                                        onClick={() => {
                                            if (currentView === AppView.SCOPE && goalV2DetailId) {
                                                handleBackFromGoal();
                                                return;
                                            }

                                            if (returnToSearch) {
                                                // Re-open Search
                                                setIsSearchOpen(true);
                                                setReturnToSearch(false);

                                                // Also close the specific view to be clean (optional, but good for state)
                                                if (isDailyNewspaperOpen) handleCloseDailyNewspaper();
                                                else if (isWeeklyNewspaperOpen) handleCloseWeeklyNewspaper();
                                                else if (isMonthlyNewspaperOpen) handleCloseMonthlyNewspaper();
                                                else if (isDailyReviewOpen) handleCloseDailyReview();
                                                else if (isOnThisDayOpen) handleCloseOnThisDay();
                                                else if (isWeeklyReviewOpen) handleCloseWeeklyReview();
                                                else if (isMonthlyReviewOpen) handleCloseMonthlyReview();
                                                else if (isAchievementOpen) setIsAchievementOpen(false);
                                                else if (currentView === AppView.STATS) setCurrentView(AppView.TIMELINE);
                                                else if (currentView === AppView.SCOPE && goalV2DetailId) handleBackFromGoal();
                                                else if (selectedScopeId) handleBackFromScope();
                                                else handleBackFromTag();
                                                return;
                                            }

                                            if (isDailyNewspaperOpen) {
                                                handleCloseDailyNewspaper();
                                            } else if (isWeeklyNewspaperOpen) {
                                                handleCloseWeeklyNewspaper();
                                            } else if (isMonthlyNewspaperOpen) {
                                                handleCloseMonthlyNewspaper();
                                            } else if (isDailyReviewOpen) {
                                                handleCloseDailyReview();
                                                // If navigated from Scene page, return to Record view in scenes mode
                                                if (previousView === AppView.SCENE) {
                                                    localStorage.setItem('lumostime_recordViewMode', 'scenes');
                                                    setCurrentView(AppView.RECORD);
                                                    setPreviousView(null);
                                                }
                                            } else if (isOnThisDayOpen) {
                                                handleCloseOnThisDay();
                                                if (previousView === AppView.SCENE) {
                                                    localStorage.setItem('lumostime_recordViewMode', 'scenes');
                                                    setCurrentView(AppView.RECORD);
                                                    setPreviousView(null);
                                                }
                                            } else if (isWeeklyReviewOpen) {
                                                handleCloseWeeklyReview();
                                                // If navigated from Scene page, return to Record view in scenes mode
                                                if (previousView === AppView.SCENE) {
                                                    localStorage.setItem('lumostime_recordViewMode', 'scenes');
                                                    setCurrentView(AppView.RECORD);
                                                    setPreviousView(null);
                                                }
                                            } else if (isMonthlyReviewOpen) {
                                                handleCloseMonthlyReview();
                                                // If navigated from Scene page, return to Record view in scenes mode
                                                if (previousView === AppView.SCENE) {
                                                    localStorage.setItem('lumostime_recordViewMode', 'scenes');
                                                    setCurrentView(AppView.RECORD);
                                                    setPreviousView(null);
                                                }
                                            } else if (isAchievementOpen) {
                                                setIsAchievementOpen(false);
                                            } else if (currentView === AppView.STATS) {
                                                // Clear stats range when going back
                                                setStatsRange(null);
                                                // If navigated from Scene page, return to Record view in scenes mode
                                                if (previousView === AppView.SCENE) {
                                                    localStorage.setItem('lumostime_recordViewMode', 'scenes');
                                                    setCurrentView(AppView.RECORD);
                                                    setPreviousView(null);
                                                } else {
                                                    setCurrentView(AppView.TIMELINE);
                                                }
                                            } else if (currentView === AppView.SCOPE && goalV2DetailId) {
                                                handleBackFromGoal();
                                            } else if (selectedScopeId) {
                                                handleBackFromScope();
                                            } else {
                                                handleBackFromTag();
                                            }
                                        }}
                                        className="text-stone-400 hover:text-stone-600"
                                        aria-label="返回"
                                    >
                                        <ChevronLeft size={24} />
                                    </button>
                                )}
                        </div>
                        <h1 className="text-lg font-bold text-stone-700 tracking-wide">
                            {getHeaderTitle()}
                        </h1>
                        {(isDailyNewspaperOpen || isWeeklyNewspaperOpen || isMonthlyNewspaperOpen || isDailyReviewOpen || isOnThisDayOpen || isWeeklyReviewOpen || isMonthlyReviewOpen || isAchievementOpen) ? (
                            <div className="w-8" />
                        ) : currentView === AppView.RECORD ? (
                            <button
                                onClick={() => setIsSettingsOpen(true)}
                                className="w-8 flex justify-end text-stone-400 hover:text-stone-600 transition-colors"
                            >
                                <SettingsIcon size={20} />
                            </button>
                        ) : currentView === AppView.TODO && !isTodoManaging ? (
                            <button
                                onClick={() => setIsTodoManaging(true)}
                                className="w-8 flex justify-end text-stone-400 hover:text-stone-600 transition-colors"
                            >
                                <Settings2 size={20} />
                            </button>
                        ) : currentView === AppView.STATS ? (
                            <button
                                onClick={() => setIsStatsFullScreen(true)}
                                className="w-8 flex justify-end text-stone-400 hover:text-stone-600 transition-colors"
                            >
                                <Maximize2 size={20} />
                            </button>
                        ) : (
                            <div className="w-8" />
                        )}
                    </header>
                )}

            {/* Main Content Area */}
            <main className="app-workspace-main flex-1 min-h-0 overflow-hidden relative">
                {children}

                {/* Global Floating Action Button for Tags/Scope Toggle */}
                {(currentView === AppView.TAGS || currentView === AppView.SCOPE) &&
                    !selectedTagId && !selectedCategoryId && !selectedScopeId && !goalV2DetailId && !isTagsManaging && !isScopeManaging && !isTodoModalOpen && (
                        <FloatingButton
                            className="mobile-only-control"
                            onClick={() => setCurrentView(currentView === AppView.TAGS ? AppView.SCOPE : AppView.TAGS)}
                            ariaLabel={currentView === AppView.TAGS ? '切换到目标' : '切换到标签'}
                        >
                            <UIIcon 
                                type={currentView === AppView.TAGS ? "scope" : "tags"}
                                fallbackIcon={currentView === AppView.TAGS ? Target : Tag}
                                size={24}
                            />
                        </FloatingButton>
                    )}

                {/* Global Floating Action Button for Review/Journal Toggle */}
                {currentView === AppView.REVIEW && !isDailyReviewOpen && !isDailyNewspaperOpen && !isWeeklyNewspaperOpen && !isMonthlyNewspaperOpen && !isOnThisDayOpen && !isWeeklyReviewOpen && !isMonthlyReviewOpen && !isTodoModalOpen && (
                    <FloatingButton
                        className="mobile-only-control"
                        onClick={() => setIsJournalMode(!isJournalMode)}
                        ariaLabel={isJournalMode ? "Switch to Chronicle" : "Switch to Memoir"}
                    >
                        {isJournalMode ? (
                            <UIIcon type="chronicle" fallbackIcon={BookHeart} size={24} />
                        ) : (
                            <UIIcon type="memoir" fallbackIcon={AudioWaveform} size={24} />
                        )}
                    </FloatingButton>
                )}

                {/* Full Screen Settings Overlay - Moved to App.tsx */}
            </main>
            {(currentView === AppView.TAGS || currentView === AppView.SCOPE) && !selectedTagId && !selectedCategoryId && !selectedScopeId && !goalV2DetailId && (
                <DesktopViewMenu label="索引视图" items={[
                    { id: 'tags', visibilityKey: 'index:tags', label: 'Index', icon: Tag, active: currentView === AppView.TAGS, onClick: () => setCurrentView(AppView.TAGS) },
                    { id: 'scopes', visibilityKey: 'index:scopes', label: 'Goals', icon: Target, active: currentView === AppView.SCOPE, onClick: () => setCurrentView(AppView.SCOPE) }
                ]} />
            )}
            {currentView === AppView.REVIEW && !hasReviewSubpage && (
                <DesktopViewMenu label="档案视图" items={[
                    { id: 'chronicle', visibilityKey: 'review:chronicle', label: 'chronicle', icon: BookHeart, active: !isJournalMode, onClick: () => setIsJournalMode(false) },
                    { id: 'memoir', visibilityKey: 'review:memoir', label: 'memoir', icon: AudioWaveform, active: isJournalMode, onClick: () => setIsJournalMode(true) }
                ]} />
            )}
            </div>
        </div>
    );
};

/**
 * @file DesktopNavigation.tsx
 * @updated 2026-11-09: Provides global desktop tool shortcuts without the redundant scope shortcut.
 * @updated 2026-11-09: Applies independent desktop primary and shortcut visibility preferences.
 * @updated 2026-11-09: Uses the selected application icon for workspace branding.
 * @updated 2026-11-09: Adds icon-only collapse controls, accessible labels and an active-page menu host.
 * @input Primary navigation callback, navigation/settings contexts, cloud sync state
 * @output Persistent desktop navigation with safe detail exits and module visibility
 * @pos Component (Navigation)
 * @updated 2026-11-08: Adds the paper-inspired desktop workspace rail.
 */
import React from 'react';
import { BookOpen, ChartNoAxesCombined, Clock3, Filter, Image, ListTodo, Network, PanelLeftClose, PanelLeftOpen, RefreshCw, Scale, Search, Settings, Sparkles, Tags, Waypoints } from 'lucide-react';
import { AppView } from '../types';
import { useNavigation } from '../contexts/NavigationContext';
import { useSettings } from '../contexts/SettingsContext';
import { AppIcon } from './AppIcon';
import { useAIChatWindow } from '../contexts/AIChatWindowContext';
import type { SettingsSubmenu } from '../contexts/NavigationContext';

interface DesktopNavigationProps {
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onViewChange: (view: AppView) => void;
  isSyncing: boolean;
  onQuickSync: (event: React.MouseEvent) => void;
}

export const DesktopNavigation: React.FC<DesktopNavigationProps> = ({ collapsed = false, onToggleCollapsed, onViewChange, isSyncing, onQuickSync }) => {
  const navigation = useNavigation();
  const { openAIChat } = useAIChatWindow();
  const { desktopNavigationVisibility, defaultIndexView } = useSettings();
  const { currentView, isSettingsOpen, settingsSubmenu } = navigation;
  // Editors keep their own save/back flow. The rail remains visible for orientation.
  const isEditing = navigation.isTodoModalOpen || navigation.isTodoManaging
    || navigation.isTagsManaging || navigation.isScopeManaging || navigation.isGoalBatchManaging
    || navigation.isDailyReviewOpen || navigation.isWeeklyReviewOpen || navigation.isMonthlyReviewOpen
    || (isSettingsOpen && settingsSubmenu !== 'main');

  const items = [
    { key: 'record' as const, view: AppView.RECORD, label: '记录', english: 'Record', icon: Clock3 },
    { key: 'todo' as const, view: AppView.TODO, label: '待办', english: 'Todos', icon: ListTodo },
    { key: 'timeline' as const, view: AppView.TIMELINE, label: '脉络', english: 'Timeline', icon: Waypoints },
    { key: 'review' as const, view: AppView.REVIEW, label: '档案', english: 'Archive', icon: BookOpen },
    { key: 'index' as const, view: defaultIndexView === 'SCOPE' ? AppView.SCOPE : AppView.TAGS, label: '索引', english: 'Index', icon: Tags }
  ].filter(item => desktopNavigationVisibility.primary[item.key]);

  const openView = (view: AppView) => {
    navigation.setIsSearchOpen(false);
    navigation.setIsGalleryViewOpen(false);
    navigation.setIsFiltersOpen(false);
    navigation.setIsSettingsOpen(false);
    navigation.setSelectedTagId(null);
    navigation.setSelectedCategoryId(null);
    navigation.setSelectedScopeId(null);
    navigation.setIsDailyNewspaperOpen(false);
    navigation.setIsWeeklyNewspaperOpen(false);
    navigation.setIsMonthlyNewspaperOpen(false);
    navigation.setIsOnThisDayOpen(false);
    navigation.setIsAchievementOpen(false);
    navigation.setReturnToSearch(false);
    navigation.setIsOpenedFromSearch(false);
    navigation.setPreviousView(null);
    navigation.setStatsRange(null);
    onViewChange(view);
  };

  const isActive = (view: AppView) => !isSettingsOpen && !navigation.isSearchOpen && (
    view === AppView.TAGS || view === AppView.SCOPE
      ? currentView === AppView.TAGS || currentView === AppView.SCOPE
      : view === AppView.RECORD ? currentView === AppView.RECORD || currentView === AppView.SCENE
      : currentView === view
  );

  const openSettingsPage = (submenu: SettingsSubmenu) => {
    navigation.setIsSearchOpen(false);
    navigation.setSettingsSubmenu(submenu);
    navigation.setSettingsSubmenuBackCloses(true);
    navigation.setIsSettingsOpen(true);
  };
  const shortcuts = [
    { key: 'stats' as const, label: '统计', icon: ChartNoAxesCombined, active: isActive(AppView.STATS), onClick: () => openView(AppView.STATS) },
    { key: 'search' as const, label: '搜索', icon: Search, active: navigation.isSearchOpen, onClick: () => { navigation.setIsSearchOpenedFromSettings(false); navigation.setIsSearchOpen(true); } },
    { key: 'filters' as const, label: '筛选器', icon: Filter, active: navigation.isFiltersOpen, onClick: () => { navigation.setActiveFilterId(null); navigation.setIsFiltersOpen(true); } },
    { key: 'gallery' as const, label: '画廊', icon: Image, active: navigation.isGalleryViewOpen, onClick: () => { openView(AppView.TIMELINE); navigation.setIsGalleryViewOpen(true); } },
    { key: 'review_overview' as const, label: '回顾总览', icon: BookOpen, active: isSettingsOpen && settingsSubmenu === 'review_overview', onClick: () => openSettingsPage('review_overview') },
    { key: 'principle' as const, label: '原则库', icon: Scale, active: isSettingsOpen && settingsSubmenu === 'principle', onClick: () => openSettingsPage('principle') },
    { key: 'nodes' as const, label: '节点', icon: Network, active: isSettingsOpen && settingsSubmenu === 'nodes', onClick: () => openSettingsPage('nodes') },
    { key: 'ai' as const, label: 'AI助手', icon: Sparkles, onClick: () => openAIChat({ targetDate: navigation.currentDate }) }
  ].filter(item => desktopNavigationVisibility.shortcuts[item.key] !== false);

  return (
    <aside className="desktop-navigation" aria-label="桌面工作区">
      <button type="button" className="desktop-nav-toggle" onClick={onToggleCollapsed}
        title={collapsed ? '展开导航栏' : '收窄导航栏'} aria-label={collapsed ? '展开导航栏' : '收窄导航栏'}
        aria-expanded={!collapsed} aria-controls="desktop-primary-navigation">
        {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
      </button>
      <div className="desktop-brand">
        <AppIcon className="desktop-brand-mark" />
        <span className="desktop-brand-name">LumosTime</span>
      </div>
      <div className="desktop-nav-caption" aria-hidden="true">WORKSPACE</div>
      <nav id="desktop-primary-navigation" className="desktop-nav-items" aria-label="主导航">
        {items.map(({ view, label, english, icon: Icon }) => (
          <button key={view} type="button" className="desktop-nav-item" title={label} aria-label={label} aria-current={isActive(view) ? 'page' : undefined}
            disabled={Boolean(isEditing)} onClick={() => openView(view)}>
            <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>{label}</span><span className="desktop-nav-english" aria-hidden="true">{english}</span>
          </button>
        ))}
      </nav>
      <div id="desktop-view-menu" hidden={Boolean(isEditing || isSettingsOpen || navigation.isSearchOpen)} />
      <div className="desktop-nav-tools">
        {shortcuts.map(({ key, label, icon: Icon, active, onClick }) => (
          <button key={key} type="button" className="desktop-nav-tool" title={label} aria-label={label} disabled={Boolean(isEditing)} aria-current={active ? 'page' : undefined} onClick={onClick}>
            <Icon size={17} strokeWidth={1.5} /><span>{label}</span>
          </button>
        ))}
      </div>
      <div className="desktop-nav-footer">
        <button type="button" className="desktop-nav-tool" title="设置" aria-label="设置" disabled={Boolean(isEditing)} aria-current={isSettingsOpen && !navigation.isSearchOpen ? 'page' : undefined}
          onClick={() => { navigation.setIsSearchOpen(false); navigation.setSettingsSubmenu('main'); navigation.setIsSettingsOpen(true); }}>
          <Settings size={17} strokeWidth={1.5} /><span>设置</span>
        </button>
        <button type="button" className="desktop-nav-tool" title={isSyncing ? '同步中' : '云端同步'} aria-label={isSyncing ? '同步中' : '云端同步'} disabled={isSyncing || Boolean(isEditing)} onClick={onQuickSync}>
          <RefreshCw size={16} strokeWidth={1.5} className={isSyncing ? 'animate-spin' : ''} /><span>{isSyncing ? '同步中' : '云端同步'}</span>
        </button>
        <span className="desktop-colophon" aria-hidden="true">A little time, a little light.</span>
      </div>
    </aside>
  );
};

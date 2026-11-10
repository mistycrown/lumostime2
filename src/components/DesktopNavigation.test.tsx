/**
 * @file DesktopNavigation.test.tsx
 * @updated 2026-11-09: Covers all global tools and removal of the redundant scope shortcut.
 * @updated 2026-11-09: Covers independent desktop primary and shortcut visibility preferences.
 * @updated 2026-11-10: Covers direct favorite, achievement and daily-check shortcuts plus active navigation during subpages.
 * @input Navigation state and user module visibility/default index preferences
 * @output Desktop navigation selection, visibility and editing-guard regressions
 * @pos Test (Navigation)
 * @updated 2026-11-08: Covers wide-screen navigation compatibility with saved preferences.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppView } from '../types';
import { DesktopNavigation } from './DesktopNavigation';

const state = vi.hoisted(() => ({
  navigation: {} as Record<string, unknown>,
  settings: {
    defaultIndexView: 'TAGS',
    desktopNavigationVisibility: {
      primary: { record: true, todo: true, timeline: true, review: true, index: true },
      secondary: {},
      shortcuts: { stats: true, search: true, filters: true, gallery: true, review_overview: true, principle: true, nodes: true, ai: true, favorites: true, achievement: true, daily_checks: true }
    }
  }
}));
vi.mock('../contexts/NavigationContext', () => ({ useNavigation: () => state.navigation }));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => state.settings }));
vi.mock('../contexts/AIChatWindowContext', () => ({ useAIChatWindow: () => ({ openAIChat: vi.fn(), closeAIChat: vi.fn() }) }));
const render = (collapsed = false) => renderToStaticMarkup(<DesktopNavigation collapsed={collapsed} onToggleCollapsed={() => {}} onViewChange={() => {}} isSyncing={false} onQuickSync={() => {}} />);

describe('desktop navigation', () => {
  beforeEach(() => {
    state.navigation = { currentView: AppView.RECORD, isSettingsOpen: false, settingsSubmenu: 'main' };
    state.settings.defaultIndexView = 'TAGS';
    state.settings.desktopNavigationVisibility = {
      primary: { record: true, todo: true, timeline: true, review: true, index: true },
      secondary: {},
      shortcuts: { stats: true, search: true, filters: true, gallery: true, review_overview: true, principle: true, nodes: true, ai: true, favorites: true, achievement: true, daily_checks: true }
    };
  });

  it.each([false, true])('keeps all icon controls named when collapsed=%s', collapsed => {
    const html = render(collapsed);
    expect(html).toContain(`aria-expanded="${!collapsed}"`);
    expect(html).toContain(`aria-label="${collapsed ? '展开导航栏' : '收窄导航栏'}"`);
    expect(html).toContain('aria-controls="desktop-primary-navigation"');
    expect(html.match(/<button[^>]*aria-label="[^"]+"/g)).toHaveLength(19);
    expect(html).toContain('class="desktop-nav-head"');
    expect(html).not.toContain('LumosTime');
  });

  it('honors hidden modules and their secondary shortcuts', () => {
    state.settings.desktopNavigationVisibility.primary.timeline = false;
    state.settings.desktopNavigationVisibility.primary.index = false;
    state.settings.desktopNavigationVisibility.shortcuts.stats = false;
    state.settings.desktopNavigationVisibility.shortcuts.gallery = false;
    const html = render();
    expect(html).not.toContain('Timeline');
    expect(html).not.toContain('Index');
    expect(html).not.toContain('>统计<');
    expect(html).not.toContain('>领域<');
    expect(html).not.toContain('>画廊<');
    expect(html).toContain('>搜索<');
  });

  it('offers every requested global tool without a scope shortcut', () => {
    const html = render();
    for (const label of ['收藏夹', '成就瓶', '日课总览']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    for (const label of ['统计', '搜索', '筛选器', '画廊', '回顾总览', '原则库', '节点', 'AI助手']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).not.toContain('aria-label="领域"');
  });

  it('keeps scopes selected when scopes are the default index page', () => {
    state.settings.defaultIndexView = 'SCOPE';
    state.navigation.currentView = AppView.SCOPE;
    const activeButtons = [...render().matchAll(/<button[^>]*aria-current="page"[^>]*>([\s\S]*?)<\/button>/g)];
    expect(activeButtons).toHaveLength(1);
    expect(activeButtons[0][1]).toContain('索引');
  });

  it.each(['isTodoModalOpen', 'isTodoManaging', 'isTagsManaging', 'isScopeManaging', 'isGoalBatchManaging', 'isDailyReviewOpen'])(
    'keeps navigation buttons enabled while %s is active', key => {
      state.navigation[key] = true;
      expect(render()).not.toContain('disabled=""');
    }
  );

  it('protects nested settings and highlights settings instead of a primary page', () => {
    state.navigation.isSettingsOpen = true;
    state.navigation.settingsSubmenu = 'preferences';
    const html = render();
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).not.toContain('disabled=""');
  });
});

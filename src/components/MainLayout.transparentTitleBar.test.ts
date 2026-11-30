/**
 * @file MainLayout.transparentTitleBar.test.ts
 * @input Primary navigation, review subpages and appearance preferences
 * @output Render regressions for shared header backgrounds and visibility
 * @pos Test (Navigation)
 * @updated 2026-11-30: Covers goal detail headers and returning to the transparent goal overview.
 * @updated 2026-11-12: Covers review overlays across primary entry points and Todo schedule mode.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppView } from '../types';
import { MainLayout } from './MainLayout';

const state = vi.hoisted(() => ({
  navigation: {} as Record<string, unknown>,
  customAppearance: true,
  transparentNavigation: true
}));

vi.mock('../contexts/NavigationContext', () => ({ useNavigation: () => state.navigation }));
vi.mock('../contexts/DataContext', () => ({ useData: () => ({}) }));
vi.mock('../contexts/CategoryScopeContext', () => ({ useCategoryScope: () => ({}) }));
vi.mock('../contexts/ReviewContext', () => ({ useReview: () => ({}) }));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({}) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({}) }));
vi.mock('../hooks/useCustomAppearanceEnabled', () => ({ useCustomAppearanceEnabled: () => state.customAppearance }));
vi.mock('../hooks/useBackgroundDisplay', () => ({
  useBackgroundDisplay: () => ({ hasBackground: true, backgroundUrl: 'test-background.png', backgroundOpacity: 0.8 })
}));
vi.mock('../services/navigationBackgroundService', () => ({
  navigationBackgroundService: { isTransparentNavigationEnabled: () => state.transparentNavigation },
  NAVIGATION_TRANSPARENCY_CHANGE_EVENT: 'navigationTransparencyChange'
}));
vi.mock('./DesktopNavigation', () => ({ DesktopNavigation: () => null }));
vi.mock('./DesktopViewMenu', () => ({ DesktopViewMenu: () => null }));
vi.mock('./FloatingButton', () => ({ FloatingButton: () => null }));
vi.mock('./UIIcon', () => ({ UIIcon: () => null }));

const primaryViews = [AppView.RECORD, AppView.SCENE, AppView.TODO, AppView.REVIEW, AppView.TAGS, AppView.SCOPE];
const subpages = [
  ['isDailyReviewOpen', 'Daily Review'],
  ['isWeeklyReviewOpen', 'Weekly Review'],
  ['isMonthlyReviewOpen', 'Monthly Review'],
  ['isDailyNewspaperOpen', 'Daily Newspaper'],
  ['isWeeklyNewspaperOpen', 'Weekly Newspaper'],
  ['isMonthlyNewspaperOpen', 'Monthly Newspaper'],
  ['isOnThisDayOpen', 'On This Day'],
  ['isAchievementOpen', '成就瓶']
] as const;

const renderLayout = (isHeaderScrolled = false) => renderToStaticMarkup(React.createElement(MainLayout, {
  onPrimaryViewChange: vi.fn(), isHeaderScrolled, isSyncing: false, onQuickSync: vi.fn(),
  handleBackFromTag: vi.fn(), handleBackFromScope: vi.fn(),
  handleCloseDailyNewspaper: vi.fn(), handleCloseWeeklyNewspaper: vi.fn(), handleCloseMonthlyNewspaper: vi.fn(),
  handleCloseDailyReview: vi.fn(), handleCloseOnThisDay: vi.fn(),
  handleCloseWeeklyReview: vi.fn(), handleCloseMonthlyReview: vi.fn(), statsTitle: 'Statistics', children: null
}));

describe('MainLayout shared title bar', () => {
  beforeEach(() => {
    state.navigation = { currentView: AppView.TODO };
    state.customAppearance = true;
    state.transparentNavigation = true;
    vi.stubGlobal('localStorage', { getItem: () => null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(primaryViews)('preserves transparent primary surfaces for %s', (currentView) => {
    state.navigation.currentView = currentView;
    expect(renderLayout()).toContain('transparent-title-bar-active');
  });

  describe.each([...primaryViews, AppView.TIMELINE])('subpages opened from %s', (currentView) => {
    it.each(subpages)('restores the standard header for %s', (flag, title) => {
      state.navigation = { currentView, [flag]: true };
      for (const scrolled of [false, true]) {
        const html = renderLayout(scrolled);
        expect(html).toContain(`<h1 class="text-lg font-bold text-stone-700 tracking-wide">${title}</h1>`);
        expect(html).toContain('bg-[#faf9f6]/');
        expect(html).not.toContain('transparent-title-bar-active');
        expect(html).not.toContain('transparent-index-surface');
        expect(html).not.toContain('test-background.png');
        expect(html).not.toContain('desktop-root-header');
      }
    });
  });

  it.each(subpages)('shows %s even when the underlying Todo planner owns its header', (flag, title) => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'todoScreenMode' ? 'week' : null });
    state.navigation[flag] = true;
    expect(renderLayout()).toContain(`>${title}</h1>`);
    state.navigation[flag] = false;
    expect(renderLayout()).not.toContain('<header');
  });

  it('restores primary transparency after returning from a review', () => {
    state.navigation.isDailyReviewOpen = true;
    expect(renderLayout()).not.toContain('transparent-title-bar-active');
    state.navigation.isDailyReviewOpen = false;
    expect(renderLayout()).toContain('transparent-title-bar-active');
  });

  it('uses the standard goal detail header and restores transparency on return', () => {
    state.navigation = { currentView: AppView.SCOPE, goalV2DetailId: 'goal' };
    for (const scrolled of [false, true]) {
      const html = renderLayout(scrolled);
      expect(html).toContain('>目标详情</h1>');
      expect(html).toContain(scrolled ? 'bg-[#faf9f6]/90' : 'bg-[#faf9f6]/80');
      expect(html).not.toContain('transparent-title-bar-active');
      expect(html).not.toContain('transparent-index-surface');
      expect(html).not.toContain('test-background.png');
    }

    state.navigation.goalV2DetailId = null;
    const overview = renderLayout();
    expect(overview).toContain('>目标</h1>');
    expect(overview).toContain('transparent-title-bar-active');
    expect(overview).toContain('transparent-index-surface');
    expect(overview).toContain('test-background.png');
  });

  it.each(['customAppearance', 'transparentNavigation'] as const)('respects disabled %s', (setting) => {
    state[setting] = false;
    expect(renderLayout()).not.toContain('transparent-title-bar-active');
  });

  it.each([
    { currentView: AppView.TAGS, selectedTagId: 'tag' },
    { currentView: AppView.TAGS, selectedCategoryId: 'category' },
    { currentView: AppView.TAGS, selectedScopeId: 'scope' }
  ])('keeps index detail headers on the standard surface: %j', (navigation) => {
    state.navigation = navigation;
    expect(renderLayout()).not.toContain('transparent-title-bar-active');
  });
});

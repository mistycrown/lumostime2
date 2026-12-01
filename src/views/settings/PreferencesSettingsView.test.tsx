/**
 * @file PreferencesSettingsView.test.tsx
 * @updated 2026-12-01: Verifies the new floating menu's updated switch label.
 * @updated 2026-11-09: Covers separate desktop navigation settings alongside the retained mobile controls.
 * @updated 2026-11-05: Covers the default-enabled text autocomplete switch.
 * @updated 2026-11-03: Verifies that the floating menu development opt-in is Android-only and off by default.
 * @updated 2026-11-01: Covers the simultaneous timing switch accessibility and enabled state.
 * @updated 2026-10-07: Verifies manual-only daily backup controls and four-digit selected time.
 * @description Verifies the selected timer auto-jump label shown in preferences.
 * @updated 2026-05-10: Added coverage for the new three-option post-start jump selector.
 * @updated 2026-08-06: Added coverage for the shared association-selector layout preference.
 * @updated 2026-09-15: Covers the global font-scale preference context shape.
 */
import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Capacitor } from '@capacitor/core';

vi.hoisted(() => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    }
  });
});

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    themeMode: 'light',
    allowConcurrentTimers: true,
    setAllowConcurrentTimers: vi.fn(),
    autocompleteEnabled: true,
    setAutocompleteEnabled: vi.fn(),
    setThemeMode: vi.fn(),
    fontScale: 1,
    setFontScale: vi.fn(),
    timelineLayout: 'timeline',
    setTimelineLayout: vi.fn(),
    associationSelectorColumns: 3,
    setAssociationSelectorColumns: vi.fn(),
    dailyBackupEnabled: true,
    setDailyBackupEnabled: vi.fn(),
    dailyBackupTime: '21:30',
    setDailyBackupTime: vi.fn(),
    desktopNavigationVisibility: {
      primary: { record: true, todo: true, timeline: true, review: true, index: true },
      secondary: {},
      shortcuts: { scope: true, stats: true, search: true, favorites: true, achievement: true, daily_checks: true }
    },
    setDesktopNavigationVisibility: vi.fn()
  })
}));

import { PreferencesSettingsView } from './PreferencesSettingsView';

test.each(['android', 'web', 'electron'])('shows the experimental floating switch only on Android (%s)', platform => {
  const platformSpy = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
  try {
    const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} />);
    if (platform === 'android') {
      expect(html).toContain('aria-label="新版悬浮球" aria-checked="false"');
    } else {
      expect(html).not.toContain('新版悬浮球');
    }
  } finally {
    platformSpy.mockRestore();
  }
});

test('shows simultaneous timing enabled by default', () => {
  const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} />);
  expect(html).toContain('role="switch" aria-label="允许同时计时" aria-checked="true"');
});

test('shows text autocomplete enabled by default', () => {
  const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} />);
  expect(html).toContain('role="switch" aria-label="自动补全" aria-checked="true"');
});

test('provides separate desktop navigation groups and keeps the legacy mobile controls', () => {
  const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} />);
  expect(html).toContain('收藏夹');
  expect(html).toContain('成就瓶');
  expect(html).toContain('日课总览');
  expect(html).toContain('桌面导航显示');
  expect(html).toContain('一级导航');
  expect(html).toContain('二级导航');
  expect(html).toContain('快捷方式');
  expect(html).toContain('导航模块开关');
});

describe('PreferencesSettingsView daily backup', () => {
  test('shows the backup switch and selected time in manual mode', () => {
    const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} manualSyncMode />);
    expect(html).toContain('定时备份');
    expect(html).toContain('每日备份时间');
    expect(html).toContain('value="2130"');
    expect(html).toContain('aria-checked="true"');
  });

  test('hides daily backup controls in automatic mode', () => {
    const html = renderToStaticMarkup(<PreferencesSettingsView onBack={() => {}} onToast={() => {}} manualSyncMode={false} />);
    expect(html).not.toContain('定时备份');
    expect(html).not.toContain('daily-backup-time');
  });
});

describe('PreferencesSettingsView timer auto-jump selector', () => {
  test.each([
    ['none', '不跳转'],
    ['focus-detail', '跳转到正在计时页面'],
    ['immersive-timer', '跳转到沉浸式计时页面'],
  ] as const)('shows the selected label for %s', (mode, label) => {
    const html = renderToStaticMarkup(
      <PreferencesSettingsView
        onBack={() => {}}
        onToast={() => {}}
        autoStartTimerJumpMode={mode}
      />
    );

    expect(html).toContain('开始计时后自动跳转');
    expect(html).toContain(label);
  });
});

describe('PreferencesSettingsView association selector layout', () => {
  test('shows the shared selector layout options', () => {
    const html = renderToStaticMarkup(
      <PreferencesSettingsView
        onBack={() => {}}
        onToast={() => {}}
      />
    );

    expect(html).toContain('分类选择器布局');
    expect(html).toContain('三列');
    expect(html).toContain('四列');
  });
});

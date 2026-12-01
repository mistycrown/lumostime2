/**
 * @file TodoMultiDayView.test.tsx
 * @updated 2026-12-01: Supplies the planned-todo completion callback to the multi-day fixture.
 * @updated 2026-11-12: Covers fixed three-day phones and bounded desktop preferences.
 * @updated 2026-11-12: Requires physically separate hour gutters and date scrollers without counter-translation.
 * @updated 2026-11-12: Covers persisted view-only locks, disabled content and retained navigation.
 * @input Persisted content modes and dated actual/planned logs
 * @output Rendering regressions for plans-only versus actual records and idle backfill
 * @pos Test
 * @updated 2026-11-12: Ensures actual logs/backfill are only available together while plans always remain visible.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TodoMultiDayView, TodoMultiDayViewProps } from './TodoMultiDayView';

const viewport = vi.hoisted(() => ({ desktop: false }));
vi.mock('../hooks/useMediaQuery', () => ({ useMediaQuery: (query: string) => query.includes('min-width') && viewport.desktop }));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ themeMode: 'light' }) }));
vi.mock('../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isPrivacyMode: false }) }));

const day = new Date(2026, 0, 5);
const at = (hour: number) => new Date(2026, 0, 5, hour).getTime();
const props: TodoMultiDayViewProps = {
  currentDate: day, onDateChange: vi.fn(), todos: [], categories: [], todoCategories: [], scopes: [],
  logs: [{ id: 'actual', categoryId: 'work', activityId: 'work', startTime: at(9), endTime: at(10), duration: 3600 },
    { id: 'planned', categoryId: 'work', activityId: 'work', startTime: at(11), endTime: at(12), duration: 3600, isPlanned: true }],
  minIdleTimeThreshold: 1, onAddLog: vi.fn(), onEditLog: vi.fn(), onUpdateLog: vi.fn(),
  onCreatePlannedLog: vi.fn(), onCreateQuickColorLog: vi.fn(), onStartPlannedTodo: vi.fn(), onCompletePlannedTodo: vi.fn(), onDeletePlannedLog: vi.fn(), onOpenReview: vi.fn()
};

describe('Todo multi-day content modes', () => {
  afterEach(() => { vi.unstubAllGlobals(); viewport.desktop = false; });
  test('uses three phone days regardless of the old saved count and only offers date navigation', () => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'lumostime_timeline_mobile_days' ? '14' : null });
    const html = renderToStaticMarkup(<TodoMultiDayView {...props} />);
    expect(html.match(/data-overview-date="/g)).toHaveLength(3);
    expect(html).toContain('aria-label="选择日期"');
    expect(html).not.toContain('选择日期与展示天数');
  });
  test.each([['1', 5], ['7', 7], ['14', 10]])('bounds desktop saved count %s to %s', (saved, expected) => {
    viewport.desktop = true;
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'lumostime_timeline_desktop_days' ? saved : null });
    const html = renderToStaticMarkup(<TodoMultiDayView {...props} />);
    expect(html.match(/data-overview-date="/g)).toHaveLength(expected);
    expect(html).toContain('选择日期与展示天数');
  });
  test.each([null, 'plans', 'invalid'])('only renders plans and disables backfill for %s', (mode) => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'lumostime_todo_multi_day_content' ? mode : null });
    const html = renderToStaticMarkup(<TodoMultiDayView {...props} />);
    expect(html).toContain('data-log-id="planned"');
    expect(html).not.toContain('data-log-id="actual"');
    expect(html).not.toContain('data-idle-time');
  });
  test('shows actual records and clickable backfill alongside plans in all mode', () => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'lumostime_todo_multi_day_content' ? 'all' : null });
    const html = renderToStaticMarkup(<TodoMultiDayView {...props} />);
    expect(html).toContain('data-log-id="planned"');
    expect(html).toContain('data-log-id="actual"');
    expect(html).toContain('data-idle-time');
    for (const band of ['dates', 'agenda', 'time']) expect(html).toContain(`data-overview-date-scroll="${band}"`);
    expect(html).not.toContain('--overview-scroll-left');
    expect(html).not.toContain('clip-path:');
  });

  test.each([null, 'false', 'true'])('restores the saved lock state: %s', (saved) => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'lumostime_todo_multi_day_locked' ? saved : key === 'lumostime_todo_multi_day_content' ? 'all' : null });
    const html = renderToStaticMarkup(<TodoMultiDayView {...props} />);
    const locked = saved === 'true';
    expect(html).toContain(`data-overview-locked="${locked}"`);
    expect(html).toContain(`data-schedule-read-only="${locked}"`);
    expect(html).toContain(locked ? '解锁多日视图' : '锁定多日视图');
    expect(html).toContain('data-schedule-date-today');
    expect(html).toContain('data-todo-multi-day-mode="all"');
    expect(html).toContain('data-log-id="actual"');
    if (locked) {
      expect(html).not.toContain('data-idle-time');
      expect(html).toMatch(/disabled="" data-review-kind="daily"/);
      expect(html).toMatch(/aria-disabled="true" tabindex="-1" data-overview-divider/);
      expect(html).not.toContain('role="button" tabindex="0"');
    }
  });
});

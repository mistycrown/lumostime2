/**
 * @file timelineShare.test.ts
 * @input Daily logs and linked metadata
 * @output Regression checks for real tag colors and workshop timeline data
 * @pos Test (Timeline Sharing)
 * @updated 2026-11-21: Verifies numeric time bounds, category totals and tag colors.
 */
import { describe, expect, test } from 'vitest';
import type { Category, Log, Scope, TodoItem } from '../types';
import { buildTimelineShareData, getTimelineExportLogs } from './timelineShare';

const categories = [
  {
    id: 'study',
    name: '学习',
    icon: '📚',
    themeColor: '#4f6c84',
    activities: [{ id: 'reading', name: '阅读', icon: '📖', color: 'bg-blue-50' }]
  },
  {
    id: 'life',
    name: '生活',
    icon: '☕',
    themeColor: '#a47950',
    activities: [{ id: 'meal', name: '早餐', icon: '🥣', color: 'bg-amber-50' }]
  }
] as Category[];

const logs = [
  {
    id: 'log-1',
    categoryId: 'study',
    activityId: 'reading',
    startTime: new Date(2026, 10, 18, 8, 0, 0).getTime(),
    endTime: new Date(2026, 10, 18, 9, 30, 0).getTime(),
    duration: 5400,
    note: '第三章',
    focusScore: 4,
    scopeIds: ['scope-1']
  },
  {
    id: 'log-2',
    categoryId: 'life',
    activityId: 'meal',
    startTime: new Date(2026, 10, 18, 10, 0, 0).getTime(),
    endTime: new Date(2026, 10, 18, 10, 30, 0).getTime(),
    duration: 1800
  }
] as Log[];

const scopes = [{ id: 'scope-1', name: '博雅通识' }] as Scope[];

describe('buildTimelineShareData', () => {
  test('keeps legacy fields and adds real tag colors', () => {
    const data = buildTimelineShareData({
      date: new Date(2026, 10, 18, 12, 0, 0),
      logs,
      categories,
      todos: [] as TodoItem[],
      scopes
    });

    expect(data.dateLabel).toBe('2026-11-18 周三');
    expect(data.dateText).toBe('2026-11-18');
    expect(data.weekday).toBe('周三');
    expect(data.duration).toBe('2h 0m');
    expect(data.totalMinutes).toBe(120);
    expect(data.averageFocus).toBe('4.0');
    expect(data.entries[0]).toMatchObject({
      start: '08:00',
      end: '09:30',
      startMin: 480,
      endMin: 570,
      durationMinutes: 90,
      category: '学习',
      activity: '阅读',
      categoryColor: '#4f6c84',
      scopes: ['%博雅通识']
    });
    expect(data.categories).toEqual([
      { id: 'study', name: '学习', color: '#4f6c84', minutes: 90 },
      { id: 'life', name: '生活', color: '#a47950', minutes: 30 }
    ]);
  });

  test('keeps planned blocks out of the export stream', () => {
    const planned = { ...logs[0], id: 'planned', isPlanned: true } as Log;
    expect(getTimelineExportLogs([...logs, planned], new Date(2026, 10, 18))).toHaveLength(2);
  });
});

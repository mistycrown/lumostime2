/**
 * @file desktopWidgetService.test.ts
 * @updated 2026-11-15: Verifies independent recurring occurrence actions and the shared quick-action contract.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @input Shared today-task snapshot builder plus representative todo/category fixtures
 * @output Regression coverage for the Electron desktop widget today/pin/overdue grouping logic
 * @pos Test (desktop widget service)
 * @description Verifies the desktop today-widget snapshot keeps pinned and today-visible todos together while still surfacing overdue items outside the shared today bucket.
 * @updated 2026-10-13: Checks native startup preference mirroring clears stale renderer toggles.
 * @updated 2026-05-18: Added startup-toggle coverage for the desktop AI widget route so launch-time restore parsing now includes the Electron AI chat window.
 * @updated 2026-05-18: Added regression coverage for subtask parent metadata in today-widget snapshot items so compact Electron views can rebuild one-level hierarchy locally.
 * @updated 2026-05-17: 扩展了单元测试，补全了计时器小组件（timer widget）的快照构建 buildDesktopTimerWidgetSnapshot 和 loadEnabledDesktopWidgetTypes 在启用 timer 时的测试覆盖。
 * @updated 2026-05-17: Added startup preference coverage for Electron desktop widget auto-restore state parsing.
 * @updated 2026-05-17: Added first-pass regression coverage for Electron desktop widget snapshot grouping.
 */
import { describe, expect, it } from 'vitest';
import type { Category, TodoItem, ActiveSession } from '../types';
import {
  buildDesktopTodayWidgetSnapshot,
  loadEnabledDesktopWidgetTypes,
  saveEnabledDesktopWidgetTypes,
  buildDesktopTimerWidgetSnapshot
} from './desktopWidgetService';

const REFERENCE_DATE = new Date('2026-05-17T09:00:00');

it('keeps moved occurrences independent in desktop widget snapshots', () => {
  const todo: TodoItem = { id: 'moved', categoryId: 'cat', title: 'Read', isCompleted: false,
    recurrenceRule: { frequency: 'daily', startDate: '2026-05-16' },
    occurrenceReschedules: { '2026-05-16': '2026-05-17' },
    occurrenceCompletions: { '2026-05-16': { completedAt: REFERENCE_DATE.toISOString() } } };
  const snapshot = buildDesktopTodayWidgetSnapshot({ todos: [todo], categories: [], date: REFERENCE_DATE });
  expect(snapshot.today).toHaveLength(2);
  expect(snapshot.today.map((item) => [item.occurrenceDateKey, item.isCompleted])).toEqual([
    ['2026-05-17', false], ['2026-05-16', true]
  ]);
  expect(snapshot.summary).toEqual({ total: 2, completed: 1, remaining: 1 });
});

it('mirrors native enabled types and clears stale renderer startup selections', () => {
  const values = new Map<string, string>();
  const storageLike = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); }
  };
  saveEnabledDesktopWidgetTypes(['today', 'month', 'quick', 'timer', 'ai'], storageLike);
  saveEnabledDesktopWidgetTypes(['quick', 'ai'], storageLike);
  expect(loadEnabledDesktopWidgetTypes(storageLike)).toEqual(['quick', 'ai']);
});

const categories: Category[] = [
  {
    id: 'life',
    name: 'Life',
    icon: '🌿',
    activities: [
      {
        id: 'walk',
        name: 'Walk',
        icon: '🚶',
        color: '#5B8C5A'
      }
    ],
    themeColor: '#6B8E23'
  }
];

const buildTodo = (overrides: Partial<TodoItem> & Pick<TodoItem, 'id' | 'title'>): TodoItem => ({
  id: overrides.id,
  categoryId: overrides.categoryId || 'project',
  title: overrides.title,
  isCompleted: overrides.isCompleted ?? false,
  ...overrides
});

describe('buildDesktopTodayWidgetSnapshot', () => {
  it('requests date selection for pinned recurring tasks without an occurrence today', () => {
    const recurring = buildTodo({ id: 'future-repeat', title: 'Future repeat', pin: true,
      recurrenceRule: { frequency: 'daily', startDate: '2026-05-20' } });
    const snapshot = buildDesktopTodayWidgetSnapshot({ todos: [recurring], categories, date: REFERENCE_DATE });
    expect(snapshot.pinned[0].requiresOccurrenceDate).toBe(true);
  });
  it('completes only the selected day and returns to pending on the next day', () => {
    const recurring = buildTodo({
      id: 'repeat', title: 'Repeat',
      recurrenceRule: { frequency: 'daily', startDate: '2026-05-01' },
      occurrenceCompletions: { '2026-05-17': { completedAt: '2026-05-17T12:00:00Z' } }
    });
    const snapshot = buildDesktopTodayWidgetSnapshot({ todos: [recurring], categories, date: REFERENCE_DATE });
    expect(snapshot.completed.map((item) => item.todoId)).toEqual(['repeat']);
    const tomorrow = buildDesktopTodayWidgetSnapshot({ todos: [recurring], categories, date: new Date('2026-05-18T09:00:00') });
    expect(tomorrow.completed).toHaveLength(0);
    expect(tomorrow.today[0].isCompleted).toBe(false);
  });
  it('keeps pinned and today-visible todos in their dedicated sections', () => {
    const todos: TodoItem[] = [
      buildTodo({
        id: 'pin-today',
        title: 'Pinned today',
        pin: true,
        linkedCategoryId: 'life',
        linkedActivityId: 'walk'
      }),
      buildTodo({
        id: 'scheduled-today',
        title: 'Scheduled today',
        scheduledDate: '2026-05-17'
      }),
      buildTodo({
        id: 'deadline-today',
        title: 'Deadline today',
        deadlineDate: '2026-05-17'
      })
    ];

    const snapshot = buildDesktopTodayWidgetSnapshot({
      todos,
      categories,
      date: REFERENCE_DATE
    });

    expect(snapshot.pinned.map((item) => item.todoId)).toEqual(['pin-today']);
    expect(snapshot.today.map((item) => item.todoId)).toEqual(['deadline-today', 'scheduled-today']);
    expect(snapshot.overdue).toHaveLength(0);
    expect(snapshot.summary.remaining).toBe(3);
  });

  it('keeps overdue todos separate from the shared today bucket', () => {
    const todos: TodoItem[] = [
      buildTodo({
        id: 'pin-today',
        title: 'Pinned today',
        pin: true
      }),
      buildTodo({
        id: 'deadline-overdue',
        title: 'Deadline overdue',
        deadlineDate: '2026-05-15'
      }),
      buildTodo({
        id: 'scheduled-overdue',
        title: 'Scheduled overdue',
        scheduledDate: '2026-05-16'
      }),
      buildTodo({
        id: 'done-today',
        title: 'Done today',
        scheduledDate: '2026-05-17',
        isCompleted: true
      })
    ];

    const snapshot = buildDesktopTodayWidgetSnapshot({
      todos,
      categories,
      date: REFERENCE_DATE
    });

    expect(snapshot.pinned.map((item) => item.todoId)).toEqual(['pin-today']);
    expect(snapshot.today.map((item) => item.todoId)).toEqual(['done-today']);
    expect(snapshot.overdue.map((item) => item.todoId)).toEqual([
      'deadline-overdue',
      'scheduled-overdue'
    ]);
    expect(snapshot.summary.completed).toBe(1);
  });

  it('preserves parent metadata for visible subtasks', () => {
    const todos: TodoItem[] = [
      buildTodo({
        id: 'parent',
        title: 'Parent task',
        scheduledDate: '2026-05-17'
      }),
      buildTodo({
        id: 'child',
        title: 'Child task',
        parentTodoId: 'parent',
        scheduledDate: '2026-05-17'
      })
    ];

    const snapshot = buildDesktopTodayWidgetSnapshot({
      todos,
      categories,
      date: REFERENCE_DATE
    });

    const childItem = snapshot.today.find((item) => item.todoId === 'child');
    expect(childItem).toMatchObject({
      parentTodoId: 'parent',
      parentTitle: 'Parent task'
    });
  });
});

describe('loadEnabledDesktopWidgetTypes', () => {
  it('returns only widget types whose startup toggles are enabled', () => {
    const storageLike = {
      getItem(key: string) {
        const map: Record<string, string | null> = {
          lumostime_desktop_widget_today_enabled: 'true',
          lumostime_desktop_widget_month_enabled: 'false',
          lumostime_desktop_widget_quick_enabled: 'true',
          lumostime_desktop_widget_timer_enabled: 'true',
          lumostime_desktop_widget_ai_enabled: 'true'
        };
        return map[key] ?? null;
      }
    };

    expect(loadEnabledDesktopWidgetTypes(storageLike)).toEqual(['today', 'quick', 'timer', 'ai']);
  });

  it('returns an empty list when no desktop widget startup toggle is enabled', () => {
    const storageLike = {
      getItem() {
        return null;
      }
    };

    expect(loadEnabledDesktopWidgetTypes(storageLike)).toEqual([]);
  });
});

describe('buildDesktopTimerWidgetSnapshot', () => {
  it('returns a null session when no active sessions are present', () => {
    const snapshot = buildDesktopTimerWidgetSnapshot([]);
    expect(snapshot.session).toBeNull();
  });

  it('returns the latest active session when only one is present', () => {
    const activeSessions: ActiveSession[] = [
      {
        id: 'session-1',
        activityId: 'coding',
        categoryId: 'work',
        activityName: 'Coding',
        activityIcon: 'code',
        startTime: 1000000000000
      }
    ];

    const snapshot = buildDesktopTimerWidgetSnapshot(activeSessions);
    expect(snapshot.session).toEqual({
      sessionId: 'session-1',
      activityName: 'Coding',
      startTime: 1000000000000
    });
  });

  it('returns the last active session in the list when multiple are present', () => {
    const activeSessions: ActiveSession[] = [
      {
        id: 'session-1',
        activityId: 'coding',
        categoryId: 'work',
        activityName: 'Coding',
        activityIcon: 'code',
        startTime: 1000000000000
      },
      {
        id: 'session-2',
        activityId: 'writing',
        categoryId: 'study',
        activityName: 'Writing Art',
        activityIcon: 'pen',
        startTime: 2000000000000
      }
    ];

    const snapshot = buildDesktopTimerWidgetSnapshot(activeSessions);
    expect(snapshot.session).toEqual({
      sessionId: 'session-2',
      activityName: 'Writing Art',
      startTime: 2000000000000
    });
  });
});

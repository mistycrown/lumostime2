/**
 * @file TodoView.recurrenceFallback.test.tsx
 * @updated 2026-11-20: Covers completion styling across schedule types and dates.
 * @updated 2026-11-09: Supplies desktop-menu settings in isolated schedule rendering tests.
 * @updated 2026-11-09: Isolates the browser viewport hook for Node schedule regression rendering.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @input TodoView props with a monthly 31st recurrence plus month-end fallback
 * @output Regression coverage for hidden TodoView schedule render paths during detail-page recurrence edits
 * @pos Test
 * @description Verifies TodoView can render its week, bento, and month schedule surfaces with a `31 -> 月末` recurring todo during a short month without crashing.
 * @updated 2026-05-18: Added render coverage for TodoView schedule modes so hidden route trees cannot white-screen detail-page recurrence edits.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Log } from '../types';
import { TodoView } from './TodoView';
vi.mock('../hooks/useResponsiveSidebar', () => ({ useResponsiveSidebar: () => [false, vi.fn()] }));
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({
  desktopNavigationVisibility: { secondary: {} }
}) }));
vi.mock('../hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
vi.mock('../services/appearanceBackupService', () => ({ APPEARANCE_RESTORED_EVENT: 'test-appearance-restored' }));

vi.mock('../contexts/PrivacyContext', () => ({
  usePrivacy: () => ({
    hideSensitiveContent: false
  })
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({
    addToast: vi.fn()
  })
}));

vi.mock('../hooks/useBackgroundDisplay', () => ({
  useBackgroundDisplay: () => ({
    backgroundUrl: null,
    hasBackground: false,
    panelOverlayOpacity: 0.5,
    useReducedEffects: true
  })
}));

vi.mock('../contexts/AIChatWindowContext', () => ({
  useAIChatWindow: () => ({
    openAIChat: vi.fn(),
    unreadCount: 0
  })
}));

vi.mock('../components/FloatingButton', () => ({
  FloatingButton: () => null
}));

vi.mock('../components/UIIcon', () => ({
  UIIcon: () => null
}));

vi.mock('../components/IconRenderer', () => ({
  IconRenderer: () => <span data-testid="icon-renderer" />
}));

vi.mock('../components/TodoScheduleAssignModal', () => ({
  TodoScheduleAssignModal: () => null
}));

vi.mock('../components/TodoDatePickerModal', () => ({
  TodoDatePickerModal: () => null
}));

vi.mock('../components/TodoDisplaySettingsModal', () => ({
  TodoDisplaySettingsModal: () => null
}));

vi.mock('../components/TodoDuplicateModal', () => ({
  TodoDuplicateModal: () => null
}));

vi.mock('../components/TodoQuickActionsModal', () => ({
  TodoQuickActionsModal: () => null
}));

vi.mock('../components/UnreadCountBadge', () => ({
  UnreadCountBadge: () => null
}));

const recurringTodo = {
  id: 'todo-fallback',
  categoryId: 'cat-1',
  title: 'Month-end recurring',
  isCompleted: false,
  recurrenceRule: {
    frequency: 'monthly' as const,
    startDate: '2026-01-31',
    monthDays: [31],
    fallbackToMonthEnd: true
  }
};

const baseProps = {
  todos: [recurringTodo as any],
  logs: [],
  categories: [{ id: 'cat-1', name: 'Category', icon: 'book', color: '#000000' } as any],
  activityCategories: [],
  scopes: [],
  onToggleTodo: vi.fn(),
  onEditTodo: vi.fn(),
  onAddTodo: vi.fn(),
  onStartFocus: vi.fn(),
  onDuplicateTodo: vi.fn(),
  onSaveTodo: vi.fn(),
  onDeleteTodo: vi.fn(),
  autoLinkRules: []
};

describe('TodoView recurrence fallback schedule rendering', () => {
  beforeEach(() => {
    const storage = {
      getItem: vi.fn((key: string) => {
        if (key === 'todoScreenMode') {
          return 'week';
        }

        if (key === 'todoShowCompleted') {
          return 'true';
        }

        return null;
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn()
    };

    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true
    });
  });

  afterEach(() => vi.useRealTimers());

  test.each([
    ['week'],
    ['bento'],
    ['month']
  ])('renders current completion in the %s schedule view', (mode) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 3, 30, 12));
    const getItem = vi.fn((key: string) => {
      if (key === 'todoScreenMode') {
        return 'week';
      }

      if (key === 'todoScheduleViewMode') {
        return mode;
      }

      if (key === 'todoShowCompleted') {
        return 'true';
      }

      return null;
    });

    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem,
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn()
      },
      configurable: true
    });

    const todo = {
      categoryId: 'cat-1', scheduledDate: '2026-04-29', deadlineDate: '2026-05-01', maybeDates: ['2026-05-03']
    };
    const logs = ['finished', 'open'].flatMap((linkedTodoId) => [false, true].map((isPlanned): Log => {
      const startTime = new Date(2026, 3, isPlanned ? 28 : 27, 9).getTime();
      return {
        id: `${linkedTodoId}-${isPlanned}`, linkedTodoId, isPlanned, categoryId: 'activity-category',
        activityId: 'activity', startTime, endTime: startTime + 3600000, duration: 3600
      };
    }));
    const markup = renderToStaticMarkup(
      <TodoView {...baseProps} logs={logs} todos={[
        recurringTodo,
        { ...todo, id: 'finished', title: 'Finished task', isCompleted: true },
        { ...todo, id: 'open', title: 'Pending task', isCompleted: false },
        {
          id: 'repeated', categoryId: 'cat-1', title: 'Completed repeat', isCompleted: false,
          recurrenceRule: { frequency: 'weekly', startDate: '2026-04-23', weekdays: [4, 6] },
          occurrenceCompletions: { '2026-04-30': { completedAt: new Date(2026, 3, 30, 9).toISOString() } }
        }
      ]} />
    );
    const titleClasses = (title: string) => Array.from(
      markup.matchAll(new RegExp(`<(?:div|span) class="([^"]*)"[^>]*>(?:<span>)?${title}</span>`, 'g')),
      ([, classes]) => classes.split(' ')
    );
    for (const [title, completed, expectedEntries] of [
      ['Finished task', true, 5], ['Pending task', false, 5], ['Completed repeat', true, 2]
    ] as const) {
      const matches = titleClasses(title);
      expect(matches.length, title).toBeGreaterThanOrEqual(expectedEntries);
      expect(matches.every((classes) => classes.includes('line-through') === completed), title).toBe(true);
    }
  });
});

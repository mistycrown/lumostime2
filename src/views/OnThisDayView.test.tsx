/**
 * @file OnThisDayView.test.tsx
 * @input OnThisDayView module exports
 * @output Regression coverage for actual-record filtering, historical review quotes, and multiline notes
 * @pos Test
 * @description Ensures the On This Day review tab uses quote-style answers and preserves line breaks for historical review and note content.
 * @updated 2026-11-03: Covers uncategorized Plan exclusion across archive tabs and preserves actual records and review-only years.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OnThisDayView } from './OnThisDayView';
import { Category, Log } from '../types';

vi.hoisted(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    },
    configurable: true,
  });

  Object.defineProperty(globalThis, 'indexedDB', {
    value: {
      open: vi.fn(),
    },
    configurable: true,
  });
});

vi.mock('../contexts/SettingsContext', () => ({
  useSettings: () => ({
    scheduleStyle: 'timeline',
    timelineStyleTheme: 'default',
    timelineStyleConfigs: { default: {} },
  }),
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

vi.mock('../contexts/PrivacyContext', () => ({
  usePrivacy: () => ({ isPrivacyMode: false }),
}));

vi.mock('../components/ConfirmModal', () => ({
  ConfirmModal: () => null,
}));

vi.mock('../components/TimelineImage', () => ({
  TimelineImage: () => null,
}));

vi.mock('../components/IconRenderer', () => ({
  IconRenderer: () => null,
}));

vi.mock('../components/TimelineStyleRail', () => ({
  TimelineStyleRail: () => null,
}));

describe('OnThisDayView formatting', () => {
  it('renders review answers as quoted multiline content in the review tab', () => {
    const markup = renderToStaticMarkup(
      <OnThisDayView
        date={new Date('2026-04-12T12:00:00')}
        logs={[]}
        dailyReviews={[
          {
            id: 'review-1',
            date: '2025-04-12',
            createdAt: 0,
            updatedAt: 0,
            summary: '第一行\n第二行',
            answers: [
              {
                questionId: 'question-1',
                question: '今天发生了什么？',
                answer: '这是一个测试\n换行测试',
              },
            ],
          } as any,
        ]}
        categories={[]}
        scopes={[]}
        todos={[]}
        onThisDayEntries={[]}
        onUpdateOnThisDayEntries={() => {}}
        initialTab="review"
      />
    );

    expect(markup).toContain('第一行\n第二行');
    expect(markup).toContain('这是一个测试\n换行测试');
    expect(markup).toContain('border-l-2 border-stone-200 pl-4 text-[15px] leading-7 text-stone-700 whitespace-pre-wrap');
  });

  it('preserves multiline note content in the notes tab', () => {
    const markup = renderToStaticMarkup(
      <OnThisDayView
        date={new Date('2026-04-12T12:00:00')}
        logs={[]}
        dailyReviews={[]}
        categories={[]}
        scopes={[]}
        todos={[]}
        onThisDayEntries={[
          {
            id: 'entry-1',
            monthDay: '04-12',
            createdAt: 0,
            updatedAt: 0,
            notes: [
              {
                id: 'note-1',
                content: '笺注第一行\n笺注第二行',
                createdAt: 0,
              },
            ],
          },
        ]}
        onUpdateOnThisDayEntries={() => {}}
        initialTab="notes"
      />
    );

    expect(markup).toContain('笺注第一行\n笺注第二行');
    expect(markup).toContain('<p class="text-[15px] leading-7 text-stone-700 whitespace-pre-wrap">笺注第一行');
  });
});

describe('OnThisDayView actual records', () => {
  const categories: Category[] = [{
    id: 'study',
    name: '学习',
    icon: '📚',
    themeColor: '#78716c',
    isArchived: true,
    activities: [{ id: 'exam', name: '考试', icon: '✍️', color: '#78716c', isArchived: true }],
  }];
  const createLog = (id: string, start: string, duration: number, overrides: Partial<Log> = {}): Log => ({
    id,
    categoryId: 'study',
    activityId: 'exam',
    startTime: new Date(start).getTime(),
    endTime: new Date(start).getTime() + duration * 1000,
    duration,
    ...overrides,
  });
  const actualLogs = [
    createLog('exam-1', '2026-11-02T13:04:00', 5 * 3600 + 36 * 60),
    createLog('exam-2', '2026-11-02T20:14:00', 145 * 60, { isPlanned: false }),
  ];
  const plannedLogs = [
    createLog('plan-1', '2026-11-02T13:05:00', 85 * 60, {
      categoryId: '__timeline_plan__', activityId: '__timeline_plan__', isPlanned: true, linkedTodoId: 'todo-1',
    }),
    createLog('plan-2', '2025-11-02T09:00:00', 90 * 60, {
      categoryId: '__timeline_plan__', activityId: '__timeline_plan__', isPlanned: true,
    }),
    createLog('plan-3', '2024-11-02T07:30:00', 3600, { isPlanned: true }),
  ];
  const renderArchive = (logs: Log[], initialTab: 'timeline' | 'schedule' | 'review' = 'timeline') => renderToStaticMarkup(
    <OnThisDayView
      date={new Date('2026-11-02T12:00:00')}
      logs={logs}
      categories={categories}
      scopes={[]}
      todos={[{ id: 'todo-1', title: '计划中的待办' } as any]}
      dailyReviews={[{
        id: 'review-only', date: '2024-11-02', createdAt: 0, updatedAt: 0,
        summary: '只有回顾的年份', answers: [],
      }]}
      onThisDayEntries={[]}
      onUpdateOnThisDayEntries={() => {}}
      initialTab={initialTab}
    />
  );

  it('renders only actual records and counts them consistently, including archived activities', () => {
    const markup = renderArchive([...actualLogs, ...plannedLogs]);

    expect(markup.match(/<h3[^>]*>考试<\/h3>/g)).toHaveLength(2);
    expect(markup).toContain('2 条记录');
    expect(markup).toContain('481 分钟');
    expect(markup).not.toContain('Unknown Activity');
    expect(markup).not.toContain('计划中的待办');
    expect(markup).not.toContain('13:05');
    expect(markup).not.toContain('2025');
    expect(markup).toContain('2024');
    expect(markup).toContain('这一天有回顾，但没有 log。');
    expect(markup).toContain('过去 2 年的今日记录');
  });

  it('excludes plans from schedule blocks and overlap layout', () => {
    expect(renderArchive([...actualLogs, ...plannedLogs], 'schedule'))
      .toBe(renderArchive(actualLogs, 'schedule'));
  });

  it('preserves reviews in years where all logs are plans', () => {
    expect(renderArchive(plannedLogs, 'review')).toContain('只有回顾的年份');
  });

  it('removes deleted actual records when they disappear from the shared logs', () => {
    const markup = renderArchive([actualLogs[0], ...plannedLogs]);

    expect(markup).toContain('13:04');
    expect(markup).not.toContain('20:14');
    expect(markup).toContain('1 条记录');
    expect(markup).toContain('336 分钟');
  });
});

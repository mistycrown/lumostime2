/**
 * @file useLogForm.test.tsx
 * @input Edited log, gap prefill, drafts and default categories
 * @output Regression checks for first-render form initialization
 * @pos Test (Hook)
 * @updated 2026-11-16: Requires edited records to render their real values on the first paint instead of an empty form.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { Category, Log } from '../types';
import { useLogForm, type LogFormState } from './useLogForm';

const categories: Category[] = [
  {
    id: 'work',
    name: 'Work',
    icon: '',
    themeColor: '#6d8272',
    activities: [{ id: 'reading', name: 'Reading', icon: '', color: '#6d8272' }]
  },
  {
    id: 'life',
    name: 'Life',
    icon: '',
    themeColor: '#a6734f',
    activities: [{ id: 'walk', name: 'Walk', icon: '', color: '#a6734f' }]
  }
];

const log: Log = {
  id: 'record-1',
  categoryId: 'work',
  activityId: 'reading',
  startTime: new Date(2026, 10, 16, 9, 0).getTime(),
  endTime: new Date(2026, 10, 16, 10, 30).getTime(),
  duration: 5400,
  note: 'Existing note',
  linkedTodoId: 'todo-1',
  scopeIds: ['scope-1']
};

const Probe: React.FC<Parameters<typeof useLogForm>[0]> = (props) => {
  const { formState } = useLogForm(props);
  return (
    <span
      data-category={formState.selectedCategoryId}
      data-activity={formState.selectedActivityId}
      data-note={formState.note}
      data-todo={formState.linkedTodoId}
      data-start={formState.currentStartTime}
      data-end={formState.currentEndTime}
    />
  );
};

const renderAttributes = (props: Parameters<typeof useLogForm>[0]) => {
  const html = renderToStaticMarkup(<Probe {...props} />);
  return Object.fromEntries(
    [...html.matchAll(/data-([a-z]+)="([^"]*)"/g)].map((match) => [match[1], match[2]])
  );
};

describe('useLogForm', () => {
  test('renders an edited log with its real values on the first render', () => {
    const attributes = renderAttributes({
      initialLog: log,
      categories,
      todos: [],
      todoCategories: []
    });

    expect(attributes).toMatchObject({
      category: 'work',
      activity: 'reading',
      note: 'Existing note',
      todo: 'todo-1',
      start: String(log.startTime),
      end: String(log.endTime)
    });
  });

  test('applies gap prefill without restoring an unrelated draft', () => {
    const attributes = renderAttributes({
      initialStartTime: log.startTime,
      initialEndTime: log.endTime,
      prefilledData: { categoryId: 'life', activityId: 'walk', linkedTodoId: 'todo-2' },
      categories,
      todos: [],
      todoCategories: [],
      draft: { selectedCategoryId: 'work', selectedActivityId: 'reading', note: 'stale draft' }
    });

    expect(attributes).toMatchObject({
      category: 'life',
      activity: 'walk',
      todo: 'todo-2',
      note: '',
      start: String(log.startTime),
      end: String(log.endTime)
    });
  });

  test('restores a new-log draft while replacing its stale time range', () => {
    const draft: Partial<LogFormState> = {
      selectedCategoryId: 'life',
      selectedActivityId: 'walk',
      note: 'Draft note',
      currentStartTime: 0,
      currentEndTime: 0
    };
    const attributes = renderAttributes({
      initialStartTime: log.startTime,
      initialEndTime: log.endTime,
      categories,
      todos: [],
      todoCategories: [],
      draft
    });

    expect(attributes).toMatchObject({
      category: 'life',
      activity: 'walk',
      note: 'Draft note',
      start: String(log.startTime),
      end: String(log.endTime)
    });
  });
});

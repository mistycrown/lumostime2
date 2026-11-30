/**
 * @file TimelineTodoSidebar.test.ts
 * @updated 2026-11-30: Covers abandoned task families and their dated history.
 * @updated 2026-10-16: Supports dated recurring completion without ending the task series.
 * @input Todo drag movement vectors, scheduled entries, and one-level task hierarchy fixtures
 * @output Regression coverage for sidebar drag intent, marker visibility, and schedule-aware parent-child grouping
 * @pos Test
 * @updated 2026-08-02: Covers recurring todos using a locked completion marker in the Chronicle sidebar.
 * @updated 2026-07-30: Covers category completion filtering and shared hierarchy rendering.
 */
import { describe, expect, test } from 'vitest';
import { Log, TodoItem } from '../types';
import { buildTimelineSidebarCategoryTodoEntries, buildTimelineSidebarTodoEntries, buildTimelineSidebarTodoTreeGroups, isTimelineSidebarTodoCompletionLocked, resolveTodoDragIntent, shouldHideCheckMarkerContent, TODO_DRAG_DISTANCE } from './TimelineTodoSidebar';

describe('resolveTodoDragIntent', () => {
  test('uses a two-pixel threshold before recognizing a direct mobile drag', () => {
    expect(TODO_DRAG_DISTANCE).toBe(2);
  });

  test('starts a plan drag for any leftward movement toward the timeline', () => {
    expect(resolveTodoDragIntent(-16, 4)).toBe('drag');
    expect(resolveTodoDragIntent(-4, 16)).toBe('drag');
  });

  test('keeps rightward movements available for scrolling', () => {
    expect(resolveTodoDragIntent(16, 4)).toBe('scroll');
  });
});

describe('shouldHideCheckMarkerContent', () => {
  test('keeps every current count visible before the target is reached', () => {
    expect(shouldHideCheckMarkerContent(true, false)).toBe(false);
    expect(shouldHideCheckMarkerContent(true, true)).toBe(false);
  });

  test('hides only an empty, incomplete binary marker', () => {
    expect(shouldHideCheckMarkerContent(false, false)).toBe(true);
    expect(shouldHideCheckMarkerContent(false, true)).toBe(false);
  });
});

describe('isTimelineSidebarTodoCompletionLocked', () => {
  test('allows dated recurring completion and locks dates outside the rule', () => {
    expect(isTimelineSidebarTodoCompletionLocked({
      id: 'repeat',
      categoryId: 'cat',
      title: 'Repeat task',
      isCompleted: false,
      recurrenceRule: {
        frequency: 'daily',
        startDate: '2026-08-02'
      }
    }, '2026-08-02')).toBe(false);

    expect(isTimelineSidebarTodoCompletionLocked({
      id: 'repeat', categoryId: 'cat', title: 'Repeat', isCompleted: false,
      recurrenceRule: { frequency: 'daily', startDate: '2026-08-02' }
    }, '2026-08-01')).toBe(true);

    expect(isTimelineSidebarTodoCompletionLocked({
      id: 'ordinary',
      categoryId: 'cat',
      title: 'Ordinary task',
      isCompleted: false
    })).toBe(false);
  });
});

describe('buildTimelineSidebarTodoEntries', () => {
  test('a dated category shows occurrence completion without completing the series', () => {
    const todo: TodoItem = {
      id: 'repeat', categoryId: 'cat', title: 'Repeat', isCompleted: false,
      recurrenceRule: { frequency: 'daily', startDate: '2026-10-01' },
      occurrenceCompletions: { '2026-10-16': { completedAt: '2026-10-16T12:00:00Z' } }
    };
    const entry = buildTimelineSidebarCategoryTodoEntries([todo], 'cat', '2026-10-16')[0];
    expect(entry.primaryKind).toBe('completed');
    expect(entry.todo.isCompleted).toBe(false);
    expect(isTimelineSidebarTodoCompletionLocked(entry.todo, entry.dateKey)).toBe(false);
  });
  test('includes an unfinished pin-only todo once and puts it before dated entries', () => {
    const entries = buildTimelineSidebarTodoEntries([
      { id: 'today', categoryId: 'cat', title: 'Today task', isCompleted: false, scheduledDate: '2026-07-30' },
      { id: 'pinned', categoryId: 'cat', title: 'Pinned task', isCompleted: false, pin: true },
      { id: 'completed-pin', categoryId: 'cat', title: 'Completed pin', isCompleted: true, pin: true }
    ], [], '2026-07-30');

    expect(entries.map((entry) => `${entry.todo.id}:${entry.isPinnedOnly ? 'PIN' : entry.primaryKind}`)).toEqual([
      'pinned:PIN',
      'today:scheduled'
    ]);
  });
});

describe('timeline sidebar list and hierarchy', () => {
  const parent: TodoItem = { id: 'parent', categoryId: 'cat-a', title: 'Parent task', isCompleted: false, scheduledDate: '2026-07-30' };
  const child: TodoItem = { id: 'child', categoryId: 'cat-a', title: 'Child task', isCompleted: false, parentTodoId: 'parent', childOrder: 1 };
  const otherCategory: TodoItem = { id: 'other', categoryId: 'cat-b', title: 'Other task', isCompleted: false };

  test('filters a selected list by category while retaining its subtasks', () => {
    const entries = buildTimelineSidebarCategoryTodoEntries([parent, child, otherCategory], 'cat-a');
    expect(entries.map((entry) => entry.todo.id)).toEqual(['child', 'parent']);

    const groups = buildTimelineSidebarTodoTreeGroups(entries, [parent, child, otherCategory]);
    expect(groups).toHaveLength(1);
    expect(groups[0].parentEntry.todo.id).toBe('parent');
    expect(groups[0].childEntries.map((entry) => entry.todo.id)).toEqual(['child']);
  });


  test('hides completed todos in a specific task list while Today retains same-day completions', () => {
    const completed = { id: 'completed', categoryId: 'cat-a', title: 'Completed', isCompleted: true, completedAt: '2026-07-30T08:00:00' };
    const categoryEntries = buildTimelineSidebarCategoryTodoEntries([parent, child, completed], 'cat-a');
    const todayEntries = buildTimelineSidebarTodoEntries([completed], [], '2026-07-30');

    expect(categoryEntries.map((entry) => entry.todo.id)).toEqual(['child', 'parent']);
    expect(todayEntries.map((entry) => entry.todo.id)).toEqual(['completed']);
  });

  test("adds a scheduled parent's subtasks to the same expandable tree", () => {
    const scheduledEntries = buildTimelineSidebarTodoEntries([parent, child, otherCategory], [], '2026-07-30');
    const groups = buildTimelineSidebarTodoTreeGroups(scheduledEntries, [parent, child, otherCategory], true);
    expect(groups).toHaveLength(1);
    expect(groups[0].parentEntry.todo.id).toBe('parent');
    expect(groups[0].childEntries.map((entry) => entry.todo.id)).toEqual(['child']);
  });

  test('keeps a child-only schedule entry independent without adding its parent', () => {
    const childOnlyEntries = buildTimelineSidebarTodoEntries([
      { ...parent, scheduledDate: undefined },
      { ...child, scheduledDate: '2026-07-30' }
    ], [], '2026-07-30');
    const groups = buildTimelineSidebarTodoTreeGroups(childOnlyEntries, [parent, child], true);

    expect(groups.map((group) => group.parentEntry.todo.id)).toEqual(['child']);
    expect(groups[0].childEntries).toEqual([]);
  });

  test('hides an abandoned parent and its pending children even when they have plans or pins', () => {
    const abandonedAt = '2026-07-30T12:00:00';
    const pending = { ...child, scheduledDate: '2026-07-30', pin: true };
    const done = { ...child, id: 'done-child', isCompleted: true, completedAt: '2026-07-30T08:00:00' };
    const todos = [{ ...parent, abandonedAt }, pending, done];
    const startTime = new Date('2026-07-30T09:00:00').getTime();
    const logs: Log[] = [{ id: 'plan', categoryId: 'plan', activityId: 'plan', startTime,
      endTime: startTime + 3600000, duration: 3600, isPlanned: true, linkedTodoId: parent.id }];

    expect(buildTimelineSidebarTodoEntries(todos, logs, '2026-07-30').map((entry) => entry.todo.id)).toEqual([done.id]);
    expect(buildTimelineSidebarCategoryTodoEntries(todos, 'cat-a')).toEqual([]);
    expect(buildTimelineSidebarCategoryTodoEntries([parent, pending, done], 'cat-a').map((entry) => entry.todo.id))
      .toEqual([child.id, parent.id]);
  });

  test('expanding a scheduled parent only adds children that have not been abandoned', () => {
    const abandoned = { ...child, id: 'abandoned-child', abandonedAt: '2026-07-30T12:00:00' };
    const todos = [parent, child, abandoned];
    const entries = buildTimelineSidebarTodoEntries(todos, [], '2026-07-30');
    const groups = buildTimelineSidebarTodoTreeGroups(entries, todos, true);
    expect(groups[0].childEntries.map((entry) => entry.todo.id)).toEqual([child.id]);
  });
});

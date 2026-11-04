/**
 * @file assistantPlanActions.test.ts
 * @input Synthetic virtual Plan blocks, actual logs and assistant edit/create actions
 * @output Regression coverage for bulk rescheduling and arrangement rollback
 * @pos Service test
 * @updated 2026-11-04: Covers cross-date edits, invalid ranges, recurring metadata and mixed-result undo.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Log, TodoItem } from '../types';
import {
  assistantActionExecutor, getPlannedArrangementActions, rollbackPlannedArrangement,
  type AssistantActionExecutionContext
} from './assistantActionExecutor';

const todo: TodoItem = {
  id: 'todo', title: '写论文', categoryId: 'projects', isCompleted: false,
  isProgress: true, progressTrackingMode: 'manual', completedUnits: 3
};
const timestamp = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime();
const plan = (id = 'plan'): Log => ({
  id, categoryId: '__timeline_plan__', activityId: '__timeline_plan__',
  title: '计划 · 写论文', isPlanned: true, linkedTodoId: todo.id, note: '原备注',
  startTime: timestamp('2026-11-04', '09:00'), endTime: timestamp('2026-11-04', '10:00'), duration: 3600,
  planSource: 'recurrence-auto', plannedOccurrenceDate: '2026-11-04'
});
const context = (logs: Log[] = [plan()]): AssistantActionExecutionContext => ({
  defaultDateKey: '2026-11-04', logs, todos: [todo], categories: [], scopes: [],
  todoCategories: [], autoApplyAutoLinkRules: false, autoLinkRules: []
});

beforeEach(() => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  } });
});

describe('assistant Plan rescheduling', () => {
  it('moves virtual blocks across dates without activity dictionaries and preserves metadata/progress', () => {
    const original = plan();
    const result = assistantActionExecutor.applyEditLogToolCalls(context([original]), [{
      toolName: 'edit_log', args: { logId: original.id, patch: { date: '2026-11-05', startTime: '14:00', endTime: '15:30' } }
    }]);
    expect(result.actions[0].status).toBe('applied');
    expect(result.nextLogs[0]).toEqual({
      ...original, startTime: timestamp('2026-11-05', '14:00'), endTime: timestamp('2026-11-05', '15:30'), duration: 5400
    });
    expect(result.nextTodos).toEqual([todo]);
    const undone = rollbackPlannedArrangement(result.actions, result.nextLogs, result.nextTodos);
    expect(undone.logs).toEqual([original]);
    expect(undone.todos).toEqual([todo]);
  });

  it('changes only the date when moving a block to tomorrow and allows explicit note clearing', () => {
    const original = plan();
    const result = assistantActionExecutor.applyEditLogToolCalls(context([original]), [{
      toolName: 'edit_log', args: { logId: original.id, patch: { date: '2026-11-05', note: null } }
    }]);
    expect(result.nextLogs[0]).toMatchObject({
      startTime: timestamp('2026-11-05', '09:00'), endTime: timestamp('2026-11-05', '10:00'), note: ''
    });
  });

  it.each([
    { startTime: '16:00', endTime: '15:00' },
    { startTime: '15:00', endTime: '15:00' },
    { startTime: '25:00' },
    { date: '2026-02-31' }
  ])('leaves an invalid Plan unchanged: %j', (patch) => {
    const original = plan();
    const result = assistantActionExecutor.applyEditLogToolCalls(context([original]), [{
      toolName: 'edit_log', args: { logId: original.id, patch }
    }]);
    expect(result.actions[0].status).toBe('failed');
    expect(result.nextLogs).toEqual([original]);
  });

  it('applies a batch with isolated failures and restores successive edits in reverse order', () => {
    const original = plan();
    const result = assistantActionExecutor.applyEditLogToolCalls(context([original]), [
      { toolName: 'edit_log', args: { logId: 'plan', patch: { startTime: '14:00', endTime: '15:00' } } },
      { toolName: 'edit_log', args: { logId: 'missing', patch: { startTime: '14:00' } } },
      { toolName: 'edit_log', args: { logId: 'plan', patch: { date: '2026-11-05' } } }
    ]);
    expect(result.actions.map((action) => action.status)).toEqual(['applied', 'failed', 'applied']);
    const undone = rollbackPlannedArrangement(result.actions, result.nextLogs, result.nextTodos);
    expect(undone.logs).toEqual([original]);
    expect(undone.undoneActionIds).toHaveLength(2);
  });

  it('undoes only Plan effects in a mixed creation batch, preserving todos and actual logs', () => {
    const base = context([]);
    const created = assistantActionExecutor.applyPlannedLogToolCalls(base, ['09:00', '14:00'].map((startTime) => ({
      toolName: 'create_planned_log', args: { todoId: todo.id, date: '2026-11-04', startTime, endTime: startTime === '09:00' ? '10:00' : '15:00' }
    })));
    const actual = { ...plan('actual'), isPlanned: false };
    const actions = [...created.actions, {
      actionId: 'create-todo', kind: 'create_todo' as const, status: 'applied' as const,
      snapshot: { todoId: todo.id, title: todo.title, categoryId: 'projects', categoryName: '', defaultScopeIds: [], defaultScopeNames: [] }
    }];
    const undone = rollbackPlannedArrangement(actions, [...created.nextLogs, actual], [todo]);
    expect(undone.logs).toEqual([actual]);
    expect(undone.todos).toEqual([todo]);
    expect(undone.undoneActionIds).toEqual(created.actions.map((action) => action.actionId));
    expect(getPlannedArrangementActions(actions.map((action) => ({ ...action, status: 'undone' })))).toEqual([]);
  });

  it('preserves converted actual blocks and does not resurrect a deleted edit target', () => {
    const created = assistantActionExecutor.applyPlannedLogToolCalls(context([]), [{
      toolName: 'create_planned_log', args: { todoId: todo.id, date: '2026-11-04', startTime: '09:00', endTime: '10:00' }
    }]);
    const converted = { ...created.nextLogs[0], isPlanned: false };
    expect(rollbackPlannedArrangement(created.actions, [converted], [todo]).logs).toEqual([converted]);
    expect(rollbackPlannedArrangement(created.actions, [converted], [todo]).undoneActionIds).toEqual([]);
    const edited = assistantActionExecutor.applyEditLogToolCalls(context(), [{
      toolName: 'edit_log', args: { logId: 'plan', patch: { date: '2026-11-05' } }
    }]);
    expect(rollbackPlannedArrangement(edited.actions, [], [todo]).logs).toEqual([]);
  });
});

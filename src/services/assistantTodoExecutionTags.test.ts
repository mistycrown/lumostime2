/**
 * @file assistantTodoExecutionTags.test.ts
 * @input Task writes, execution library edits and assistant dictionary serialization
 * @output Regression coverage for task execution-tag create/update/remove and rollback
 * @pos Service test
 * @updated 2026-11-18: Covers library identity, independent child labels, atomic rejection and unchanged library storage.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { SETTINGS_KEYS } from '../constants/storageKeys';
import type { TodoExecutionTag, TodoItem } from '../types';
import { DEFAULT_EXECUTION_LIBRARY, deleteExecutionTag } from '../utils/todoExecutionLibrary';
import { normalizeAITodoExecutionTags } from '../utils/aiTodoExecutionTagUtils';
import { assistantActionExecutor, rollbackAppliedChatActions, type AssistantActionExecutionContext } from './assistantActionExecutor';
import { assistantContextBuilder } from './assistantContextBuilder';

const home: TodoExecutionTag = { id: 'scene:home', name: '家里', group: 'scene', source: 'preset' };
const low: TodoExecutionTag = { id: 'energy:low', name: '低精力', group: 'energy', source: 'preset' };
const high: TodoExecutionTag = { id: 'energy:high', name: '高精力', group: 'energy', source: 'preset' };
const baseContext = (todos: TodoItem[] = []): AssistantActionExecutionContext => ({
  defaultDateKey: '2026-11-18', todos, logs: [], categories: [], scopes: [], todoCategories: [],
  autoApplyAutoLinkRules: false, autoLinkRules: []
});
const task: TodoItem = { id: 'task', title: '整理报告', categoryId: '__virtual_quick__', kind: 'quick',
  isCompleted: false, note: '保留备注', executionTags: [low, home] };

describe('assistant task execution labels', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); }
    } });
  });

  it('creates a task and child with independent tags even when child dates are stripped', () => {
    const result = assistantActionExecutor.applyTodoToolCalls(baseContext(), [{ toolName: 'create_todo', args: {
      title: '整理报告', kind: 'quick', categoryId: '__virtual_quick__', executionTags: [low, home],
      subtasks: [{ title: '检查错字', executionTags: [high], scheduledDate: '2026-12-01' }]
    } }], '整理报告并拆分子任务');
    expect(result.actions[0]).toMatchObject({ status: 'applied', snapshot: { executionTags: [low, home] } });
    expect(result.nextTodos.find((todo) => !todo.parentTodoId)?.executionTags).toEqual([low, home]);
    const child = result.nextTodos.find((todo) => todo.parentTodoId);
    expect(child?.executionTags).toEqual([high]);
    expect(child?.scheduledDate).toBeUndefined();
    expect(rollbackAppliedChatActions(result.actions, [], result.nextTodos).todos).toEqual([]);
  });

  it('adds, replaces, removes and clears labels while preserving other fields and supporting undo', () => {
    const update = (current: TodoItem[], executionTags: TodoExecutionTag[] | null) => assistantActionExecutor.applyTodoUpdateToolCalls(
      baseContext(current), [{ toolName: 'update_todo', args: { todoId: task.id, patch: { executionTags } } }]
    );
    const added = update([task], [low, home, { id: 'time:evening', name: '晚上', group: 'time', source: 'preset' }]);
    expect(added.nextTodos[0].executionTags).toHaveLength(3);
    const replaced = update(added.nextTodos, [...added.nextTodos[0].executionTags!, high]);
    expect(replaced.nextTodos[0].executionTags?.map((tag) => tag.id)).toEqual(['scene:home', 'time:evening', 'energy:high']);
    const removed = update(replaced.nextTodos, [high]);
    expect(removed.nextTodos[0]).toMatchObject({ executionTags: [high], note: task.note, title: task.title });
    for (const value of [[], null]) {
      const cleared = update(removed.nextTodos, value);
      expect(cleared.actions[0].status).toBe('applied');
      expect(cleared.nextTodos[0].executionTags).toEqual([]);
      expect(rollbackAppliedChatActions(cleared.actions, [], cleared.nextTodos).todos).toEqual(removed.nextTodos);
    }
    const unrelated = assistantActionExecutor.applyTodoUpdateToolCalls(baseContext([task]), [{ toolName: 'update_todo',
      args: { todoId: task.id, patch: { note: '新的备注' } } }]);
    expect(unrelated.nextTodos[0].executionTags).toEqual(task.executionTags);
    expect(localStorage.getItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY)).toBeNull();
  });

  it('creates and updates an existing parent’s child without changing parent tags', () => {
    const parent: TodoItem = { ...task, kind: 'project' };
    const created = assistantActionExecutor.applyCreateSubtaskToolCalls(baseContext([parent]), [{ toolName: 'create_subtask',
      args: { parentTodoId: parent.id, title: '检查错字', executionTags: [high] } }], '拆一个子任务');
    const child = created.nextTodos.find((todo) => todo.parentTodoId)!;
    expect(child.executionTags).toEqual([high]);
    expect(created.actions[0]).toMatchObject({ status: 'applied', snapshot: { executionTags: [high] } });
    const changed = assistantActionExecutor.applyTodoUpdateToolCalls(baseContext(created.nextTodos), [{ toolName: 'update_todo',
      args: { todoId: child.id, patch: { executionTags: [home] } } }]);
    expect(changed.nextTodos.find((todo) => todo.id === child.id)?.executionTags).toEqual([home]);
    expect(changed.nextTodos.find((todo) => todo.id === parent.id)?.executionTags).toEqual(parent.executionTags);
    expect(rollbackAppliedChatActions(changed.actions, [], changed.nextTodos).todos).toEqual(created.nextTodos);
  });

  it('uses renamed library tags and category assignments rather than stale model names', () => {
    const renamed = { ...home, name: '在家', categoryId: 'custom' };
    const library = { ...DEFAULT_EXECUTION_LIBRARY, tags: [renamed] };
    localStorage.setItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY, JSON.stringify(library));
    const stored = localStorage.getItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY);
    const result = assistantActionExecutor.applyTodoUpdateToolCalls(baseContext([task]), [{ toolName: 'update_todo',
      args: { todoId: task.id, patch: { executionTags: [home] } } }]);
    expect(result.nextTodos[0].executionTags).toEqual([renamed]);
    expect(localStorage.getItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY)).toBe(stored);
  });

  it('rejects deleted or unknown labels atomically, including a parent-child create bundle', () => {
    localStorage.setItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY, JSON.stringify(deleteExecutionTag(DEFAULT_EXECUTION_LIBRARY, home.id)));
    const invalid = [{ ...home }, { id: 'unknown', name: '不存在', group: 'custom', source: 'user' } satisfies TodoExecutionTag];
    for (const tag of invalid) {
      const result = assistantActionExecutor.applyTodoUpdateToolCalls(baseContext([task]), [{ toolName: 'update_todo',
        args: { todoId: task.id, patch: { title: '不能部分应用', executionTags: [tag] } } }]);
      expect(result.actions[0].status).toBe('failed');
      expect(result.nextTodos).toEqual([task]);
    }
    const bundle = assistantActionExecutor.applyTodoToolCalls(baseContext(), [{ toolName: 'create_todo', args: {
      title: '不能留下主任务', kind: 'quick', categoryId: '__virtual_quick__', subtasks: [{ title: '子任务', executionTags: [home] }]
    } }]);
    expect(bundle.actions[0].status).toBe('failed');
    expect(bundle.nextTodos).toEqual([]);
  });

  it('supplies unused and custom library labels in JSON and compact dictionaries without deleted tags', () => {
    const custom: TodoExecutionTag = { id: 'custom:commute', name: '通勤可做', group: 'custom', source: 'user', categoryId: 'custom' };
    localStorage.setItem(SETTINGS_KEYS.TODO_EXECUTION_LIBRARY, JSON.stringify({
      ...deleteExecutionTag(DEFAULT_EXECUTION_LIBRARY, home.id), tags: [...DEFAULT_EXECUTION_LIBRARY.tags, custom]
    }));
    const context = assistantContextBuilder.buildDictionaryContext({ todos: [task] });
    expect(context.todoExecutionTags).toContainEqual(custom);
    expect(context.todoExecutionTags).toContainEqual(high);
    expect(context.todoExecutionTags?.some((tag) => tag.id === home.id)).toBe(false);
    const digest = assistantContextBuilder.buildDictionaryDigest(context);
    expect(digest).toContain('[TodoExecutionCategories]');
    expect(digest).toContain('[TodoExecutionTags]');
    expect(digest).toContain('通勤可做');
  });

  it('rejects malformed replacements instead of treating them as a clear request', () => {
    for (const value of ['家里', {}, [null], [{ name: '家里' }], [home, { id: 'broken' }]]) {
      expect(() => normalizeAITodoExecutionTags(value)).toThrow('执行标签');
    }
    expect(normalizeAITodoExecutionTags([home, home, low, high])).toEqual([home, high]);
  });
});

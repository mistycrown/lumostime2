/**
 * @file todoParentUnlinkHarness.tsx
 * @updated 2026-11-15: Verifies independent recurring occurrence actions and the shared quick-action contract.
 * @input Real quick-actions/detail components, save normalization and isolated todo records
 * @output Promotion, autosave, inheritance and parent-progress interaction checks
 * @pos Test (Renderer)
 * @updated 2026-11-04: Exercises both promotion entry points without reading user data.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TodoQuickActionsModal } from '../TodoQuickActionsModal';
import { TodoDetailModal } from '../TodoDetailModal';
import { useTodoQuickActions } from '../../hooks/useTodoQuickActions';
import { buildTodoTreeItems, normalizeTodoHierarchy, syncDirectChildTodosWithParent } from '../../utils/todoHierarchyUtils';
import { syncSubtaskProgressToParentTodos } from '../../utils/todoProgressUtils';
import type { TodoItem } from '../../types';

const root = createRoot(document.getElementById('root')!);
const delay = () => new Promise((resolve) => setTimeout(resolve, 100));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const noop = () => {};
const parent: TodoItem = { id: 'parent', title: '准备项目答辩', categoryId: 'work', isCompleted: false,
  progressTrackingMode: 'subtasks', linkedCategoryId: 'research', linkedActivityId: 'writing', defaultScopeIds: ['study'] };
const child: TodoItem = { id: 'child', title: '整理参考文献', categoryId: 'stale', isCompleted: false,
  parentTodoId: 'parent', childOrder: 3, note: '保留任务备注', scheduledDate: '2099-12-30', deadlineDate: '2099-12-31',
  reminders: { scheduledDate: { daysBefore: 0, time: '09:30' } }, pin: true,
  isProgress: true, progressTrackingMode: 'manual', totalAmount: 10, unitAmount: 1, completedUnits: 4 };
const sibling: TodoItem = { id: 'sibling', title: '完成汇报提纲', categoryId: 'work', isCompleted: true, parentTodoId: 'parent' };
const categories = [{ id: 'work', name: '工作', icon: '📓' }, { id: 'stale', name: '其他', icon: '📚' }];
let currentTodos: TodoItem[] = [];
let replaceTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
let actions: ReturnType<typeof useTodoQuickActions>;
let saveCount = 0;

const Probe = ({ detail }: { detail: boolean }) => {
  const [todos, setTodos] = useState(() => syncSubtaskProgressToParentTodos([parent, child, sibling]));
  currentTodos = todos;
  replaceTodos = setTodos;
  const save = (todo: TodoItem) => {
    saveCount++;
    if (saveCount > 30) throw new Error('Unexpected autosave loop');
    setTodos((previous) => {
      const normalized = normalizeTodoHierarchy(todo, previous);
      let next = previous.map((item) => item.id === todo.id ? normalized : item);
      if (!normalized.parentTodoId) next = syncDirectChildTodosWithParent(next, normalized);
      return syncSubtaskProgressToParentTodos(next);
    });
  };
  actions = useTodoQuickActions({ todos, onSaveTodo: save, onEditTodo: noop, onDeleteTodo: noop });
  return detail ? <TodoDetailModal initialTodo={child} currentCategory={categories[1]} displayMode="page"
    todos={todos} todoCategories={categories} categories={[]} scopes={[]} logs={[]} onSave={save} onClose={noop} />
    : <TodoQuickActionsModal isOpen={Boolean(actions.quickActionTodo)} todo={actions.quickActionTodo}
      todos={todos} todoCategories={categories} onMoveDate={noop} onSelectDate={noop} onClearDate={noop}
      onOpenDetail={noop} onComplete={noop} onUndoComplete={noop} onTogglePin={noop} onDuplicate={noop}
      onEditMaybeDates={noop} onSkipNextRecurrence={noop} onRescheduleOccurrence={noop} onMoveCategory={noop}
      onDelete={noop} onClose={actions.closeQuickActions} onLinkParent={actions.handleQuickActionLinkParent}
      onUnlinkParent={actions.handleQuickActionUnlinkParent} />;
};
const button = (label: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
  .find((element) => element.textContent?.trim() === label);
const click = async (label: string) => { const target = button(label); check(target, `Missing button: ${label}`); target!.click(); await delay(); };
const open = async (detail: boolean) => {
  root.render(null); await delay(); saveCount = 0;
  root.render(<Probe detail={detail} />); await delay();
  if (!detail) { actions.openQuickActions(child); await delay(); }
};
const verifyPromotion = () => {
  const todo = currentTodos.find((item) => item.id === child.id)!;
  check(!todo.parentTodoId && todo.childOrder === undefined, 'Parent linkage survived promotion');
  check(todo.categoryId === 'work' && todo.linkedActivityId === 'writing' && todo.defaultScopeIds?.[0] === 'study', 'Inherited data lost');
  check(todo.scheduledDate === child.scheduledDate && todo.deadlineDate === child.deadlineDate && todo.pin, 'Schedule or pin lost');
  check(todo.reminders?.scheduledDate?.time === '09:30' && todo.completedUnits === 4 && todo.totalAmount === 10, 'Reminder or progress lost');
  const oldParent = currentTodos.find((item) => item.id === parent.id)!;
  check(oldParent.totalAmount === 1 && oldParent.completedUnits === 1, 'Old parent progress did not recalculate');
  check(buildTodoTreeItems(currentTodos).some((item) => item.todo.id === child.id), 'Promoted task missing from root list');
  check(currentTodos.find((item) => item.id === sibling.id)?.parentTodoId === parent.id, 'Sibling detached unexpectedly');
};

const run = async () => {
  const passed: string[] = [];
  await open(false);
  replaceTodos((todos) => todos.map((todo) => todo.id === child.id ? { ...todo, note: '打开后更新的备注' } : todo));
  await delay();
  await click('独立为主任务');
  verifyPromotion();
  check(currentTodos.find((item) => item.id === child.id)?.note === '打开后更新的备注', 'Quick action overwrote latest data');
  check(!button('独立为主任务'), 'Quick sheet did not close');
  passed.push('Quick shortcut uses latest saved data, closes, updates root list and old parent progress');

  await open(false);
  replaceTodos((todos) => todos.filter((todo) => todo.id !== child.id)); await delay();
  await click('独立为主任务');
  check(!currentTodos.some((todo) => todo.id === child.id) && saveCount === 0, 'Deleted task was resurrected');
  passed.push('Deleted subtask cannot be resurrected by stale quick actions');

  await open(true);
  check(button('独立为主任务'), 'Detail timeline header lacks promotion');
  await click('细节');
  const note = document.querySelector<HTMLTextAreaElement>('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, '详情编辑后保留的备注');
  note.dispatchEvent(new Event('input', { bubbles: true })); await delay();
  await click('独立为主任务');
  verifyPromotion();
  check(currentTodos.find((todo) => todo.id === child.id)?.note === '详情编辑后保留的备注', 'Detail edit lost');
  check(!button('独立为主任务') && button('子任务'), 'Detail did not become a root editor in place');
  const saved = saveCount; await delay(); await delay();
  check(saveCount === saved, 'Autosave did not settle after promotion');
  replaceTodos((todos) => syncDirectChildTodosWithParent(todos, { ...parent, categoryId: 'stale', linkedActivityId: 'changed' }));
  await delay(); verifyPromotion();
  await click('时间线'); await click('细节');
  check(!currentTodos.find((todo) => todo.id === child.id)?.parentTodoId, 'Tab change restored parent');
  passed.push('Detail keeps edits and inherited data, unlocks root controls, and settles autosave without relinking');
  return passed;
};

(window as any).__todoUnlinkHarness = { run, prepare: async (detail: boolean) => { await open(detail); await document.fonts.ready; } };

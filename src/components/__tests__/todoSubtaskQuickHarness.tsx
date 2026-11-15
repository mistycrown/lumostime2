/**
 * @file todoSubtaskQuickHarness.tsx
 * @updated 2026-11-15: Verifies independent recurring occurrence actions and the shared quick-action contract.
 * @input Real quick-actions hook/panel, isolated task state and browser events
 * @output Continuous subtask entry checks and desktop/mobile screenshot fixtures
 * @pos Test (Todo quick subtasks)
 * @updated 2026-11-03: Verifies append-only saves, IME, drafts, terminal groups, focus/back and keyboard bounds.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TodoQuickActionsModal } from '../TodoQuickActionsModal';
import { useTodoQuickActions } from '../../hooks/useTodoQuickActions';
import { normalizeTodoHierarchy, syncDirectChildTodosWithParent } from '../../utils/todoHierarchyUtils';
import { syncSubtaskProgressToParentTodos } from '../../utils/todoProgressUtils';
import { runRegisteredHardwareBackHandler } from '../../utils/hardwareBackHandlerStack';
import type { TodoItem } from '../../types';

const root = createRoot(document.getElementById('root')!);
const delay = () => new Promise((resolve) => setTimeout(resolve, 80));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const parent: TodoItem = { id: 'parent', title: '准备项目答辩', categoryId: 'work', isCompleted: false,
  progressTrackingMode: 'subtasks', linkedCategoryId: 'research', linkedActivityId: 'writing', defaultScopeIds: ['study'] };
let currentTodos: TodoItem[] = [];
let actions: ReturnType<typeof useTodoQuickActions>;
let replaceTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
const noop = () => {};

const App = ({ initial }: { initial: TodoItem[] }) => {
  const [todos, setTodos] = useState(initial);
  replaceTodos = setTodos;
  currentTodos = todos;
  const save = (todo: TodoItem) => setTodos((previous) => {
    const normalized = normalizeTodoHierarchy(todo, previous);
    const next = previous.some((item) => item.id === todo.id)
      ? previous.map((item) => item.id === todo.id ? normalized : item) : [...previous, normalized];
    return syncSubtaskProgressToParentTodos(syncDirectChildTodosWithParent(next, normalized));
  });
  actions = useTodoQuickActions({ todos, onSaveTodo: save, onEditTodo: noop, onDeleteTodo: noop });
  return <TodoQuickActionsModal isOpen={Boolean(actions.quickActionTodo)} todo={actions.quickActionTodo}
    todos={todos} todoCategories={[{ id: 'work', name: '工作', icon: '📓' }]} onSaveTodo={actions.handleQuickActionSaveTodo}
    onMoveDate={noop} onSelectDate={noop} onClearDate={noop} onOpenDetail={noop} onComplete={noop}
    onUndoComplete={noop} onTogglePin={noop} onEditMaybeDates={noop} onSkipNextRecurrence={noop}
    onRescheduleOccurrence={noop} onMoveCategory={noop} onDelete={noop} onClose={actions.closeQuickActions}
    onForceClose={() => actions.closeQuickActions(true)} />;
};
const button = (label: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
  .find((element) => element.getAttribute('aria-label') === label || element.textContent?.trim() === label);
const click = async (label: string) => { const target = button(label); check(target, `Missing button: ${label}`); target!.click(); await delay(); };
const input = () => document.querySelector<HTMLInputElement>('[aria-label="子任务标题"]')!;
const type = async (value: string) => {
  const element = input(); check(element, 'Missing title input'); element.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true })); await delay();
};
const enter = async (isComposing = false) => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing })); await delay(); };
const bounds = () => {
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!.getBoundingClientRect();
  const field = input().getBoundingClientRect();
  check(dialog.left >= 0 && dialog.right <= innerWidth && dialog.top >= 0 && dialog.bottom <= innerHeight, 'Panel exceeds viewport');
  check(field.top >= dialog.top && field.bottom <= dialog.bottom, 'Composer exceeds panel');
};
const open = async (children: TodoItem[] = []) => {
  root.render(null); await delay(); root.render(<App initial={[parent, ...children]} />); await delay();
  actions.openQuickActions(parent); await delay(); await click('添加子任务' + (children.length ? children.length : ''));
};
const fixtures = (): TodoItem[] => [
  { id: 'active', categoryId: 'work', parentTodoId: parent.id, childOrder: 1, title: '整理实验结果', isCompleted: false },
  { id: 'done', categoryId: 'work', parentTodoId: parent.id, childOrder: 2, title: '确认答辩时间', isCompleted: true, completedAt: '2026-11-02T10:00:00Z' },
  { id: 'abandoned', categoryId: 'work', parentTodoId: parent.id, childOrder: 3, title: '制作备用演示视频', isCompleted: false, abandonedAt: '2026-11-02T10:00:00Z' }
];
const run = async () => {
  await document.fonts.load('16px VerifiedChinese', '子任务准备项目答辩');
  check(document.fonts.check('16px VerifiedChinese'), 'Verified Chinese font unavailable');
  await open();
  check(document.activeElement === input(), 'Empty parent did not focus composer');
  check(button('添加')?.disabled, 'Blank input can be saved'); await enter();
  check(currentTodos.length === 1, 'Blank Enter created a task');
  await type('整理实验结果'); await enter(true);
  check(currentTodos.length === 1 && input().value === '整理实验结果', 'IME selection submitted a task');
  await enter();
  check(currentTodos.length === 2 && input().value === '' && document.activeElement === input(), 'First append did not retain focus/clear title');
  await type('制作答辩幻灯片'); await click('添加');
  check(currentTodos.length === 3 && currentTodos[1].childOrder === 1 && currentTodos[2].childOrder === 2, 'Consecutive append lost siblings/order');
  check(currentTodos[2].linkedActivityId === 'writing' && currentTodos[2].defaultScopeIds?.[0] === 'study', 'Parent inheritance missing');
  check(currentTodos[0].totalAmount === 2, 'Parent automatic progress did not refresh');
  await type('尚未提交的草稿'); await click('返回快捷操作');
  check(button('添加子任务2'), 'Updated shortcut count missing');
  check(document.activeElement === button('添加子任务2'), 'Return focus not restored');
  await click('添加子任务2'); check(input().value === '尚未提交的草稿', 'Draft lost on return');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await delay();
  check(button('添加子任务2'), 'Escape closed whole quick-actions flow');
  await click('添加子任务2'); check(runRegisteredHardwareBackHandler(), 'Android back was not handled'); await delay();
  check(button('添加子任务2'), 'Android back closed the parent sheet');
  actions.closeQuickActions(true); await delay(); actions.openQuickActions(currentTodos[0]); await delay(); await click('添加子任务2');
  check(input().value === '', 'Draft leaked to a new quick-actions session');
  await open(fixtures());
  check(!document.body.textContent?.includes('确认答辩时间') && !document.body.textContent?.includes('制作备用演示视频'), 'Terminal children were not collapsed');
  await click('已完成 1 项已放弃 1 项');
  check(document.body.textContent?.includes('确认答辩时间') && document.body.textContent?.includes('制作备用演示视频'), 'Terminal group did not expand');
  await type('补充步骤'); await enter();
  check(currentTodos.length === 5 && currentTodos[4].childOrder === 4, 'Existing completed/abandoned children were replaced');
  replaceTodos((previous) => previous.map((todo) => todo.id === parent.id ? { ...todo, categoryId: 'updated', linkedActivityId: 'reading' } : todo)); await delay();
  await type('使用最新关联'); await enter();
  check(currentTodos.at(-1)?.categoryId === 'updated' && currentTodos.at(-1)?.linkedActivityId === 'reading', 'Creation used a stale parent');
  replaceTodos((previous) => previous.filter((todo) => todo.id !== parent.id)); await delay();
  check(!input() && !button('添加子任务'), 'Deleted parent kept composer active');
  const many = Array.from({ length: 25 }, (_, index) => ({ ...fixtures()[0], id: `step-${index}`, childOrder: index, title: `已有步骤 ${index + 1}` }));
  await open(many); await type('追加的最后一个步骤'); await enter(); bounds();
  const last = document.querySelector<HTMLElement>(`[data-subtask-id="${currentTodos.at(-1)!.id}"]`)!.getBoundingClientRect();
  const list = document.querySelector<HTMLElement>('[aria-label="已有子任务"]')!.getBoundingClientRect();
  check(last.top >= list.top - 1 && last.bottom <= list.bottom + 1, 'Appended row not scrolled into view');
  const tabbables = document.querySelectorAll<HTMLButtonElement | HTMLInputElement>('[role="dialog"] button:not(:disabled), [role="dialog"] input');
  tabbables[0].focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  check(document.activeElement === tabbables[tabbables.length - 1], 'Focus escaped panel');
  return ['Empty entry, blank guard and IME-safe Enter', 'Continuous saves, inheritance, sibling order and progress',
    'Retained drafts, session reset and return focus', 'Escape and Android back return to quick actions',
    'Existing terminal children, current-parent updates and deletion', 'Long-list append visibility, fixed composer and focus containment'];
};
const prepare = async (keyboard = false) => {
  await open(fixtures()); await type('补充现场演示环节');
  if (keyboard) {
    const viewport = window.visualViewport;
    check(viewport, 'Visual viewport unavailable');
    Object.defineProperty(viewport, 'height', { configurable: true, value: 400 });
    viewport!.dispatchEvent(new Event('resize')); await delay();
    check(input().getBoundingClientRect().bottom < 400, 'Composer is covered by simulated keyboard');
  }
  bounds();
};
(window as any).__todoSubtaskHarness = { run, prepare };

/**
 * @file todoWebViewRendererHarness.tsx
 * @input Real TodoView, reduced-effects flag and a long scheduled task list
 * @output Renderer checks for readable rows, scrolling, view switching and swipe recovery
 * @pos Test (Android WebView compatibility)
 * @updated 2026-11-13: Exercises background compositing and todo gestures at mobile and desktop widths.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TodoView } from '../../views/TodoView';
import { formatDateKey } from '../../utils/todoScheduleUtils';
import type { TodoItem } from '../../types';

const root = createRoot(document.getElementById('root')!);
const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const today = formatDateKey(new Date());
const todos: TodoItem[] = Array.from({ length: 24 }, (_, index) => ({
  id: `todo-${index}`, categoryId: 'study', title: index === 0 ? '古诗词背诵' : `学习任务 ${index + 1}`,
  isCompleted: index === 23, scheduledDate: today,
  recurrenceRule: index === 0 ? { frequency: 'daily', startDate: today } : undefined
}));
let toggled = '';
const noop = () => {};
const mount = async (mode: 'loose' | 'compact' = 'loose') => {
  localStorage.setItem('todoScreenMode', 'list');
  localStorage.setItem('todoViewMode', mode);
  localStorage.setItem('todoShowCompleted', 'true');
  root.render(<div key={`${mode}-${Date.now()}`} className="app-workspace h-screen">
    <aside className="desktop-navigation" />
    <main className="app-workspace-stage h-full">
    <TodoView todos={todos} logs={[]} categories={[{ id: 'study', name: '学习', icon: '📚' }]}
      activityCategories={[]} scopes={[]} onToggleTodo={(id) => { toggled = id; }} onEditTodo={noop}
      onAddTodo={noop} onStartFocus={noop} onDuplicateTodo={noop} onSaveTodo={noop} onDeleteTodo={noop} />
    </main>
  </div>);
  await delay(300);
  await document.fonts.ready;
};
const foregrounds = () => Array.from(document.querySelectorAll<HTMLElement>('.desktop-todo-item > .z-10'));
const assertRows = (reduced: boolean) => {
  const rows = foregrounds();
  check(rows.length === todos.length, `Missing scheduled task rows: ${rows.length}/${todos.length}; ${document.querySelector('#todo-content')?.textContent?.slice(0, 200)}`);
  for (const row of rows) {
    const rect = row.getBoundingClientRect();
    check(rect.width > 100 && rect.height >= 55, `Task collapsed or clipped horizontally: ${rect.width}x${rect.height}; ${row.parentElement?.dataset.viewMode}; viewport ${innerWidth}`);
    check(getComputedStyle(row).transform === 'none', 'Idle task retains a transform layer');
    if (reduced) check(getComputedStyle(row).backdropFilter === 'none', 'Mobile task retains backdrop blur');
  }
  const entries = document.querySelector<HTMLElement>('.desktop-todo-entries')!;
  const rect = entries.getBoundingClientRect();
  check(rect.height > 100 && rect.bottom <= innerHeight + 1, 'Task scroll area exceeds viewport');
  check(document.documentElement.scrollWidth <= innerWidth, 'Page overflows horizontally');
  if (innerWidth < 1024) {
    const first = rows[0].getBoundingClientRect();
    check(first.top >= rect.top && first.top < rect.top + 60, 'Blank gap before the first task');
    check(document.elementFromPoint(first.left + first.width / 2, first.top + 20)?.closest('.desktop-todo-item'), 'First task is covered by another surface');
  }
  if (reduced) {
    check(getComputedStyle(document.querySelector('.todo-page-background-image')!).transform === 'none', 'Background retains a forced 3D layer');
  }
};

const run = async (reduced: boolean) => {
  await mount();
  assertRows(reduced);
  if (!reduced) check(getComputedStyle(foregrounds()[0]).backdropFilter !== 'none', 'Desktop blur was lost');
  const entries = document.querySelector<HTMLElement>('.desktop-todo-entries')!;
  entries.scrollTop = entries.scrollHeight;
  await delay();
  check(entries.scrollTop > 0, 'Long task list cannot scroll');
  const last = foregrounds().at(-1)!.getBoundingClientRect();
  check(last.top < entries.getBoundingClientRect().bottom && last.bottom > entries.getBoundingClientRect().top, 'Last task cannot scroll into view');
  entries.scrollTop = 0;
  const row = foregrounds()[0];
  const pointer = (type: string, x: number) => row.dispatchEvent(new PointerEvent(type, {
    pointerId: 1, pointerType: 'touch', clientX: x, clientY: row.getBoundingClientRect().top + 20, bubbles: true
  }));
  pointer('pointerdown', 230); await delay();
  pointer('pointermove', 100); await delay();
  check(getComputedStyle(row).transform !== 'none', 'Swipe no longer moves a task');
  pointer('pointercancel', 100); await delay(300);
  check(getComputedStyle(row).transform === 'none', 'Cancelled swipe retains an idle transform');
  pointer('pointerdown', 230); await delay();
  pointer('pointermove', 100); await delay();
  pointer('pointerup', 100); await delay(300);
  check(toggled === 'todo-0', 'Swipe completion callback was lost');
  assertRows(reduced);
  await mount('compact');
  assertRows(reduced);
  await mount();
  document.querySelector<HTMLButtonElement>('[aria-label="切换到执行"]')!.click(); await delay();
  document.querySelector<HTMLButtonElement>('[aria-label="执行分类：未设置"]')!.click(); await delay();
  assertRows(reduced);
  document.querySelector<HTMLButtonElement>('[aria-label="切换到排期"]')!.click(); await delay();
  assertRows(reduced);
  return ['all rows render', 'first row is visible', 'last row is reachable', 'swipe/cancel/completion work', 'compact and execution views work'];
};

(window as any).__todoWebViewHarness = { run };

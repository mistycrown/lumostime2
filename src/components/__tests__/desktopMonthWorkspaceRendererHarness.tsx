/**
 * @file desktopMonthWorkspaceRendererHarness.tsx
 * @input Real responsive month workspace and disposable schedule fixtures
 * @output Browser regression results for month jumps, filters, dragging and mobile isolation
 * @pos Test harness
 * @updated 2026-11-09: Verifies the rolling desktop calendar and the original phone calendar.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ResponsiveTodoMonthView } from '../ResponsiveTodoMonthView';
import { formatDateKey } from '../../utils/todoScheduleUtils';
import type { TodoDateEntry } from '../../utils/todoScheduleUtils';
import type { TodoItem } from '../../types';

const state = window as any;
const today = new Date();
const dayKey = formatDateKey(today);
const passed: string[] = [];
const wait = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const until = async (condition: () => unknown, message: string) => {
  for (let i = 0; i < 80; i++) { if (condition()) return; await wait(); }
  throw new Error(message);
};
const click = async (selector: string) => {
  const button = document.querySelector<HTMLButtonElement>(selector);
  check(button, `Missing control: ${selector}`);
  button!.click(); await wait();
};
const clickText = async (label: string) => {
  const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent?.trim() === label);
  check(button, `Missing button: ${label}`);
  button!.click(); await wait();
};
const capture = async (name: string) => {
  state.__desktopMonthCapture = name;
  await until(() => !state.__desktopMonthCapture, `Screenshot ${name}`);
};
const resize = async (width: number) => {
  state.__desktopMonthWidth = width;
  await until(() => !state.__desktopMonthWidth, 'Viewport resize');
  await wait(150);
};
const todayIsVisible = () => {
  const cell = document.querySelector<HTMLElement>(`[data-month-drop-date="${dayKey}"]`);
  const bounds = cell?.getBoundingClientRect();
  return bounds && bounds.top >= 60 && bounds.bottom <= innerHeight;
};
let currentTodos: TodoItem[] = [];
let lastMove: { entry: TodoDateEntry; target: string } | null = null;
let mobilePickerOpens = 0;
const categories = [{ id: 'work', name: '工作', icon: '📓', color: '#2563eb' }];
const initialTodos: TodoItem[] = [
  { id: 'arrange', categoryId: 'work', title: '准备研究资料', note: '保留', isCompleted: false, scheduledDate: dayKey },
  { id: 'hidden', categoryId: 'work', title: '隐藏事项', note: '隐藏', isCompleted: false, scheduledDate: dayKey },
  { id: 'unscheduled', categoryId: 'work', title: '待安排任务', note: '保留', isCompleted: false }
];

const Fixture = () => {
  const [todos, setTodos] = useState(initialTodos);
  const [locked, setLocked] = useState(false);
  currentTodos = todos;
  return <div className="app-workspace" style={{ display: 'flex', height: '100vh' }}>
    <ResponsiveTodoMonthView todos={todos} todoCategories={categories} activityCategories={[]} scopes={[]} logs={[]}
      referenceDate={today} entryJumpSignal={1} viewMenuNode={null} isScheduleLocked={locked}
      onToggleScheduleLock={() => setLocked(value => !value)} onOpenDatePicker={() => { mobilePickerOpens++; }}
      onMoveScheduleEntry={(entry, target) => {
        lastMove = { entry, target };
        setTodos(previous => previous.map(todo => todo.id === entry.todo.id ? { ...todo,
          ...(entry.badges.scheduled ? { scheduledDate: target } : {}),
          ...(entry.badges.deadline ? { deadlineDate: target } : {}),
          ...(entry.badges.maybe ? { maybeDates: [target] } : {})
        } : todo));
      }} />
  </div>;
};

async function run() {
  await document.fonts.load('16px VerifiedChinese', '准备研究资料待安排任务');
  check(document.fonts.check('16px VerifiedChinese', '准备研究资料待安排任务'), 'Verified Chinese font missing');
  createRoot(document.getElementById('root')!).render(<Fixture />);
  await until(() => document.querySelector(`[data-month-drop-date="${dayKey}"]`), 'Calendar rendered');
  await until(todayIsVisible, 'Current month settles into view');
  await wait(800);
  check(document.querySelector('.desktop-month-sidebar-tabs')?.textContent === 'maybearrangedue', 'Desktop planning labels');
  await click(`[data-month-drop-date="${dayKey}"]`);
  await until(() => document.querySelector('.desktop-month-day-entry'), 'Desktop day details');
  check(document.querySelector('.desktop-month-sidebar')?.textContent?.includes('准备研究资料'), 'Day details contain the actual task');
  await click('[aria-label="返回待排期列表"]');
  await capture('desktop-month');
  passed.push('Desktop planning/day-detail sidebars share the continuous calendar');

  await click('.month-view-header button[title="跳到某个月"]');
  check(document.body.textContent?.includes('Select Month'), 'Existing month-only picker opened');
  await click('button[title="下一年"]');
  await click('button[title="下一年"]');
  await clickText('7月');
  const targetYear = today.getFullYear() + 2;
  await until(() => document.querySelector('.month-view-header')?.textContent?.includes(`${targetYear}.7`), 'Far month jump');
  const targetCell = document.querySelector<HTMLElement>(`[data-month-drop-date="${targetYear}-07-01"]`)!;
  check(targetCell && targetCell.getBoundingClientRect().top > 0 && targetCell.getBoundingClientRect().top < innerHeight, 'Requested month is actually visible');
  check(mobilePickerOpens === 0, 'Desktop uses the existing month picker independently');
  const scroll = document.querySelector<HTMLElement>('.desktop-month-grid .overflow-y-auto')!;
  const beforeScroll = scroll.scrollTop;
  scroll.scrollBy({ top: 420, behavior: 'smooth' });
  await wait(650);
  check(scroll.scrollTop > beforeScroll + 300, 'Calendar scrolls continuously by pixels');
  scroll.scrollTop = scroll.scrollHeight;
  scroll.dispatchEvent(new Event('scroll'));
  await wait(350);
  check(document.querySelector(`[data-month-drop-date="${targetYear}-09-01"]`), 'Scrolling loads following months');
  await clickText('本月'); await wait(650);
  passed.push('Month-only picker jumps outside the loaded range and scrolling loads subsequent months');

  const row = document.querySelector<HTMLElement>('[data-todo-id="unscheduled"]')!;
  check(row, 'Unscheduled task is present in Arrange');
  const transfer = new DataTransfer();
  row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer })); await wait();
  const cell = document.querySelector<HTMLElement>(`[data-month-drop-date="${dayKey}"]`)!;
  cell.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  cell.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer })); await wait();
  check(currentTodos.find(todo => todo.id === 'unscheduled')?.scheduledDate === dayKey, 'Sidebar drop schedules task');
  check(lastMove?.entry.badges.scheduled && !lastMove.entry.badges.deadline && !lastMove.entry.badges.maybe, 'Only the dragged schedule type changes');
  await click('.month-view-header button[title="锁定拖拽，防止误移动"]');
  check(document.querySelector('[data-todo-id="arrange"]')?.getAttribute('draggable') === 'false', 'Lock disables sidebar dragging');
  await click('.month-view-header button[title="已锁定拖拽，点击恢复移动"]');
  passed.push('Sidebar drag schedules only its selected type and respects the shared lock');

  await click('[aria-label="月视图设置"]');
  await clickText('按分类');
  await clickText('隐藏筛选');
  const textarea = document.querySelector<HTMLTextAreaElement>('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, '隐藏');
  textarea.dispatchEvent(new Event('input', { bubbles: true })); await wait();
  await clickText('关闭');
  check(localStorage.getItem('todoMonthViewMarkerColorMode') === 'category', 'Shared color mode is persisted');
  check(!document.querySelector(`[data-month-drop-date="${dayKey}"]`)?.textContent?.includes('隐藏事项'), 'Hidden filter applies to calendar entries');
  await click(`[data-month-drop-date="${dayKey}"]`);
  check(!document.querySelector('.desktop-month-sidebar')?.textContent?.includes('隐藏事项'), 'Day details use the same filter');
  await click('[aria-label="月视图设置"]');
  await clickText('显示筛选');
  await click('[aria-label="新建显示预设"]');
  const presetName = document.querySelector<HTMLInputElement>('input[placeholder="预设名称"]')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(presetName, '保留事项');
  presetName.dispatchEvent(new Event('input', { bubbles: true })); await wait();
  const expression = document.querySelector<HTMLTextAreaElement>('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(expression, '保留');
  expression.dispatchEvent(new Event('input', { bubbles: true })); await wait();
  await clickText('保存');
  check(localStorage.getItem('todoMonthViewDisplayFilterPresets')?.includes('保留事项'), 'Display preset is saved');
  await capture('desktop-month-settings');
  await clickText('关闭');
  check(!document.querySelector(`[data-month-drop-date="${dayKey}"]`)?.textContent?.includes('隐藏事项'), 'Display filter applies to calendar');
  await click('[aria-label="月视图设置"]');
  await clickText('不筛选'); await clickText('关闭');
  passed.push('Desktop shares mobile color settings and both filter modes; day details honor filters');

  await resize(390);
  await until(() => !document.querySelector('.desktop-month-workspace'), 'Original mobile calendar mounted');
  await until(todayIsVisible, 'Phone current month settles into view');
  await wait(800);
  check(!document.querySelector('.desktop-month-sidebar'), 'Desktop sidebar is absent on phones');
  await click('.month-view-header button[title="跳到某一天"]');
  check(mobilePickerOpens === 1, 'Original mobile date-picker callback is preserved');
  await capture('mobile-month');
  passed.push('Below 1200px, mobile keeps its original calendar and date-picker behavior');
  state.__desktopMonthResult = { passed };
}
run().catch(error => { state.__desktopMonthResult = { passed, error: error.stack || String(error) }; });

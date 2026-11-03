/**
 * @file timelinePlanTimeHarness.tsx
 * @input Actual timeline canvas/editor, isolated logs/todos and DOM interactions
 * @output Plan rescheduling integration checks and desktop/mobile screenshot fixtures
 * @pos Test Harness
 * @updated 2026-11-03: Checks draft previews, time linkage, metadata, locks, nested return and viewport bounds.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TimelineScheduleCanvas } from '../TimelineScheduleCanvas';
import { runRegisteredHardwareBackHandler } from '../../utils/hardwareBackHandlerStack';
import type { Category, Log, TodoItem } from '../../types';

const day = new Date(2026, 10, 2);
const at = (hour: number, minute = 0) => new Date(2026, 10, 2, hour, minute).getTime();
const plan: Log = { id: 'plan', title: '人工智能实践项目', categoryId: 'work', activityId: 'research',
  startTime: at(14), endTime: at(15), duration: 3600, isPlanned: true, linkedTodoId: 'todo', note: '保留计划备注' };
const todo: TodoItem = { id: 'todo', title: plan.title!, categoryId: 'work', isCompleted: false, scheduledDate: '2026-11-02' };
const categories: Category[] = [{ id: 'work', name: '工作', icon: '', themeColor: '#647468', activities: [{ id: 'research', name: '研究', icon: '', color: '#647468' }] }];
const root = createRoot(document.getElementById('root')!);
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const wait = () => new Promise((resolve) => setTimeout(resolve, 80));
let currentLogs: Log[] = [];
let currentTodos: TodoItem[] = [];
let updateLogs: React.Dispatch<React.SetStateAction<Log[]>>;
let updateTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
let saveCount = 0;
let starts = 0;
const Fixture = ({ dark = false }: { dark?: boolean }) => {
  const [logs, setLogs] = useState([plan]);
  const [todos, setTodos] = useState([todo]);
  currentLogs = logs; currentTodos = todos; updateLogs = setLogs; updateTodos = setTodos;
  return <div className="flex h-dvh flex-col"><TimelineScheduleCanvas currentDate={day} logs={logs} todos={todos} categories={categories} scopes={[]}
    minIdleTimeThreshold={1} isDarkMode={dark} isPrivacyMode={false} onAddLog={() => {}} onEditLog={() => {}}
    onUpdateLog={(log) => { saveCount++; setLogs((previous) => previous.map((item) => item.id === log.id ? log : item)); }}
    onCreatePlannedLog={() => plan} onCreateQuickColorLog={() => plan} onDeletePlannedLog={() => {}}
    onStartPlannedTodo={() => { starts++; }} /></div>;
};
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (label: string) => Array.from(dialog()?.querySelectorAll<HTMLButtonElement>('button') || [])
  .find((element) => element.getAttribute('aria-label') === label || element.textContent?.trim() === label);
const click = async (label: string) => { const target = button(label); check(target, `Missing button: ${label}`); target!.click(); await wait(); };
const field = (label: string) => dialog()?.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!;
const type = async (label: string, value: string) => {
  const input = field(label); check(input, `Missing input: ${label}`); input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true })); await wait();
};
const openActions = async () => {
  const block = document.querySelector<HTMLElement>('[data-log-id="plan"]')!;
  check(block, 'Plan block missing');
  block.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait();
};
const reset = async (dark = false) => {
  root.render(null); await wait(); root.render(<Fixture dark={dark} />); await wait();
  saveCount = 0; starts = 0; await openActions();
};
const bounds = () => {
  const rectangle = dialog()!.getBoundingClientRect();
  check(rectangle.top >= 0 && rectangle.bottom <= innerHeight && rectangle.left >= 0 && rectangle.right <= innerWidth, 'Plan editor exceeds viewport');
  check(!dialog()!.querySelector('input[type="date"],input[type="time"],select'), 'Unexpected native picker');
};
const run = async () => {
  await document.fonts.load('16px VerifiedChinese', '调整时间人工智能实践项目');
  check(document.fonts.check('16px VerifiedChinese'), 'Chinese font missing');
  await reset();
  check(dialog()!.textContent?.includes('14:00–15:00'), 'Original range missing');
  const labels = Array.from(dialog()!.querySelectorAll('button')).map((element) => element.textContent?.trim());
  check(labels.indexOf('开始计时') < labels.indexOf('调整时间') && labels.indexOf('调整时间') < labels.indexOf('删除计划'), 'Time action not between start/delete');
  button('调整时间')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await wait();
  check(!field('计划日期'), 'Opening touch clicked through into the editor');
  await click('调整时间'); bounds();
  check(button('保存调整')!.disabled, 'Unchanged plan can be saved');
  await click('30 分钟');
  check(field('计划开始时间').value === '1430' && saveCount === 0, 'Delay saved before confirmation');
  await click('15 分钟');
  check(field('计划开始时间').value === '1415', 'Delay presets accumulated');
  await click('取消'); check(saveCount === 0 && dialog()!.textContent?.includes('14:00–15:00'), 'Cancel saved draft');
  check(document.activeElement === button('调整时间'), 'Return focus missing');
  await click('调整时间'); await click('30 分钟'); await click('保存调整');
  check(saveCount === 1 && currentLogs[0].startTime === at(14, 30) && currentLogs[0].endTime === at(15, 30), 'Confirmed delay not saved');
  check(dialog()!.textContent?.includes('14:30–15:30'), 'Saved range not refreshed');
  const block = document.querySelector<HTMLElement>('[data-log-id="plan"]')!;
  check(block.textContent?.includes('14:30') && block.textContent?.includes('15:30'), 'Timeline block not refreshed');
  await click('调整时间');
  await type('计划开始时间', '1600'); check(field('计划结束时间').value === '1700', 'Start entry lost duration');
  await type('计划结束时间', '1645'); await type('计划开始时间', '1700');
  check(field('计划结束时间').value === '1745', 'Adjusted duration not preserved');
  await click('1 小时'); await type('计划开始时间', '1800');
  check(field('计划结束时间').value === '1900', 'Preset did not restore original duration');
  await type('计划日期', '20260230'); check(button('保存调整')!.disabled && dialog()!.querySelector('[role="alert"]'), 'Invalid date accepted');
  await type('计划日期', '20261104'); await type('计划结束时间', '1800'); check(button('保存调整')!.disabled, 'Zero duration accepted');
  await type('计划结束时间', '1845');
  updateLogs((previous) => previous.map((log) => ({ ...log, note: '最新备注', scopeIds: ['study'] }))); await wait();
  await click('保存调整');
  check(new Date(currentLogs[0].startTime).getDate() === 4 && currentLogs[0].duration === 2700, 'Custom date/duration not saved');
  check(currentLogs[0].note === '最新备注' && currentLogs[0].scopeIds?.[0] === 'study' && currentTodos[0].scheduledDate === '2026-11-02', 'Save overwrote task or current log metadata');
  await click('调整时间'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait();
  check(dialog()?.getAttribute('aria-label') === '计划操作', 'Escape closed parent actions');
  await click('调整时间'); check(runRegisteredHardwareBackHandler(), 'Android back unhandled'); await wait();
  check(dialog()?.getAttribute('aria-label') === '计划操作', 'Android back closed parent actions');
  await reset(); await click('调整时间');
  updateLogs((previous) => previous.map((log) => ({ ...log, planSource: 'recurrence-auto', plannedOccurrenceDate: '2026-11-02' })));
  updateTodos((previous) => previous.map((item) => ({ ...item, recurrenceRule: { frequency: 'daily', startDate: '2026-11-02' }, recurringPlan: { enabled: true, startMinutes: 840, endMinutes: 900, horizonCount: 3 } }))); await wait();
  check(!field('计划日期') && button('调整时间')?.disabled && saveCount === 0, 'Dynamic recurring lock did not stop editor');
  await reset(); await click('调整时间'); updateLogs([]); await wait();
  check(!dialog() && saveCount === 0, 'Deleted plan left editor open');
  await reset(); await click('开始计时'); check(starts === 1 && !dialog(), 'Existing start action changed');
  return ['Guarded entry placement and original time summary', 'Preview-only non-cumulative delays, confirmation and cancellation',
    'Linked duration, numeric validation and cross-date saves', 'Latest log metadata, todo schedule and timeline block updates',
    'Focus restoration, Escape and Android back', 'Dynamic recurring locks, deleted plans and existing start action'];
};
const prepare = async (mode = 'editor', dark = false) => {
  await reset(dark);
  if (mode !== 'actions') { await click('调整时间'); await click('30 分钟'); }
  if (dark) check(getComputedStyle(dialog()!).backgroundColor === 'rgb(28, 25, 23)', 'Editor did not apply resolved dark theme');
  if (mode === 'keyboard') {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, 'height', { configurable: true, value: 400 });
    viewport.dispatchEvent(new Event('resize')); await wait();
    field('计划开始时间').focus(); await wait();
    const inputBounds = field('计划开始时间').getBoundingClientRect();
    check(inputBounds.top >= 0 && inputBounds.bottom <= 400, 'Numeric field is covered by keyboard');
    check(dialog()!.getBoundingClientRect().bottom <= 400, 'Editor exceeds visual viewport');
  }
  bounds();
};
(window as any).__timelinePlanTimeHarness = { run, prepare };

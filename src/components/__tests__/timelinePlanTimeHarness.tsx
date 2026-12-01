/**
 * @file timelinePlanTimeHarness.tsx
 * @updated 2026-12-01: Checks quick-todo completion and recurring occurrence identity.
 * @updated 2026-11-30: Verifies plan visibility on abandonment, restoration and deletion.
 * @input Actual timeline canvas/editor, isolated logs/todos and DOM interactions
 * @output Plan rescheduling integration checks and desktop/mobile screenshot fixtures
 * @pos Test Harness
 * @updated 2026-11-12: Checks todo replacement, linked tag/scope notes, cancellation and recurring locks.
 * @updated 2026-11-03: Checks draft previews, time linkage, metadata, locks, nested return and viewport bounds.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TimelineScheduleCanvas } from '../TimelineScheduleCanvas';
import { runRegisteredHardwareBackHandler } from '../../utils/hardwareBackHandlerStack';
import { TIMELINE_PLAN_CATEGORY_ID, TIMELINE_PLAN_ACTIVITY_ID } from '../../utils/todoRecurringPlanUtils';
import { setTodoCompletion } from '../../utils/todoOccurrenceUtils';
import type { Category, Log, Scope, TodoItem } from '../../types';

const day = new Date(2026, 10, 2);
const at = (hour: number, minute = 0) => new Date(2026, 10, 2, hour, minute).getTime();
const plan: Log = { id: 'plan', title: '人工智能实践项目', categoryId: 'work', activityId: 'research',
  startTime: at(14), endTime: at(15), duration: 3600, isPlanned: true, linkedTodoId: 'todo', note: '保留计划备注' };
const todo: TodoItem = { id: 'todo', title: plan.title!, categoryId: 'work', isCompleted: false, scheduledDate: '2026-11-02',
  linkedCategoryId: 'work', linkedActivityId: 'research', defaultScopeIds: ['growth', 'missing'] };
const replacement: TodoItem = { id: 'replacement', title: '整理项目资料', categoryId: 'work', isCompleted: false,
  linkedCategoryId: 'work', linkedActivityId: 'organize', defaultScopeIds: ['career'] };
const scopes = [{ id: 'growth', name: '个人成长' }, { id: 'career', name: '职业发展' }] as Scope[];
const categories: Category[] = [{ id: 'work', name: '工作', icon: '', themeColor: '#647468', activities: [
  { id: 'research', name: '研究', icon: '', color: '#647468' }, { id: 'organize', name: '整理', icon: '', color: '#876953' }] }];
const root = createRoot(document.getElementById('root')!);
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const wait = () => new Promise((resolve) => setTimeout(resolve, 80));
let currentLogs: Log[] = [];
let currentTodos: TodoItem[] = [];
let updateLogs: React.Dispatch<React.SetStateAction<Log[]>>;
let updateTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
let saveCount = 0;
let starts = 0;
let startedTodoId: string | undefined;
const Fixture = ({ dark = false }: { dark?: boolean }) => {
  const [logs, setLogs] = useState([plan]);
  const [todos, setTodos] = useState([todo, replacement,
    { ...replacement, id: 'child', title: '整理项目附录', parentTodoId: 'replacement' },
    { ...replacement, id: 'done', title: '已完成资料', isCompleted: true },
    { ...replacement, id: 'abandoned', title: '已放弃资料', abandonedAt: '2026-11-01T00:00:00Z' }]);
  currentLogs = logs; currentTodos = todos; updateLogs = setLogs; updateTodos = setTodos;
  return <div className="flex h-dvh flex-col"><TimelineScheduleCanvas currentDate={day} logs={logs} todos={todos} categories={categories} scopes={scopes}
    todoCategories={[{ id: 'work', name: '工作待办', icon: '' }]}
    minIdleTimeThreshold={1} isDarkMode={dark} isPrivacyMode={false} onAddLog={() => {}} onEditLog={() => {}}
    onUpdateLog={(log) => { saveCount++; setLogs((previous) => previous.map((item) => item.id === log.id ? log : item)); }}
    onCreatePlannedLog={() => plan} onCreateQuickColorLog={() => plan} onDeletePlannedLog={() => {}}
    onStartPlannedTodo={(item) => { starts++; startedTodoId = item.id; }}
    onCompletePlannedTodo={(item, dateKey) => setTodos((previous) => previous.map((entry) => (
      entry.id === item.id ? setTodoCompletion(entry, true, dateKey) : entry
    )))} /></div>;
};
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (label: string) => Array.from(dialog()?.querySelectorAll<HTMLButtonElement>('button') || [])
  .find((element) => element.getAttribute('aria-label') === label || element.textContent?.trim() === label
    || Array.from(element.querySelectorAll('span')).some((span) => span.textContent?.trim() === label));
const click = async (label: string) => {
  const target = button(label); check(target, `Missing button: ${label}`); target!.click(); await wait();
  if (label === '更换计划待办') {
    for (let attempt = 0; attempt < 20 && !button('确认更换'); attempt++) await wait();
  }
};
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
  document.documentElement.setAttribute('data-theme-mode', dark ? 'dark' : 'light');
  root.render(null); await wait(); root.render(<Fixture dark={dark} />); await wait();
  saveCount = 0; starts = 0; startedTodoId = undefined; await openActions();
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
  check(dialog()!.textContent?.includes('#研究 %个人成长') && !dialog()!.textContent?.includes('%undefined'), 'Linked associations missing or stale references rendered');
  button('更换计划待办')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await wait();
  check(!button('确认更换'), 'Opening touch clicked through into todo picker');
  await click('更换计划待办'); bounds();
  check(button('确认更换')?.disabled && !button('已完成资料') && !button('已放弃资料'), 'Replacement eligibility or initial selection incorrect');
  await click(replacement.title); check(saveCount === 0, 'Selecting replacement saved before confirmation');
  await click('取消'); check(currentLogs[0].linkedTodoId === todo.id && saveCount === 0, 'Cancel changed linked todo');
  check(document.activeElement === button('更换计划待办'), 'Todo return focus missing');
  await click('更换计划待办'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait();
  check(dialog()?.getAttribute('aria-label') === '计划操作', 'Todo Escape did not return to actions');
  await click('更换计划待办'); check(runRegisteredHardwareBackHandler(), 'Todo Android back unhandled'); await wait();
  check(dialog()?.getAttribute('aria-label') === '计划操作', 'Todo Android back did not return');
  await click('更换计划待办'); await click(replacement.title);
  updateLogs((previous) => previous.map((log) => ({ ...log, note: '最新计划备注' }))); await wait();
  await click('确认更换');
  check(saveCount === 1 && currentLogs[0].linkedTodoId === replacement.id && currentLogs[0].startTime === at(14)
    && currentLogs[0].endTime === at(15) && currentLogs[0].duration === 3600 && currentLogs[0].note === '最新计划备注', 'Todo replacement changed timing or lost current metadata');
  check(dialog()!.textContent?.includes('#整理 %职业发展') && !dialog()!.textContent?.includes('#研究') && currentTodos[0].scheduledDate === todo.scheduledDate, 'Replacement associations or todo schedule incorrect');
  await click('开始计时'); check(starts === 1 && startedTodoId === replacement.id, 'Replacement start action used the old todo');
  await reset(); await click('更换计划待办');
  updateLogs((previous) => previous.map((log) => ({ ...log, planSource: 'recurrence-auto' })));
  updateTodos((previous) => previous.map((item) => item.id === todo.id ? { ...item,
    recurrenceRule: { frequency: 'daily', startDate: '2026-11-02' },
    recurringPlan: { enabled: true, startMinutes: 840, endMinutes: 900, horizonCount: 3 } } : item)); await wait();
  check(!button('确认更换') && button('更换计划待办')?.disabled && saveCount === 0, 'Recurring lock did not stop replacement');
  await reset(); await click('更换计划待办'); updateLogs([]); await wait();
  check(!dialog() && saveCount === 0, 'Deleted plan left todo picker open');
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
  await reset();
  updateTodos((previous) => previous.map((item) => item.id === todo.id ? { ...item, kind: 'quick' } : item)); await wait();
  check(!button('开始计时') && button('完成此小事')?.disabled === false, 'Quick todo did not replace start with completion');
  await click('完成此小事');
  check(currentTodos[0].isCompleted && starts === 0 && !dialog(), 'Quick todo did not complete without a timer');
  await openActions();
  check(button('完成此小事')?.disabled === true, 'Completed quick todo can be completed again');
  await reset();
  updateLogs([{ ...plan, plannedOccurrenceDate: '2026-11-01' }]);
  updateTodos((previous) => previous.map((item) => item.id === todo.id ? { ...item, kind: 'quick',
    recurrenceRule: { frequency: 'daily', startDate: '2026-11-01' }, occurrenceReschedules: { '2026-11-01': '2026-11-02' }
  } : item)); await wait();
  await click('完成此小事');
  check(currentTodos[0].occurrenceCompletions?.['2026-11-01'] && !currentTodos[0].occurrenceCompletions?.['2026-11-02']
    && !currentTodos[0].isCompleted && starts === 0, 'Recurring plan completed the wrong occurrence');
  await reset();
  const childPlan = { ...plan, id: 'child-plan', linkedTodoId: 'child' };
  const legacyPlan = { ...plan, id: 'legacy-plan', linkedTodoId: undefined,
    categoryId: TIMELINE_PLAN_CATEGORY_ID, activityId: TIMELINE_PLAN_ACTIVITY_ID };
  const actual = { ...plan, id: 'actual', isPlanned: false };
  const hasBlock = (id: string) => Boolean(document.querySelector('[data-log-id="' + id + '"]'));
  updateLogs([plan, childPlan, legacyPlan, actual]); await wait();
  check(hasBlock('plan') && hasBlock('child-plan') && !hasBlock('legacy-plan') && hasBlock('actual'), 'Legacy orphan plan remained visible');
  updateTodos((previous) => previous.map((item) => item.id === todo.id || item.id === replacement.id
    ? { ...item, abandonedAt: '2026-11-02T12:00:00' } : item)); await wait();
  check(!hasBlock('plan') && !hasBlock('child-plan') && hasBlock('actual') && !dialog(), 'Abandoned plans remained visible');
  updateTodos((previous) => previous.map((item) => ({ ...item, abandonedAt: undefined }))); await wait();
  check(hasBlock('plan') && hasBlock('child-plan'), 'Restoring tasks did not restore their plans');
  updateTodos((previous) => previous.filter((item) => item.id !== todo.id)); await wait();
  check(!hasBlock('plan') && hasBlock('actual'), 'Missing task hid its actual record or left a plan visible');
  return ['Guarded entry placement and original time summary', 'Preview-only non-cumulative delays, confirmation and cancellation',
    'Linked duration, numeric validation and cross-date saves', 'Latest log metadata, todo schedule and timeline block updates',
    'Focus restoration, Escape and Android back', 'Dynamic recurring locks, deleted plans and existing start action',
    'Todo replacement confirmation/cancellation, current metadata and updated associations', 'Todo picker eligibility, guards, focus/back and recurring locks',
    'Quick-todo completion for one-off and recurring plans', 'Abandoned, restored and deleted task plans with actual records preserved'];
};
const prepare = async (mode = 'editor', dark = false) => {
  await reset(dark);
  if (mode === 'todos') await click('更换计划待办');
  else if (mode !== 'actions') { await click('调整时间'); await click('30 分钟'); }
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

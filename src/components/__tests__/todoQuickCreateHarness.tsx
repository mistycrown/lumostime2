/**
 * @file todoQuickCreateHarness.tsx
 * @input Real backfill/timer editors, shared task picker and category/tag selectors
 * @output Isolated create, cancel, associate and submit interaction checks
 * @pos Test (Renderer)
 * @updated 2026-11-04: Verifies quick creation in both log entry paths without user data.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AddLogModal } from '../AddLogModal';
import { FocusDetailView } from '../../views/FocusDetailView';
import { runRegisteredHardwareBackHandler } from '../../utils/hardwareBackHandlerStack';
import type { ActiveSession, Category, Log, TodoItem } from '../../types';

const categories: Category[] = [{ id: 'study', name: '学习', icon: '书', themeColor: '#777777', activities: [
  { id: 'reading', name: '阅读', icon: '书', color: '#777777' },
  { id: 'archived', name: '旧标签', icon: '旧', color: '#777777', isArchived: true }
] }, { id: 'work', name: '工作', icon: '工', themeColor: '#777777', activities: [
  { id: 'writing', name: '写作', icon: '笔', color: '#777777' }
] }];
const todoCategories = [
  { id: 'personal', name: '个人', icon: '人' },
  { id: 'project', name: '项目', icon: '项' },
  { id: 'old', name: '旧分类', icon: '旧', isArchived: true }
];
const empty: any[] = [];
let tasks: TodoItem[] = [];
let submitted: Partial<Log> | null = null;
let completed: string | undefined;
let closes = 0;
let failCreation = false;
const root = createRoot(document.getElementById('root')!);
const Host = ({ mode }: { mode: 'backfill' | 'timer' }) => {
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [session, setSession] = useState<ActiveSession>({
    id: 'session', startTime: Date.now() - 300000, categoryId: 'study', activityId: 'reading',
    activityName: '阅读', activityIcon: '书', note: '保留当前备注'
  });
  tasks = todos;
  const onCreateTodo = (todo: TodoItem) => {
    if (failCreation) throw new Error('Simulated persistence failure');
    setTodos((previous) => [todo, ...previous]);
  };
  const common = { todos, categories, todoCategories, scopes: empty, autoLinkRules: empty, autoFocusNote: false,
    onCreateTodo, onClose: () => { closes++; }, onCompleteLinkedTodo: (id: string) => { completed = id; return true; } };
  return mode === 'backfill'
    ? <AddLogModal {...common} initialStartTime={Date.now() - 300000} initialEndTime={Date.now()}
        prefilledData={{ categoryId: 'study', activityId: 'reading' }} allLogs={empty} onSave={(log) => { submitted = log; }} />
    : <FocusDetailView {...common} session={session} onUpdate={setSession} logs={empty}
        onComplete={(value) => { submitted = value; }} />;
};
const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const button = (label: string, scope: ParentNode = document) => Array.from(scope.querySelectorAll<HTMLButtonElement>('button'))
  .find((item) => item.getAttribute('aria-label') === label || item.title === label || item.textContent?.trim() === label
    || item.querySelector('.association-option-label')?.textContent === label || item.lastElementChild?.textContent === label);
const click = async (label: string, scope: ParentNode = document) => {
  const target = button(label, scope);
  check(target && !target.disabled, `Missing/enabled button: ${label}`);
  target!.click(); await delay();
};
const dialog = () => document.querySelector<HTMLElement>('[aria-labelledby="todo-quick-create-title"]')!;
const enterTitle = async (title: string) => {
  const input = dialog().querySelector('input')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, title);
  input.dispatchEvent(new Event('input', { bubbles: true })); await delay();
};
const prepare = async (mode: 'backfill' | 'timer') => {
  submitted = null; completed = undefined; closes = 0; failCreation = false;
  localStorage.clear();
  root.render(<Host key={`${mode}-${Date.now()}`} mode={mode} />); await delay(200);
  button('新建任务')!.scrollIntoView({ block: 'center' }); await delay();
};
const run = async () => {
  const passed: string[] = [];
  for (const mode of ['backfill', 'timer'] as const) {
    await prepare(mode);
    const completion = button('完成模式')!;
    check(completion && completion.textContent === '' && completion.disabled, `${mode}: completion is not an icon-only disabled button`);
    check(completion.nextElementSibling === button('新建任务'), `${mode}: add button is not beside completion`);
    await click('新建任务');
    check(dialog() && button('创建并关联')!.disabled, `${mode}: blank creation enabled`);
    check(!dialog().textContent?.includes('旧分类') && !dialog().textContent?.includes('小事') && !dialog().textContent?.includes('旧标签'), 'Archived/quick options leaked');
    await enterTitle('   ');
    check(button('创建并关联')!.disabled, 'Whitespace title accepted');
    await click('取消');
    check(!dialog() && tasks.length === 0 && closes === 0, 'Cancel changed parent/task');
    await click('新建任务');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await delay();
    check(!dialog() && closes === 0, 'Escape dismissed parent');
    await click('新建任务');
    check(runRegisteredHardwareBackHandler(), 'Back handler missing'); await delay();
    check(!dialog() && closes === 0, 'Hardware back dismissed parent');
    await click('新建任务');
    await enterTitle('  整理阅读笔记  ');
    await click('项目', dialog());
    await click('工作', dialog());
    await click('写作', dialog());
    failCreation = true;
    await click('创建并关联');
    check(dialog() && dialog().querySelector('[role="alert"]') && tasks.length === 0, 'Failed save lost draft or linked a missing task');
    failCreation = false;
    await click('创建并关联');
    const created = tasks[0];
    check(!dialog() && tasks.length === 1 && created.title === '整理阅读笔记' && !created.isCompleted, 'Task creation failed');
    check(created.categoryId === 'project' && created.linkedCategoryId === 'work' && created.linkedActivityId === 'writing', 'Category/tag did not persist');
    check(button('整理阅读笔记') && button('完成模式')?.disabled === false, 'Created task not selected/visible');
    await click('完成模式');
    check(button('完成模式')!.getAttribute('aria-pressed') === 'true', 'Completion toggle failed');
    if (mode === 'timer') await click('提交计时');
    else {
      document.querySelector<HTMLButtonElement>('.record-detail-modal-header button:last-child')!.click(); await delay();
    }
    check(submitted?.linkedTodoId === created.id && completed === created.id, `${mode}: saved log/session lost task association or completion`);
    if (mode === 'timer') check(submitted?.note === '保留当前备注', 'Timer note lost');
    passed.push(`${mode}: icon actions, validation, cancel/Escape/back, failed-save retry, category/tag persistence, auto-selection and submission`);

    await prepare(mode);
    await click('个人');
    await click('新建任务');
    check(button('个人', dialog())?.getAttribute('aria-pressed') === 'true', 'Current picker category not inherited');
    await enterTitle('无需标签的任务');
    await click('阅读', dialog());
    await click('Clear', dialog());
    await click('创建并关联');
    check(tasks.length === 1 && tasks[0].categoryId === 'personal' && !tasks[0].linkedActivityId && !tasks[0].linkedCategoryId,
      'Optional/cleared activity persisted an unwanted tag');
    passed.push(`${mode}: inherits picker category and creates with optional/cleared tag`);
  }
  return passed;
};
const capture = async (mode: 'backfill' | 'timer', open: boolean) => {
  await prepare(mode);
  await click('新建任务');
  await enterTitle('整理阅读笔记');
  await click('项目', dialog());
  await click('阅读', dialog());
  if (!open) {
    await click('创建并关联');
    button('新建任务')!.scrollIntoView({ block: 'center' });
    await delay();
  }
};
(window as any).__todoQuickCreateHarness = { run, capture };

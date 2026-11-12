/**
 * @file TodoScheduleToolbar.tsx
 * @updated 2026-11-12: Keeps the view selector visible on desktop as well as mobile.
 * @input Shared date navigation, compact view actions and a persistent view menu
 * @output A consistent 44px Todo planner toolbar with fixed control sizes and balanced groups
 * @pos Component (Todo scheduling)
 * @updated 2026-11-12: Unifies planner geometry while preserving the original period-selector/date-modal style.
 */
import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import { TodoScheduleDateNavigation, TodoScheduleDateNavigationProps } from './TodoScheduleDateNavigation';

export const TODO_SCHEDULE_TOOL_CLASS = 'flex h-7 w-7 shrink-0 items-center justify-center rounded text-stone-500 outline-none transition-colors hover:bg-stone-200/50 aria-pressed:bg-stone-200/60 aria-pressed:text-stone-800 focus-visible:ring-1 focus-visible:ring-stone-400 dark:text-stone-400 dark:hover:bg-stone-800 dark:aria-pressed:bg-stone-700 dark:aria-pressed:text-stone-100';

export const TodoScheduleLockButton: React.FC<{ locked: boolean; onToggle?: () => void }> = ({ locked, onToggle }) => <button type="button" className={TODO_SCHEDULE_TOOL_CLASS} onClick={onToggle} aria-pressed={locked}
  title={locked ? '已锁定拖拽，点击恢复移动' : '锁定拖拽，防止误移动'} aria-label={locked ? '已锁定拖拽，点击恢复移动' : '锁定拖拽，防止误移动'}>
  {locked ? <Lock size={15} /> : <Unlock size={15} />}
</button>;

export const TodoScheduleToolbar: React.FC<{
  navigation: TodoScheduleDateNavigationProps;
  label?: string;
  actions?: React.ReactNode;
  viewMenuNode?: React.ReactNode;
  className?: string;
}> = ({ navigation, label, actions, viewMenuNode, className = '' }) => <header data-todo-schedule-toolbar className={`todo-schedule-toolbar flex h-11 min-h-11 shrink-0 items-center justify-between gap-2 border-b border-stone-200/70 px-2 text-stone-600 dark:border-stone-700 dark:text-stone-300 md:px-4 ${className}`}>
  <TodoScheduleDateNavigation {...navigation} label={label || `${navigation.currentDate.getFullYear()}.${navigation.currentDate.getMonth() + 1}`} />
  <div data-schedule-toolbar-actions className="flex shrink-0 items-center gap-1">
    <button type="button" data-schedule-date-today className="h-7 shrink-0 rounded-full px-2 text-[11px] text-stone-500 outline-none hover:bg-stone-200/50 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-800" onClick={navigation.onToday || (() => navigation.onDateChange(new Date()))}>今天</button>
    {actions}{viewMenuNode && <span data-schedule-view-switch>{viewMenuNode}</span>}
  </div>
</header>;

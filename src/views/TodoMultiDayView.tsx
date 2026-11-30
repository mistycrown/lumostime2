/**
 * @file TodoMultiDayView.tsx
 * @updated 2026-11-30: Applies the selected schedule style to each day column.
 * @updated 2026-11-12: Fixes phones at three days and restricts desktop day selection to 5–10 days.
 * @updated 2026-11-12: Adds a persisted view-only lock while retaining date navigation, scrolling and display controls.
 * @updated 2026-11-12: Shares the original Todo date selector and compact toolbar geometry with the other planners.
 * @input Todo scheduling workspace data, review actions and shared record/plan mutation callbacks
 * @output Todo multi-day page with remembered content mode, responsive dates and gated backfill
 * @pos View (Todo schedule)
 * @updated 2026-11-12: Moves the multi-day workspace into Todo with plans-only and plans-with-records modes.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { TimelineMultiDayView, TimelineMultiDayViewProps } from '../components/TimelineMultiDayView';
import { TodoScheduleToolbar, TODO_SCHEDULE_TOOL_CLASS } from '../components/TodoScheduleToolbar';
import { CalendarClock, Layers, Lock, Unlock } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { getTimelineOverviewDates, normalizeTimelineDesktopDayCount } from '../utils/timelineMultiDayUtils';
import { useSettings } from '../contexts/SettingsContext';
import { usePrivacy } from '../contexts/PrivacyContext';

export interface TodoMultiDayViewProps extends Omit<TimelineMultiDayViewProps, 'dates' | 'selectedDate' | 'isMobile' | 'allowBackfill' | 'isDarkMode' | 'isPrivacyMode' | 'readOnly' | 'scheduleStyle'> {
  currentDate: Date;
  viewMenuNode?: React.ReactNode;
}

export type TodoMultiDayActions = Omit<TodoMultiDayViewProps,
  'todos' | 'logs' | 'categories' | 'todoCategories' | 'scopes' | 'onSelectTodo' | 'onToggleTodoCompletion' | 'onScheduleTodo' | 'viewMenuNode'>;

export const TodoMultiDayView: React.FC<TodoMultiDayViewProps> = ({ currentDate, viewMenuNode, logs, onAddLog, ...props }) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const { themeMode, scheduleStyle } = useSettings();
  const { isPrivacyMode } = usePrivacy();
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [desktopDayCount, setDesktopDayCount] = useState(() => normalizeTimelineDesktopDayCount(localStorage.getItem('lumostime_timeline_desktop_days')));
  useEffect(() => { localStorage.setItem('lumostime_timeline_desktop_days', String(desktopDayCount)); }, [desktopDayCount]);
  const [mode, setMode] = useState<'plans' | 'all'>(() => localStorage.getItem('lumostime_todo_multi_day_content') === 'all' ? 'all' : 'plans');
  const [locked, setLocked] = useState(() => localStorage.getItem('lumostime_todo_multi_day_locked') === 'true');
  const dayCount = isDesktop ? desktopDayCount : 3;
  const dates = useMemo(() => getTimelineOverviewDates(currentDate, dayCount, isDesktop), [currentDate, dayCount, isDesktop]);
  const visibleLogs = useMemo(() => mode === 'all' ? logs : logs.filter((log) => log.isPlanned === true), [logs, mode]);
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  const periodLabel = dates.length === 1 ? `${firstDate.getMonth() + 1}.${firstDate.getDate()}` : `${firstDate.getMonth() + 1}.${firstDate.getDate()} - ${firstDate.getMonth() !== lastDate.getMonth() ? `${lastDate.getMonth() + 1}.` : ''}${lastDate.getDate()}`;
  const changeCount = (count: number) => {
    setDesktopDayCount(normalizeTimelineDesktopDayCount(count));
  };
  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden" data-todo-multi-day>
    <TodoScheduleToolbar label={periodLabel} viewMenuNode={viewMenuNode}
      navigation={{ currentDate, dayCount, onDateChange: props.onDateChange, onDayCountChange: isDesktop ? changeCount : undefined }}
      actions={<>
        <button type="button" data-todo-multi-day-lock className={TODO_SCHEDULE_TOOL_CLASS} aria-pressed={locked}
          aria-label={locked ? '解锁多日视图' : '锁定多日视图'} title={locked ? '解锁多日视图' : '锁定多日视图'}
          onClick={() => { const next = !locked; setLocked(next); localStorage.setItem('lumostime_todo_multi_day_locked', String(next)); }}>
          {locked ? <Lock size={15} /> : <Unlock size={15} />}
        </button>
        <div role="group" aria-label="多日显示模式" className="flex items-center gap-0.5">
          {([{ value: 'plans', label: '仅计划', icon: CalendarClock }, { value: 'all', label: '计划与记录', icon: Layers }] as const).map(({ value, label, icon: Icon }) => <button key={value} type="button" data-todo-multi-day-mode={value} aria-pressed={mode === value} aria-label={label} title={label}
            onClick={() => { setMode(value); localStorage.setItem('lumostime_todo_multi_day_content', value); }}
            className="flex h-7 w-7 items-center justify-center whitespace-nowrap rounded text-[11px] text-stone-400 outline-none hover:bg-stone-100 aria-pressed:bg-stone-200/50 aria-pressed:text-stone-800 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-800 dark:aria-pressed:bg-stone-700 dark:aria-pressed:text-stone-100 md:w-auto md:px-1.5"><Icon size={15} className="md:hidden" /><span className="sr-only md:not-sr-only">{label}</span></button>)}
        </div></>} />
    <TimelineMultiDayView {...props} dates={dates} selectedDate={currentDate} isMobile={!isDesktop} logs={visibleLogs} readOnly={locked} allowBackfill={mode === 'all' && !locked} scheduleStyle={scheduleStyle} isDarkMode={themeMode === 'dark' || (themeMode === 'system' && systemDark)} isPrivacyMode={isPrivacyMode}
      onAddLog={(start, end) => { if (mode === 'all') onAddLog(start, end); }} />
  </section>;
};

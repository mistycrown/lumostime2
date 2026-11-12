/**
 * @file TodoMultiDayView.tsx
 * @input Todo scheduling workspace data, review actions and shared record/plan mutation callbacks
 * @output Todo multi-day page with remembered content mode, responsive dates and gated backfill
 * @pos View (Todo schedule)
 * @updated 2026-11-12: Moves the multi-day workspace into Todo with plans-only and plans-with-records modes.
 */
import React, { useMemo, useState } from 'react';
import { TimelineMultiDayView, TimelineMultiDayViewProps } from '../components/TimelineMultiDayView';
import { TimelineMultiDayNavigation } from '../components/TimelineMultiDayNavigation';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { getTimelineOverviewDates, normalizeTimelineDayCount } from '../utils/timelineMultiDayUtils';
import { useSettings } from '../contexts/SettingsContext';
import { usePrivacy } from '../contexts/PrivacyContext';

export interface TodoMultiDayViewProps extends Omit<TimelineMultiDayViewProps, 'dates' | 'selectedDate' | 'isMobile' | 'allowBackfill' | 'isDarkMode' | 'isPrivacyMode'> {
  currentDate: Date;
  viewMenuNode?: React.ReactNode;
}

export type TodoMultiDayActions = Omit<TodoMultiDayViewProps,
  'todos' | 'logs' | 'categories' | 'todoCategories' | 'scopes' | 'onSelectTodo' | 'onToggleTodoCompletion' | 'onScheduleTodo' | 'viewMenuNode'>;

export const TodoMultiDayView: React.FC<TodoMultiDayViewProps> = ({ currentDate, viewMenuNode, logs, onAddLog, ...props }) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const { themeMode } = useSettings();
  const { isPrivacyMode } = usePrivacy();
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [dayCounts, setDayCounts] = useState(() => ({
    desktop: normalizeTimelineDayCount(localStorage.getItem('lumostime_timeline_desktop_days'), 7),
    mobile: normalizeTimelineDayCount(localStorage.getItem('lumostime_timeline_mobile_days'), 3)
  }));
  const [mode, setMode] = useState<'plans' | 'all'>(() => localStorage.getItem('lumostime_todo_multi_day_content') === 'all' ? 'all' : 'plans');
  const dayCount = isDesktop ? dayCounts.desktop : dayCounts.mobile;
  const dates = useMemo(() => getTimelineOverviewDates(currentDate, dayCount, isDesktop), [currentDate, dayCount, isDesktop]);
  const visibleLogs = useMemo(() => mode === 'all' ? logs : logs.filter((log) => log.isPlanned === true), [logs, mode]);
  const changeCount = (count: number) => {
    const device = isDesktop ? 'desktop' : 'mobile';
    const next = normalizeTimelineDayCount(count, isDesktop ? 7 : 3);
    setDayCounts((previous) => ({ ...previous, [device]: next }));
    localStorage.setItem(`lumostime_timeline_${device}_days`, String(next));
  };
  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden" data-todo-multi-day>
    <header className="flex h-11 shrink-0 items-center justify-between gap-1 border-b border-stone-200/70 px-2 text-stone-600 dark:border-stone-700 dark:text-stone-300 md:px-4">
      <div className="flex min-w-0 items-center gap-1"><span className="hidden text-xs md:inline">多日视图</span><span className="mobile-only-control">{viewMenuNode}</span>
        <div role="group" aria-label="多日显示模式" className="flex items-center gap-0.5 md:ml-3">
          {([{ value: 'plans', label: '仅计划' }, { value: 'all', label: '计划与记录' }] as const).map(({ value, label }) => <button key={value} type="button" data-todo-multi-day-mode={value} aria-pressed={mode === value}
            onClick={() => { setMode(value); localStorage.setItem('lumostime_todo_multi_day_content', value); }}
            className="h-7 whitespace-nowrap rounded px-1.5 text-[11px] text-stone-400 outline-none hover:bg-stone-100 aria-pressed:bg-stone-200/50 aria-pressed:text-stone-800 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-800 dark:aria-pressed:bg-stone-700 dark:aria-pressed:text-stone-100">{label}</button>)}
        </div>
      </div>
      <TimelineMultiDayNavigation currentDate={currentDate} dayCount={dayCount} onDateChange={props.onDateChange} onDayCountChange={changeCount} />
    </header>
    <TimelineMultiDayView {...props} dates={dates} selectedDate={currentDate} isMobile={!isDesktop} logs={visibleLogs} allowBackfill={mode === 'all'} isDarkMode={themeMode === 'dark' || (themeMode === 'system' && systemDark)} isPrivacyMode={isPrivacyMode}
      onAddLog={(start, end) => { if (mode === 'all') onAddLog(start, end); }} />
  </section>;
};

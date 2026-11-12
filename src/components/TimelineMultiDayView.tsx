/**
 * @file TimelineMultiDayView.tsx
 * @updated 2026-11-12: Places the hour gutter outside every horizontal scroller instead of counter-translating it from scroll events.
 * @updated 2026-11-12: Disables elastic overscroll on both axes so native swipes cannot stretch date columns or hour labels.
 * @updated 2026-11-12: Clips all dated bands outside the pinned gutter and propagates the view-only lock to content and resize gestures.
 * @updated 2026-11-12: Highlights drag destinations without rerendering all day canvases or duplicating the moved block.
 * @updated 2026-11-12: Resolves whole-block cross-day moves and shares compact resizable month-style scheduling rails.
 * @updated 2026-11-12: Shares todo categories with each plan replacement picker.
 * @updated 2026-11-12: Exposes shared workspace props to the Todo multi-day page.
 * @input Visible dates, dated agendas/reviews and existing Bento record/plan actions
 * @output A two-band multi-day workspace with compact agenda rows and an unchanged time-block canvas
 * @pos Component (Timeline)
 * @updated 2026-11-12: Adds clipped todo drops, a desktop scheduling rail and buffered native mobile day scrolling.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ListTodo } from 'lucide-react';
import { DailyReview, Log, MonthlyReview, TodoCategory, TodoItem, WeeklyReview } from '../types';
import { buildTodoDateEntryMap, formatDateKey, parseDateKey } from '../utils/todoScheduleUtils';
import { DEFAULT_TIMELINE_AGENDA_RATIO, getTimelineReviewKinds, getTimelineReviewPeriod, normalizeTimelineAgendaRatio, resizeTimelineAgendaRatio, resolveTimelineAgendaHeight, type TimelineReviewKind } from '../utils/timelineMultiDayLayout';
import { TimelineScheduleCanvas, TIMELINE_TOP_PADDING, type TimelineScheduleCanvasProps } from './TimelineScheduleCanvas';
import { TimelineBandDivider } from './TimelineBandDivider';
import { TimelineMultiDayAgendaColumn } from './TimelineMultiDayPanels';
import { TimelineMultiDayScheduleRail } from './TimelineMultiDayScheduleRail';
import { useTimelineMultiDayDrop } from '../hooks/useTimelineMultiDayDrop';
import { useTimelineMultiDayScroll } from '../hooks/useTimelineMultiDayScroll';
import type { TimelineScheduleKind } from '../utils/timelineMultiDayDragUtils';
import { useTodoScheduleRail } from '../hooks/useTodoScheduleRail';

export interface TimelineMultiDayViewProps extends Omit<TimelineScheduleCanvasProps, 'currentDate'> {
  dates: Date[];
  selectedDate: Date;
  isMobile: boolean;
  onDateChange: (date: Date) => void;
  todoCategories: TodoCategory[];
  onScheduleTodo?: (todo: TodoItem, dateKey: string, kind: TimelineScheduleKind) => boolean;
  onSelectTodo?: (todo: TodoItem, dateKey?: string) => void;
  onToggleTodoCompletion?: (todo: TodoItem, dateKey?: string) => void;
  dailyReviews?: DailyReview[];
  weeklyReviews?: WeeklyReview[];
  monthlyReviews?: MonthlyReview[];
  onOpenReview: (kind: TimelineReviewKind, date: Date) => void;
}

const BAND_STORAGE_KEY = 'lumostime_timeline_multi_day_bands';
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const readAgendaRatio = () => {
  try { return normalizeTimelineAgendaRatio(JSON.parse(localStorage.getItem(BAND_STORAGE_KEY) || 'null')?.agenda); }
  catch { return DEFAULT_TIMELINE_AGENDA_RATIO; }
};

export const TimelineMultiDayView: React.FC<TimelineMultiDayViewProps> = ({
  dates, selectedDate, isMobile, onDateChange, todoCategories, onScheduleTodo, onSelectTodo, onToggleTodoCompletion, dailyReviews = [], weeklyReviews = [], monthlyReviews = [], onOpenReview, readOnly = false, ...canvasProps
}) => {
  const { todos, logs, categories } = canvasProps;
  const scrollRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const rail = useTodoScheduleRail(workspaceRef);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const dateScrollRef = useRef<HTMLDivElement>(null);
  const agendaScrollRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const bandsRef = useRef<HTMLDivElement>(null);
  const { canvases, draggingRef, agendaTarget, dragActions } = useTimelineMultiDayDrop(viewportRef, scrollRef, onScheduleTodo, readOnly);
  const horizontalScroll = useTimelineMultiDayScroll({ dates, isMobile, scrollerRef: horizontalRef, linkedScrollerRefs: [dateScrollRef, agendaScrollRef], draggingRef, onDateChange });
  const { renderDates, dayWidth, preserveVerticalRef } = horizontalScroll;
  const dragBaseRef = useRef(0);
  const [availableHeight, setAvailableHeight] = useState(600);
  const [agendaRatio, setAgendaRatio] = useState(readAgendaRatio);
  const [hourHeight, setHourHeight] = useState(88);
  const resolveMoveDay = useCallback((x: number, y: number) => {
    const viewport = scrollRef.current?.getBoundingClientRect();
    const root = viewportRef.current;
    const horizontal = root?.getBoundingClientRect();
    if (!viewport || !root || !horizontal || y < viewport.top || y >= viewport.bottom || x < horizontal.left + 32 || x >= horizontal.right) return null;
    const column = [...root.querySelectorAll<HTMLElement>('[data-overview-column]')].find((element) => { const rect = element.getBoundingClientRect(); return x >= rect.left && x < rect.right; });
    return column ? parseDateKey(column.dataset.overviewColumn || '')?.getTime() ?? null : null;
  }, []);
  const previewMove = useCallback((log: Log | null) => {
    draggingRef.current = Boolean(log);
    const root = viewportRef.current;
    root?.querySelectorAll('[data-block-drop-target]').forEach((element) => element.removeAttribute('data-block-drop-target'));
    if (log) root?.querySelector(`[data-overview-column="${formatDateKey(new Date(log.startTime))}"]`)?.setAttribute('data-block-drop-target', 'true');
  }, [draggingRef]);
  const dateKeys = useMemo(() => renderDates.map(formatDateKey), [renderDates]);
  const visibleKeys = dates.map(formatDateKey);
  const rangeKey = visibleKeys.join(',');
  const todayKey = formatDateKey(new Date());
  const selectedKey = formatDateKey(selectedDate);
  const entriesByDate = useMemo(() => buildTodoDateEntryMap(todos, logs, dateKeys), [todos, logs, dateKeys]);
  const columnsStyle = {
    gridTemplateColumns: `repeat(${renderDates.length}, ${isMobile ? `${dayWidth}px` : 'minmax(0, 1fr)'})`,
    width: isMobile ? renderDates.length * dayWidth : '100%',
    minWidth: isMobile ? undefined : dates.length * 96
  };
  const canvasHeight = TIMELINE_TOP_PADDING + hourHeight * 24;
  const agendaHeight = resolveTimelineAgendaHeight(availableHeight, agendaRatio);
  const horizontalClassName = 'min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
  const scrollHandlers = {
    onScroll: horizontalScroll.onScroll,
    onWheel: horizontalScroll.onWheel,
    onTouchStartCapture: horizontalScroll.onTouchStart,
    onTouchEndCapture: horizontalScroll.onTouchEnd,
    onTouchCancelCapture: horizontalScroll.onTouchEnd
  };

  useLayoutEffect(() => {
    const bands = bandsRef.current;
    const horizontal = horizontalRef.current;
    if (!bands || !horizontal) return;
    const update = () => {
      setAvailableHeight(bands.clientHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bands);
    observer.observe(horizontal);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { localStorage.setItem(BAND_STORAGE_KEY, JSON.stringify({ agenda: agendaRatio })); }, [agendaRatio]);
  useEffect(() => {
    if (preserveVerticalRef.current) { preserveVerticalRef.current = false; return; }
    const frame = requestAnimationFrame(() => {
      const horizontal = horizontalRef.current;
      if (horizontal && !isMobile) {
        const selected = viewportRef.current?.querySelector<HTMLElement>(`[data-overview-date="${selectedKey}"]`);
        const viewport = horizontal.getBoundingClientRect();
        const bounds = selected?.getBoundingClientRect();
        if (bounds && bounds.left < viewport.left) horizontalScroll.scrollTo(horizontal.scrollLeft + bounds.left - viewport.left);
        else if (bounds && bounds.right > viewport.right) horizontalScroll.scrollTo(horizontal.scrollLeft + bounds.right - viewport.right);
      }
      if (!scrollRef.current) return;
      const now = new Date();
      const hour = dateKeys.includes(formatDateKey(now)) ? Math.max(0, now.getHours() - 1) : 8;
      scrollRef.current.scrollTop = TIMELINE_TOP_PADDING + hour * hourHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [rangeKey, selectedKey]);

  const changeScale = (height: number) => {
    const next = Math.max(52, Math.min(180, height));
    const scroller = scrollRef.current;
    const visibleHour = Math.max(0, ((scroller?.scrollTop ?? 0) - TIMELINE_TOP_PADDING) / hourHeight);
    setHourHeight(next);
    requestAnimationFrame(() => { if (scroller) scroller.scrollTop = TIMELINE_TOP_PADDING + visibleHour * next; });
  };

  return <section ref={workspaceRef} className="flex min-h-0 flex-1 overflow-hidden" aria-label="脉络多日视图" data-timeline-overview data-overview-locked={readOnly}>
    <div ref={viewportRef} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-overview-horizontal>
        <div data-overview-date-row className="flex h-7 shrink-0 border-b border-stone-200/70 dark:border-stone-700">
          <div data-overview-gutter className="w-8 shrink-0 bg-transparent" aria-hidden="true" />
          <div ref={dateScrollRef} {...scrollHandlers} data-overview-date-scroll="dates" data-overview-clipped-band="dates" className={horizontalClassName}>
          <div className="grid h-full min-h-0" style={columnsStyle}>
          {renderDates.map((date, index) => {
            const today = dateKeys[index] === todayKey;
            return <div key={dateKeys[index]} data-overview-render-date={dateKeys[index]} data-overview-date={visibleKeys.includes(dateKeys[index]) ? dateKeys[index] : undefined} data-overview-selected={dateKeys[index] === selectedKey} style={isMobile ? { scrollSnapAlign: 'start' } : undefined} className="relative flex min-w-0 items-baseline justify-center gap-1.5 border-l border-stone-200/70 py-1 dark:border-stone-700/80">
              {dateKeys[index] === selectedKey && <span className="absolute inset-x-5 bottom-0 h-0.5 bg-stone-600 dark:bg-stone-300" />}
              <span className={`text-[10px] tracking-[0.12em] ${today ? 'text-stone-700 dark:text-stone-200' : 'text-stone-400'}`}>{WEEKDAY_LABELS[date.getDay()]}</span>
              <span className={`font-serif text-lg tabular-nums leading-none ${today ? 'text-stone-900 dark:text-stone-50' : 'text-stone-600 dark:text-stone-300'}`} aria-current={today ? 'date' : undefined}>{date.getDate()}</span>
            </div>;
          })}
          </div>
          </div>
        </div>
        <div ref={bandsRef} className="flex min-h-0 flex-1 flex-col" data-overview-bands>
          <div className="flex shrink-0" style={{ height: agendaHeight }} data-overview-agenda aria-label="待办、排期与回顾">
            <div data-overview-gutter className="flex w-8 shrink-0 flex-col items-center gap-2 bg-transparent pt-2 text-stone-400"><ListTodo size={12} strokeWidth={1.5} /><span className="text-[9px] [writing-mode:vertical-rl] tracking-[0.2em]">待办</span></div>
            <div ref={agendaScrollRef} {...scrollHandlers} data-overview-date-scroll="agenda" data-overview-clipped-band="agenda" className={horizontalClassName}>
            <div className="grid h-full min-h-0" style={columnsStyle}>
            {renderDates.map((date, index) => {
              const dateKey = dateKeys[index];
              const weekStart = formatDateKey(getTimelineReviewPeriod(date, 'weekly').start);
              const monthStart = formatDateKey(getTimelineReviewPeriod(date, 'monthly').start);
              return <div key={dateKey} className="min-h-0 min-w-0" style={{ scrollSnapAlign: isMobile ? 'start' : undefined, ...(agendaTarget === dateKey ? { backgroundColor: 'rgba(109,130,114,0.12)', boxShadow: 'inset 0 0 0 1px #6d8272' } : {}) }}><TimelineMultiDayAgendaColumn {...dragActions} dateKey={dateKey} entries={(entriesByDate[dateKey] || []).filter((entry) => entry.primaryKind !== 'inProgress')} todos={todos} categories={categories} reviewKinds={getTimelineReviewKinds(date)}
                reviews={{ daily: dailyReviews.some((review) => review.date === dateKey), weekly: weeklyReviews.some((review) => review.weekStartDate === weekStart), monthly: monthlyReviews.some((review) => review.monthStartDate === monthStart) }}
                readOnly={readOnly} onOpenReview={(kind) => onOpenReview(kind, date)} onSelectTodo={onSelectTodo} onToggleTodoCompletion={onToggleTodoCompletion} /></div>;
            })}
            </div>
            </div>
          </div>
          <TimelineBandDivider disabled={readOnly} label="长按调整待办与时间轴高度" onStart={() => { dragBaseRef.current = agendaHeight; }}
            onResize={(delta) => setAgendaRatio(resizeTimelineAgendaRatio(availableHeight, dragBaseRef.current, delta))}
            onStep={(delta) => setAgendaRatio(resizeTimelineAgendaRatio(availableHeight, agendaHeight, delta))} />
          <div ref={scrollRef} data-overview-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-none pb-28 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex" style={{ height: canvasHeight }}>
              <div data-overview-gutter className="relative w-8 shrink-0 bg-transparent text-stone-400" aria-hidden="true">
                {Array.from({ length: 25 }, (_, hour) => <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums" style={{ top: TIMELINE_TOP_PADDING + hour * hourHeight }}>{String(hour).padStart(2, '0')}</span>)}
              </div>
              <div ref={horizontalRef} {...scrollHandlers} data-overview-date-scroll="time" data-overview-clipped-band="time" className={horizontalClassName} style={{ overflowAnchor: 'none' }}>
              <div className="grid h-full min-h-0" style={columnsStyle}>
              {renderDates.map((date, index) => <div key={dateKeys[index]} data-overview-column={dateKeys[index]} style={isMobile ? { scrollSnapAlign: 'start' } : undefined} className="relative flex min-h-0 min-w-0 border-l border-stone-200/70 dark:border-stone-700/80">
                <TimelineScheduleCanvas {...canvasProps} readOnly={readOnly} resolveMoveDay={resolveMoveDay} onLogMovePreview={previewMove} todoCategories={todoCategories} ref={(canvas) => { if (canvas) canvases.current.set(dateKeys[index], canvas); else canvases.current.delete(dateKeys[index]); }} currentDate={date} embedded sharedHourHeight={hourHeight} onHourHeightChange={changeScale} />
              </div>)}
              </div>
              </div>
            </div>
          </div>
        </div>
    </div>
    {!isMobile && <TimelineMultiDayScheduleRail {...dragActions} readOnly={readOnly} rail={rail} todos={todos} todoCategories={todoCategories} onSelectTodo={onSelectTodo} />}
  </section>;
};

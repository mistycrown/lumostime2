/**
 * @file TimelineMultiDayView.tsx
 * @input Visible dates, dated agendas/reviews and existing Bento record/plan actions
 * @output A two-band multi-day workspace with compact agenda rows and an unchanged time-block canvas
 * @pos Component (Timeline)
 * @updated 2026-11-12: Removes daily checks and the range toolbar, and makes all left gutters transparent to the page background.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ListTodo } from 'lucide-react';
import { DailyReview, MonthlyReview, TodoItem, WeeklyReview } from '../types';
import { buildTodoDateEntryMap, formatDateKey } from '../utils/todoScheduleUtils';
import { DEFAULT_TIMELINE_AGENDA_RATIO, getTimelineReviewKinds, getTimelineReviewPeriod, normalizeTimelineAgendaRatio, resizeTimelineAgendaRatio, resolveTimelineAgendaHeight, type TimelineReviewKind } from '../utils/timelineMultiDayLayout';
import { TimelineScheduleCanvas, TIMELINE_TOP_PADDING, type TimelineScheduleCanvasProps } from './TimelineScheduleCanvas';
import { TimelineBandDivider } from './TimelineBandDivider';
import { TimelineMultiDayAgendaColumn } from './TimelineMultiDayPanels';

interface TimelineMultiDayViewProps extends Omit<TimelineScheduleCanvasProps, 'currentDate'> {
  dates: Date[];
  selectedDate: Date;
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
  dates, selectedDate, onSelectTodo, onToggleTodoCompletion, dailyReviews = [], weeklyReviews = [], monthlyReviews = [], onOpenReview, ...canvasProps
}) => {
  const { todos, logs, categories } = canvasProps;
  const scrollRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const bandsRef = useRef<HTMLDivElement>(null);
  const dragBaseRef = useRef(0);
  const [availableHeight, setAvailableHeight] = useState(600);
  const [agendaRatio, setAgendaRatio] = useState(readAgendaRatio);
  const [hourHeight, setHourHeight] = useState(88);
  const dateKeys = useMemo(() => dates.map(formatDateKey), [dates]);
  const rangeKey = dateKeys.join(',');
  const todayKey = formatDateKey(new Date());
  const selectedKey = formatDateKey(selectedDate);
  const entriesByDate = useMemo(() => buildTodoDateEntryMap(todos, logs, dateKeys), [todos, logs, dateKeys]);
  const gridStyle = { gridTemplateColumns: `32px repeat(${dates.length}, minmax(0, 1fr))` };
  const canvasHeight = TIMELINE_TOP_PADDING + hourHeight * 24;
  const agendaHeight = resolveTimelineAgendaHeight(availableHeight, agendaRatio);
  const pinnedGutterStyle = { transform: 'translateX(var(--overview-scroll-left, 0px))' };

  useLayoutEffect(() => {
    const bands = bandsRef.current;
    const horizontal = horizontalRef.current;
    if (!bands || !horizontal) return;
    const update = () => {
      setAvailableHeight(bands.clientHeight);
      horizontal.style.setProperty('--overview-scroll-left', `${horizontal.scrollLeft}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bands);
    observer.observe(horizontal);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { localStorage.setItem(BAND_STORAGE_KEY, JSON.stringify({ agenda: agendaRatio })); }, [agendaRatio]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const horizontal = horizontalRef.current;
      if (horizontal) {
        const selected = horizontal.querySelector<HTMLElement>(`[data-overview-date="${selectedKey}"]`);
        const viewport = horizontal.getBoundingClientRect();
        const bounds = selected?.getBoundingClientRect();
        if (bounds && bounds.left < viewport.left + 32) horizontal.scrollLeft += bounds.left - viewport.left - 32;
        else if (bounds && bounds.right > viewport.right) horizontal.scrollLeft += bounds.right - viewport.right;
        horizontal.style.setProperty('--overview-scroll-left', `${horizontal.scrollLeft}px`);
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

  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="脉络多日视图" data-timeline-overview>
    <div ref={horizontalRef} className="min-h-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-overview-horizontal
      onScroll={(event) => event.currentTarget.style.setProperty('--overview-scroll-left', `${event.currentTarget.scrollLeft}px`)}>
      <div className="flex h-full min-h-0 flex-col" style={{ minWidth: 32 + dates.length * 96 }}>
        <div data-overview-date-row className="grid h-9 shrink-0 border-b border-stone-200/70 dark:border-stone-700" style={gridStyle}>
          <div data-overview-gutter className="sticky left-0 z-10 bg-transparent" aria-hidden="true" />
          {dates.map((date, index) => {
            const today = dateKeys[index] === todayKey;
            return <div key={dateKeys[index]} data-overview-date={dateKeys[index]} data-overview-selected={dateKeys[index] === selectedKey} className="relative flex min-w-0 items-baseline justify-center gap-1.5 border-l border-stone-200/70 py-2 dark:border-stone-700/80">
              {dateKeys[index] === selectedKey && <span className="absolute inset-x-5 bottom-0 h-0.5 bg-stone-600 dark:bg-stone-300" />}
              <span className={`text-[10px] tracking-[0.12em] ${today ? 'text-stone-700 dark:text-stone-200' : 'text-stone-400'}`}>{WEEKDAY_LABELS[date.getDay()]}</span>
              <span className={`font-serif text-lg tabular-nums leading-none ${today ? 'text-stone-900 dark:text-stone-50' : 'text-stone-600 dark:text-stone-300'}`} aria-current={today ? 'date' : undefined}>{date.getDate()}</span>
            </div>;
          })}
        </div>
        <div ref={bandsRef} className="flex min-h-0 flex-1 flex-col" data-overview-bands>
          <div className="grid shrink-0" style={{ ...gridStyle, height: agendaHeight }} data-overview-agenda aria-label="待办、排期与回顾">
            <div data-overview-gutter className="relative z-10 flex flex-col items-center gap-2 bg-transparent pt-2 text-stone-400" style={pinnedGutterStyle}><ListTodo size={12} strokeWidth={1.5} /><span className="text-[9px] [writing-mode:vertical-rl] tracking-[0.2em]">待办</span></div>
            {dates.map((date, index) => {
              const dateKey = dateKeys[index];
              const weekStart = formatDateKey(getTimelineReviewPeriod(date, 'weekly').start);
              const monthStart = formatDateKey(getTimelineReviewPeriod(date, 'monthly').start);
              return <TimelineMultiDayAgendaColumn key={dateKey} dateKey={dateKey} entries={(entriesByDate[dateKey] || []).filter((entry) => entry.primaryKind !== 'inProgress')} todos={todos} categories={categories} reviewKinds={getTimelineReviewKinds(date)}
                reviews={{ daily: dailyReviews.some((review) => review.date === dateKey), weekly: weeklyReviews.some((review) => review.weekStartDate === weekStart), monthly: monthlyReviews.some((review) => review.monthStartDate === monthStart) }}
                onOpenReview={(kind) => onOpenReview(kind, date)} onSelectTodo={onSelectTodo} onToggleTodoCompletion={onToggleTodoCompletion} />;
            })}
          </div>
          <TimelineBandDivider label="长按调整待办与时间轴高度" onStart={() => { dragBaseRef.current = agendaHeight; }}
            onResize={(delta) => setAgendaRatio(resizeTimelineAgendaRatio(availableHeight, dragBaseRef.current, delta))}
            onStep={(delta) => setAgendaRatio(resizeTimelineAgendaRatio(availableHeight, agendaHeight, delta))} />
          <div ref={scrollRef} data-overview-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pb-28 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="grid" style={{ ...gridStyle, height: canvasHeight }}>
              <div data-overview-gutter className="relative z-10 bg-transparent text-stone-400" style={pinnedGutterStyle} aria-hidden="true">
                {Array.from({ length: 25 }, (_, hour) => <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums" style={{ top: TIMELINE_TOP_PADDING + hour * hourHeight }}>{String(hour).padStart(2, '0')}</span>)}
              </div>
              {dates.map((date, index) => <div key={dateKeys[index]} data-overview-column={dateKeys[index]} className="flex min-h-0 min-w-0 border-l border-stone-200/70 dark:border-stone-700/80">
                <TimelineScheduleCanvas {...canvasProps} currentDate={date} embedded sharedHourHeight={hourHeight} onHourHeightChange={changeScale} />
              </div>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>;
};

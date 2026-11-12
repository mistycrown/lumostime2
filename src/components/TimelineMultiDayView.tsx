/**
 * @file TimelineMultiDayView.tsx
 * @updated 2026-11-12: Compacts controls and date headings so time blocks retain most of the workspace.
 * @input Visible dates, schedules, review availability, dated daily checks and record/plan actions
 * @output An editorial multi-day workspace with three resizable, aligned content bands
 * @pos Component (Timeline)
 * @updated 2026-11-12: Adds fixed review folios, collapsible daily checks and long-press band resizing while reusing Bento block interactions.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ClipboardCheck, ListTodo, Minus, Plus } from 'lucide-react';
import { CheckItem, DailyReview, MonthlyReview, TodoItem, WeeklyReview } from '../types';
import { buildTodoDateEntryMap, formatDateKey } from '../utils/todoScheduleUtils';
import { DEFAULT_TIMELINE_BAND_RATIOS, getTimelineReviewPeriod, normalizeTimelineBandRatios, resizeTimelineBand, resolveTimelineBandSizes, type TimelineBandSizes, type TimelineReviewKind } from '../utils/timelineMultiDayLayout';
import { TimelineScheduleCanvas, TIMELINE_TOP_PADDING, type TimelineScheduleCanvasProps } from './TimelineScheduleCanvas';
import { TimelineBandDivider } from './TimelineBandDivider';
import { TimelineMultiDayAgendaColumn, TimelineMultiDayChecksColumn } from './TimelineMultiDayPanels';
import { CustomSelect } from './CustomSelect';

interface TimelineMultiDayViewProps extends Omit<TimelineScheduleCanvasProps, 'currentDate'> {
  dates: Date[];
  onDayCountChange: (count: number) => void;
  onSelectTodo?: (todo: TodoItem, dateKey?: string) => void;
  onToggleTodoCompletion?: (todo: TodoItem, dateKey?: string) => void;
  dailyReviews?: DailyReview[];
  weeklyReviews?: WeeklyReview[];
  monthlyReviews?: MonthlyReview[];
  checkItemsByDate?: Record<string, CheckItem[]>;
  onCheckItemClick: (item: CheckItem, dateKey: string) => void;
  onOpenReview: (kind: TimelineReviewKind, date: Date) => void;
}

const BAND_STORAGE_KEY = 'lumostime_timeline_multi_day_bands';
const CHECKS_COLLAPSED_KEY = 'lumostime_timeline_multi_day_checks_collapsed';
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const readRatios = () => {
  try { return normalizeTimelineBandRatios(JSON.parse(localStorage.getItem(BAND_STORAGE_KEY) || 'null')); }
  catch { return { ...DEFAULT_TIMELINE_BAND_RATIOS }; }
};

export const TimelineMultiDayView: React.FC<TimelineMultiDayViewProps> = ({
  dates, onDayCountChange, onSelectTodo, onToggleTodoCompletion, dailyReviews = [], weeklyReviews = [], monthlyReviews = [],
  checkItemsByDate = {}, onCheckItemClick, onOpenReview, ...canvasProps
}) => {
  const { todos, logs, categories } = canvasProps;
  const scrollRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const bandsRef = useRef<HTMLDivElement>(null);
  const dragBaseRef = useRef<TimelineBandSizes | null>(null);
  const [availableHeight, setAvailableHeight] = useState(600);
  const [ratios, setRatios] = useState(readRatios);
  const [checksCollapsed, setChecksCollapsed] = useState(() => localStorage.getItem(CHECKS_COLLAPSED_KEY) === 'true');
  const [hourHeight, setHourHeight] = useState(88);
  const dateKeys = useMemo(() => dates.map(formatDateKey), [dates]);
  const rangeKey = dateKeys.join(',');
  const todayKey = formatDateKey(new Date());
  const entriesByDate = useMemo(() => buildTodoDateEntryMap(todos, logs, dateKeys), [todos, logs, dateKeys]);
  const gridStyle = { gridTemplateColumns: `32px repeat(${dates.length}, minmax(0, 1fr))` };
  const canvasHeight = TIMELINE_TOP_PADDING + hourHeight * 24;
  const sizes = resolveTimelineBandSizes(availableHeight, ratios, checksCollapsed);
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

  useEffect(() => { localStorage.setItem(BAND_STORAGE_KEY, JSON.stringify(ratios)); }, [ratios]);
  useEffect(() => { localStorage.setItem(CHECKS_COLLAPSED_KEY, String(checksCollapsed)); }, [checksCollapsed]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const horizontal = horizontalRef.current;
      horizontal?.style.setProperty('--overview-scroll-left', `${horizontal.scrollLeft}px`);
      if (!scrollRef.current) return;
      const now = new Date();
      const hour = dateKeys.includes(formatDateKey(now)) ? Math.max(0, now.getHours() - 1) : 8;
      scrollRef.current.scrollTop = TIMELINE_TOP_PADDING + hour * hourHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [rangeKey]);

  const changeScale = (height: number) => {
    const next = Math.max(52, Math.min(180, height));
    const scroller = scrollRef.current;
    const visibleHour = Math.max(0, ((scroller?.scrollTop ?? 0) - TIMELINE_TOP_PADDING) / hourHeight);
    setHourHeight(next);
    requestAnimationFrame(() => { if (scroller) scroller.scrollTop = TIMELINE_TOP_PADDING + visibleHour * next; });
  };
  const divider = (target: 'agenda' | 'checks') => <TimelineBandDivider
    label={target === 'agenda' ? '长按调整待办与下方区域高度' : '长按调整日课与时间轴高度'}
    onStart={() => { dragBaseRef.current = sizes; }}
    onResize={(delta) => setRatios(resizeTimelineBand(dragBaseRef.current || sizes, target, delta, checksCollapsed))}
    onStep={(delta) => setRatios(resizeTimelineBand(sizes, target, delta, checksCollapsed))}
  />;
  const iconButtonClass = 'flex h-7 w-7 items-center justify-center rounded-full text-stone-400 outline-none transition-colors hover:bg-stone-200/50 hover:text-stone-700 focus-visible:ring-1 focus-visible:ring-stone-400 disabled:opacity-30 dark:hover:bg-stone-800 dark:hover:text-stone-200';

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="脉络多日视图" data-timeline-overview>
      <div data-overview-toolbar className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-stone-200/70 px-3 dark:border-stone-700 md:px-4">
        <span className="truncate text-[11px] tabular-nums tracking-wide text-stone-500 dark:text-stone-400">{dates[0].toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })}{dates.length > 1 && ` – ${dates[dates.length - 1].toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}`}</span>
        <div className="flex shrink-0 items-center gap-0.5 md:gap-1.5">
          <button type="button" className={iconButtonClass} aria-label="缩小时间轴" onClick={() => changeScale(hourHeight - 16)} disabled={hourHeight <= 52}><Minus size={14} /></button>
          <button type="button" className={iconButtonClass} aria-label="放大时间轴" onClick={() => changeScale(hourHeight + 16)} disabled={hourHeight >= 180}><Plus size={14} /></button>
          <button type="button" aria-label={checksCollapsed ? '显示日课' : '收起日课'} aria-expanded={!checksCollapsed} onClick={() => setChecksCollapsed((previous) => !previous)}
            className={`${iconButtonClass} ${checksCollapsed ? '' : 'bg-stone-200/60 text-stone-700 dark:bg-stone-800 dark:text-stone-200'}`}><ClipboardCheck size={15} /></button>
          <CustomSelect ariaLabel="展示天数" value={String(dates.length)} options={Array.from({ length: 14 }, (_, index) => ({ value: String(index + 1), label: `${index + 1}天` }))} onChange={(value) => onDayCountChange(Number(value))} className="w-[4.5rem] shrink-0 [&>button]:rounded-md [&>button]:border-transparent [&>button]:bg-transparent [&>button]:px-2 [&>button]:py-1 [&>button]:text-xs" renderDropdownInPortal />
        </div>
      </div>
      <div ref={horizontalRef} className="min-h-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-overview-horizontal
        onScroll={(event) => event.currentTarget.style.setProperty('--overview-scroll-left', `${event.currentTarget.scrollLeft}px`)}>
        <div className="flex h-full min-h-0 flex-col" style={{ minWidth: 32 + dates.length * 96 }}>
          <div data-overview-date-row className="grid h-9 shrink-0 border-b border-stone-200/70 dark:border-stone-700" style={gridStyle}>
            <div className="sticky left-0 z-10 flex items-center justify-center bg-[#faf9f6] text-stone-300 dark:bg-stone-950" aria-hidden="true"><CalendarDays size={14} strokeWidth={1.5} /></div>
            {dates.map((date, index) => {
              const today = dateKeys[index] === todayKey;
              return <div key={dateKeys[index]} data-overview-date={dateKeys[index]} className="relative flex min-w-0 items-baseline justify-center gap-1.5 border-l border-stone-200/70 py-2 dark:border-stone-700/80">
                {today && <span className="absolute inset-x-5 bottom-0 h-0.5 bg-stone-600 dark:bg-stone-300" />}
                <span className={`text-[10px] tracking-[0.12em] ${today ? 'text-stone-700 dark:text-stone-200' : 'text-stone-400'}`}>{WEEKDAY_LABELS[date.getDay()]}</span>
                <span className={`font-serif text-lg tabular-nums leading-none ${today ? 'text-stone-900 dark:text-stone-50' : 'text-stone-600 dark:text-stone-300'}`} aria-current={today ? 'date' : undefined}>{date.getDate()}</span>
              </div>;
            })}
          </div>
          <div ref={bandsRef} className="flex min-h-0 flex-1 flex-col" data-overview-bands>
            <div className="grid shrink-0" style={{ ...gridStyle, height: sizes.agenda }} data-overview-agenda aria-label="待办、排期与回顾">
              <div className="relative z-10 flex flex-col items-center gap-2 bg-[#faf9f6] pt-3 text-stone-400 dark:bg-stone-950" style={pinnedGutterStyle}><ListTodo size={14} strokeWidth={1.5} /><span className="text-[10px] [writing-mode:vertical-rl] tracking-[0.2em]">待办</span></div>
              {dates.map((date, index) => {
                const dateKey = dateKeys[index];
                const weekStart = formatDateKey(getTimelineReviewPeriod(date, 'weekly').start);
                const monthStart = formatDateKey(getTimelineReviewPeriod(date, 'monthly').start);
                return <TimelineMultiDayAgendaColumn key={dateKey} dateKey={dateKey} entries={(entriesByDate[dateKey] || []).filter((entry) => entry.primaryKind !== 'inProgress')} todos={todos} categories={categories}
                  reviews={{ daily: dailyReviews.some((review) => review.date === dateKey), weekly: weeklyReviews.some((review) => review.weekStartDate === weekStart), monthly: monthlyReviews.some((review) => review.monthStartDate === monthStart) }}
                  onOpenReview={(kind) => onOpenReview(kind, date)} onSelectTodo={onSelectTodo} onToggleTodoCompletion={onToggleTodoCompletion} />;
              })}
            </div>
            {divider('agenda')}
            {!checksCollapsed && <>
              <div className="grid shrink-0" style={{ ...gridStyle, height: sizes.checks }} data-overview-check-band aria-label="每日日课">
                <div className="relative z-10 flex flex-col items-center gap-2 bg-[#faf9f6] pt-2.5 text-stone-400 dark:bg-stone-950" style={pinnedGutterStyle}><ClipboardCheck size={14} strokeWidth={1.5} /><span className="text-[10px] [writing-mode:vertical-rl] tracking-[0.2em]">日课</span></div>
                {dateKeys.map((dateKey) => <TimelineMultiDayChecksColumn key={dateKey} dateKey={dateKey} items={checkItemsByDate[dateKey] || []} onCheck={onCheckItemClick} />)}
              </div>
              {divider('checks')}
            </>}
            <div ref={scrollRef} data-overview-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pb-28 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="grid" style={{ ...gridStyle, height: canvasHeight }}>
                <div className="relative z-10 bg-[#faf9f6] text-stone-400 dark:bg-stone-950" style={pinnedGutterStyle} aria-hidden="true">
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
    </section>
  );
};

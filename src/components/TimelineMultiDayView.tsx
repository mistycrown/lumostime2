/**
 * @file TimelineMultiDayView.tsx
 * @input Visible dates, dated todos, timeline data and existing record/plan callbacks
 * @output An adjustable multi-day agenda with a todo strip and aligned time columns
 * @pos Component (Timeline)
 * @updated 2026-11-10: Shares scrolling/zoom and keeps the time ruler aligned through horizontal panning and responsive range changes.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Minus, Plus, Repeat2 } from 'lucide-react';
import { TodoItem } from '../types';
import { buildTodoDateEntryMap, formatDateKey } from '../utils/todoScheduleUtils';
import { canCompleteTodoOccurrence } from '../utils/todoOccurrenceUtils';
import { toCssColor } from '../utils/colorUtils';
import { TimelineScheduleCanvas, TIMELINE_TOP_PADDING, type TimelineScheduleCanvasProps } from './TimelineScheduleCanvas';
import { CustomSelect } from './CustomSelect';

interface TimelineMultiDayViewProps extends Omit<TimelineScheduleCanvasProps, 'currentDate'> {
  dates: Date[];
  onDayCountChange: (count: number) => void;
  onSelectTodo?: (todo: TodoItem) => void;
  onToggleTodoCompletion?: (todo: TodoItem, dateKey?: string) => void;
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const TimelineMultiDayView: React.FC<TimelineMultiDayViewProps> = ({
  dates, onDayCountChange, onSelectTodo, onToggleTodoCompletion, ...canvasProps
}) => {
  const { todos, logs, categories } = canvasProps;
  const scrollRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const [hourHeight, setHourHeight] = useState(88);
  const dateKeys = dates.map(formatDateKey);
  const rangeKey = dateKeys.join(',');
  const todayKey = formatDateKey(new Date());
  const entriesByDate = useMemo(() => buildTodoDateEntryMap(todos, logs, dateKeys), [todos, logs, rangeKey]);
  const gridStyle = { gridTemplateColumns: `32px repeat(${dates.length}, minmax(0, 1fr))` };
  const canvasHeight = TIMELINE_TOP_PADDING + hourHeight * 24;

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
    requestAnimationFrame(() => {
      if (scroller) scroller.scrollTop = TIMELINE_TOP_PADDING + visibleHour * next;
    });
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="脉络多日视图" data-timeline-overview>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200/80 px-3 py-1.5 dark:border-stone-700">
        <span className="text-xs tabular-nums text-stone-500 dark:text-stone-400">{dates[0].toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })}{dates.length > 1 && ` – ${dates[dates.length - 1].toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}`}</span>
        <CustomSelect ariaLabel="展示天数" value={String(dates.length)} options={Array.from({ length: 14 }, (_, index) => ({ value: String(index + 1), label: `${index + 1}天` }))} onChange={(value) => onDayCountChange(Number(value))} className="w-20 shrink-0" renderDropdownInPortal />
      </div>
      <div ref={horizontalRef} className="min-h-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-overview-horizontal
        onScroll={(event) => event.currentTarget.style.setProperty('--overview-scroll-left', `${event.currentTarget.scrollLeft}px`)}>
        <div className="flex h-full min-h-0 flex-col" style={{ minWidth: 32 + dates.length * 96 }}>
          <div className="grid shrink-0 border-b border-stone-200/80 dark:border-stone-700" style={gridStyle}>
            <div className="sticky left-0 z-10 bg-[#faf9f6] dark:bg-stone-950" aria-hidden="true" />
            {dates.map((date, index) => {
              const today = dateKeys[index] === todayKey;
              return (
                <div key={dateKeys[index]} data-overview-date={dateKeys[index]}
                  className={`flex min-w-0 items-baseline justify-center gap-1.5 border-l border-stone-200/80 px-1 py-3 dark:border-stone-700 ${today ? 'bg-stone-200/40 dark:bg-stone-800/50' : ''}`}>
                  <span className={`text-[11px] ${today ? 'font-bold text-stone-800 dark:text-stone-100' : 'text-stone-400'}`}>{WEEKDAY_LABELS[date.getDay()]}</span>
                  <span className="font-serif text-xl tabular-nums leading-none text-stone-800 dark:text-stone-100" aria-current={today ? 'date' : undefined}>{date.getDate()}</span>
                </div>
              );
            })}
          </div>

          <div className="grid max-h-[min(26vh,200px)] shrink-0 overflow-y-auto border-b border-stone-200/80 dark:border-stone-700" style={gridStyle} aria-label="每日待办">
            <div className="sticky top-0 z-10 flex flex-col items-center gap-1 bg-[#faf9f6] pt-2 text-stone-400 dark:bg-stone-950" style={{ transform: 'translateX(var(--overview-scroll-left, 0px))' }}>
              <span className="text-[10px]">待办</span>
              <button type="button" onClick={() => changeScale(hourHeight + 16)} disabled={hourHeight >= 180} aria-label="放大时间轴" className="rounded p-1.5 hover:bg-stone-200/50 disabled:opacity-30 focus-visible:outline focus-visible:outline-stone-400"><Plus size={14} /></button>
              <button type="button" onClick={() => changeScale(hourHeight - 16)} disabled={hourHeight <= 52} aria-label="缩小时间轴" className="rounded p-1.5 hover:bg-stone-200/50 disabled:opacity-30 focus-visible:outline focus-visible:outline-stone-400"><Minus size={14} /></button>
            </div>
            {dateKeys.map((dateKey) => {
              const entries = (entriesByDate[dateKey] || []).filter((entry) => entry.primaryKind !== 'inProgress');
              return (
                <div key={dateKey} data-overview-todos={dateKey} className="min-h-28 min-w-0 space-y-1 border-l border-stone-200/80 p-1.5 dark:border-stone-700">
                  {entries.map(({ todo, badges }) => {
                    const completed = todo.isCompleted || badges.completed;
                    const locked = Boolean(todo.recurrenceRule && !canCompleteTodoOccurrence(todo, dateKey));
                    const parent = todo.parentTodoId ? todos.find((item) => item.id === todo.parentTodoId) : undefined;
                    const color = categories.find((category) => category.id === todo.linkedCategoryId)?.themeColor || '#78716c';
                    return (
                      <div key={todo.id} className="flex min-w-0 items-start rounded-sm border-l-2 py-1 pr-1" style={{ borderColor: color, backgroundColor: toCssColor(color, 'background', 0.07) }}>
                        <button type="button" disabled={locked || !onToggleTodoCompletion} aria-label={`${completed ? '标记为未完成' : '标记为已完成'}：${todo.title}`}
                          onClick={() => onToggleTodoCompletion?.(todo, dateKey)} className="flex h-6 w-6 shrink-0 items-center justify-center text-stone-400 focus-visible:outline focus-visible:outline-stone-400 disabled:cursor-default">
                          {locked ? <Repeat2 size={12} /> : <span className="flex h-3 w-3 items-center justify-center rounded-full border border-current">{completed && <Check size={9} />}</span>}
                        </button>
                        <button type="button" onClick={() => onSelectTodo?.(todo)} title={`${todo.title}${parent ? ` @${parent.title}` : ''}`}
                          className={`min-w-0 flex-1 py-0.5 text-left text-xs leading-5 focus-visible:outline focus-visible:outline-stone-400 ${completed ? 'text-stone-400 line-through' : 'text-stone-700 dark:text-stone-200'}`}>
                          <span className="line-clamp-2 break-words">{todo.title}{parent && <span className="text-stone-400">{` @${parent.title}`}</span>}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div ref={scrollRef} data-overview-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain pb-28 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="grid" style={{ ...gridStyle, height: canvasHeight }}>
              <div className="relative z-10 bg-[#faf9f6] text-stone-400 dark:bg-stone-950" style={{ transform: 'translateX(var(--overview-scroll-left, 0px))' }} aria-hidden="true">
                {Array.from({ length: 25 }, (_, hour) => <span key={hour} className="absolute right-1 -translate-y-1/2 text-[10px] tabular-nums" style={{ top: TIMELINE_TOP_PADDING + hour * hourHeight }}>{String(hour).padStart(2, '0')}</span>)}
              </div>
              {dates.map((date, index) => (
                <div key={dateKeys[index]} data-overview-column={dateKeys[index]} className="flex min-h-0 min-w-0 border-l border-stone-200/80 dark:border-stone-700">
                  <TimelineScheduleCanvas {...canvasProps} currentDate={date} embedded sharedHourHeight={hourHeight} onHourHeightChange={changeScale} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/**
 * @file TimelineMultiDayNavigation.tsx
 * @input Selected date, visible day count and date/range callbacks
 * @output Header navigation with one calendar panel for date jumps and direct day-count selection
 * @pos Component (Timeline)
 * @updated 2026-11-12: Implements the explicitly requested calendar picker alongside Today without an extra toolbar or dropdown.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatDateKey } from '../utils/todoScheduleUtils';
import { getTimelineMonthGrid, shiftTimelineOverviewDate } from '../utils/timelineMultiDayUtils';

interface TimelineMultiDayNavigationProps {
  currentDate: Date;
  dayCount: number;
  onDateChange: (date: Date) => void;
  onDayCountChange: (count: number) => void;
}

export const TimelineMultiDayNavigation: React.FC<TimelineMultiDayNavigationProps> = ({ currentDate, dayCount, onDateChange, onDayCountChange }) => {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 48, right: 8 });
  const selectedKey = formatDateKey(currentDate);
  const todayKey = formatDateKey(new Date());
  const close = () => { setOpen(false); triggerRef.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const bounds = triggerRef.current?.getBoundingClientRect();
      if (bounds) setPosition({ top: bounds.bottom + 6, right: Math.max(8, window.innerWidth - bounds.right) });
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'Tab') {
        const buttons = panelRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    update();
    const frame = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus());
    window.addEventListener('resize', update);
    window.addEventListener('keydown', keydown);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', update); window.removeEventListener('keydown', keydown); };
  }, [open]);
  const iconClass = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-500 outline-none hover:bg-stone-100 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-800';

  return <div className="flex shrink-0 items-center gap-0.5" data-overview-navigation>
    <button type="button" aria-label={`前${dayCount}日`} className={iconClass} onClick={() => onDateChange(shiftTimelineOverviewDate(currentDate, dayCount, -1))}><ChevronLeft size={15} /></button>
    <button type="button" className="h-7 rounded-full border border-stone-300 px-2 text-[11px] text-stone-500 outline-none hover:bg-stone-100 focus-visible:ring-1 focus-visible:ring-stone-400 dark:border-stone-600 dark:hover:bg-stone-800" onClick={() => onDateChange(new Date())}>今天</button>
    <button type="button" aria-label={`后${dayCount}日`} className={iconClass} onClick={() => onDateChange(shiftTimelineOverviewDate(currentDate, dayCount, 1))}><ChevronRight size={15} /></button>
    <button ref={triggerRef} type="button" aria-label="选择日期与展示天数" aria-expanded={open} aria-haspopup="dialog" className={iconClass}
      onClick={() => { setMonth(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)); setOpen((previous) => !previous); }}><CalendarDays size={15} /></button>
    {open && createPortal(<>
      <div className="fixed inset-0 z-[170] bg-stone-950/10" onClick={close} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="日期与展示天数" data-overview-calendar
        className="fixed z-[171] max-h-[calc(100dvh-4rem)] w-[304px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-stone-200 bg-[#faf9f6] p-3 text-stone-700 shadow-xl dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        style={position}>
        <div className="mb-2 flex items-center justify-between"><span className="text-xs font-medium">日期</span><button type="button" className={iconClass} aria-label="关闭日期选择" onClick={close}><X size={14} /></button></div>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className={iconClass} aria-label="上个月" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={15} /></button>
          <span className="text-sm tabular-nums">{month.getFullYear()}年{month.getMonth() + 1}月</span>
          <button type="button" className={iconClass} aria-label="下个月" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={15} /></button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {['一', '二', '三', '四', '五', '六', '日'].map((label) => <span key={label} className="pb-1 text-[10px] text-stone-400">{label}</span>)}
          {getTimelineMonthGrid(month).map((date) => {
            const key = formatDateKey(date);
            return <button key={key} type="button" data-overview-calendar-date={key} aria-label={key} aria-pressed={key === selectedKey} aria-current={key === todayKey ? 'date' : undefined}
              onClick={() => { onDateChange(date); close(); }}
              className={`h-8 rounded text-xs tabular-nums outline-none focus-visible:ring-1 focus-visible:ring-stone-400 ${key === selectedKey ? 'bg-stone-700 text-white dark:bg-stone-200 dark:text-stone-900' : date.getMonth() !== month.getMonth() ? 'text-stone-300 dark:text-stone-600' : 'hover:bg-stone-200/70 dark:hover:bg-stone-800'} ${key === todayKey ? 'font-bold underline underline-offset-4' : ''}`}>{date.getDate()}</button>;
          })}
        </div>
        <div className="mt-3 border-t border-stone-200 pt-2.5 dark:border-stone-700">
          <div className="mb-2 text-xs font-medium">展示天数</div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 14 }, (_, index) => index + 1).map((count) => <button key={count} type="button" data-overview-day-count={count} aria-pressed={dayCount === count}
              className={`h-7 rounded text-[11px] outline-none focus-visible:ring-1 focus-visible:ring-stone-400 ${dayCount === count ? 'bg-stone-700 text-white dark:bg-stone-200 dark:text-stone-900' : 'text-stone-500 hover:bg-stone-200/70 dark:hover:bg-stone-800'}`} onClick={() => onDayCountChange(count)}>{count}天</button>)}
          </div>
        </div>
      </div>
    </>, document.body)}
  </div>;
};

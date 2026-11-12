/**
 * @file TodoScheduleDateNavigation.tsx
 * @updated 2026-11-12: Offers six desktop day presets from 5 through 10 when day selection is enabled.
 * @input Visible period, date paging callbacks and optional multi-day count settings
 * @output Shared old-style period selector backed by the original TodoDatePickerModal
 * @pos Component (Todo scheduling)
 * @updated 2026-11-12: Preserves the original Todo date-picker appearance across all four planners.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TodoDatePickerModal } from './TodoDatePickerModal';
import { formatDateKey, parseDateKey } from '../utils/todoScheduleUtils';
import { shiftTimelineOverviewDate, TIMELINE_DESKTOP_DAY_COUNTS } from '../utils/timelineMultiDayUtils';

export interface TodoScheduleDateNavigationProps {
  currentDate: Date;
  dayCount?: number;
  onDateChange: (date: Date) => void;
  onDayCountChange?: (count: number) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onToday?: () => void;
  previousLabel?: string;
  nextLabel?: string;
}

export const TodoScheduleDateNavigation: React.FC<TodoScheduleDateNavigationProps & { label: string }> = ({ currentDate, dayCount = 7, onDateChange, onDayCountChange, onPrevious, onNext, previousLabel, nextLabel, label }) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'Tab') {
        const buttons = panelRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        if (!buttons?.length) return;
        const first = buttons[0]; const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    const frame = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('.date-picker-selected, button')?.focus());
    document.addEventListener('keydown', keydown);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('keydown', keydown); };
  }, [open]);
  const iconClass = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-500 outline-none hover:bg-stone-200/50 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-800';
  return <div className="flex min-w-0 items-center gap-0.5" data-overview-navigation data-schedule-date-navigation>
    <button type="button" data-schedule-date-previous aria-label={previousLabel || `前${dayCount}日`} className={iconClass} onClick={onPrevious || (() => onDateChange(shiftTimelineOverviewDate(currentDate, dayCount, -1)))}><ChevronLeft size={15} /></button>
    <button ref={triggerRef} type="button" data-schedule-calendar-trigger aria-label={onDayCountChange ? '选择日期与展示天数' : '选择日期'} aria-expanded={open} aria-haspopup="dialog" title={label}
      className="h-7 min-w-0 truncate rounded-full px-1.5 text-[13px] tabular-nums tracking-[0.08em] text-stone-500 outline-none hover:bg-stone-200/50 focus-visible:ring-1 focus-visible:ring-stone-400 dark:text-stone-300 dark:hover:bg-stone-800" onClick={() => setOpen(true)}>{label}</button>
    <button type="button" data-schedule-date-next aria-label={nextLabel || `后${dayCount}日`} className={iconClass} onClick={onNext || (() => onDateChange(shiftTimelineOverviewDate(currentDate, dayCount, 1)))}><ChevronRight size={15} /></button>
    {open && createPortal(<div ref={panelRef} data-overview-calendar data-schedule-calendar>
      <TodoDatePickerModal isOpen title="跳到某一天" value={formatDateKey(currentDate)} onClose={close} onSelect={(value) => { const date = parseDateKey(value); if (date) onDateChange(date); }}
        footer={onDayCountChange && <div className="border-t border-stone-200 px-5 py-3">
          <div className="mb-2 text-[11px] tracking-wider text-stone-500">展示天数</div>
          <div className="grid grid-cols-6 gap-1">{TIMELINE_DESKTOP_DAY_COUNTS.map((count) => <button key={count} type="button" data-overview-day-count={count} aria-pressed={dayCount === count}
            className={`h-7 rounded text-[11px] outline-none focus-visible:ring-1 focus-visible:ring-stone-400 ${dayCount === count ? 'bg-stone-200/70 text-stone-800' : 'text-stone-500 hover:bg-stone-200/50'}`} onClick={() => onDayCountChange(count)}>{count}天</button>)}</div>
        </div>} />
    </div>, document.body)}
  </div>;
};

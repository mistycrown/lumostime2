/**
 * @file TimelinePlanTimeEditor.tsx
 * @input Current plan, resolved title/theme and guarded save/return callbacks
 * @output Same-sheet plan rescheduling with numeric date/time entry and delay previews
 * @pos Component (Timeline plan actions)
 * @updated 2026-11-03: Adds non-cumulative delays, duration-linked start entry, focus/back handling and keyboard avoidance.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type { Log } from '../types';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import {
  formatTimelinePlanTime, getTimelinePlanTimeDraft, parseTimelinePlanClock,
  parseTimelinePlanTimeDraft, shiftTimelinePlanTime,
  type TimelinePlanTimeDraft, type TimelinePlanTimeRange
} from '../utils/timelinePlanTimeUtils';

interface TimelinePlanTimeEditorProps {
  log: Log;
  title: string;
  isDarkMode: boolean;
  onSave: (range: TimelinePlanTimeRange) => boolean;
  onBack: () => void;
}

export const TimelinePlanTimeEditor: React.FC<TimelinePlanTimeEditorProps> = ({ log, title, isDarkMode, onSave, onBack }) => {
  const panel = useTodoDateDialog(onBack);
  const initial = getTimelinePlanTimeDraft(log);
  const [draft, setDraft] = useState(initial);
  const [delay, setDelay] = useState<number | null>(null);
  const [error, setError] = useState('');
  const duration = useRef(log.endTime - log.startTime);
  const [viewport, setViewport] = useState<{ top: number; height: number } | null>(null);
  const range = delay !== null ? shiftTimelinePlanTime(log, delay) : parseTimelinePlanTimeDraft(draft);
  const isChanged = delay !== null || draft.date !== initial.date || draft.start !== initial.start || draft.end !== initial.end;
  const validationError = range ? '' : delay !== null ? '推迟后跨越午夜，请重新设置起止时间' : '请输入有效日期，结束时间需晚于开始时间';
  const focusStyle = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';

  useEffect(() => {
    const visualViewport = window.visualViewport;
    if (!visualViewport) return;
    const update = () => setViewport({ top: visualViewport.offsetTop, height: visualViewport.height });
    update();
    visualViewport.addEventListener('resize', update);
    visualViewport.addEventListener('scroll', update);
    return () => {
      visualViewport.removeEventListener('resize', update);
      visualViewport.removeEventListener('scroll', update);
    };
  }, []);

  const changeField = (field: keyof TimelinePlanTimeDraft, value: string) => {
    const next = { ...draft, [field]: value.replace(/\D/g, '').slice(0, field === 'date' ? 8 : 4) };
    setDelay(null);
    setError('');
    if (field === 'start') {
      const startMinutes = parseTimelinePlanClock(next.start);
      if (startMinutes !== null) {
        const endMinutes = startMinutes + Math.round(duration.current / 60000);
        next.end = endMinutes < 1440 ? `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}${String(endMinutes % 60).padStart(2, '0')}` : '';
      }
    }
    if (field === 'end') {
      const nextRange = parseTimelinePlanTimeDraft(next);
      if (nextRange) duration.current = nextRange.endTime - nextRange.startTime;
    }
    setDraft(next);
  };

  const save = () => {
    if (!range || !isChanged) return;
    try {
      if (!onSave(range)) setError('计划已变更，请重新打开后调整');
    } catch {
      setError('保存失败，请重试');
    }
  };

  return (
    <div data-theme-mode={isDarkMode ? 'dark' : 'light'} className="fixed inset-x-0 z-[130] flex items-end justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 backdrop-blur-sm md:items-center md:py-4"
      style={{ top: viewport?.top ?? 0, height: viewport?.height ?? '100dvh' }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onBack(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="timeline-plan-time-title"
        className="flex max-h-full w-full max-w-[26rem] flex-col overflow-hidden rounded-[2rem] border border-stone-200 bg-[#faf9f6] shadow-[0_26px_70px_rgba(15,23,42,0.14)] dark:border-stone-700 dark:bg-stone-900">
        <header className="relative shrink-0 border-b border-stone-200 px-5 py-4 pr-14 dark:border-stone-700">
          <button type="button" onClick={onBack} aria-label="返回计划操作" className={`flex items-center gap-1 rounded text-xs text-stone-500 dark:text-stone-400 ${focusStyle}`}>
            <ArrowLeft size={14} />调整时间
          </button>
          <h2 id="timeline-plan-time-title" className="mt-2 line-clamp-2 break-words text-lg font-medium text-stone-800 dark:text-stone-100">{title}</h2>
          <p className="mt-1 text-xs tabular-nums text-stone-500 dark:text-stone-400">{formatTimelinePlanTime(log)}</p>
          <button type="button" onClick={onBack} aria-label="取消时间调整" className={`absolute right-4 top-4 rounded-full p-2 text-stone-400 hover:bg-white dark:hover:bg-stone-800 ${focusStyle}`}><X size={16} /></button>
        </header>
        <form className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <p className="mb-2 text-xs text-stone-500 dark:text-stone-400">快捷推迟</p>
          <div className="mb-5 grid grid-cols-3 gap-2">
            {[15, 30, 60].map((minutes) => <button key={minutes} type="button" aria-pressed={delay === minutes}
              onClick={() => {
                setDelay(minutes);
                setError('');
                duration.current = log.endTime - log.startTime;
                const shifted = shiftTimelinePlanTime(log, minutes);
                if (shifted) setDraft(getTimelinePlanTimeDraft(shifted));
              }}
              className={`rounded-xl border px-1 py-3 text-sm transition-colors ${focusStyle} ${delay === minutes
                ? 'border-stone-700 bg-stone-700 text-white dark:border-stone-300 dark:bg-stone-300 dark:text-stone-900'
                : 'border-stone-200 bg-white/80 text-stone-700 hover:border-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200'}`}>
              {minutes === 60 ? '1 小时' : `${minutes} 分钟`}
            </button>)}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            {(['date', 'start', 'end'] as const).map((field) => <label key={field} className={`block min-w-0 text-xs text-stone-500 dark:text-stone-400 ${field === 'date' ? 'col-span-2' : ''}`}>
              {field === 'date' ? '日期' : field === 'start' ? '开始时间' : '结束时间'}
              <input type="text" inputMode="numeric" autoComplete="off" maxLength={field === 'date' ? 8 : 4}
                aria-label={field === 'date' ? '计划日期' : field === 'start' ? '计划开始时间' : '计划结束时间'}
                placeholder={field === 'date' ? 'YYYYMMDD' : 'HHMM'} value={draft[field]}
                onChange={(event) => changeField(field, event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault(); }}
                className="mt-1 w-full min-w-0 rounded-none border-0 border-b border-stone-200 bg-transparent py-2 text-2xl tabular-nums tracking-[0.08em] text-stone-800 outline-none placeholder:text-stone-300 focus:border-stone-500 dark:border-stone-700 dark:text-stone-100 dark:focus:border-stone-400" />
            </label>)}
          </div>
          <p role={error || validationError ? 'alert' : 'status'} aria-live="polite"
            className={`mt-4 min-h-5 text-xs leading-5 tabular-nums ${error || validationError ? 'text-red-600 dark:text-red-300' : 'text-stone-500 dark:text-stone-400'}`}>
            {error || validationError || (range && formatTimelinePlanTime(range))}
          </p>
          <footer className="mt-4 flex items-center justify-end gap-5 border-t border-stone-200 pt-4 dark:border-stone-700">
            <button type="button" onClick={onBack} className={`rounded px-1 py-2 text-sm text-stone-500 dark:text-stone-400 ${focusStyle}`}>取消</button>
            <button type="submit" disabled={!range || !isChanged} className={`rounded-xl bg-stone-800 px-4 py-3 text-sm text-white disabled:opacity-40 dark:bg-stone-200 dark:text-stone-900 ${focusStyle}`}>保存调整</button>
          </footer>
        </form>
      </div>
    </div>
  );
};

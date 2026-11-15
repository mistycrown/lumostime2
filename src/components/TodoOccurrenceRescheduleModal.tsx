/**
 * @file TodoOccurrenceRescheduleModal.tsx
 * @input Original occurrence, scheduled date and save/close callbacks
 * @output Validated YYYYMMDD single-occurrence date entry
 * @pos Component (Todo)
 * @updated 2026-11-15: Adds digit-only rescheduling without changing the recurring series.
 */
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import { formatDateKey, parseDateKey } from '../utils/todoScheduleUtils';

interface TodoOccurrenceRescheduleModalProps {
  date?: string;
  onSave: (dateKey: string) => void;
  onClose: () => void;
}

export const TodoOccurrenceRescheduleModal: React.FC<TodoOccurrenceRescheduleModalProps> = ({ date, onSave, onClose }) => {
  const [digits, setDigits] = useState((date || formatDateKey(new Date())).replaceAll('-', ''));
  const panel = useTodoDateDialog(onClose);
  const dateKey = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const valid = digits.length === 8 && Boolean(parseDateKey(dateKey)) && dateKey >= formatDateKey(new Date());

  return createPortal(<div className="todo-date-picker-backdrop fixed inset-0 z-[140] flex items-center justify-center bg-stone-100/80 px-5 backdrop-blur-sm"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="todo-reschedule-title"
      className="todo-date-picker w-full max-w-sm border border-stone-200 bg-[#fbf8f3] p-6 text-stone-700 shadow-lg">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="todo-reschedule-title" className="text-lg font-medium">改期本次</h2>
        <button type="button" aria-label="关闭改期" onClick={onClose} className="p-2 text-stone-400 outline-none focus-visible:ring-1 focus-visible:ring-stone-400"><X size={18} /></button>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); if (valid) onSave(dateKey); }}>
        <label htmlFor="todo-reschedule-date" className="mb-2 block text-sm">执行日期</label>
        <input id="todo-reschedule-date" type="text" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
          value={digits} placeholder="YYYYMMDD" onChange={(event) => setDigits(event.target.value.replace(/\D/g, '').slice(0, 8))}
          className="w-full border-b border-stone-300 bg-transparent py-3 font-mono text-lg tracking-widest outline-none focus-visible:border-stone-600 focus-visible:ring-1 focus-visible:ring-stone-400" />
        <div className="mt-6 flex justify-end gap-5">
          <button type="button" onClick={onClose} className="text-sm text-stone-500">取消</button>
          <button type="submit" disabled={!valid} className="text-sm font-medium text-stone-800 disabled:opacity-30">确定</button>
        </div>
      </form>
    </div>
  </div>, document.body);
};

/**
 * @file TodoRecurringActionConfirmModal.tsx
 * @input The exact pending occurrence and optional Maybe destination
 * @output Date-specific skip or reschedule confirmation
 * @pos Component (Todo)
 * @updated 2026-11-16: Confirms the source and destination before changing recurring task dates.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { useTodoDateDialog } from '../hooks/useTodoDateDialog';
import type { TodoOccurrenceTarget } from '../utils/todoScheduleUtils';

export type TodoRecurringActionConfirmation =
  | { kind: 'skip'; target: TodoOccurrenceTarget }
  | { kind: 'reschedule'; target: TodoOccurrenceTarget; destinationDateKey: string };

export const TodoRecurringActionConfirmModal: React.FC<{
  confirmation: TodoRecurringActionConfirmation;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ confirmation, onConfirm, onClose }) => {
  const panel = useTodoDateDialog(onClose);
  const title = confirmation.kind === 'skip' ? '确认跳过' : '确认改期';
  const description = confirmation.kind === 'skip'
    ? `将跳过 ${confirmation.target.scheduledDateKey} 这一次。`
    : `跳过 ${confirmation.target.scheduledDateKey} 这一次，并添加 Maybe 日期 ${confirmation.destinationDateKey}。`;

  return createPortal(<div className="todo-date-picker-backdrop fixed inset-0 z-[142] flex items-center justify-center bg-stone-100/80 px-5 backdrop-blur-sm"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="todo-recurring-confirm-title"
      className="todo-date-picker w-full max-w-sm border border-stone-200 bg-[#fbf8f3] p-6 text-stone-700 shadow-lg">
      <h2 id="todo-recurring-confirm-title" className="text-lg font-medium">{title}</h2>
      <p className="mt-4 text-sm leading-7">{description}</p>
      <div className="mt-6 flex justify-end gap-5">
        <button type="button" onClick={onClose} className="text-sm text-stone-500 outline-none focus-visible:ring-1 focus-visible:ring-stone-400">取消</button>
        <button type="button" onClick={onConfirm} className="text-sm font-medium text-stone-800 outline-none focus-visible:ring-1 focus-visible:ring-stone-400">{title}</button>
      </div>
    </div>
  </div>, document.body);
};

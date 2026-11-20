/**
 * @file TimelineBlockDragPreview.tsx
 * @updated 2026-11-20: Masks linked todo names in floating time-block previews.
 * @input A dragged log, its original pointer offset/size and category presentation
 * @output One floating time block positioned directly with compositor transforms
 * @pos Component (Timeline)
 * @updated 2026-11-12: Keeps cross-day movement under the pointer without rerendering every day canvas.
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { PrivacyText } from './PrivacyText';
import { createPortal } from 'react-dom';
import { Category, Log, TodoItem } from '../types';
import { toCssColor } from '../utils/colorUtils';

export interface TimelineBlockDragGeometry { x: number; y: number; offsetX: number; offsetY: number; width: number; height: number }
export interface TimelineBlockDragPreviewHandle {
  move: (x: number, y: number) => void;
  updateRange: (start: number, end: number, valid: boolean) => void;
}
const clock = (value: number) => { const date = new Date(value); return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; };

export const TimelineBlockDragPreview = forwardRef<TimelineBlockDragPreviewHandle, {
  log: Log; geometry: TimelineBlockDragGeometry; categories: Category[]; todos: TodoItem[]; dark: boolean; privacy: boolean;
}>(({ log, geometry, categories, todos, dark, privacy }, ref) => {
  const element = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLDivElement>(null);
  const position = useRef({ x: geometry.x, y: geometry.y });
  const range = useRef({ start: log.startTime, end: log.endTime });
  useImperativeHandle(ref, () => ({
    move: (x, y) => {
      position.current = { x, y };
      if (element.current) element.current.style.transform = `translate3d(${x-geometry.offsetX}px,${y-geometry.offsetY}px,0)`;
    },
    updateRange: (start, end, valid) => {
      range.current = { start, end };
      if (time.current) time.current.textContent = `${clock(start)} - ${clock(end)}`;
      if (element.current) element.current.style.opacity = valid ? '1' : '0.55';
    }
  }), [geometry.offsetX, geometry.offsetY]);
  const category = categories.find((item) => item.id === log.categoryId);
  const activity = category?.activities.find((item) => item.id === log.activityId);
  const color = toCssColor(activity?.color || category?.themeColor || '#a8a29e', 'fill');
  const todo = todos.find((item) => item.id === log.linkedTodoId);
  return createPortal(<div ref={element} data-overview-block-move-preview data-block-floating-preview aria-hidden="true"
    className={`pointer-events-none fixed left-0 top-0 z-[160] overflow-hidden rounded-[4px] border px-1.5 py-2 text-left text-stone-700 shadow-lg [will-change:transform] dark:text-stone-200 ${log.isPlanned ? 'border-dashed' : 'border-l-[3px]'}`}
    style={{ width: geometry.width, height: geometry.height, transform: `translate3d(${position.current.x-geometry.offsetX}px,${position.current.y-geometry.offsetY}px,0)`, borderColor: color,
      backgroundColor: log.isPlanned ? (dark ? '#292524' : '#faf9f6') : `color-mix(in srgb, ${color} 16%, ${dark ? '#1c1917' : '#faf9f6'})` }}>
    <div ref={time} className="truncate text-[11px] font-bold tabular-nums">{clock(range.current.start)} - {clock(range.current.end)}</div>
    <div className="mt-0.5 truncate text-[11px]">{todo ? <>@<PrivacyText>{todo.title}</PrivacyText></> : activity ? `#${activity.name}` : log.title || category?.name}</div>
    {geometry.height >= 52 && log.note && <div className={`mt-0.5 line-clamp-3 whitespace-pre-wrap text-[10px] opacity-70 ${privacy ? 'blur-sm select-none' : ''}`}>{log.note}</div>}
  </div>, document.body);
});

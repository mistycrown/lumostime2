/**
 * @file TimelineBlockDragPreview.tsx
 * @updated 2026-11-30: Shares the source block's theme and display labels across the portal.
 * @updated 2026-11-20: Masks linked todo names in floating time-block previews.
 * @input A dragged log, its original pointer offset/size and time-block presentation
 * @output One floating time block positioned directly with compositor transforms
 * @pos Component (Timeline)
 * @updated 2026-11-12: Keeps cross-day movement under the pointer without rerendering every day canvas.
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Log } from '../types';
import type { ColorRenderPresentation } from '../utils/colorAdapterUtils';

export interface TimelineBlockDragGeometry { x: number; y: number; offsetX: number; offsetY: number; width: number; height: number }
export interface TimelineBlockDragPreviewHandle {
  move: (x: number, y: number) => void;
  updateRange: (start: number, end: number, valid: boolean) => void;
}
const clock = (value: number) => { const date = new Date(value); return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; };

export const TimelineBlockDragPreview = forwardRef<TimelineBlockDragPreviewHandle, {
  log: Log;
  geometry: TimelineBlockDragGeometry;
  presentation: ColorRenderPresentation;
  activityLabel?: string;
  linkedTodoLabel?: string;
  privacy: boolean;
}>(({ log, geometry, presentation, activityLabel, linkedTodoLabel, privacy }, ref) => {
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
  const label = linkedTodoLabel ? `@${linkedTodoLabel}` : activityLabel ? `#${activityLabel}` : log.title;
  return createPortal(<div ref={element} data-overview-block-move-preview data-block-floating-preview aria-hidden="true"
    className={`pointer-events-none fixed left-0 top-0 z-[160] overflow-hidden px-1.5 text-left [will-change:transform] ${geometry.height < 30 ? 'py-0.5 text-[9px] leading-3' : 'py-2 text-[11px]'} ${presentation.className}`}
    style={{ ...presentation.style, width: geometry.width, height: geometry.height, transform: `translate3d(${position.current.x-geometry.offsetX}px,${position.current.y-geometry.offsetY}px,0)` }}>
    <div ref={time} className="truncate font-bold tabular-nums">{clock(range.current.start)} - {clock(range.current.end)}</div>
    {geometry.height >= 34 && label && <div className="mt-0.5 truncate text-[11px]">{label}</div>}
    {geometry.height >= 52 && log.note && <div className={`mt-0.5 line-clamp-3 whitespace-pre-wrap text-[10px] opacity-70 ${privacy ? 'blur-sm select-none' : ''}`}>{log.note}</div>}
  </div>, document.body);
});

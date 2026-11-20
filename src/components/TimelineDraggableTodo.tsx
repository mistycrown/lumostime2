/**
 * @file TimelineDraggableTodo.tsx
 * @updated 2026-11-20: Masks private display text without changing stored task or check data.
 * @updated 2026-11-12: Disables task activation and drag sources in view-only workspaces.
 * @input Todo, scheduling kind and shared pointer drop callbacks
 * @output Compact accessible task source with Bento pointer feedback
 * @pos Component (Timeline)
 * @updated 2026-11-12: Supports agenda/sidebar task dragging while preserving horizontal touch scrolling.
 */
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import { PrivacyText } from './PrivacyText';
import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { TodoItem } from '../types';
import { usePointerDrag } from '../hooks/usePointerDrag';
import type { TimelineScheduleKind } from '../utils/timelineMultiDayDragUtils';

export interface TimelineTodoDragPayload { todo: TodoItem; kind: TimelineScheduleKind | null }
export interface TimelineTodoDragActions {
  onDragMove: (payload: TimelineTodoDragPayload, x: number, y: number) => boolean;
  onDrop: (payload: TimelineTodoDragPayload, x: number, y: number) => boolean;
  onDragEnd: () => void;
}

export const TimelineDraggableTodo: React.FC<TimelineTodoDragActions & {
  todo: TodoItem; kind: TimelineScheduleKind | null; title: string; className: string;
  onSelect: () => void; disabled?: boolean; agenda?: boolean; readOnly?: boolean;
}> = ({ todo, kind, title, className, onSelect, disabled, agenda, readOnly = false, ...actions }) => {
  const { protectText } = usePrivacyText();
  const pointerType = useRef('mouse');
  const payload = { todo, kind };
  const { beginDrag, dragFeedback, isDragging } = usePointerDrag({
    threshold: 7,
    resolveIntent: (dx, dy) => pointerType.current === 'mouse' || Math.abs(dy) > Math.abs(dx) * 1.2 ? 'drag' : 'scroll',
    onSelect: () => { if (!readOnly) onSelect(); },
    onDragMove: (x, y) => actions.onDragMove(payload, x, y),
    onDrop: (x, y) => actions.onDrop(payload, x, y),
    onDragEnd: actions.onDragEnd
  });
  return <>
    <button type="button" data-timeline-todo-drag={todo.id} data-overview-todo-title={agenda ? '' : undefined} disabled={readOnly}
      title={protectText(title, 'todo')} className={`${className} ${readOnly ? '[touch-action:pan-x_pan-y]' : 'touch-pan-x'} select-none ${isDragging ? 'opacity-40' : ''} ${disabled || readOnly ? '' : 'cursor-grab active:cursor-grabbing'}`}
      onPointerDown={(event) => { if (readOnly) return; pointerType.current = event.pointerType; beginDrag(event, !disabled); }}
      onClick={(event) => { if (!readOnly && event.detail === 0) onSelect(); }}><PrivacyText kind="todo">{title}</PrivacyText></button>
    {dragFeedback && createPortal(<div data-overview-drag-feedback className="pointer-events-none fixed z-[90] max-w-52 truncate rounded border bg-stone-50 px-2 py-1 text-xs text-stone-700 shadow-md dark:bg-stone-800 dark:text-stone-100"
      style={{ left: dragFeedback.x + 12, top: dragFeedback.y + 12, borderColor: dragFeedback.isTarget ? '#6d8272' : '#d6d3d1' }}><PrivacyText kind="todo">{title}</PrivacyText></div>, document.body)}
  </>;
};

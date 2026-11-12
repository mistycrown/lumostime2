/**
 * @file useTimelineMultiDayDrop.ts
 * @updated 2026-11-12: Clears previews and rejects every drop target while view-only mode is active.
 * @input Visible agenda/time bounds, dated canvas handles and scheduling callback
 * @output Clipped drop routing for dated schedules versus Bento planned time blocks
 * @pos Hook (Timeline)
 * @updated 2026-11-12: Prevents offscreen canvas bounds from accepting agenda/sidebar drops.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { TimelineScheduleCanvasHandle } from '../components/TimelineScheduleCanvas';
import type { TimelineTodoDragPayload } from '../components/TimelineDraggableTodo';
import type { TodoItem } from '../types';
import type { TimelineScheduleKind } from '../utils/timelineMultiDayDragUtils';
import { buildTimelineScheduledTodo } from '../utils/timelineMultiDayDragUtils';

export const useTimelineMultiDayDrop = (horizontalRef: RefObject<HTMLDivElement | null>, scrollRef: RefObject<HTMLDivElement | null>, onScheduleTodo?: (todo: TodoItem, date: string, kind: TimelineScheduleKind) => boolean, readOnly = false) => {
  const canvases = useRef(new Map<string, TimelineScheduleCanvasHandle>());
  const draggingRef = useRef(false);
  const previewDateRef = useRef<string | null>(null);
  const [agendaTarget, setAgendaTarget] = useState<string | null>(null);
  const clearPreviews = useCallback(() => {
    if (previewDateRef.current) canvases.current.get(previewDateRef.current)?.clearTodoDropPreview();
    previewDateRef.current = null;
  }, []);
  const end = useCallback(() => { draggingRef.current = false; setAgendaTarget(null); clearPreviews(); }, [clearPreviews]);
  useEffect(() => { if (readOnly) end(); }, [readOnly, end]);
  const resolve = useCallback((x: number, y: number) => {
    if (readOnly) return null;
    const root = horizontalRef.current;
    const bounds = root?.getBoundingClientRect();
    if (!root || !bounds || x < bounds.left + 32 || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return null;
    const time = scrollRef.current?.getBoundingClientRect();
    const isTime = !!time && y >= time.top && y < time.bottom;
    const selector = isTime ? '[data-overview-column]' : '[data-overview-todos]';
    const element = [...root.querySelectorAll<HTMLElement>(selector)].find((column) => {
      const rect = column.getBoundingClientRect();
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    });
    const date = element?.getAttribute(isTime ? 'data-overview-column' : 'data-overview-todos');
    return date ? { date, isTime } : null;
  }, [horizontalRef, scrollRef, readOnly]);
  const move = useCallback((payload: TimelineTodoDragPayload, x: number, y: number) => {
    if (readOnly) return false;
    draggingRef.current = true;
    const target = resolve(x, y);
    if (previewDateRef.current !== (target?.isTime ? target.date : null)) clearPreviews();
    const agenda = target && !target.isTime && payload.kind && onScheduleTodo && buildTimelineScheduledTodo(payload.todo, target.date, payload.kind) ? target.date : null;
    setAgendaTarget(agenda);
    if (target?.isTime) previewDateRef.current = target.date;
    return target?.isTime ? !!canvases.current.get(target.date)?.previewTodoDropAtClientPoint(payload.todo, x, y) : !!agenda;
  }, [clearPreviews, resolve, onScheduleTodo, readOnly]);
  const drop = useCallback((payload: TimelineTodoDragPayload, x: number, y: number) => {
    const target = resolve(x, y);
    if (!target) return false;
    return target.isTime ? !!canvases.current.get(target.date)?.dropTodoAtClientPoint(payload.todo, x, y) : !!payload.kind && !!onScheduleTodo?.(payload.todo, target.date, payload.kind);
  }, [resolve, onScheduleTodo]);
  return { canvases, draggingRef, agendaTarget, dragActions: { onDragMove: move, onDrop: drop, onDragEnd: end } };
};

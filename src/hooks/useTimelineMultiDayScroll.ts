/**
 * @file useTimelineMultiDayScroll.ts
 * @input Controlled dates, mobile viewport, horizontal scroller and drag activity
 * @output Native buffered date scrolling with invisible rebasing and preserved vertical time position
 * @pos Hook (Timeline)
 * @updated 2026-11-12: Keeps adjacent days rendered during touch momentum instead of swapping blank calendar pages.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { formatDateKey } from '../utils/todoScheduleUtils';
import { getBufferedTimelineDates, getTimelineScrollShift, TIMELINE_MOBILE_BUFFER_DAYS } from '../utils/timelineMultiDayDragUtils';

export const useTimelineMultiDayScroll = ({ dates, isMobile, scrollerRef, draggingRef, onDateChange }: {
  dates: Date[];
  isMobile: boolean;
  scrollerRef: RefObject<HTMLDivElement | null>;
  draggingRef: RefObject<boolean>;
  onDateChange: (date: Date) => void;
}) => {
  const [width, setWidth] = useState(390);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchingRef = useRef(false);
  const userScrollRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const pendingRef = useRef<{ key: string; remainder: number } | null>(null);
  const guardUntilRef = useRef(0);
  const preserveVerticalRef = useRef(false);
  const buffer = isMobile ? TIMELINE_MOBILE_BUFFER_DAYS : 0;
  const dayWidth = Math.max(96, (width - 32) / dates.length);
  const rangeKey = dates.map(formatDateKey).join(',');
  const renderDates = useMemo(() => getBufferedTimelineDates(dates, buffer), [dates, buffer]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => setWidth(scroller.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollerRef]);

  useLayoutEffect(() => {
    if (!isMobile || !scrollerRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    const pending = pendingRef.current;
    const wasSwipe = pending?.key === formatDateKey(dates[0]);
    preserveVerticalRef.current = wasSwipe;
    pendingRef.current = null;
    userScrollRef.current = false;
    guardUntilRef.current = Date.now() + 100;
    const scroller = scrollerRef.current;
    scroller.scrollLeft = buffer * dayWidth + (wasSwipe ? pending!.remainder : 0);
    scroller.style.setProperty('--overview-scroll-left', `${scroller.scrollLeft}px`);
  }, [rangeKey, isMobile, dayWidth, buffer, scrollerRef]);

  const finish = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!isMobile || !scroller || !userScrollRef.current || touchingRef.current || draggingRef.current || Date.now() < guardUntilRef.current || pendingRef.current) return;
    const shift = getTimelineScrollShift(scroller.scrollLeft, dayWidth, buffer);
    userScrollRef.current = false;
    if (!shift) return;
    const first = dates[0];
    const next = new Date(first.getFullYear(), first.getMonth(), first.getDate() + shift);
    pendingRef.current = { key: formatDateKey(next), remainder: scroller.scrollLeft - (buffer + shift) * dayWidth };
    onDateChange(next);
  }, [isMobile, scrollerRef, draggingRef, dayWidth, buffer, dates, onDateChange]);
  useLayoutEffect(() => { finishRef.current = finish; }, [finish]);

  const scheduleFinish = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => finishRef.current(), 160);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !isMobile) return;
    scroller.addEventListener('scrollend', scheduleFinish);
    return () => scroller.removeEventListener('scrollend', scheduleFinish);
  }, [scrollerRef, isMobile, scheduleFinish]);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return {
    renderDates, dayWidth, preserveVerticalRef,
    onScroll: () => {
      const scroller = scrollerRef.current;
      if (scroller) scroller.style.setProperty('--overview-scroll-left', `${scroller.scrollLeft}px`);
      if (isMobile) scheduleFinish();
    },
    onTouchStart: () => { touchingRef.current = true; userScrollRef.current = true; if (timerRef.current) clearTimeout(timerRef.current); },
    onWheel: (event: { deltaX: number; shiftKey: boolean }) => { if (event.deltaX || event.shiftKey) userScrollRef.current = true; },
    onTouchEnd: () => { touchingRef.current = false; scheduleFinish(); }
  };
};

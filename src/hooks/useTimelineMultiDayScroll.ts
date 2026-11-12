/**
 * @file useTimelineMultiDayScroll.ts
 * @updated 2026-11-12: Synchronizes separate date/agenda/time scrollers while leaving the hour gutter outside horizontal scrolling.
 * @input Controlled dates, mobile viewport, horizontal scroller and drag activity
 * @output Native buffered date scrolling with invisible rebasing and preserved vertical time position
 * @pos Hook (Timeline)
 * @updated 2026-11-12: Keeps adjacent days rendered during touch momentum instead of swapping blank calendar pages.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { formatDateKey } from '../utils/todoScheduleUtils';
import { getBufferedTimelineDates, getTimelineScrollShift, TIMELINE_MOBILE_BUFFER_DAYS } from '../utils/timelineMultiDayDragUtils';

export const useTimelineMultiDayScroll = ({ dates, isMobile, scrollerRef, linkedScrollerRefs, draggingRef, onDateChange }: {
  dates: Date[];
  isMobile: boolean;
  scrollerRef: RefObject<HTMLDivElement | null>;
  linkedScrollerRefs: RefObject<HTMLDivElement | null>[];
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
  const activeScrollerRef = useRef<HTMLDivElement | null>(null);
  const linkedRefs = useRef(linkedScrollerRefs);
  linkedRefs.current = linkedScrollerRefs;
  const buffer = isMobile ? TIMELINE_MOBILE_BUFFER_DAYS : 0;
  const dayWidth = Math.max(96, width / dates.length);
  const rangeKey = dates.map(formatDateKey).join(',');
  const renderDates = useMemo(() => getBufferedTimelineDates(dates, buffer), [dates, buffer]);
  const scrollers = useCallback(() => [scrollerRef, ...linkedRefs.current].flatMap(ref => ref.current ? [ref.current] : []), [scrollerRef]);
  const activate = useCallback((source: HTMLDivElement) => {
    activeScrollerRef.current = source;
    for (const scroller of scrollers()) scroller.style.scrollSnapType = isMobile && scroller === source ? 'x mandatory' : 'none';
  }, [isMobile, scrollers]);
  const sync = useCallback((left: number) => {
    for (const scroller of scrollers()) if (Math.abs(scroller.scrollLeft - left) > 0.1) scroller.scrollLeft = left;
  }, [scrollers]);
  const scrollTo = useCallback((left: number) => {
    if (scrollerRef.current) activate(scrollerRef.current);
    sync(left);
  }, [activate, scrollerRef, sync]);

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
    scrollTo(buffer * dayWidth + (wasSwipe ? pending!.remainder : 0));
  }, [rangeKey, isMobile, dayWidth, buffer, scrollerRef, scrollTo]);

  const finish = useCallback(() => {
    const scroller = activeScrollerRef.current || scrollerRef.current;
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
    if (!isMobile) return;
    const elements = scrollers();
    elements.forEach(scroller => scroller.addEventListener('scrollend', scheduleFinish));
    return () => elements.forEach(scroller => scroller.removeEventListener('scrollend', scheduleFinish));
  }, [scrollers, isMobile, scheduleFinish]);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return {
    renderDates, dayWidth, preserveVerticalRef, scrollTo,
    onScroll: (event: { currentTarget: HTMLDivElement }) => {
      const scroller = event.currentTarget;
      if (activeScrollerRef.current && scroller !== activeScrollerRef.current) return;
      sync(scroller.scrollLeft);
      if (isMobile) scheduleFinish();
    },
    onTouchStart: (event: { currentTarget: HTMLDivElement }) => { activate(event.currentTarget); touchingRef.current = true; userScrollRef.current = true; if (timerRef.current) clearTimeout(timerRef.current); },
    onWheel: (event: { currentTarget: HTMLDivElement; deltaX: number; shiftKey: boolean }) => { if (event.deltaX || event.shiftKey) { activate(event.currentTarget); userScrollRef.current = true; } },
    onTouchEnd: () => { touchingRef.current = false; scheduleFinish(); }
  };
};

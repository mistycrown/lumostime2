/**
 * @file useTodoScheduleRail.ts
 * @input Planner workspace bounds and shared persisted rail width
 * @output Month-aligned rail dimensions and reversible long-press resize callbacks
 * @pos Hook (Todo scheduling)
 * @updated 2026-11-12: Shares initial width and resize preference across month/multi-day sidebars.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

const STORAGE_KEY = 'lumostime_todo_schedule_rail_width';
export const resolveTodoScheduleRailWidth = (available: number, viewport: number, preference: number | null): number => {
  const maximum = Math.max(180, Math.min(560, available * 0.45));
  return Math.round(Math.max(180, Math.min(maximum, preference ?? Math.min(300, Math.max(240, viewport * 0.23)))));
};

export const useTodoScheduleRail = (workspaceRef: RefObject<HTMLElement | null>) => {
  const [bounds, setBounds] = useState({ available: 1200, viewport: 1440 });
  const [preference, setPreference] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(saved) && saved >= 180 && saved <= 560 ? saved : null;
  });
  const base = useRef(300);
  const initial = useRef<number | null>(null);
  const width = resolveTodoScheduleRailWidth(bounds.available, bounds.viewport, preference);
  const save = (value: number) => {
    const next = resolveTodoScheduleRailWidth(bounds.available, bounds.viewport, value);
    setPreference(next); localStorage.setItem(STORAGE_KEY, String(next));
    window.dispatchEvent(new CustomEvent('todo-schedule-rail-resized', { detail: next }));
  };
  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const update = () => setBounds({ available: workspace.clientWidth, viewport: window.innerWidth });
    const sync = (event: Event) => setPreference((event as CustomEvent<number>).detail);
    update();
    const observer = new ResizeObserver(update); observer.observe(workspace);
    window.addEventListener('resize', update);
    window.addEventListener('todo-schedule-rail-resized', sync);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('todo-schedule-rail-resized', sync); };
  }, [workspaceRef]);
  return { width, onStart: () => { base.current = width; initial.current = preference; }, onResize: (delta: number) => save(base.current - delta),
    onStep: (delta: number) => save(width - delta), onCancel: () => { setPreference(initial.current); if (initial.current === null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, String(initial.current)); } };
};

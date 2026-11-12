/**
 * @file TimelineBandDivider.tsx
 * @updated 2026-11-12: Cancels and disables resize gestures for locked workspaces.
 * @input Adjacent panel resize callbacks
 * @output A keyboard-accessible horizontal separator activated by a deliberate long press
 * @pos Component (Timeline)
 * @updated 2026-11-12: Supports captured mouse/touch resizing without turning short swipes into layout changes.
 */
import React, { useEffect, useRef, useState } from 'react';

interface TimelineBandDividerProps {
  label: string;
  onStart: () => void;
  onResize: (delta: number) => void;
  onStep: (delta: number) => void;
  disabled?: boolean;
}

export const TimelineBandDivider: React.FC<TimelineBandDividerProps> = ({ label, onStart, onResize, onStep, disabled = false }) => {
  const session = useRef<{ pointerId: number; x: number; y: number; active: boolean; timer: number } | null>(null);
  const [active, setActive] = useState(false);
  const clear = () => {
    if (session.current) window.clearTimeout(session.current.timer);
    session.current = null;
    setActive(false);
  };
  useEffect(() => () => { if (session.current) window.clearTimeout(session.current.timer); }, []);
  useEffect(() => { if (disabled) clear(); }, [disabled]);

  return <div role="separator" aria-label={label} aria-orientation="horizontal" aria-disabled={disabled} tabIndex={disabled ? -1 : 0}
    data-overview-divider
    className={`group relative z-20 flex h-[10px] shrink-0 ${disabled ? '' : 'touch-none cursor-row-resize'} items-center justify-center outline-none focus-visible:bg-stone-200/70 dark:focus-visible:bg-stone-700 ${active ? 'bg-stone-200/80 dark:bg-stone-700' : disabled ? '' : 'hover:bg-stone-200/50 dark:hover:bg-stone-800'}`}
    onPointerDown={(event) => {
      if (disabled) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      clear();
      event.currentTarget.setPointerCapture(event.pointerId);
      const next = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false, timer: 0 };
      next.timer = window.setTimeout(() => {
        if (session.current !== next) return;
        next.active = true;
        onStart();
        setActive(true);
      }, 350);
      session.current = next;
    }}
    onPointerMove={(event) => {
      const current = session.current;
      if (!current || current.pointerId !== event.pointerId) return;
      if (!current.active) {
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 6) clear();
        return;
      }
      event.preventDefault();
      onResize(event.clientY - current.y);
    }}
    onPointerUp={clear} onPointerCancel={clear} onLostPointerCapture={clear}
    onKeyDown={(event) => {
      if (disabled) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      onStep(event.key === 'ArrowUp' ? -12 : 12);
    }}>
    <span className={`absolute inset-x-0 top-1/2 border-t ${active ? 'border-stone-400 dark:border-stone-500' : 'border-stone-200/80 dark:border-stone-700'}`} />
    <span className="relative h-[3px] w-8 rounded-full bg-stone-300 transition-colors group-hover:bg-stone-400 dark:bg-stone-600" />
  </div>;
};

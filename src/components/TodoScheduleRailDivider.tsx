/**
 * @file TodoScheduleRailDivider.tsx
 * @updated 2026-11-12: Cancels and disables rail resizing in view-only workspaces.
 * @input Shared rail width and resize/cancel callbacks
 * @output A captured vertical separator with deliberate long press and keyboard adjustment
 * @pos Component (Todo scheduling)
 * @updated 2026-11-12: Reuses the same 350ms resize interaction for month and multi-day rails.
 */
import React, { useEffect, useRef, useState } from 'react';

export const TodoScheduleRailDivider: React.FC<{
  width: number; onStart: () => void; onResize: (delta: number) => void; onStep: (delta: number) => void; onCancel: () => void; disabled?: boolean;
}> = ({ width, onStart, onResize, onStep, onCancel, disabled = false }) => {
  const session = useRef<{ pointerId: number; x: number; y: number; active: boolean; timer: number } | null>(null);
  const [active, setActive] = useState(false);
  const clear = () => { if (session.current) clearTimeout(session.current.timer); session.current = null; setActive(false); };
  const cancel = () => { if (session.current?.active) onCancel(); clear(); };
  useEffect(() => () => { if (session.current) clearTimeout(session.current.timer); }, []);
  useEffect(() => { if (disabled) cancel(); }, [disabled]);
  return <div data-schedule-rail-divider role="separator" aria-label="长按调整排期栏宽度" aria-orientation="vertical" aria-disabled={disabled} aria-valuenow={width} aria-valuemin={180} aria-valuemax={560} tabIndex={disabled ? -1 : 0}
    className={`group absolute -left-[5px] inset-y-0 z-30 flex w-[10px] ${disabled ? '' : 'touch-none cursor-col-resize'} items-center justify-center outline-none focus-visible:bg-stone-300/40 ${active ? 'bg-stone-300/40' : disabled ? '' : 'hover:bg-stone-300/20'}`}
    onPointerDown={(event) => {
      if (disabled) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      clear(); event.currentTarget.setPointerCapture(event.pointerId);
      const next = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false, timer: 0 };
      next.timer = window.setTimeout(() => { if (session.current !== next) return; next.active = true; onStart(); setActive(true); }, 350);
      session.current = next;
    }}
    onPointerMove={(event) => { const current = session.current; if (!current || current.pointerId !== event.pointerId) return;
      if (!current.active) { if (Math.hypot(event.clientX-current.x,event.clientY-current.y)>6) clear(); return; }
      event.preventDefault(); onResize(event.clientX-current.x);
    }} onPointerUp={clear} onPointerCancel={cancel} onLostPointerCapture={clear}
    onKeyDown={(event) => { if (disabled) return; if (event.key === 'Escape') { cancel(); return; } if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return; event.preventDefault(); onStep(event.key === 'ArrowLeft' ? -16 : 16); }}>
    <span className={`h-9 w-[3px] rounded-full transition-opacity ${active ? 'bg-stone-400' : 'bg-stone-300 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`} />
  </div>;
};

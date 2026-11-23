/**
 * @file AIBackfillChatMemoryCoverage.tsx
 * @input Organizer checkpoint and dated source inventory
 * @output Clickable coverage calendar and digit-only historical range controls
 * @updated 2026-11-18: Uses an open date grid, flat range highlights and independent coverage dots.
 * @updated 2026-11-23: Marks incomplete checkpoint coverage as an exception rather than normal pending work.
 * @updated 2026-11-22: Enlarges coverage dots for quick scanning.
 * @updated 2026-11-11: Lets start and end dates be chosen from coverage days.
 */
import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { assistantMemoryDreamService } from '../../services/assistantMemoryDreamService';
import type { MemoryEvidenceRange } from '../../services/assistantMemoryEvidenceService';
import { memoryControlClass as control, type MemoryTheme } from './AIBackfillChatMemoryEntryEditor';
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const daysAgo = (count: number) => { const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() - count); return localDate(date); };
const digits = (value: string) => value.replace(/\D/g, '').slice(0, 8);
const parse = (value: string) => {
  if (!/^\d{8}$/.test(value)) return undefined;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  const date = new Date(`${iso}T12:00:00`);
  return Number.isFinite(date.getTime()) && localDate(date) === iso ? iso : undefined;
};
type DayCoverage = { total: number; processed: number };
export const getMemoryCoverageState = (item?: DayCoverage): '无材料' | '已整理' | '待整理' | '整理异常' => {
  if (!item) return '无材料';
  if (item.processed === item.total) return '已整理';
  return item.processed > 0 ? '整理异常' : '待整理';
};
export function AIBackfillChatMemoryCoverage({ theme, refreshKey, busy, onOrganize }: {
  theme: MemoryTheme; refreshKey: number; busy: boolean; onOrganize: (range: MemoryEvidenceRange) => void;
}) {
  const [coverage, setCoverage] = useState<Array<{ date: string; total: number; processed: number }>>([]);
  const [start, setStart] = useState(daysAgo(13).replace(/-/g, ''));
  const [end, setEnd] = useState(daysAgo(0).replace(/-/g, ''));
  const [weeksBack, setWeeksBack] = useState(0);
  const [picking, setPicking] = useState<'start' | 'end'>('start');
  const [error, setError] = useState('');
  useEffect(() => { let alive = true; void assistantMemoryDreamService.getCoverage().then(items => { if (alive) setCoverage(items); }).catch(() => undefined); return () => { alive = false; }; }, [refreshKey]);
  const byDate = new Map(coverage.map(item => [item.date, item]));
  const dates = Array.from({ length: 42 }, (_, index) => daysAgo(41 + weeksBack * 7 - index));
  const startDate = parse(start);
  const endDate = parse(end);
  const organizedColor = '#7d9475';
  const pendingColor = '#b69a62';
  const exceptionColor = '#b6534a';
  const rangeColor = `color-mix(in srgb, ${theme.textPrimary} 6%, transparent)`;
  const chooseDate = (date: string) => {
    const value = date.replace(/-/g, '');
    if (picking === 'start') {
      setStart(value);
      if (endDate && date > endDate) setEnd(value);
      setPicking('end');
    } else {
      if (startDate && date < startDate) { setStart(value); setEnd(start); }
      else setEnd(value);
      setPicking('start');
    }
    setError('');
  };
  return <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}>
    <summary className="cursor-pointer text-sm">整理日历</summary>
    <div className="mt-5 flex items-center justify-between gap-3 text-xs"><button type="button" aria-label="前六周" className="rounded-sm p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500" onClick={() => setWeeksBack(value => value + 6)}><ChevronLeft size={16} /></button><span className="tabular-nums" style={{ color: theme.textSecondary }}>{dates[0]} — {dates.at(-1)}</span><button type="button" aria-label="后六周" disabled={weeksBack === 0} className="rounded-sm p-2 disabled:opacity-25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500" onClick={() => setWeeksBack(value => Math.max(0, value - 6))}><ChevronRight size={16} /></button></div>
    <div className="mt-5 grid grid-cols-2 gap-6">
      <label className="text-xs" style={{ color: theme.textMuted }}>开始 YYYYMMDD<input aria-label="整理开始日期" inputMode="numeric" maxLength={8} value={start} onFocus={() => setPicking('start')} onClick={() => setPicking('start')} onChange={event => { setStart(digits(event.target.value)); setError(''); }} className="mt-1 w-full border-0 border-b bg-transparent py-2 text-base tabular-nums tracking-wider outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-500" style={{ color: theme.textPrimary, borderColor: picking === 'start' ? theme.textSecondary : theme.panelBorder }} /></label>
      <label className="text-xs" style={{ color: theme.textMuted }}>结束 YYYYMMDD<input aria-label="整理结束日期" inputMode="numeric" maxLength={8} value={end} onFocus={() => setPicking('end')} onClick={() => setPicking('end')} onChange={event => { setEnd(digits(event.target.value)); setError(''); }} className="mt-1 w-full border-0 border-b bg-transparent py-2 text-base tabular-nums tracking-wider outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-500" style={{ color: theme.textPrimary, borderColor: picking === 'end' ? theme.textSecondary : theme.panelBorder }} /></label>
    </div>
    <div className="mt-6 grid grid-cols-7 gap-y-1" aria-label="六周整理覆盖情况">
      {dates.map((date, index) => { const item = byDate.get(date); const state = getMemoryCoverageState(item);
        const selected = date === startDate || date === endDate;
        const inRange = Boolean(startDate && endDate && date >= startDate && date <= endDate);
        const dotColor = state === '已整理' ? organizedColor : state === '整理异常' ? exceptionColor : pendingColor;
        const stateDetail = item && state === '整理异常' ? `（只完成 ${item.processed}/${item.total}，仍有材料未整理）` : '';
        return <button type="button" key={date} data-date={date} aria-pressed={selected} title={`${date} · ${state}${item ? ` ${item.processed}/${item.total}${stateDetail}` : ''}`} aria-label={`选择${picking === 'start' ? '开始' : '结束'}日期 ${date} · ${state}`} onClick={() => chooseDate(date)} className={`relative flex h-12 items-center justify-center border-0 bg-transparent pb-2 text-xs tabular-nums transition-colors hover:bg-stone-400/10 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 ${date === startDate || index % 7 === 0 ? 'rounded-l-lg' : ''} ${date === endDate || index % 7 === 6 ? 'rounded-r-lg' : ''}`}
          style={{ backgroundColor: inRange ? rangeColor : undefined, color: item || inRange || selected ? theme.textPrimary : theme.textMuted }}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full" style={selected ? { backgroundColor: theme.textPrimary, color: theme.panelBg } : undefined}>{date === dates[0] || date.endsWith('-01') ? date.slice(5).replace('-', '/') : date.slice(-2)}</span>
          {item && <span aria-hidden="true" className="absolute bottom-1 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dotColor, border: `1px solid ${dotColor}` }} />}
        </button>; })}
    </div>
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px]" style={{ color: theme.textMuted }}><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: organizedColor }} />已整理</span><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: pendingColor }} />待整理</span><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: exceptionColor }} />整理异常</span><span>无圆点：当天无材料</span></div>
    {error && <p role="alert" className="mt-2 text-xs" style={{ color: theme.dangerText }}>{error}</p>}
    <button type="button" disabled={busy} className={`${control} mt-3`} onClick={() => {
      const startDate = parse(start); const endDate = parse(end);
      if (!startDate || !endDate || startDate > endDate || Date.parse(endDate) - Date.parse(startDate) > 31 * 86400000) { setError('请选择不超过 31 天的有效日期范围'); return; }
      setError(''); onOrganize({ start: startDate, end: endDate });
    }}>整理选定日期</button>
  </details>;
}

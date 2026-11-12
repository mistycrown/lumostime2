/**
 * @file AIBackfillChatMemoryCoverage.tsx
 * @input Organizer checkpoint and dated source inventory
 * @output Clickable coverage calendar and digit-only historical range controls
 * @updated 2026-11-11: Lets start and end dates be chosen from coverage days.
 */
import React, { useEffect, useState } from 'react';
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
    <div className="mt-4 flex items-center justify-between gap-3 text-xs"><button type="button" onClick={() => setWeeksBack(value => value + 6)}>前六周</button><span className="tabular-nums" style={{ color: theme.textMuted }}>{dates[0]} — {dates.at(-1)}</span><button type="button" disabled={weeksBack === 0} onClick={() => setWeeksBack(value => Math.max(0, value - 6))}>后六周</button></div>
    <div className="mt-4 grid grid-cols-2 gap-3">
      <label className="text-xs" style={{ color: theme.textMuted }}>开始 YYYYMMDD<input aria-label="整理开始日期" inputMode="numeric" maxLength={8} value={start} onFocus={() => setPicking('start')} onClick={() => setPicking('start')} onChange={event => { setStart(digits(event.target.value)); setError(''); }} className={`${control} mt-1 w-full`} style={picking === 'start' ? { boxShadow: '0 0 0 1px #78716c' } : undefined} /></label>
      <label className="text-xs" style={{ color: theme.textMuted }}>结束 YYYYMMDD<input aria-label="整理结束日期" inputMode="numeric" maxLength={8} value={end} onFocus={() => setPicking('end')} onClick={() => setPicking('end')} onChange={event => { setEnd(digits(event.target.value)); setError(''); }} className={`${control} mt-1 w-full`} style={picking === 'end' ? { boxShadow: '0 0 0 1px #78716c' } : undefined} /></label>
    </div>
    <div className="mt-4 grid grid-cols-7 gap-1.5" aria-label="六周整理覆盖情况">
      {dates.map(date => { const item = byDate.get(date); const state = !item ? '无材料' : item.processed === item.total ? '已整理' : item.processed ? '部分整理' : '待整理';
        const selected = date === startDate || date === endDate;
        const inRange = Boolean(startDate && endDate && date >= startDate && date <= endDate);
        return <button type="button" key={date} data-date={date} aria-pressed={selected} title={`${date} · ${state}${item ? ` ${item.processed}/${item.total}` : ''}`} aria-label={`选择${picking === 'start' ? '开始' : '结束'}日期 ${date} · ${state}`} onClick={() => chooseDate(date)} className="flex aspect-square items-center justify-center rounded-sm text-[10px] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
          style={{ backgroundColor: !item ? theme.inputBg : state === '已整理' ? '#a8b6a0' : state === '部分整理' ? '#d4c4a3' : theme.panelBg,
            color: theme.textPrimary, border: `1px solid ${theme.panelBorder}`,
            boxShadow: selected ? 'inset 0 0 0 2px #78716c' : inRange ? 'inset 0 0 0 1px #a8a29e' : undefined }}>{date === dates[0] || date.endsWith('-01') ? date.slice(5).replace('-', '/') : date.slice(-2)}</button>; })}
    </div>
    <div className="mt-3 flex flex-wrap gap-3 text-[11px]" style={{ color: theme.textMuted }}><span>■ 已整理</span><span>□ 待整理</span><span>空白：无材料</span></div>
    {error && <p role="alert" className="mt-2 text-xs" style={{ color: theme.dangerText }}>{error}</p>}
    <button type="button" disabled={busy} className={`${control} mt-3`} onClick={() => {
      const startDate = parse(start); const endDate = parse(end);
      if (!startDate || !endDate || startDate > endDate || Date.parse(endDate) - Date.parse(startDate) > 31 * 86400000) { setError('请选择不超过 31 天的有效日期范围'); return; }
      setError(''); onOrganize({ start: startDate, end: endDate });
    }}>整理选定日期</button>
  </details>;
}

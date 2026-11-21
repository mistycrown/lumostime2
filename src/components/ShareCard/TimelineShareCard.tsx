/**
 * @file TimelineShareCard.tsx
 * @input Daily timeline presentation data and selected template
 * @output Nine timeline cards matching the supplied 375px HTML designs
 * @pos Component (ShareCard)
 * @updated 2026-11-21: Adds the five workshop layouts, four paper themes, tag colors and color sequences.
 * @updated 2026-11-18: Adds two data-driven daily timeline layouts with explicit Chinese fonts.
 * @updated 2026-11-18: Adds dark terminal and minimal spine layouts with actual progress ratios.
 * @updated 2026-11-18: Draws terminal progress with fixed SVG geometry so font glyphs cannot overflow brackets.
 */
import React, { Fragment, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { TimelineShareData } from '../../utils/timelineShare';
import {
  buildDualTimeMapper,
  buildTimelineCategoryColors,
  buildTimelineGridSlots,
  computeTimelineTreemap,
  findTimelineFoldRange,
  isTimelineSleepCategory,
  withColorAlpha,
  type TimelineFoldRange
} from '../../utils/timelineShareLayout';
import './timelineShareCard.css';

export type TimelineShareTemplate = 'swiss' | 'editorial' | 'terminal' | 'muji' | 'blocks' | 'grid' | 'treemap' | 'dual' | 'book';
export type TimelineShareTheme = 'paper' | 'vivid' | 'scroll' | 'dark';
export const TIMELINE_SHARE_TEMPLATES = [
  { id: 'blocks', name: '比例积木' },
  { id: 'grid', name: '时间点阵' },
  { id: 'treemap', name: '面积拼图' },
  { id: 'dual', name: '双轨刻度' },
  { id: 'book', name: '宣纸刻本' },
  { id: 'swiss', name: '瑞士网格' },
  { id: 'editorial', name: '书刊目录' },
  { id: 'terminal', name: '暗夜终端' },
  { id: 'muji', name: '极简轨道' }
] satisfies { id: TimelineShareTemplate; name: string }[];

export const TIMELINE_SHARE_THEMES: Array<{ id: TimelineShareTheme; name: string; dots: string[] }> = [
  { id: 'paper', name: '素雅纸墨', dots: ['#FAF8F4', '#4F6C84', '#AC6B62', '#6C876A'] },
  { id: 'vivid', name: '清晰色块', dots: ['#FFFFFF', '#2563EB', '#E11D48', '#059669'] },
  { id: 'scroll', name: '暖砂书卷', dots: ['#F4EDE0', '#2C5A78', '#B04335', '#497960'] },
  { id: 'dark', name: '深夜暗墨', dots: ['#14161A', '#60A5FA', '#FB7185', '#34D399'] }
];

const WORKSHOP_TEMPLATES: TimelineShareTemplate[] = ['blocks', 'grid', 'treemap', 'dual', 'book'];
export const isTimelineWorkshopTemplate = (template: TimelineShareTemplate): boolean => WORKSHOP_TEMPLATES.includes(template);

export const TIMELINE_SHARE_FONTS = ['Timeline Share Sans', 'Timeline Share Serif'];

const TerminalProgressBar = ({ progress, label }: { progress: number; label: string }) => {
  const patternId = `terminal-progress-${useId().replace(/:/g, '')}`;
  return <svg className="tm-progress-graphic" viewBox="0 0 72 12" role="img" aria-label={`进度 ${label}`}>
    <defs><pattern id={patternId} width="2" height="2" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.4" fill="currentColor" /></pattern></defs>
    <path d="M3 1H1V11H3 M69 1H71V11H69" fill="none" stroke="currentColor" strokeWidth="1" />
    <rect x="5" y="3" width="62" height="6" fill={`url(#${patternId})`} />
    <rect x="5" y="3" width={62 * Math.round(progress / 10) / 10} height="6" fill="currentColor" />
  </svg>;
};

type TimelineEntry = TimelineShareData['entries'][number];
type CategoryStyle = React.CSSProperties & { '--cat': string; '--cat-tint': string };

const categoryStyle = (color: string): CategoryStyle => ({
  '--cat': color,
  '--cat-tint': withColorAlpha(color, 0.13)
});

const formatMinutes = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
};

const formatMinutesCompact = (minutes: number): string => {
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
};

const focusSealCharacter = (value: number): string => {
  const map: Record<number, string> = { 1: '壹', 2: '贰', 3: '叁', 4: '肆', 5: '伍' };
  return map[Math.round(value)] || String(value);
};

const isFoldableEntry = (entry: TimelineEntry): boolean => (
  (isTimelineSleepCategory(entry.category) || isTimelineSleepCategory(entry.activity)) && entry.durationMinutes > 180
);

const readableTextColor = (color: string): string => {
  const hex = color.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '#FFFFFF';
  const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [red, green, blue] = channels.map(channel => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) > 0.62 ? '#23211E' : '#FFFFFF';
};

const FoldZig = ({ className = 'tl-fold-zig' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 7" fill="none" stroke="currentColor" strokeWidth="1.3">
    <path d="M1 3.5 L4 1 L8 6 L12 1 L15 3.5" />
  </svg>
);

const TimelineCardHeader = ({ data }: { data: TimelineShareData }) => (
  <header className="tl-head">
    <div className="tl-head-date tl-num">{data.dateText}<span className="tl-head-week">{data.weekday}</span></div>
    <div className="tl-head-stats tl-num">
      <strong>{data.duration}</strong>
      {data.averageFocus !== 'N/A' && <span className="tl-focus-inline tl-num">⚡{data.averageFocus}</span>}
    </div>
  </header>
);

const TimelineGoalLine = ({ entry }: { entry: TimelineEntry }) => {
  if (!entry.todoLabel) return null;
  return <div className="tl-goal-inline">
    <span>{entry.todoLabel}</span>
    {entry.progress !== null && <span className="tl-goal-bar"><span className="tl-goal-bar-fill" style={{ width: `${entry.progress}%` }} /></span>}
  </div>;
};

const TimelineNote = ({ entry, className = 'tl-note-text' }: { entry: TimelineEntry; className?: string }) => (
  entry.note ? <div className={className}>{entry.note}</div> : null
);

const TimelineGap = ({ gap }: { gap: number }) => {
  if (gap <= 10) return null;
  return <div className="tl-gap tl-num">
    <span className="tl-gap-line" />
    <span>{formatMinutes(gap)}</span>
    <span className="tl-gap-line" />
  </div>;
};

const TimelineScopes = ({ entry }: { entry: TimelineEntry }) => (
  <>{entry.scopes.map((scope, index) => <span className="tl-domain-inline" key={`${scope}-${index}`}>{scope}</span>)}</>
);

interface WorkshopCardProps {
  data: TimelineShareData;
  theme: TimelineShareTheme;
  colorMap: Map<string, string>;
}

const entryColor = (entry: TimelineEntry, colorMap: Map<string, string>): string => (
  colorMap.get(entry.categoryId) || entry.categoryColor
);

const BlocksCard = ({ data, theme, colorMap }: WorkshopCardProps) => {
  const total = Math.max(1, data.totalMinutes);
  return <div className={`timeline-share-card tl-card tl-theme-${theme} tl-tpl-blocks`}>
    <TimelineCardHeader data={data} />
    <div className="blk-summary">
      <div className="blk-stack">{data.categories.map(category => <div
        key={category.id}
        className="blk-stack-seg"
        style={{ ...categoryStyle(colorMap.get(category.id) || category.color), width: `${(category.minutes / total) * 100}%` }}
      />)}</div>
      <div className="blk-legend">{data.categories.map(category => <span
        className="blk-legend-item"
        key={category.id}
        style={categoryStyle(colorMap.get(category.id) || category.color)}
      >
        <span className="blk-legend-dot" />
        <span>{category.name}</span>
        <span className="tl-num" style={{ color: 'var(--text-3)' }}>{formatMinutesCompact(category.minutes)}</span>
      </span>)}</div>
    </div>
    <section className="blk-list">{data.entries.map((entry, index) => {
      const folded = isFoldableEntry(entry);
      const hasExtra = Boolean(entry.todoLabel) || Boolean(entry.note);
      const compact = entry.durationMinutes <= 20 && !hasExtra;
      const minHeight = folded ? 86 : compact ? 28 : Math.round(Math.max(36, entry.durationMinutes * 1.15));
      return <Fragment key={entry.id}>
        {index > 0 && <TimelineGap gap={entry.startMin - data.entries[index - 1].endMin} />}
        <article className={`blk-row${compact ? ' is-compact' : ''}`} style={{ ...categoryStyle(entryColor(entry, colorMap)), minHeight }}>
          <div className="blk-top">
            <div className="blk-left">
              <span className="blk-cat2">{entry.activity}</span>
              <span className="blk-cat1">{entry.category}</span>
              <TimelineScopes entry={entry} />
              {entry.focus !== undefined && <span className="tl-focus-inline tl-num">⚡{entry.focus}</span>}
            </div>
            <div className="blk-right tl-num">
              <span>{entry.start}–{entry.end}</span>
              <span className="blk-dur">{folded && <FoldZig />}{entry.durationMinutes}m</span>
            </div>
          </div>
          <TimelineGoalLine entry={entry} />
          <TimelineNote entry={entry} />
          {folded && <div className="blk-fold-cut"><svg viewBox="0 0 180 6" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1"><path d="M0 3 Q 9 0, 18 3 T 36 3 T 54 3 T 72 3 T 90 3 T 108 3 T 126 3 T 144 3 T 162 3 T 180 3" /></svg></div>}
        </article>
      </Fragment>;
    })}</section>
  </div>;
};

const GridCard = ({ data, theme, colorMap }: WorkshopCardProps) => {
  const slots = buildTimelineGridSlots(data.entries.map(entry => ({
    startMin: entry.startMin,
    endMin: entry.endMin,
    color: entryColor(entry, colorMap)
  })));
  const rows = ['00', '06', '12', '18'];
  return <div className={`timeline-share-card tl-card tl-theme-${theme} tl-tpl-grid`}>
    <TimelineCardHeader data={data} />
    <section className="grd-matrix">
      <div className="grd-rows">{rows.map((hour, rowIndex) => <div className="grd-row" key={hour}>
        <span className="grd-hour tl-num">{hour}</span>
        <div className="grd-cells">{Array.from({ length: 24 }, (_, columnIndex) => {
          const color = slots[rowIndex * 24 + columnIndex];
          return <span
            key={columnIndex}
            className={`grd-cell${color ? ' filled' : ''}`}
            style={color ? categoryStyle(color) : undefined}
          />;
        })}</div>
      </div>)}</div>
    </section>
    <section className="grd-list">{data.entries.map((entry, index) => {
      const folded = isFoldableEntry(entry);
      const units = entry.durationMinutes / 15;
      return <Fragment key={entry.id}>
        {index > 0 && <TimelineGap gap={entry.startMin - data.entries[index - 1].endMin} />}
        <article className="grd-item" style={categoryStyle(entryColor(entry, colorMap))}>
          <div className="grd-item-head">
            <div className="grd-item-title">
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{entry.activity}</span>
              <span style={{ fontSize: 11, color: 'var(--cat)', fontWeight: 500 }}>{entry.category}</span>
              <TimelineScopes entry={entry} />
              {entry.focus !== undefined && <span className="tl-focus-inline tl-num">⚡{entry.focus}</span>}
            </div>
            <span className="grd-time tl-num">{entry.start}–{entry.end}</span>
          </div>
          <div className="grd-ruler">
            {folded ? <>
              {Array.from({ length: 8 }, (_, unitIndex) => <span className="grd-unit" key={unitIndex}><span className="grd-unit-fill" style={{ width: '100%' }} /></span>)}
              <span style={{ margin: '0 2px' }}><FoldZig /></span>
            </> : <>
              {Array.from({ length: Math.floor(units) }, (_, unitIndex) => <span className="grd-unit" key={unitIndex}><span className="grd-unit-fill" style={{ width: '100%' }} /></span>)}
              {units - Math.floor(units) > 0.05 && <span className="grd-unit"><span className="grd-unit-fill" style={{ width: `${Math.round((units - Math.floor(units)) * 100)}%` }} /></span>}
            </>}
            <span className="grd-dur tl-num">{entry.durationMinutes}m</span>
          </div>
          <TimelineGoalLine entry={entry} />
          <TimelineNote entry={entry} />
        </article>
      </Fragment>;
    })}</section>
  </div>;
};

const TreemapCard = ({ data, theme, colorMap }: WorkshopCardProps) => {
  const tiles = data.entries
    .map(entry => ({ id: entry.id, entry, weight: isFoldableEntry(entry) ? 180 : entry.durationMinutes }))
    .sort((left, right) => right.weight - left.weight);
  const rectangles = computeTimelineTreemap(tiles);
  const referenceMax = data.nonSleepMax;
  return <div className={`timeline-share-card tl-card tl-theme-${theme} tl-tpl-treemap`}>
    <TimelineCardHeader data={data} />
    <section className="tmp-wrap">
      <div className="tmp-canvas">{rectangles.map(rectangle => {
        const entry = rectangle.item.entry;
        const folded = isFoldableEntry(entry);
        const showBoth = rectangle.w >= 16 && rectangle.h >= 18;
        const showSmall = !showBoth && rectangle.w >= 11 && rectangle.h >= 13;
        return <div
          key={entry.id}
          className={`tmp-tile${folded ? ' tmp-tile-fold' : ''}`}
          style={{
            ...categoryStyle(entryColor(entry, colorMap)),
            color: readableTextColor(entryColor(entry, colorMap)),
            left: `${rectangle.x.toFixed(3)}%`,
            top: `${rectangle.y.toFixed(3)}%`,
            width: `${rectangle.w.toFixed(3)}%`,
            height: `${rectangle.h.toFixed(3)}%`
          }}
        >
          {showBoth ? <>
            <div className="tmp-tile-name">{entry.activity}</div>
            <div className="tmp-tile-dur tl-num">{formatMinutesCompact(entry.durationMinutes)}</div>
          </> : showSmall ? <div className="tmp-tile-dur tl-num">{entry.durationMinutes}m</div> : null}
        </div>;
      })}</div>
    </section>
    <section className="tmp-list">{data.entries.map((entry, index) => {
      const folded = isFoldableEntry(entry);
      const percentage = folded ? 100 : Math.min(100, Math.max(4, (entry.durationMinutes / referenceMax) * 100));
      return <Fragment key={entry.id}>
        {index > 0 && <TimelineGap gap={entry.startMin - data.entries[index - 1].endMin} />}
        <article className="tmp-row" style={categoryStyle(entryColor(entry, colorMap))}>
          <div className="tmp-row-top">
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 5px', minWidth: 0 }}>
              <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--cat)', marginRight: 1, verticalAlign: 1 }} />
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{entry.activity}</span>
              <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{entry.category}</span>
              <TimelineScopes entry={entry} />
              {entry.focus !== undefined && <span className="tl-focus-inline tl-num">⚡{entry.focus}</span>}
            </div>
            <span className="tl-num" style={{ fontSize: 10.5, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>{entry.start}–{entry.end}</span>
          </div>
          <div className="tmp-bar-line">
            <div className="tmp-bar-track"><div className={`tmp-bar-fill${folded ? ' is-folded' : ''}`} style={{ width: `${percentage.toFixed(1)}%` }} /></div>
            <span className="tmp-bar-val tl-num">{entry.durationMinutes}m</span>
          </div>
          <TimelineGoalLine entry={entry} />
          <TimelineNote entry={entry} />
        </article>
      </Fragment>;
    })}</section>
  </div>;
};

interface DualCurve {
  id: string;
  path: string;
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const DualCard = ({ data, theme, colorMap }: WorkshopCardProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const signatureRef = useRef('');
  const [curves, setCurves] = useState<DualCurve[]>([]);
  const [box, setBox] = useState({ width: 375, height: 0 });
  const [activeId, setActiveId] = useState<string | null>(null);
  const foldRange: TimelineFoldRange | null = findTimelineFoldRange(data.entries.map(entry => ({
    startMin: entry.startMin,
    endMin: entry.endMin,
    category: `${entry.category} ${entry.activity}`
  })));
  const toPercentage = buildDualTimeMapper(foldRange);
  const colorSignature = data.entries.map(entry => `${entry.id}:${entryColor(entry, colorMap)}`).join('|');

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const ruler = rulerRef.current;
    const right = rightRef.current;
    if (!stage || !ruler || !right) return;
    let frame = 0;
    const measure = () => {
      const rulerHeight = `${Math.max(520, right.offsetHeight)}px`;
      if (ruler.style.height !== rulerHeight) ruler.style.height = rulerHeight;
      const stageRect = stage.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height) return;
      const next: DualCurve[] = [];
      stage.querySelectorAll<HTMLElement>('[data-dual-seg]').forEach(segment => {
        const id = segment.getAttribute('data-dual-seg');
        if (!id) return;
        const card = stage.querySelector<HTMLElement>(`[data-dual-card="${id}"]`);
        if (!card) return;
        const segmentRect = segment.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        const x1 = segmentRect.right - stageRect.left + 2;
        const y1 = segmentRect.top + segmentRect.height / 2 - stageRect.top;
        const x2 = cardRect.left - stageRect.left + 1;
        const y2 = cardRect.top + Math.min(16, cardRect.height / 2) - stageRect.top;
        const bend = Math.max(12, (x2 - x1) * 0.52);
        const entry = data.entries.find(item => item.id === id);
        next.push({
          id,
          color: entry ? entryColor(entry, colorMap) : '#888888',
          x1,
          y1,
          x2,
          y2,
          path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + bend).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - bend).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
        });
      });
      const signature = `${stageRect.width.toFixed(1)}x${stageRect.height.toFixed(1)}|${next.map(curve => `${curve.id}:${curve.x1.toFixed(1)}:${curve.y1.toFixed(1)}:${curve.x2.toFixed(1)}:${curve.y2.toFixed(1)}`).join(',')}`;
      if (signature !== signatureRef.current) {
        signatureRef.current = signature;
        setBox({ width: stageRect.width, height: stageRect.height });
        setCurves(next);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(stage);
    observer.observe(right);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [data.entries, colorSignature, colorMap]);

  const ticks = [0, 6, 12, 18, 24].filter(hour => {
    const minute = hour * 60;
    return !foldRange || minute <= foldRange.start + 30 || minute >= foldRange.end - 30;
  });

  return <div className={`timeline-share-card tl-card tl-theme-${theme} tl-tpl-dual`}>
    <TimelineCardHeader data={data} />
    <section
      className={`dul-stage${activeId ? ' has-hover' : ''}`}
      ref={stageRef}
      onMouseOver={event => {
        const target = (event.target as HTMLElement).closest('[data-dual-seg], [data-dual-card]');
        if (!target) return;
        setActiveId(target.getAttribute('data-dual-seg') || target.getAttribute('data-dual-card'));
      }}
      onMouseLeave={() => setActiveId(null)}
    >
      <svg className="dul-svg" viewBox={`0 0 ${box.width || 375} ${box.height || 1}`} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        {curves.map(curve => <g key={curve.id}>
          <path
            d={curve.path}
            fill="none"
            stroke={curve.color}
            strokeWidth="1"
            strokeOpacity="0.58"
            className={activeId === curve.id ? 'is-active' : undefined}
          />
          <circle cx={curve.x1} cy={curve.y1} r="1.8" fill={curve.color} fillOpacity="0.85" className={activeId === curve.id ? 'is-active' : undefined} />
          <circle cx={curve.x2} cy={curve.y2} r="1.8" fill={curve.color} fillOpacity="0.85" className={activeId === curve.id ? 'is-active' : undefined} />
        </g>)}
      </svg>
      <div className="dul-left">
        <div className="dul-ruler" ref={rulerRef}>
          <div className="dul-track" />
          {ticks.map(hour => <div className="dul-tick tl-num" style={{ top: `${toPercentage(hour * 60).toFixed(2)}%` }} key={hour}>
            <span>{String(hour).padStart(2, '0')}</span>
            <span className="dul-tick-dash" />
          </div>)}
          {data.entries.map(entry => {
            const y1 = toPercentage(entry.startMin);
            const y2 = toPercentage(entry.endMin);
            const folded = foldRange !== null && entry.startMin === foldRange.start && entry.endMin === foldRange.end;
            return <div
              className={`dul-seg${activeId === entry.id ? ' is-active' : ''}`}
              data-dual-seg={entry.id}
              key={entry.id}
              style={{ ...categoryStyle(entryColor(entry, colorMap)), top: `${y1.toFixed(3)}%`, height: `${Math.max(0.65, y2 - y1).toFixed(3)}%` }}
            >
              {folded && <div className="dul-seg-fold"><svg width="14" height="6" viewBox="0 0 14 6" fill="none" stroke="var(--cat)" strokeWidth="1.2"><path d="M1 3 L4 1 L7 5 L10 1 L13 3" /></svg></div>}
            </div>;
          })}
        </div>
      </div>
      <div className="dul-right" ref={rightRef}>
        {data.entries.map((entry, index) => {
          const gap = entry.startMin - (data.entries[index - 1]?.endMin ?? entry.startMin);
          return <Fragment key={entry.id}>
            {index > 0 && gap > 10 && <div className="tl-num" style={{ fontSize: 9.5, color: 'var(--text-3)', padding: '3px 0 3px 8px' }}>· {formatMinutes(gap)}</div>}
            <article
              className={`dul-entry${activeId === entry.id ? ' is-active' : ''}`}
              data-dual-card={entry.id}
              style={categoryStyle(entryColor(entry, colorMap))}
            >
              <div className="dul-entry-top">
                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 4px', minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{entry.activity}</span>
                  <span style={{ fontSize: 10.5, color: 'var(--cat)' }}>{entry.category}</span>
                  <TimelineScopes entry={entry} />
                  {entry.focus !== undefined && <span className="tl-focus-inline tl-num">⚡{entry.focus}</span>}
                </div>
                <span className="dul-entry-time tl-num">{entry.start}–{entry.end} · {entry.durationMinutes}m</span>
              </div>
              <TimelineGoalLine entry={entry} />
              <TimelineNote entry={entry} />
            </article>
          </Fragment>;
        })}
      </div>
    </section>
  </div>;
};

const BookCard = ({ data, theme, colorMap }: WorkshopCardProps) => {
  const grainId = `timeline-grain-${useId().replace(/:/g, '')}`;
  return <div className={`timeline-share-card tl-card tl-theme-${theme} tl-tpl-book`}>
    <svg className="bok-noise" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <filter id={grainId}>
        <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${grainId})`} />
    </svg>
    <div className="bok-frame">
      <header className="bok-head">
        <div className="bok-date tl-num">{data.dateText}<span className="bok-week">{data.weekday}</span></div>
        <div className="bok-stats tl-num">
          <strong>{data.duration}</strong>
          {data.averageFocus !== 'N/A' && <span style={{ color: 'var(--seal-bg)', fontWeight: 600 }}> · ⚡{data.averageFocus}</span>}
        </div>
      </header>
      <section className="bok-list">{data.entries.map((entry, index) => {
        const folded = isFoldableEntry(entry);
        const pillarHeight = folded ? 54 : Math.round(Math.max(18, entry.durationMinutes * 0.62));
        return <Fragment key={entry.id}>
          {index > 0 && <TimelineGap gap={entry.startMin - data.entries[index - 1].endMin} />}
          <article className="bok-item" style={categoryStyle(entryColor(entry, colorMap))}>
            <div className="bok-pillar-col">
              <div className="bok-pillar" style={{ height: pillarHeight }}>
                {folded && <div className="bok-pillar-fold"><svg width="13" height="6" viewBox="0 0 13 6" fill="none" stroke="var(--cat)" strokeWidth="1.2"><path d="M1 3 L4 1 L7 5 L10 1 L12 3" /></svg></div>}
              </div>
              <span className="bok-min tl-num">{entry.durationMinutes}m</span>
            </div>
            <div className="bok-body">
              <div className="bok-top">
                <span className="bok-time tl-num">{entry.start}–{entry.end}</span>
                {entry.focus !== undefined && <span className="bok-seal">{focusSealCharacter(entry.focus)}</span>}
              </div>
              <div className="bok-title-line">
                <span className="bok-cat">{entry.activity}</span>
                <span className="bok-cat1">{entry.category}</span>
                <TimelineScopes entry={entry} />
              </div>
              <TimelineGoalLine entry={entry} />
              <TimelineNote entry={entry} className="bok-note" />
            </div>
          </article>
        </Fragment>;
      })}</section>
    </div>
  </div>;
};

const TimelineWorkshopCard = ({ data, template, theme, sequenceColors }: {
  data: TimelineShareData;
  template: TimelineShareTemplate;
  theme: TimelineShareTheme;
  sequenceColors?: string[];
}) => {
  const colorMap = useMemo(
    () => buildTimelineCategoryColors(data.categories, sequenceColors),
    [data.categories, sequenceColors]
  );
  if (template === 'grid') return <GridCard data={data} theme={theme} colorMap={colorMap} />;
  if (template === 'treemap') return <TreemapCard data={data} theme={theme} colorMap={colorMap} />;
  if (template === 'dual') return <DualCard data={data} theme={theme} colorMap={colorMap} />;
  if (template === 'book') return <BookCard data={data} theme={theme} colorMap={colorMap} />;
  return <BlocksCard data={data} theme={theme} colorMap={colorMap} />;
};

export const TimelineShareCard = ({ data, template, theme = 'paper', sequenceColors }: {
  data: TimelineShareData;
  template: TimelineShareTemplate;
  theme?: TimelineShareTheme;
  sequenceColors?: string[];
}) => {
  if (isTimelineWorkshopTemplate(template)) {
    return <TimelineWorkshopCard data={data} template={template} theme={theme} sequenceColors={sequenceColors} />;
  }

  if (template === 'swiss') return <div className="timeline-share-card card-swiss">
    <div className="sw-kicker"><span>DAILY TIME LEDGER</span><span>LUMOSTIME</span></div>
    <div className="sw-title-row"><h2 className="sw-date">{data.dateLabel}</h2><span className="sw-subtitle">单日时间记录</span></div>
    <div className="sw-metrics">
      <div className="sw-metric-cell"><div className="sw-metric-label">总记录时长 · DURATION</div><div className="sw-metric-val">{data.duration}</div></div>
      <div className="sw-metric-cell"><div className="sw-metric-label">平均专注度 · AVG FOCUS</div><div className="sw-metric-val">{data.averageFocus}</div></div>
    </div>
    <div className="sw-list">{data.entries.map(entry => <div className="sw-row" key={entry.id}>
      <div className="sw-time-col"><span className="sw-time-start">{entry.start}</span><span className="sw-time-end">{entry.end}</span><span className="sw-dur-pill">{entry.minutes}</span></div>
      <div className="sw-main-col">
        <div className="sw-top-line">
          <div className="sw-tag-group"><span className="sw-l1">[{entry.category} / </span><span className="sw-l2">{entry.activity}</span><span className="sw-l1">]</span></div>
          {entry.focus !== undefined && <div className="sw-focus-dots" aria-label={`专注度 ${entry.focus}`}>
            {[1, 2, 3, 4, 5].map(value => <span key={value} className={`sw-dot${value <= (entry.focus ?? 0) ? ' filled' : ''}`} />)}<span className="sw-focus-num">{entry.focus}</span>
          </div>}
        </div>
        {(entry.scopes.length > 0 || entry.todoLabel) && <div className="sw-meta-tags">
          {entry.scopes.map((scope, index) => <span key={index} className="sw-chip">{scope}</span>)}
          {entry.todoLabel && <span className="sw-chip sw-chip-goal">{entry.todoLabel}</span>}
        </div>}
        {entry.note && <div className="sw-note">{entry.note}</div>}
      </div>
    </div>)}</div>
    <div className="sw-footer"><span>SWISS TYPOGRAPHIC EDITION</span><span>{data.entries.length} ENTRIES LOGGED</span></div>
  </div>;

  if (template === 'terminal') return <div className="timeline-share-card card-terminal">
    <div className="tm-winbar"><div className="tm-dots" aria-hidden="true">{['#EF4444', '#F59E0B', '#10B981'].map(color => <span className="tm-dot" key={color} style={{ backgroundColor: color }} />)}</div><span className="tm-path">~/lumostime/daily.sh</span></div>
    <div className="tm-cmd"><span className="tm-prompt">$</span> timelog --export --date &quot;{data.dateLabel}&quot;</div>
    <h2 className="tm-date">{data.dateLabel}</h2>
    <div className="tm-stats">
      <div><div className="tm-stat-k">TOTAL_DURATION</div><div className="tm-stat-v">{data.duration}</div></div>
      <div><div className="tm-stat-k">AVG_FOCUS_INDEX</div><div className="tm-stat-v tm-stat-focus">{data.averageFocus}{data.averageFocus !== 'N/A' && ' / 5.0'}</div></div>
    </div>
    <div className="tm-logs">{data.entries.map(entry => {
      const branches: React.ReactNode[] = [];
      if (entry.todoLabel) branches.push(<div><div className="tm-goal-txt">{entry.todoLabel}</div>{entry.progress !== null && <div className="tm-ascii-bar"><TerminalProgressBar progress={entry.progress} label={entry.progressLabel} /><span>{entry.progressLabel}</span></div>}</div>);
      if (entry.scopes.length > 0 || entry.focus !== undefined) branches.push(<div className="tm-meta-line">
        {entry.scopes.map((scope, index) => <span key={index} className="tm-domain-badge">{scope}</span>)}
        {entry.focus !== undefined && <span className="tm-stars">⚡{entry.focus} {[1, 2, 3, 4, 5].map(value => value <= (entry.focus ?? 0) ? '★' : '☆').join('')}</span>}
      </div>);
      if (entry.note) branches.push(<div className="tm-note-txt">{entry.note}</div>);
      return <div className="tm-entry" key={entry.id}>
        <div className="tm-head-line"><span className="tm-time">[{entry.start}..{entry.end}]</span><span className="tm-dur">({entry.minutes})</span><span className="tm-l1">[{entry.category}/{entry.activity}]</span></div>
        {branches.length > 0 && <div className="tm-tree">{branches.map((branch, index) => <div className="tm-branch" key={index}><span className="tm-glyph" aria-hidden="true">{index === branches.length - 1 ? '└─' : '├─'}</span><div className="tm-branch-content">{branch}</div></div>)}</div>}
      </div>;
    })}</div>
    <div className="tm-foot"><span>PROCESS EXIT 0 · LUMOSTIME</span><span>{data.entries.length} EVENTS PARSED</span></div>
  </div>;

  if (template === 'muji') return <div className="timeline-share-card card-muji">
    <header className="mj-header"><div className="mj-sub">TIMELINE SPINE · 日程轨道</div><h2 className="mj-date">{data.dateLabel}</h2>
      <div className="mj-summary"><span>总记录时长 <strong>{data.duration}</strong></span><span>平均专注度 <strong>{data.averageFocus}</strong></span></div>
    </header>
    <div className="mj-timeline">{data.entries.map(entry => <div className="mj-item" key={entry.id}>
      <div className="mj-time-col"><div className="mj-t1">{entry.start}</div><div className="mj-t2">{entry.end}</div></div>
      <div className="mj-spine-col" aria-hidden="true"><div className="mj-spine-line" /><div className={`mj-node${entry.focus !== undefined ? ' solid' : ''}`} /></div>
      <div className="mj-content">
        <div className="mj-head-line"><div className="mj-act-wrap"><span className="mj-l2">{entry.activity}</span><span className="mj-l1">{entry.category}</span></div><div className="mj-right-meta"><span>{entry.minutes}</span>{entry.focus !== undefined && <span className="mj-focus-tag">⚡{entry.focus}</span>}</div></div>
        {entry.scopes.length > 0 && <div className="mj-inline-meta">{entry.scopes.map((scope, index) => <span className="mj-domain" key={index}>{scope}</span>)}</div>}
        {entry.todoLabel && <div className="mj-goal-block"><div className="mj-goal-row"><span>{entry.todoLabel}</span>{entry.progressLabel && <span className="mj-goal-ratio">{entry.progressLabel}</span>}</div>{entry.progress !== null && <div className="mj-hair-track"><div className="mj-hair-fill" style={{ width: `${entry.progress}%` }} /></div>}</div>}
        {entry.note && <div className="mj-note">{entry.note}</div>}
      </div>
    </div>)}</div>
    <footer className="mj-footer"><span>MINIMAL SCHEDULE</span><span>{data.entries.length} SESSIONS · LUMOSTIME</span></footer>
  </div>;

  return <div className="timeline-share-card card-editorial">
    <header className="ed-masthead"><div className="ed-masthead-inner">
      <div className="ed-series">单日时间编目 · CHRONICLE</div><h2 className="ed-date">{data.dateLabel}</h2>
      <div className="ed-summary">总记录时长 <strong>{data.duration}</strong> &nbsp;·&nbsp; 平均专注度 <strong>{data.averageFocus}</strong></div>
    </div></header>
    <div className="ed-chapters">{data.entries.map(entry => <article className="ed-item" key={entry.id}>
      <div className="ed-kicker"><span className="ed-kicker-time">{entry.start}—{entry.end}</span><span>·</span><span>{entry.category}</span></div>
      <div className="ed-leader-row"><span className="ed-title">{entry.activity}</span><span className="ed-dots" /><span className="ed-right-meta"><span>{entry.minutes}</span>{entry.focus !== undefined && <span className="ed-focus-tag">专注 {entry.focus}</span>}</span></div>
      {(entry.scopes.length > 0 || entry.todoLabel || entry.note) && <div className="ed-details">
        {entry.scopes.length > 0 && <div><span className="ed-domain-badge">〔 {entry.scopes.join(' / ')} 〕</span></div>}
        {entry.todoLabel && <div className="ed-footnote"><div>{entry.todoLabel}</div>{entry.progress !== null && <div className="ed-progress-track"><div className="ed-progress-fill" style={{ width: `${entry.progress}%` }} /></div>}</div>}
        {entry.note && <div className="ed-quote">“{entry.note}”</div>}
      </div>}
    </article>)}</div>
    <footer className="ed-colophon">辑录完 · END OF INDEX<br /><span>LUMOSTIME</span></footer>
  </div>;
};

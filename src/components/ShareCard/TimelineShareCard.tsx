/**
 * @file TimelineShareCard.tsx
 * @input Daily timeline presentation data and selected template
 * @output Four timeline cards matching the supplied 375px HTML designs
 * @pos Component (ShareCard)
 * @updated 2026-11-18: Adds two data-driven daily timeline layouts with explicit Chinese fonts.
 * @updated 2026-11-18: Adds dark terminal and minimal spine layouts with actual progress ratios.
 * @updated 2026-11-18: Draws terminal progress with fixed SVG geometry so font glyphs cannot overflow brackets.
 */
import React, { useId } from 'react';
import type { TimelineShareData } from '../../utils/timelineShare';
import './timelineShareCard.css';

export type TimelineShareTemplate = 'swiss' | 'editorial' | 'terminal' | 'muji';
export const TIMELINE_SHARE_TEMPLATES = [
  { id: 'swiss', name: '瑞士网格' },
  { id: 'editorial', name: '书刊目录' },
  { id: 'terminal', name: '暗夜终端' },
  { id: 'muji', name: '极简轨道' }
] satisfies { id: TimelineShareTemplate; name: string }[];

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

export const TimelineShareCard = ({ data, template }: { data: TimelineShareData; template: TimelineShareTemplate }) => {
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

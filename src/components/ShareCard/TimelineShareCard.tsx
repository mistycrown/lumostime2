/**
 * @file TimelineShareCard.tsx
 * @input Daily timeline presentation data and selected paper template
 * @output Swiss-grid or editorial-index card matching the supplied 375px HTML designs
 * @pos Component (ShareCard)
 * @updated 2026-11-18: Adds two data-driven daily timeline layouts with explicit Chinese fonts.
 */
import React from 'react';
import type { TimelineShareData } from '../../utils/timelineShare';
import './timelineShareCard.css';

export type TimelineShareTemplate = 'swiss' | 'editorial';
export const TIMELINE_SHARE_TEMPLATES = [
  { id: 'swiss', name: '瑞士网格' },
  { id: 'editorial', name: '书刊目录' }
] satisfies { id: TimelineShareTemplate; name: string }[];

export const TIMELINE_SHARE_FONTS = ['Timeline Share Sans', 'Timeline Share Serif'];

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

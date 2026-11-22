/**
 * @file PrintTextTemplateRenderer.tsx
 * @input Record text, real metadata and selected share theme
 * @output Five print-inspired text cards adapted from the supplied HTML reference
 * @pos Component (ShareCard)
 * @updated 2026-11-18: Gives Song pages a darker body ink so colored node labels stay distinct.
 * @updated 2026-11-18: Removes the fixed rubbing caption in favour of metadata-only side labels.
 * @updated 2026-11-18: Derives paper, spine, shadow and rule colors from the selected theme.
 * @updated 2026-11-18: Adds movable type, thread-bound Song pages, Swiss grids, field cards and ink rubbings.
 */
import React, { useLayoutEffect, useRef } from 'react';
import { ShareTemplateRendererProps, ShareTheme } from './types';
import { ShareCardText } from './ShareCardText';
import { deepenThemeColor, mixThemeColors, themeColorAlpha } from './shareCardTheme';
import './textShareCard.css';

type PrintThemeStyle = React.CSSProperties & Record<`--print-${string}`, string>;

const buildPrintThemeStyle = (
  theme: ShareTheme,
  variables: Record<`--print-${string}`, string> = {},
  color: string = theme.primaryColor
): PrintThemeStyle | undefined => theme.id === 'ink-black' ? undefined : {
  color,
  backgroundColor: theme.backgroundColor,
  '--print-accent': theme.primaryColor,
  ...variables
};

const VerticalPoetryBody: React.FC<{ text: string }> = ({ text }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const body = textRef.current;
    if (!wrapper || !body) return;

    // CSS columns flow from right to left, then into rows below the first frame.
    // Keep those rows in normal flow and preserve their height in export clones.
    const updateHeight = () => { wrapper.style.height = `${body.scrollHeight}px`; };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(body);
    document.fonts.addEventListener('loadingdone', updateHeight);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', updateHeight);
    };
  });

  return (
    <div ref={wrapperRef} className="print-songke-text-frame">
      <div ref={textRef} data-share-poetry-body className="print-songke-body">
        <ShareCardText text={text} />
      </div>
    </div>
  );
};

const FishTail: React.FC<{ bottom?: boolean }> = ({ bottom = false }) => (
  <div aria-hidden="true" className="print-songke-fishtail">
    <svg width="24" height="16" viewBox="0 0 24 16" fill="currentColor">
      <path d={bottom ? 'M12,9 L24,2 L24,16 L0,16 L0,2 Z' : 'M0,0 L24,0 L24,14 L12,7 L0,14 Z'} />
    </svg>
  </div>
);

export const PrintTextTemplateRenderer: React.FC<ShareTemplateRendererProps> = ({ content, theme, templateId }) => {
  const isDefaultTheme = theme.id === 'ink-black';
  const date = content.dateLabel || content.date;
  const time = [content.timeRange, content.durationLabel].filter(Boolean).join(' · ');
  const dateCode = date.replace(/\D/g, '');
  const taxonomy = (
    <>
      {content.category && <span>{content.category}</span>}
      {content.category && content.activity && <span className="print-taxonomy-separator" aria-hidden="true">›</span>}
      {content.activity && <span>{content.activity}</span>}
    </>
  );
  const hasTaxonomy = Boolean(content.category || content.activity);
  const title = content.title && <h2 className="print-record-title"><ShareCardText text={content.title} /></h2>;
  const body = <ShareCardText text={content.body} />;

  if (templateId === 'magazine-classic') {
    const themeStyle = buildPrintThemeStyle(theme, {
      '--print-gutenberg-glow': themeColorAlpha(theme.primaryColor, 0.04),
      '--print-gutenberg-wash': themeColorAlpha(theme.primaryColor, 0.14),
      '--print-gutenberg-border': themeColorAlpha(theme.primaryColor, 0.22),
      '--print-gutenberg-rule': themeColorAlpha(theme.primaryColor, 0.28)
    });
    return (
      <div data-share-template="magazine-classic" className="text-share-print print-gutenberg" style={themeStyle}>
        <header data-print-running-header className="print-gutenberg-header">
          <span>{date}</span>
          <i>Chronica Studiorum</i>
          {time && <span>{time}</span>}
        </header>
        <div aria-hidden="true" className="print-gutenberg-fleuron">⁂</div>
        {title}
        <div data-print-body className="print-body print-gutenberg-body"><ShareCardText text={content.body} dropCap /></div>
        <footer className="print-gutenberg-footer">
          {hasTaxonomy && <div className="print-gutenberg-index"><span>[1]</span><div><i>Index Classis:</i> {taxonomy}</div></div>}
          {content.domain && <div className="print-gutenberg-index"><span>[2]</span><div><i>Disciplina &amp; Dominium:</i> {content.domain}</div></div>}
          <div className="print-gutenberg-folio">— LumosTime —</div>
        </footer>
      </div>
    );
  }

  if (templateId === 'vertical-poetry') {
    const themeStyle = buildPrintThemeStyle(theme, {
      '--print-songke-spine': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.12),
      '--print-songke-edge-left': themeColorAlpha(theme.primaryColor, 0.1),
      '--print-songke-edge-right': themeColorAlpha(theme.primaryColor, 0.16),
      '--print-songke-texture': themeColorAlpha(theme.primaryColor, 0.05),
      '--print-songke-rule': themeColorAlpha(theme.primaryColor, 0.18),
      '--print-songke-footer-rule': themeColorAlpha(theme.primaryColor, 0.26),
      '--print-songke-date': theme.primaryColor,
      '--print-songke-seal-ink': theme.backgroundColor
    }, mixThemeColors(theme.primaryColor, '#000000', 0.28));
    return (
      <div data-share-template="vertical-poetry" className="text-share-print print-songke" style={themeStyle}>
        <header className="print-songke-header">
          <div className="print-songke-taxonomy">{taxonomy}</div>
          <span className="print-brand">LumosTime</span>
        </header>
        <div className="print-songke-outer">
          <div className="print-songke-inner">
            <div className="print-songke-main">
              {title}
              <VerticalPoetryBody text={content.body} />
              {content.domain && <footer className="print-songke-footer"><span className="print-songke-seal">{content.domain}</span></footer>}
            </div>
            <aside className="print-songke-spine">
              <span className="print-vertical-label">寸阴录</span>
              <FishTail />
              <div className="print-songke-date print-vertical-label">
                <span>{date}</span>
                {content.timeRange && <><span aria-hidden="true">·</span><span>{content.timeRange}</span></>}
              </div>
              <FishTail bottom />
              {content.durationLabel && <span className="print-vertical-label">{content.durationLabel}</span>}
            </aside>
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'minimal-note') {
    const themeStyle = buildPrintThemeStyle(theme, {
      '--print-swiss-border': themeColorAlpha(theme.primaryColor, 0.2)
    });
    return (
      <div data-share-template="minimal-note" className="text-share-print print-swiss" style={themeStyle}>
        <header className="print-swiss-header">
          <div className={`print-swiss-grid${time ? '' : ' print-grid-single'}`}>
            <div className="print-meta-cell"><span className="print-meta-label">DATE / 日期</span><strong>{date}</strong></div>
            {time && <div className="print-meta-cell"><span className="print-meta-label">TIME LOG / 时间与时长</span><span>{time}</span></div>}
          </div>
          {(hasTaxonomy || content.domain) && <div className={`print-swiss-grid${hasTaxonomy && content.domain ? '' : ' print-grid-single'}`}>
            {hasTaxonomy && <div className="print-meta-cell"><span className="print-meta-label">TAXONOMY / 分类标签</span><div className="print-swiss-taxonomy">{taxonomy}</div></div>}
            {content.domain && <div className="print-meta-cell"><span className="print-meta-label">DOMAIN / 关联领域</span><span>{content.domain}</span></div>}
          </div>}
        </header>
        <div className="print-swiss-content">
          <div className="print-swiss-kicker"><span aria-hidden="true" />OBSERVATION &amp; NOTE</div>
          {title}
          <p data-print-body className="print-body print-swiss-body">{body}</p>
        </div>
        <footer className="print-swiss-footer"><span>ARCHIVE // LUMOSTIME</span><span>{dateCode}</span></footer>
      </div>
    );
  }

  if (templateId === 'modern-split') {
    const themeStyle = buildPrintThemeStyle(theme, {
      '--print-index-secondary': deepenThemeColor(theme.primaryColor),
      '--print-index-texture': themeColorAlpha(theme.primaryColor, 0.06),
      '--print-index-border': themeColorAlpha(theme.primaryColor, 0.22),
      '--print-index-hole': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.1),
      '--print-index-hole-border': themeColorAlpha(theme.primaryColor, 0.35),
      '--print-index-hole-shadow': themeColorAlpha(theme.primaryColor, 0.1),
      '--print-index-ref': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.05),
      '--print-index-ref-border': themeColorAlpha(theme.primaryColor, 0.42),
      '--print-index-grid': themeColorAlpha(theme.primaryColor, 0.2),
      '--print-index-meta': deepenThemeColor(theme.primaryColor),
      '--print-index-date-rule': themeColorAlpha(theme.primaryColor, 0.4),
      '--print-index-rule': themeColorAlpha(theme.primaryColor, 0.14),
      '--print-index-footer-rule': themeColorAlpha(theme.primaryColor, 0.3),
      '--print-index-date-ink': theme.primaryColor
    });
    return (
      <div data-share-template="modern-split" className="text-share-print print-index" style={themeStyle}>
        <header className="print-index-header">
          <div><span aria-hidden="true" className="print-index-hole" /><span>FIELDWORK ARCHIVE CARD</span></div>
          <span className="print-index-ref">REF: {dateCode}</span>
        </header>
        <div className="print-index-double-rule" aria-hidden="true" />
        {(hasTaxonomy || content.domain) && <div className={`print-index-grid${hasTaxonomy && content.domain ? '' : ' print-grid-single'}`}>
          {hasTaxonomy && <div className="print-meta-cell"><span className="print-meta-label">分类 / SUBJECT:</span><div className="print-index-taxonomy">{taxonomy}</div></div>}
          {content.domain && <div className="print-meta-cell"><span className="print-meta-label">领域 / FIELD:</span><span className="print-index-domain">{content.domain}</span></div>}
        </div>}
        <div className="print-index-date"><span>DATE: <strong>{date}</strong></span>{time && <span>TIME: <strong>{time}</strong></span>}</div>
        {title}
        <p data-print-body className="print-body print-index-body">{body}</p>
        <footer className="print-index-footer"><span>FORM 104-B · PERMANENT RECORD</span><span>LumosTime</span></footer>
      </div>
    );
  }

  if (templateId === 'film-story') {
    return (
      <div data-share-template="text-film-story" className="text-share-print print-rubbing"
        style={{ backgroundColor: isDefaultTheme ? undefined : deepenThemeColor(theme.primaryColor) }}>
        <aside className="print-rubbing-sidebar">
          <div className="print-rubbing-tags"><span aria-hidden="true" className="print-rubbing-diamond" />
            {hasTaxonomy && <div className="print-vertical-label print-rubbing-taxonomy">{taxonomy}</div>}
          </div>
          {content.domain && <div className="print-vertical-label print-rubbing-domain">{content.domain}</div>}
        </aside>
        <div className="print-rubbing-main">
          <div>{title}<p data-print-body className="print-body print-rubbing-body">{body}</p></div>
          <footer className="print-rubbing-footer">
            <div className="print-rubbing-stamp"><div><span aria-hidden="true" />{date}</div>{time && <span>{time}</span>}</div>
            <span className="print-brand">LumosTime</span>
          </footer>
        </div>
      </div>
    );
  }

  return null;
};

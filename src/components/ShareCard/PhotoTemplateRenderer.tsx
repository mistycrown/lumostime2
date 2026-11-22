/**
 * @file PhotoTemplateRenderer.tsx
 * @input Ordered photos, node-aware notes and selected theme/photo layout
 * @output Photography diary, blurred card, magazine, cinema, gallery, seamless story, paper frames or film strip
 * @pos Component (ShareCard)
 * @updated 2026-11-18: Replaces the cinema footer's right label with the uppercase LUMOSTIME wordmark.
 * @updated 2026-11-18: Adds the editorial-magazine, cinema-frame and gallery-plaque single-photo layouts.
 * @updated 2026-10-12: Adds a single-photo paper layout with a circular portrait, title and centered narrow-column text.
 * @updated 2026-10-12: Uses only an overscanned blurred photo behind film-story, without tint overlays or card shadows.
 * @updated 2026-10-12: Adds photo-first editorial layouts with original ratios and no image-count limit.
 */
import React from 'react';
import { ShareCardContent, ShareTemplateRendererProps } from './types';
import { ShareCardText } from './ShareCardText';
import { deepenThemeColor, mixThemeColors, themeColorAlpha } from './shareCardTheme';
import './photoShareCard.css';

type PhotoThemeStyle = React.CSSProperties & Record<`--photo-${string}`, string>;

const PhotoMetadata: React.FC<{ content: ShareCardContent }> = ({ content }) => (
  <div className="flex flex-col items-end gap-2 text-[10px] opacity-50">
    <span className="font-mono tracking-widest">{content.date}</span>
    {content.activity && <span className="break-words text-right">#{content.activity}</span>}
    <span className="mt-2 text-[8px] tracking-widest">LumosTime</span>
  </div>
);

const PhotoNote: React.FC<{ body: string }> = ({ body }) => body ? (
  <p className="font-serif text-sm leading-loose whitespace-pre-wrap break-words opacity-80">
    <ShareCardText text={body} />
  </p>
) : null;

export const PhotoTemplateRenderer: React.FC<ShareTemplateRendererProps> = ({ content, theme, templateId }) => {
  const cardColor = deepenThemeColor(theme.primaryColor);
  const date = content.dateLabel || content.date;
  const photos = content.images.map((image, index) => (
    <img key={index} src={image} alt={`照片 ${index + 1}`} className="block w-full h-auto" />
  ));
  const taxonomy = (
    <>
      {content.category && <span>{content.category}</span>}
      {content.category && content.activity && <span className="photo-gallery-sep">/</span>}
      {content.activity && <span>{content.activity}</span>}
    </>
  );

  if (templateId === 'circle-note') {
    return (
      <div className="w-full p-3" style={{ backgroundColor: theme.primaryColor + '18', color: theme.primaryColor }}>
        <div className="flex flex-col min-h-[600px] px-8 pt-10 pb-8" style={{ backgroundColor: theme.backgroundColor }}>
          <div className="mx-auto w-[44%] max-w-[160px] aspect-square overflow-hidden rounded-full shrink-0">
            <img src={content.images[0]} alt="照片 1" className="block w-full h-full object-cover" />
          </div>
          {(content.title || content.activity) && (
            <h2 className="mt-6 text-center font-serif text-sm font-medium leading-loose tracking-widest">
              <ShareCardText text={content.title || content.activity} />
            </h2>
          )}
          {content.body && (
            <p className="mt-5 font-serif text-[13px] leading-[1.9] tracking-[0.04em] text-center whitespace-pre-wrap break-words opacity-80">
              <ShareCardText text={content.body} />
            </p>
          )}
          <div className="mt-auto pt-10 flex justify-center flex-wrap gap-3 text-[9px] font-mono tracking-widest opacity-40">
            <span>{content.date}</span><span>LumosTime</span>
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'editorial-magazine') {
    const editorialStyle: PhotoThemeStyle = {
      color: theme.primaryColor,
      backgroundColor: theme.backgroundColor,
      '--photo-ink': theme.primaryColor,
      '--photo-paper': theme.backgroundColor,
      '--photo-accent': theme.primaryColor,
      '--photo-muted': themeColorAlpha(theme.primaryColor, 0.6),
      '--photo-rule': themeColorAlpha(theme.primaryColor, 0.2),
      '--photo-rule-soft': themeColorAlpha(theme.primaryColor, 0.12),
      '--photo-domain-bg': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.08),
      '--photo-image-bg': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.06)
    };

    return (
      <div data-share-template="editorial-magazine" className="photo-share-print photo-editorial" style={editorialStyle}>
        <header className="photo-editorial-masthead">
          <span className="photo-editorial-date">{date}</span>
          {(content.timeRange || content.durationLabel) && (
            <span className="photo-editorial-time">
              {content.timeRange && <span>{content.timeRange}</span>}
              {content.durationLabel && <span className="photo-editorial-duration">{content.durationLabel}</span>}
            </span>
          )}
        </header>
        <div aria-hidden="true" className="photo-editorial-subrule" />
        <div className="photo-editorial-image">
          <img src={content.images[0]} alt="照片 1" />
        </div>
        {(content.category || content.activity || content.domain) && (
          <div className="photo-editorial-ribbon">
            {(content.category || content.activity) && (
              <div className="photo-editorial-tags">
                <span aria-hidden="true" className="photo-editorial-dot" />
                {content.category && <span>{content.category}</span>}
                {content.category && content.activity && <span className="photo-editorial-sep">/</span>}
                {content.activity && <span className="photo-editorial-sub">{content.activity}</span>}
              </div>
            )}
            {content.domain && <div className="photo-editorial-domain">{content.domain}</div>}
          </div>
        )}
        {content.title && <h2 className="photo-editorial-title"><ShareCardText text={content.title} /></h2>}
        {content.body && <div className="photo-editorial-body"><ShareCardText text={content.body} /></div>}
        <footer className="photo-editorial-footer"><span>Chronicle Archive</span><span>LumosTime</span></footer>
      </div>
    );
  }

  if (templateId === 'cinema-frame') {
    return (
      <div data-share-template="cinema-frame" className="photo-share-print photo-cinema"
        style={{ color: '#E5E5E0', backgroundColor: mixThemeColors(theme.primaryColor, '#0B0C0F', 0.82) }}>
        <header className="photo-cinema-top"><span>KODAK 5219 · 35MM</span><span>TIMECODE LOG</span></header>
        <div className="photo-cinema-viewport">
          <img src={content.images[0]} alt="照片 1" />
          <div aria-hidden="true" className="photo-cinema-vignette" />
          <div className="photo-cinema-hud-top">
            <span className="photo-cinema-rec">
              <span aria-hidden="true" className="photo-cinema-rec-dot" />
              <span>{content.durationLabel ? `REC · ${content.durationLabel}` : 'REC'}</span>
            </span>
            <span>{date}</span>
          </div>
          <div className="photo-cinema-hud-bottom">
            {content.timeRange && <span>TC {content.timeRange}</span>}
            <span>24 FPS</span>
          </div>
        </div>
        {(content.category || content.activity || content.domain) && (
          <div className="photo-cinema-pills">
            {(content.category || content.activity) && (
              <div className="photo-cinema-pill">
                <span>{content.category || content.activity}</span>
                {content.category && content.activity && <span>/</span>}
                {content.category && content.activity && <span className="photo-cinema-pill-sub">{content.activity}</span>}
              </div>
            )}
            {content.domain && <div className="photo-cinema-domain">{content.domain}</div>}
          </div>
        )}
        {(content.title || content.body) && (
          <div className="photo-cinema-note">
            {content.title && <h2 className="photo-cinema-title"><ShareCardText text={content.title} /></h2>}
            {content.body && <div className="photo-cinema-body"><ShareCardText text={content.body} /></div>}
          </div>
        )}
        <footer className="photo-cinema-footer"><span>CINEMA ARCHIVE FRAME</span><span>LUMOSTIME</span></footer>
      </div>
    );
  }

  if (templateId === 'gallery-plaque') {
    const galleryStyle: PhotoThemeStyle = {
      color: theme.primaryColor,
      backgroundColor: theme.backgroundColor,
      '--photo-ink': theme.primaryColor,
      '--photo-paper': theme.backgroundColor,
      '--photo-accent': theme.primaryColor,
      '--photo-muted': themeColorAlpha(theme.primaryColor, 0.55),
      '--photo-rule-soft': themeColorAlpha(theme.primaryColor, 0.1),
      '--photo-matte': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.035),
      '--photo-plaque': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.05),
      '--photo-image-bg': mixThemeColors(theme.backgroundColor, theme.primaryColor, 0.06)
    };
    const datetime = [
      date,
      content.timeRange && `${content.timeRange}${content.durationLabel ? `（${content.durationLabel}）` : ''}`
    ].filter(Boolean).join(' | ');

    return (
      <div data-share-template="gallery-plaque" className="photo-share-print photo-gallery" style={galleryStyle}>
        <div className="photo-gallery-stage">
          <div className="photo-gallery-image">
            <img src={content.images[0]} alt="照片 1" />
          </div>
        </div>
        <section className="photo-gallery-plaque">
          {(content.title || content.category || content.activity) && (
            <div className="photo-gallery-title-row">
              <div className="photo-gallery-title">
                {content.title ? <ShareCardText text={content.title} /> : taxonomy}
              </div>
              <span className="photo-gallery-index">EXHIBIT NO. 01</span>
            </div>
          )}
          {content.title && (content.category || content.activity) && (
            <div className="photo-gallery-taxonomy">{taxonomy}</div>
          )}
          {content.domain && (
            <div className="photo-gallery-domain">
              <span className="photo-gallery-domain-label">所属专题 · </span>{content.domain}
            </div>
          )}
          <div className="photo-gallery-datetime">{datetime}</div>
        </section>
        {content.body && <div className="photo-gallery-note"><ShareCardText text={content.body} /></div>}
        <footer className="photo-gallery-foot"><span>Permanent Collection</span><span>LumosTime</span></footer>
      </div>
    );
  }

  if (templateId === 'photo-diary') {
    return (
      <div className="w-full p-4" style={{ backgroundColor: theme.backgroundColor, color: theme.primaryColor }}>
        <div className="space-y-3">{photos}</div>
        <div className="pt-5 pb-2">
          <PhotoNote body={content.body} />
          <div className="mt-8"><PhotoMetadata content={content} /></div>
        </div>
      </div>
    );
  }

  if (templateId === 'film-story') {
    return (
      <div className="w-full relative overflow-hidden px-6 py-10" style={{ backgroundColor: cardColor }}>
        {content.images[0] && (
          <img src={content.images[0]} alt="" aria-hidden="true" className="absolute object-cover pointer-events-none"
            style={{ top: -54, left: -54, width: 'calc(100% + 108px)', maxWidth: 'none', height: 'calc(100% + 108px)', filter: 'blur(18px)' }} />
        )}
        <div className="relative flex flex-col p-4 rounded-sm min-h-[480px]"
          style={{ backgroundColor: cardColor, color: '#F5F5F0' }}>
          <div className="space-y-3 mb-4">{photos}</div>
          <PhotoNote body={content.body} />
          <div className="mt-auto pt-12"><PhotoMetadata content={content} /></div>
        </div>
      </div>
    );
  }

  if (templateId === 'long-image') {
    return (
      <div className="w-full" style={{ backgroundColor: theme.backgroundColor, color: theme.primaryColor }}>
        <div>{photos}</div>
        <div className="px-6 pt-6 pb-5">
          <PhotoNote body={content.body} />
          <div className="mt-8"><PhotoMetadata content={content} /></div>
        </div>
      </div>
    );
  }

  if (templateId === 'framed-long-image') {
    return (
      <div className="w-full p-3" style={{ backgroundColor: cardColor, color: '#F5F5F0' }}>
        <div className="space-y-3">
          {content.images.map((image, index) => (
            <figure key={index} className="p-3" style={{ backgroundColor: theme.backgroundColor, color: theme.primaryColor }}>
              <img src={image} alt={`照片 ${index + 1}`} className="block w-full h-auto" />
              <figcaption className="flex items-baseline justify-between gap-3 pt-4 pb-1 text-[8px] font-mono tracking-wider opacity-60">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <span>{content.date}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="px-3 pt-6 pb-3">
          <PhotoNote body={content.body} />
          <div className="mt-8"><PhotoMetadata content={content} /></div>
        </div>
      </div>
    );
  }

  if (templateId === 'film-strip') {
    return (
      <div className="w-full px-4 pt-1 pb-6" style={{ backgroundColor: cardColor, color: '#F5F5F0' }}>
        {content.images.map((image, index) => (
          <figure key={index}>
            <div className="flex items-center justify-between gap-3 py-3 text-[7px] font-mono tracking-widest" style={{ color: '#C9AD76' }}>
              <span className="whitespace-nowrap">LUMOS · 400</span>
              <span className="flex items-center gap-3 shrink-0">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <span className="inline-block w-0 h-0 border-y-[3px] border-y-transparent border-l-[5px] border-l-current" />
              </span>
            </div>
            <img src={image} alt={`照片 ${index + 1}`} className="block w-full h-auto" />
            <figcaption className="py-2 text-right text-[8px] font-mono tracking-wider opacity-40">{content.date}</figcaption>
          </figure>
        ))}
        <div className="px-2 pt-5">
          <PhotoNote body={content.body} />
          <div className="mt-8"><PhotoMetadata content={content} /></div>
        </div>
      </div>
    );
  }

  return null;
};

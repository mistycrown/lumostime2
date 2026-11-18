/**
 * @file TextTemplateRenderer.tsx
 * @input Text-only share content, theme and selected text layout
 * @output Five reference print layouts, glass and graph-paper journal typography
 * @pos Component (ShareCard)
 * @updated 2026-11-18: Delegates the five reference print layouts while retaining glass and graph-paper templates.
 * @updated 2026-11-18: Flows vertical poetry into bounded rows and reserves their full height for previews and exports.
 * @updated 2026-10-12: Refines text-only film-story into an editorial page with balanced whitespace and distinct title/date typography.
 * @updated 2026-10-12: Adds theme-tinted graph paper with a notebook margin, record title and diary typography.
 * @updated 2026-10-12: Extracts text layouts and removes all photo-grid rendering.
 */
import React from 'react';
import { ShareTemplateRendererProps } from './types';
import { PrintTextTemplateRenderer } from './PrintTextTemplateRenderer';
import { ShareCardText } from './ShareCardText';

export const TextTemplateRenderer: React.FC<ShareTemplateRendererProps> = ({ content, theme, templateId }) => {
  if (['magazine-classic', 'vertical-poetry', 'minimal-note', 'modern-split', 'film-story'].includes(templateId)) {
    return <PrintTextTemplateRenderer content={content} theme={theme} templateId={templateId} />;
  }

  if (templateId === 'grid-journal') {
    return (
      <div className="w-full relative flex flex-col min-h-[528px] px-8 py-6" style={{
        color: theme.primaryColor,
        backgroundColor: theme.backgroundColor,
        backgroundImage: `linear-gradient(to right, ${theme.primaryColor}14 1px, transparent 1px), linear-gradient(to bottom, ${theme.primaryColor}14 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
        backgroundPosition: '-1px -1px'
      }}>
        <div aria-hidden="true" className="absolute top-6 bottom-6 left-5 w-px pointer-events-none" style={{ backgroundColor: theme.primaryColor + '30' }} />
        <div className="flex justify-between gap-4 text-[10px] font-mono leading-6 opacity-50">
          <span className="shrink-0">{content.date}</span>
          {content.activity && <span className="break-words text-right">#{content.activity}</span>}
        </div>
        {content.title && (
          <h2 className="mt-6 font-serif text-lg font-medium leading-6 tracking-wide">
            <ShareCardText text={content.title} />
          </h2>
        )}
        <p className="mt-6 font-serif text-sm leading-6 whitespace-pre-wrap break-words opacity-90">
          <ShareCardText text={content.body} />
        </p>
        <div className="mt-auto pt-12 text-right text-[9px] font-mono leading-6 tracking-widest opacity-40">LumosTime</div>
      </div>
    );
  }

  // --- Template: Glass Morphism (Frosted Glass Effect) ---
  if (templateId === 'glass-morphism') {
    // 使用固定的互补色对，确保视觉对比明显
    const getComplementaryColor = (hexColor: string) => {
      // 预定义的互补色对（蓝色系 → 粉色/橙色系）
      const colorPairs: { [key: string]: string } = {
        // 深色系
        '#2C2C2C': '#E8B4B8', // 水墨黑 → 粉色
        '#8E2800': '#00A8A8', // 朱砂红 → 青色
        '#385E3C': '#E8A0BF', // 竹青 → 粉紫
        '#2B4C7E': '#FFB6C1', // 靛蓝 → 粉色
        '#6B6B6B': '#FFD4A3', // 极简白 → 橙色
        '#9D2933': '#33C3C3', // 胭脂粉 → 青绿
        '#8B5A00': '#A855F7', // 琥珀黄 → 紫色
        '#5D3A7A': '#FFB347', // 紫藤 → 橙色
        '#4A5568': '#FFB6D9', // 青灰 → 粉色
      };

      // 如果有预定义的配对，使用它
      if (colorPairs[hexColor]) {
        return colorPairs[hexColor];
      }

      // 否则生成一个明显不同的颜色
      const hex = hexColor.replace('#', '');
      const r = parseInt(hex.substr(0, 2), 16);
      const g = parseInt(hex.substr(2, 2), 16);
      const b = parseInt(hex.substr(4, 2), 16);

      // 简单反转并调整，确保明显不同
      const r2 = 255 - r + 100;
      const g2 = 255 - g + 50;
      const b2 = 255 - b + 80;

      return `rgb(${Math.min(255, r2)}, ${Math.min(255, g2)}, ${Math.min(255, b2)})`;
    };

    const secondaryColor = getComplementaryColor(theme.primaryColor);

    return (
      <div
        className="w-full relative overflow-hidden"
        style={{
          background: '#FAFAFA',
        }}
      >
        {/* Background decorative blurred circles - 两个弥散光晕，中间留白 */}
        {/* 主色光晕 - 左上角 */}
        <div
          className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${theme.primaryColor}45 0%, ${theme.primaryColor}30 25%, ${theme.primaryColor}15 45%, transparent 70%)`,
            filter: 'blur(60px)'
          }}
        ></div>

        {/* 互补色光晕 - 右下角 */}
        <div
          className="absolute -bottom-40 -right-40 w-[500px] h-[500px] rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${secondaryColor}45 0%, ${secondaryColor}30 25%, ${secondaryColor}15 45%, transparent 70%)`,
            filter: 'blur(60px)'
          }}
        ></div>

        {/* Main content - single glass card with reduced padding */}
        <div className="relative z-10 p-4 md:p-6">
          <div
            className="rounded-3xl p-5 md:p-6"
            style={{
              background: `linear-gradient(135deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.35) 100%)`,
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid rgba(255, 255, 255, 0.4)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
            }}
          >
            {/* Header */}
            <div className="flex justify-between items-center mb-5">
              {content.activity && (
                <div
                  className="px-3 py-1.5 rounded-full text-xs font-medium"
                  style={{
                    background: `linear-gradient(135deg, ${theme.primaryColor}35 0%, ${secondaryColor}25 100%)`,
                    color: theme.primaryColor,
                    border: '1px solid rgba(255, 255, 255, 0.4)',
                  }}
                >
                  #{content.activity}
                </div>
              )}
              <div
                className="text-xs font-mono font-medium ml-auto"
                style={{
                  color: theme.primaryColor,
                  opacity: 0.7
                }}
              >
                {content.date}
              </div>
            </div>


            {/* Body text */}
            <p
              className="text-base leading-relaxed font-serif mb-5"
              style={{
                color: theme.primaryColor,
                whiteSpace: 'pre-wrap'
              }}
            >
              <ShareCardText text={content.body} />
            </p>

            {/* Footer */}
            <div className="flex justify-center items-center gap-4 pt-4 border-t border-white/25">
              <div
                className="h-px flex-1"
                style={{
                  background: `linear-gradient(90deg, transparent 0%, ${theme.primaryColor}40 50%, transparent 100%)`
                }}
              ></div>
              <div
                className="text-[9px] font-sans tracking-wider font-medium"
                style={{
                  color: theme.primaryColor,
                  opacity: 0.5
                }}
              >
                LumosTime
              </div>
              <div
                className="h-px flex-1"
                style={{
                  background: `linear-gradient(90deg, transparent 0%, ${theme.primaryColor}40 50%, transparent 100%)`
                }}
              ></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <div>Template not found</div>;
};

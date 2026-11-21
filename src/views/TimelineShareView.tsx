/**
 * @file TimelineShareView.tsx
 * @input Selected day's actual logs, linked metadata and navigation callbacks
 * @output Nine timeline previews, theme and color-sequence controls, and full-height PNG saving on web/native platforms
 * @pos View (Timeline Sharing)
 * @updated 2026-11-21: Adds the five workshop layouts, tag colors, paper themes and color sequences.
 * @updated 2026-11-18: Adds template switching, bundled Chinese fonts and hardware-back handling.
 * @updated 2026-11-18: Preserves terminal/spine background colors in PNG exports.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Download, LayoutTemplate, Palette } from 'lucide-react';
import { getFontEmbedCSS, toPng } from 'html-to-image';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type { ActivityStatisticPaletteId, Category, Log, Scope, TodoItem } from '../types';
import type { ToastType } from '../components/Toast';
import {
  TimelineShareCard,
  TIMELINE_SHARE_FONTS,
  TIMELINE_SHARE_TEMPLATES,
  TIMELINE_SHARE_THEMES,
  isTimelineWorkshopTemplate,
  type TimelineShareTemplate,
  type TimelineShareTheme
} from '../components/ShareCard/TimelineShareCard';
import { buildTimelineShareData } from '../utils/timelineShare';
import { registerHardwareBackHandler } from '../utils/hardwareBackHandlerStack';
import { getChartPalette, getChartPaletteOptions } from '../utils/chartPalette';
import { useChartPaletteSequences } from '../hooks/useChartPaletteSequences';
import { useSponsorshipUnlocked } from '../hooks/useSponsorshipUnlocked';
import { useOptionalSettings } from '../contexts/SettingsContext';

interface TimelineShareViewProps {
  date: Date;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  scopes: Scope[];
  onBack: () => void;
  onToast?: (type: ToastType, message: string) => void;
}

export const TimelineShareView = ({ date, logs, categories, todos, scopes, onBack, onToast }: TimelineShareViewProps) => {
  const [template, setTemplate] = useState<TimelineShareTemplate>('swiss');
  const [theme, setTheme] = useState<TimelineShareTheme>('paper');
  const [colorMode, setColorMode] = useState<string>('tag');
  const [exporting, setExporting] = useState(false);
  const [fontReady, setFontReady] = useState(false);
  const [geometry, setGeometry] = useState({ scale: 1, height: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onBack);
  closeRef.current = onBack;
  const settings = useOptionalSettings();
  const uiIconTheme = settings?.uiIconTheme ?? (localStorage.getItem('lumostime_ui_icon_theme') || 'default');
  const sponsorshipUnlocked = useSponsorshipUnlocked();
  const customSequences = useChartPaletteSequences();
  const data = useMemo(() => buildTimelineShareData({ date, logs, categories, todos, scopes }), [date, logs, categories, todos, scopes]);
  const hasEntries = data.entries.length > 0;
  const workshopTemplate = isTimelineWorkshopTemplate(template);
  const themeFeatureEnabled = uiIconTheme !== 'default' || sponsorshipUnlocked;
  const paletteOptions = useMemo(
    () => getChartPaletteOptions(customSequences).filter(palette => palette.id !== 'theme'),
    [customSequences]
  );
  const sequenceColors = useMemo(() => {
    if (colorMode === 'tag') return undefined;
    return getChartPalette(colorMode as ActivityStatisticPaletteId, customSequences).colors
      .filter(color => /^#|^rgb/.test(color));
  }, [colorMode, customSequences]);

  useEffect(() => registerHardwareBackHandler(() => { closeRef.current(); return true; }), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    let cancelled = false;
    Promise.all(TIMELINE_SHARE_FONTS.map(family => document.fonts.load(`400 16px "${family}"`, '时间记录学习书籍')))
      .then(fonts => {
        if (fonts.some(faces => faces.length === 0)) throw new Error('未找到中文字体');
        if (!cancelled) setFontReady(true);
      })
      .catch(() => { if (!cancelled) onToast?.('error', '中文字体加载失败，请重新打开分享'); });
    return () => { cancelled = true; window.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    const card = cardRef.current;
    if (!viewport || !card) return;
    const update = () => setGeometry({ scale: Math.min(1, viewport.clientWidth / 375), height: card.offsetHeight });
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(card);
    update();
    return () => observer.disconnect();
  }, [hasEntries]);

  const saveImage = async () => {
    const card = cardRef.current;
    if (!card || exporting || !fontReady || data.entries.length === 0) return;
    setExporting(true);
    const snapshot = document.createElement('div');
    snapshot.setAttribute('aria-hidden', 'true');
    Object.assign(snapshot.style, { position: 'fixed', left: '-100000px', top: '0', width: '375px', pointerEvents: 'none' });
    try {
      await document.fonts.ready;
      const node = card.cloneNode(true);
      if (!(node instanceof HTMLDivElement)) throw new Error('未找到时间轴卡片');
      node.style.transform = 'none';
      snapshot.appendChild(node);
      document.body.appendChild(snapshot);
      const height = node.offsetHeight;
      const fontEmbedCSS = await getFontEmbedCSS(node);
      const dataUrl = await toPng(node, {
        width: 375, height,
        pixelRatio: Math.min(3, 16384 / height, Math.sqrt(20000000 / (375 * height))),
        backgroundColor: getComputedStyle(node.firstElementChild ?? node).backgroundColor,
        fontEmbedCSS, cacheBust: false, skipAutoScale: true
      });
      const filename = `LumosTime_timeline_${data.dateKey}_${template}_${theme}_${Date.now()}.png`;
      if (Capacitor.isNativePlatform()) {
        await Filesystem.writeFile({ path: `Pictures/LumosTime/${filename}`, data: dataUrl.split(',')[1], directory: Directory.ExternalStorage, recursive: true });
        onToast?.('success', '图片已保存到相册');
      } else {
        const link = document.createElement('a');
        link.download = filename;
        link.href = dataUrl;
        link.click();
        onToast?.('success', '图片已下载');
      }
    } catch (error) {
      onToast?.('error', error instanceof Error ? `保存失败：${error.message}` : '保存图片失败');
    } finally {
      snapshot.remove();
      setExporting(false);
    }
  };

  return <div className="timeline-share-view fixed inset-0 z-[230] flex flex-col bg-[#fdfbf7] pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)] text-stone-800" role="dialog" aria-modal="true" aria-label="分享时间轴">
    <style>{`.timeline-share-view button:focus-visible { outline: 2px solid #a8a29e; outline-offset: 3px; }`}</style>
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-stone-100 px-4">
      <button type="button" onClick={onBack} className="p-1 text-stone-400 hover:text-stone-600" aria-label="返回脉络"><ChevronLeft size={24} /></button>
      <span className="font-serif text-lg font-bold">分享时间轴</span>
      <button type="button" onClick={saveImage} disabled={exporting || !fontReady || !data.entries.length} className="p-1 text-stone-400 hover:text-stone-600 disabled:opacity-40" aria-label="保存时间轴图片">
        {exporting ? <span className="block h-5 w-5 animate-spin rounded-full border-2 border-stone-300 border-t-stone-600" /> : <Download size={20} />}
      </button>
    </header>
    <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#eae8e0] px-4 py-6">
      {data.entries.length ? <div ref={viewportRef} className="mx-auto w-full max-w-[375px]" style={{ height: geometry.height * geometry.scale }}>
        <div ref={cardRef} style={{ width: 375, transform: `scale(${geometry.scale})`, transformOrigin: 'top left' }}><TimelineShareCard data={data} template={template} theme={theme} sequenceColors={sequenceColors} /></div>
      </div> : <p className="py-20 text-center text-sm text-stone-400">当日无记录可导出</p>}
    </main>
    <div className="shrink-0 border-t border-stone-100 bg-white px-4 pb-4 pt-3">
      <div className="mx-auto max-w-[375px]">
        <div className="max-h-[42vh] space-y-4 overflow-y-auto pr-0.5">
          <section>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-stone-700"><LayoutTemplate size={14} />布局模板</div>
            <div className="grid grid-cols-2 gap-3">{TIMELINE_SHARE_TEMPLATES.map(option => <button type="button" key={option.id} disabled={exporting} aria-pressed={template === option.id} onClick={() => setTemplate(option.id)} className={`rounded-lg border px-4 py-2.5 text-xs transition-colors disabled:opacity-40 ${template === option.id ? 'border-stone-400 bg-stone-100 font-bold text-stone-900' : 'border-stone-200 text-stone-500 hover:border-stone-400'}`}>{option.name}</button>)}</div>
          </section>
          {workshopTemplate && themeFeatureEnabled && <section>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-stone-700"><Palette size={14} />主题</div>
            <div className="grid grid-cols-4 gap-2">{TIMELINE_SHARE_THEMES.map(option => <button
              type="button"
              key={option.id}
              disabled={exporting}
              aria-pressed={theme === option.id}
              onClick={() => setTheme(option.id)}
              className={`min-w-0 rounded-lg border px-2 py-2 text-left transition-colors disabled:opacity-40 ${theme === option.id ? 'border-stone-400 bg-stone-100 text-stone-900' : 'border-stone-200 text-stone-500 hover:border-stone-400'}`}
            >
              <span className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{option.dots.map((color, index) => <span key={`${option.id}-${index}`} className="min-w-0 flex-1" style={{ backgroundColor: color }} />)}</span>
              <span className={`mt-1.5 block truncate text-[11px] ${theme === option.id ? 'font-bold' : ''}`}>{option.name}</span>
            </button>)}</div>
          </section>}
          {workshopTemplate && themeFeatureEnabled && <section>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-stone-700"><Palette size={14} />配色</div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                disabled={exporting}
                aria-pressed={colorMode === 'tag'}
                onClick={() => setColorMode('tag')}
                className={`shrink-0 rounded-lg border px-3 py-2 text-left text-[11px] transition-colors disabled:opacity-40 ${colorMode === 'tag' ? 'border-stone-400 bg-stone-100 font-bold text-stone-900' : 'border-stone-200 text-stone-500 hover:border-stone-400'}`}
              >标签颜色</button>
              {paletteOptions.map(palette => <button
                type="button"
                key={palette.id}
                disabled={exporting}
                aria-pressed={colorMode === palette.id}
                onClick={() => setColorMode(palette.id)}
                className={`w-[92px] shrink-0 rounded-lg border px-2 py-1.5 text-left transition-colors disabled:opacity-40 ${colorMode === palette.id ? 'border-stone-400 bg-stone-100 text-stone-900' : 'border-stone-200 text-stone-500 hover:border-stone-400'}`}
              >
                <span className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{palette.colors.slice(0, 8).map((color, index) => <span key={`${palette.id}-${index}`} className="min-w-0 flex-1" style={{ backgroundColor: color }} />)}</span>
                <span className={`mt-1.5 block truncate text-[11px] ${colorMode === palette.id ? 'font-bold' : ''}`}>{palette.label}</span>
              </button>)}
            </div>
          </section>}
        </div>
        <button type="button" onClick={saveImage} disabled={exporting || !fontReady || !data.entries.length} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-stone-800 py-3 text-sm font-bold text-white disabled:opacity-40"><Download size={16} />{exporting ? '生成中...' : '保存图片'}</button>
      </div>
    </div>
  </div>;
};

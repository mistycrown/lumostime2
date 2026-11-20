/**
 * @file DailyCheckShareView.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @input One daily check, initial calendar month and existing history data sources
 * @output Paper habit share preview, layout controls and PNG saving
 * @pos View (Daily Check Sharing)
 * @updated 2026-11-15: Adds four metric-only card styles for count, duration and time checks.
 * @updated 2026-11-15: Scopes sharing to the detail item, removes paper controls and uses default Song typography.
 */
import { PrivacyText } from '../components/PrivacyText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Layout, Palette } from 'lucide-react';
import { getFontEmbedCSS, toPng } from 'html-to-image';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type { CheckItem, CheckTemplate, DailyReview, Log } from '../types';
import type { FilterContext } from '../utils/filterUtils';
import type { ToastType } from '../components/Toast';
import { canUseDailyCheckMetricLayouts, canUseDailyCheckNumberCalendar, DAILY_CHECK_METRIC_LAYOUTS, DAILY_CHECK_SHARE_FONT_FAMILY, DAILY_CHECK_SHARE_INKS, DAILY_CHECK_SHARE_LAYOUTS, DailyCheckShareCard, type DailyCheckShareLayout } from '../components/ShareCard/DailyCheckShareCard';
import { getDailyCheckMonthHistory, getDailyCheckOverviewAnchorDate } from '../utils/dailyCheckStatsUtils';
import { registerHardwareBackHandler } from '../utils/hardwareBackHandlerStack';

interface DailyCheckShareViewProps {
  item: CheckItem;
  initialMonth?: Date;
  checkTemplates: CheckTemplate[];
  dailyReviews: DailyReview[];
  logs: Log[];
  filterContext: FilterContext;
  currentDate: Date;
  onBack: () => void;
  onToast?: (type: ToastType, message: string) => void;
}

export const DailyCheckShareView: React.FC<DailyCheckShareViewProps> = ({
  item, initialMonth, checkTemplates, dailyReviews, logs, filterContext, currentDate, onBack, onToast
}) => {
  const [monthOffset, setMonthOffset] = useState(0);
  const [layout, setLayout] = useState<DailyCheckShareLayout>('orbit');
  const [ink, setInk] = useState(DAILY_CHECK_SHARE_INKS[0].color);
  const [roughness, setRoughness] = useState(72);
  const [exporting, setExporting] = useState(false);
  const [fontReady, setFontReady] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onBack);
  closeRef.current = onBack;

  useEffect(() => registerHardwareBackHandler(() => {
    closeRef.current();
    return true;
  }), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    let cancelled = false;
    document.fonts.load(`400 16px ${DAILY_CHECK_SHARE_FONT_FAMILY}`, '日课时长时刻').then(() => {
      if (!cancelled) setFontReady(true);
    }).catch(() => { if (!cancelled) onToast?.('error', '卡片字体加载失败，请重新打开分享'); });
    return () => { cancelled = true; window.removeEventListener('keydown', onKey); };
  }, []);

  const month = useMemo(() => {
    const anchor = initialMonth || getDailyCheckOverviewAnchorDate(item, currentDate);
    return new Date(anchor.getFullYear(), anchor.getMonth() + monthOffset, 1);
  }, [item, currentDate, initialMonth, monthOffset]);
  const history = useMemo(() => getDailyCheckMonthHistory({
    itemId: item.id, anchorDate: month, dailyReviews, checkTemplates, logs, filterContext
  }), [item, month, dailyReviews, checkTemplates, logs, filterContext]);
  const canUseMetricLayouts = canUseDailyCheckMetricLayouts(item);
  const canUseNumberCalendar = canUseDailyCheckNumberCalendar(item);

  const saveImage = async () => {
    if (!previewRef.current || exporting || !fontReady) return;
    setExporting(true);
    try {
      await document.fonts.ready;
      const snapshot = document.createElement('div');
      snapshot.setAttribute('aria-hidden', 'true');
      Object.assign(snapshot.style, { position: 'fixed', left: '-100000px', top: '0', width: '490px', height: '640px', pointerEvents: 'none' });
      const svg = previewRef.current.querySelector('svg');
      if (!svg) throw new Error('未找到日课卡片');
      snapshot.appendChild(svg.cloneNode(true));
      document.body.appendChild(snapshot);
      let dataUrl: string;
      try {
        const fontEmbedCSS = await getFontEmbedCSS(snapshot);
        dataUrl = await toPng(snapshot, {
          pixelRatio: 3, width: 490, height: 640, style: { position: 'static', left: 'auto', top: 'auto' },
          backgroundColor: layout === 'cyan' ? ink : '#F8F7F2', fontEmbedCSS, cacheBust: false
        });
      } finally {
        snapshot.remove();
      }
      const filename = `LumosTime_daily-check_${month.getFullYear()}${String(month.getMonth() + 1).padStart(2, '0')}_${Date.now()}.png`;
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
      setExporting(false);
    }
  };

  return <div className="daily-check-share-view fixed inset-0 z-[230] flex flex-col bg-[#fdfbf7] pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)] text-stone-800">
    <style>{`
      .daily-check-share-view button:focus-visible, .daily-check-share-view input:focus-visible { outline: 2px solid #a8a29e; outline-offset: 3px; }
      .daily-check-share-view input[type=range] { accent-color: #78716c; }`}</style>
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-stone-100 px-4">
      <button type="button" onClick={onBack} className="p-1 text-stone-400 hover:text-stone-600" aria-label="返回日课详情"><ChevronLeft size={24} /></button>
      <span className="font-serif text-lg font-bold">分享日课</span>
      <button type="button" onClick={saveImage} disabled={exporting || !fontReady} className="p-1 text-stone-400 hover:text-stone-600 disabled:opacity-40" aria-label="保存日课卡片" title={exporting ? '生成中...' : '保存'}>
        {exporting ? <span className="block h-5 w-5 animate-spin rounded-full border-2 border-stone-300 border-t-stone-600" /> : <Download size={20} />}
      </button>
    </header>
    <div className="shrink-0 border-b border-stone-100 px-4 py-3">
      <div className="mx-auto flex max-w-[490px] items-center gap-3">
        <span className="min-w-0 flex-1 truncate text-sm"><PrivacyText kind="check">{item.content}</PrivacyText></span>
        <div className="flex shrink-0 items-center gap-1 text-xs tabular-nums">
          <button type="button" aria-label="上个月" disabled={exporting} onClick={() => setMonthOffset(value => value - 1)} className="p-1"><ChevronLeft size={16} /></button>
          <span>{month.getFullYear()}.{String(month.getMonth() + 1).padStart(2, '0')}</span>
          <button type="button" aria-label="下个月" disabled={exporting} onClick={() => setMonthOffset(value => value + 1)} className="p-1"><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
    <main className="min-h-0 flex-1 overflow-y-auto bg-[#eae8e0] px-4 py-6">
      <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-[13px] shadow-xl">
        <div ref={previewRef}><DailyCheckShareCard item={item} month={month} history={history} layout={layout} ink={ink} roughness={roughness} /></div>
      </div>
    </main>
    <div className="max-h-[36vh] shrink-0 overflow-y-auto border-t border-stone-100 bg-white px-4 py-3">
      <div className="mx-auto max-w-[490px] space-y-3">
        <section>
          <div className="mb-3 flex items-center gap-2 text-xs font-bold text-stone-700"><Palette size={14} />印泥颜色</div>
          <div className="flex justify-around gap-2">{DAILY_CHECK_SHARE_INKS.map(option => <button type="button" key={option.color} aria-label={option.name} title={option.name} aria-pressed={ink === option.color}
            disabled={exporting} onClick={() => setInk(option.color)} className={`h-8 w-8 rounded-full border-2 border-white ${ink === option.color ? 'ring-2 ring-stone-400 ring-offset-2' : 'opacity-60'}`} style={{ backgroundColor: option.color }} />)}</div>
        </section>
        <section>
          <div className="mb-3 flex items-center gap-2 text-xs font-bold text-stone-700"><Layout size={14} />布局模板</div>
          <div className="grid grid-cols-5 gap-1">{DAILY_CHECK_SHARE_LAYOUTS.map(option => {
            const metricOnly = DAILY_CHECK_METRIC_LAYOUTS.includes(option.id);
            const numberCalendarOnly = option.id === 'numberCalendar';
            const disabled = exporting || (metricOnly && !canUseMetricLayouts) || (numberCalendarOnly && !canUseNumberCalendar);
            return <button type="button" key={option.id} disabled={disabled}
              aria-pressed={layout === option.id} title={option.name}
              onClick={() => setLayout(option.id)} className={`min-h-7 whitespace-nowrap rounded-md border px-0 py-1 text-[8px] transition-colors disabled:cursor-not-allowed disabled:opacity-30 sm:text-[9px] ${layout === option.id ? 'border-stone-400 bg-stone-100 text-stone-900' : 'border-stone-300 text-stone-600 hover:border-stone-400'}`}>{option.name}</button>;
          })}</div>
        </section>
        <div className="text-xs text-stone-500">
          <label className="flex flex-col gap-2">印章颗粒<input aria-label="印章颗粒" type="range" min={0} max={100} value={roughness} disabled={exporting} onChange={event => setRoughness(Number(event.target.value))} /></label>
        </div>
      </div>
    </div>
  </div>;
};

/**
 * @file DesktopTodayPanel.tsx
 * @input Real timeline records and the existing add-record callback
 * @output Desktop-only daily recorded-time summary and recent records
 * @pos Component (Desktop)
 * @updated 2026-11-08: Adds a quiet daily ledger beside the recording workspace.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useNavigation } from '../contexts/NavigationContext';
import { AppView } from '../types';
import { IconRenderer } from './IconRenderer';
import { getDesktopTodaySummary } from '../utils/desktopTodayUtils';

export const DesktopTodayPanel: React.FC<{ onAddLog?: () => void }> = ({ onAddLog }) => {
  const { logs } = useData();
  const { categories } = useCategoryScope();
  const { setCurrentDate, setCurrentView } = useNavigation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const { entries, totalSeconds } = useMemo(() => getDesktopTodaySummary(logs, now), [logs, now]);
  const totalMinutes = Math.floor(totalSeconds / 60);

  return (
    <aside className="desktop-today-panel" aria-label="今日概览">
      <div className="desktop-today-date">
        <span className="desktop-nav-caption">TODAY</span>
        <span className="desktop-today-day">{String(now.getDate()).padStart(2, '0')}</span>
        <span>{now.toLocaleDateString('zh-CN', { month: 'long', weekday: 'long' })}</span>
      </div>
      <section className="desktop-today-total" aria-label="今日已记录时长">
        <span>已记录</span>
        <div><strong>{Math.floor(totalMinutes / 60)}</strong><span>小时</span><strong>{String(totalMinutes % 60).padStart(2, '0')}</strong><span>分钟</span></div>
      </section>
      <div className="desktop-today-section-title"><h2>最近记录</h2><span>{entries.length} 条</span></div>
      {entries.length === 0 ? <p className="desktop-today-empty">今天的篇章，待你写下。</p> : (
        <ol className="desktop-today-list">
          {entries.slice(0, 5).map(({ log, seconds }) => {
            const category = categories.find(item => item.id === log.categoryId);
            const activity = category?.activities.find(item => item.id === log.activityId);
            return (
              <li key={log.id}>
                <span className="desktop-today-record-icon"><IconRenderer icon={activity?.icon || category?.icon || '·'} uiIcon={activity?.uiIcon || category?.uiIcon} size={17} /></span>
                <div><span className="desktop-today-record-title">{log.title || activity?.name || category?.name || '记录'}</span><time>{new Date(log.startTime).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</time></div>
                <span className="desktop-today-duration">{Math.floor(seconds / 60)}m</span>
              </li>
            );
          })}
        </ol>
      )}
      <button type="button" className="desktop-today-link" onClick={() => { setCurrentDate(new Date()); setCurrentView(AppView.TIMELINE); }}>今日脉络<ArrowUpRight size={15} /></button>
      {onAddLog && <button type="button" className="desktop-today-add" onClick={onAddLog}><Plus size={16} />补记一段时间</button>}
    </aside>
  );
};

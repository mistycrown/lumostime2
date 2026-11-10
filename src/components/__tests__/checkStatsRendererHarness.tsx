/**
 * @file checkStatsRendererHarness.tsx
 * @input Real StatsView, multiyear synthetic reviews/logs and native touch gestures
 * @output Mobile/desktop checks for scrolling, date navigation, rendering and fresh data
 * @pos Test (Statistics Renderer)
 * @updated 2026-10-11: Exercises annual check gestures and inactive-view performance regressions.
 * @updated 2026-11-10: Verifies wide-screen statistics columns, trend details and mood calendars.
 */
import React, { Profiler, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StatsView } from '../../views/StatsView';
import type { Category, CheckTemplate, DailyReview, Log } from '../../types';

declare global {
  interface Window {
    __checkStatsResult?: { passed: string[]; error?: string; initialRenderMs: number };
    __checkStatsTouch?: { x: number; y: number }[];
    __checkStatsCapture?: string;
  }
}

const passed: string[] = [];
const host = document.getElementById('root')!;
const root = createRoot(host);
const delay = () => new Promise(resolve => setTimeout(resolve, 40));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const noop = () => {};
const categories: Category[] = [{
  id: 'activities', name: '活动', icon: '📚', themeColor: '#123456',
  activities: Array.from({ length: 30 }, (_, i) => ({ id: `activity-${i}`, name: `活动${i}`, icon: '📚', color: '#123456' }))
}];
const templates: CheckTemplate[] = [{
  id: 'daily', title: '日常', enabled: true, isDaily: true, order: 0,
  items: Array.from({ length: 12 }, (_, i) => ({ id: `habit-${i}`, content: i === 0 ? '阅读' : `日课${i}`, icon: '📚', color: '#52796f' }))
}];
const reviews: DailyReview[] = [];
const logs: Log[] = [];
for (let year = 2025; year <= 2027; year++) {
  for (let day = new Date(year, 0, 1); day.getFullYear() === year; day.setDate(day.getDate() + 1)) {
    const date = `${year}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    reviews.push({
      id: date, date, createdAt: 1, updatedAt: 1, answers: [],
      moodEmoji: day.getDate() % 2 ? '🙂' : '🌱', summary: `第${day.getDate()}天的心情记录`,
      checkItems: templates[0].items.map((item, i) => ({
        id: item.id, content: item.content, category: '日常', type: 'manual', manualMode: i === 1 ? 'count' : 'binary',
        isCompleted: i === 0 ? true : day.getDate() % 2 === 0, currentCount: 2, targetCount: 3
      }))
    });
    for (let i = 0; i < 6; i++) logs.push({
      id: `${date}-${i}`, categoryId: 'activities', activityId: `activity-${(day.getDate() + i) % 30}`,
      startTime: day.getTime() + i * 3600000, endTime: day.getTime() + (i + 1) * 3600000, duration: 3600
    });
  }
}
let dateChanges = 0;
let commits = 0;
let initialRenderMs = 0;
let refreshReviews: () => void;
const Probe = () => {
  const [date, setDate] = useState(new Date(2026, 5, 15));
  const [dailyReviews, setReviews] = useState(reviews);
  refreshReviews = () => setReviews(items => items.map(item => item.date === '2026-01-01'
    ? { ...item, checkItems: item.checkItems.map((checkItem, i) => i === 0 ? { ...checkItem, isCompleted: false } : checkItem) }
    : item));
  return <main className="app-workspace" style={{ display: 'block' }}><Profiler id="stats" onRender={(_, phase, duration) => { commits++; if (phase === 'mount') initialRenderMs = duration; }}>
    <StatsView
      logs={logs} categories={categories} dailyReviews={dailyReviews} checkTemplates={templates}
      todos={[]} todoCategories={[]} scopes={[]} currentDate={date} onBack={noop} onToggleFullScreen={noop}
      onDateChange={value => { dateChanges++; setDate(value); }} isFullScreen={false} forcedView="check" forcedRange="year"
    />
    <span id="current-year">{date.getFullYear()}</span>
  </Profiler></main>;
};
const click = async (label: string) => {
  const button = Array.from(host.querySelectorAll('button')).find(item => item.getAttribute('aria-label') === label || item.textContent?.trim() === label);
  check(button, `Missing button: ${label}`);
  button!.click();
  await delay();
};
const firstCard = () => host.querySelector('.daily-check-stat-card')!;
const capture = async (name: string) => {
  window.__checkStatsCapture = name;
  while (window.__checkStatsCapture) await delay();
};
const columnCount = (value: string) => value.split(' ').filter(Boolean).length;
const nativeSwipe = async (element: Element) => {
  const rect = element.getBoundingClientRect();
  const right = Math.min(rect.right - 12, window.innerWidth - 20);
  const left = Math.max(rect.left + 12, 20);
  window.__checkStatsTouch = Array.from({ length: 13 }, (_, i) => ({ x: right + (left - right) * i / 12, y: rect.top + 45 }));
  while (window.__checkStatsTouch) await delay();
  await new Promise(resolve => setTimeout(resolve, 250));
};
const syntheticSwipe = async (element: Element, startX: number, startY: number, endX: number, endY: number, cancel = false) => {
  const dispatch = (type: string, x: number, y: number, ended = false) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'touches', { value: ended ? [] : [{ clientX: x, clientY: y }] });
    element.dispatchEvent(event);
  };
  dispatch('touchstart', startX, startY);
  dispatch('touchmove', endX, endY);
  if (cancel) dispatch('touchcancel', endX, endY, true);
  dispatch('touchend', endX, endY, true);
  await delay();
};

async function run() {
  root.render(<Probe />);
  await delay();
  check(firstCard().textContent?.includes('365次'), 'Annual totals missing');
  const horizontal = firstCard().querySelector('.overflow-x-auto') as HTMLElement;
  check(horizontal.scrollWidth > horizontal.clientWidth, 'Year heatmap should scroll on mobile');
  const initialCommits = commits;
  await nativeSwipe(horizontal);
  check(horizontal.scrollLeft > 100, 'Native gesture did not scroll within the heatmap');
  check(dateChanges === 0 && host.querySelector('#current-year')?.textContent === '2026', 'Heatmap swipe navigated years');
  check(commits === initialCommits, 'Touch movement rerendered annual statistics');
  await capture('year-mobile-scrolled');
  passed.push('Native horizontal touch scroll stays within the year and does not rerender');

  await syntheticSwipe(firstCard(), 300, 160, 20, 160);
  check(dateChanges === 0, 'Card swipe navigated dates');
  await click('上一时间段');
  check(host.querySelector('#current-year')?.textContent === '2025', 'Previous-year arrow failed');
  await click('下一时间段');
  check(host.querySelector('#current-year')?.textContent === '2026', 'Return-year arrow failed');
  await click('下一时间段');
  check(host.querySelector('#current-year')?.textContent === '2027', 'Next-year arrow failed');
  await click('上一时间段');
  refreshReviews();
  await delay();
  check(firstCard().textContent?.includes('364次'), 'Review update left stale cached totals');
  await click('上一时间段');
  await click('下一时间段');
  check(firstCard().textContent?.includes('364次'), 'Returning to year restored stale cache');
  passed.push('Year arrows and revisits work; editing a review invalidates cached totals');

  await click('月');
  check(host.querySelectorAll('.daily-check-month-cell').length === 12 * 30, 'Month cells changed');
  await capture('month-mobile');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-check-month-grid')!).gridTemplateColumns) === 2, 'Phone month layout changed');
  await capture('month-desktop');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-check-month-grid')!).gridTemplateColumns) === 4, 'Wide month cards are not in four columns');
  await click('周');
  check(host.querySelectorAll('.daily-check-week-cell').length === 12 * 7, 'Week cells changed');
  await capture('week-mobile');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-check-week')!).gridTemplateColumns) === 1, 'Phone week layout changed');
  await capture('week-desktop');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-check-week')!).gridTemplateColumns) === 2, 'Wide week categories are not in two columns');
  await click('年');
  await capture('year-mobile');
  check(getComputedStyle(host.querySelector('.desktop-check-year-grid')!).columnCount === 'auto', 'Phone year layout changed');
  await capture('year-desktop');
  check(getComputedStyle(host.querySelector('.desktop-check-year-grid')!).columnCount === '3', 'Wide year cards are not in three columns');
  passed.push('Month, week and year views retain phone layouts and use wide-screen columns');

  const pieButton = host.querySelector('button svg.lucide-chart-pie, button svg.lucide-pie-chart')?.closest('button');
  check(pieButton, 'Pie view switch missing');
  pieButton!.click();
  await delay();
  await capture('pie-mobile');
  check(getComputedStyle(host.querySelector('.desktop-pie-section')!).display === 'flex', 'Phone donut layout changed');
  await capture('pie-desktop');
  check(getComputedStyle(host.querySelector('.desktop-pie-section')!).display === 'grid', 'Wide donut chart is not beside its details');
  const main = host.querySelector<HTMLElement>('.app-workspace > div')!;
  const beforeSwipeCommits = commits;
  const beforeDates = dateChanges;
  const movement = (type: string, x: number) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'touches', { value: [{ clientX: x, clientY: 200 }] });
    main.dispatchEvent(event);
  };
  movement('touchstart', 300);
  for (let x = 290; x >= 80; x -= 10) movement('touchmove', x);
  await delay();
  check(commits === beforeSwipeCommits, 'Non-check touch movement rerendered the page');
  main.dispatchEvent(new Event('touchend', { bubbles: true }));
  await delay();
  check(dateChanges === beforeDates + 1, 'Other views lost swipe date navigation');
  await syntheticSwipe(main, 300, 100, 100, 500);
  check(dateChanges === beforeDates + 1, 'Vertical scroll triggered date navigation');
  await syntheticSwipe(main, 0, 200, 250, 200, true);
  check(dateChanges === beforeDates + 1, 'Canceled gesture triggered date navigation');
  await syntheticSwipe(main, 0, 200, 250, 200);
  check(dateChanges === beforeDates + 2, 'Swipe starting at x=0 was ignored');
  passed.push('Other views retain horizontal navigation without move rerenders; vertical/canceled gestures are ignored');

  const lineButton = host.querySelector<HTMLButtonElement>('button:has(svg.lucide-trending-up)');
  check(lineButton, 'Trend view switch missing');
  lineButton!.click(); await delay();
  check(host.querySelector('.desktop-line-details')?.textContent?.includes('日均'), 'Trend details are missing totals or averages');
  await capture('line-mobile');
  check(getComputedStyle(host.querySelector('.desktop-line-section')!).display === 'block', 'Phone trend layout changed');
  await capture('line-desktop');
  check(getComputedStyle(host.querySelector('.desktop-line-section')!).display === 'grid', 'Wide trend details are not beside the chart');

  const moodButton = host.querySelector<HTMLButtonElement>('button:has(svg.lucide-smile)');
  check(moodButton, 'Mood view switch missing');
  moodButton!.click(); await delay();
  const moodRangeButton = (label: string) => Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(button => button.textContent?.trim() === label)!;
  check(host.querySelector('.desktop-mood-month-list'), 'Monthly mood notes are missing');
  await capture('mood-month-mobile');
  check(getComputedStyle(host.querySelector('.desktop-mood-month-list')!).columnCount === 'auto', 'Phone mood notes layout changed');
  await capture('mood-month-desktop');
  check(getComputedStyle(host.querySelector('.desktop-mood-month-list')!).columnCount === '3', 'Wide mood notes are not in three columns');
  moodRangeButton('年').click(); await delay();
  check(host.querySelectorAll('.desktop-mood-year-grid > *').length > 0, 'Year mood calendars are missing');
  await capture('mood-year-mobile');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-mood-year-grid')!).gridTemplateColumns) === 1, 'Phone mood calendar layout changed');
  await capture('mood-year-desktop');
  check(columnCount(getComputedStyle(host.querySelector('.desktop-mood-year-grid')!).gridTemplateColumns) === 4, 'Wide mood calendars are not in four columns');
  passed.push('Trend details and mood month/year views preserve phone layouts and use wide-screen columns');
  root.unmount();
  window.__checkStatsResult = { passed, initialRenderMs };
}
run().catch(error => { window.__checkStatsResult = { passed, initialRenderMs, error: error.stack || String(error) }; });

/**
 * @file nodeSurfaceChecks.tsx
 * @updated 2026-12-01: Supplies the planned-todo completion callback to the canvas fixture.
 * @input Real node providers, review/gallery/schedule surfaces and native pointer input
 * @output Regression checks for node aliases, navigation and parent gesture isolation
 * @pos Test (Nodes Renderer)
 * @updated 2026-11-05: Covers overview, both gallery columns, plan/record blocks and static gallery exports.
 */
import React from 'react';
import { useNodes } from '../../contexts/NodeContext';
import type { DailyReview, Log } from '../../types';
import { ReviewOverviewView } from '../../views/settings/ReviewOverviewView';
import { GalleryView } from '../GalleryView';
import { TimelineScheduleCanvas } from '../TimelineScheduleCanvas';
import { DayCard, type LayoutStyle } from '../GalleryExport/DiaryComponents';
import { imageService } from '../../services/imageService';

export const runNodeSurfaceChecks = async (
  show: (surface: React.ReactNode) => void,
  getNodes: () => ReturnType<typeof useNodes>,
  pointer: (phase: 'down' | 'up', x: number, y: number, pointerType?: string) => Promise<void>,
  capture: (name: string) => Promise<void>
): Promise<string> => {
  const wait = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms));
  const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
  const mount = async (surface: React.ReactNode) => { show(surface); await wait(); };
  const nodeButtons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-label="查看节点：小林"]'));
  const verifyLink = (link: HTMLElement | undefined) => {
    check(link?.textContent === '林林', 'Node alias did not render');
    check(getComputedStyle(link!).textDecorationLine.includes('underline'), 'Node underline missing');
  };
  const verifyNavigation = async (link: HTMLButtonElement) => {
    link.click(); await wait();
    check(getNodes().nodes.find(node => node.id === getNodes().selectedNodeId)?.name === '小林', 'Alias did not open canonical node');
    getNodes().closeNode(); await wait();
  };
  const date = new Date(2026, 9, 6);
  const review: DailyReview = {
    id: 'surface-review', date: '2026-10-06', createdAt: 1, updatedAt: 1,
    answers: [{ questionId: 'surface-question', question: '节点展示检查', answer: '今天和 ［［林林丨小林］］ 一起阅读。' }],
    templateSnapshot: [{ id: 'surface-template', title: '日常', questions: [{ id: 'surface-question', question: '节点展示检查', type: 'text' }] }]
  };
  await mount(<ReviewOverviewView onBack={() => {}} dailyReviews={[review]} weeklyReviews={[]} monthlyReviews={[]} reviewTemplates={[]} />);
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(button => button.textContent?.includes('节点展示检查'))!.click();
  await wait(); verifyLink(nodeButtons()[0]);
  await capture('node-overview-mobile');
  await verifyNavigation(nodeButtons()[0]);

  const log: Log = { id: 'surface-log', categoryId: 'c', activityId: 'a', startTime: date.getTime() + 3600000,
    endTime: date.getTime() + 7200000, duration: 3600, note: '和 [[林林丨小林]] 阅读。' };
  const canvas = document.createElement('canvas'); canvas.width = 20; canvas.height = 12;
  canvas.getContext('2d')!.fillRect(0, 0, 20, 12);
  const blob = await new Promise<Blob>(resolve => canvas.toBlob(value => resolve(value!)));
  const image = await imageService.saveImage(blob, 'content', true);
  let parentOpens = 0;
  await mount(<GalleryView logs={[{ ...log, images: [image] }, { ...log, id: 'surface-gallery-2', images: [image] }]}
    categories={[]} onClose={() => {}} onEditLog={() => { parentOpens++; }} />);
  check(nodeButtons().length === 2, 'Gallery columns did not render both nodes');
  for (let index = 0; index < 2; index++) { verifyLink(nodeButtons()[index]); await verifyNavigation(nodeButtons()[index]); }
  check(parentOpens === 0, 'Node click opened gallery record editor');
  await capture('node-gallery-mobile');

  const plan = { ...log, id: 'surface-plan', startTime: date.getTime() + 7200000, endTime: date.getTime() + 10800000, isPlanned: true };
  await mount(<div className="flex h-screen flex-col"><TimelineScheduleCanvas currentDate={date} logs={[log, plan]}
    categories={[]} scopes={[]} todos={[]} isDarkMode={false} isPrivacyMode={false} minIdleTimeThreshold={1}
    onAddLog={() => {}} onEditLog={() => { parentOpens++; }} onUpdateLog={() => {}}
    onCreatePlannedLog={() => plan} onCreateQuickColorLog={() => log} onStartPlannedTodo={() => {}} onCompletePlannedTodo={() => {}} onDeletePlannedLog={() => {}} /></div>);
  for (const [index, pointerType] of ['mouse', 'touch'].entries()) {
    const link = nodeButtons()[index]; verifyLink(link);
    link.scrollIntoView({ block: 'center' }); await wait();
    const bounds = link.getBoundingClientRect();
    const x = Math.round(bounds.left + bounds.width / 2), y = Math.round(bounds.top + bounds.height / 2);
    await pointer('down', x, y, pointerType); await wait(550);
    check(!document.querySelector('[aria-label="调整开始时间"]'), 'Node long press entered block edit mode');
    await pointer('up', x, y, pointerType); await wait();
    check(getNodes().selectedNodeId !== null, 'Native node tap did not navigate');
    check(!document.querySelector('[aria-label="计划操作"]') && parentOpens === 0, 'Node tap triggered parent block action');
    getNodes().closeNode(); await wait();
    link.focus(); link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait();
    check(!document.querySelector('[aria-label="计划操作"]') && parentOpens === 0, 'Node keyboard event activated block');
  }
  await capture('node-schedule-mobile');
  (document.querySelector('[data-log-id="surface-log"]') as HTMLElement).click(); await wait();
  check(parentOpens === 1, 'Ordinary record block click stopped opening details');
  (document.querySelector('[data-log-id="surface-plan"]') as HTMLElement).click(); await wait();
  check(document.querySelector('[aria-label="计划操作"]'), 'Ordinary plan block click stopped opening actions');

  const colors = { paper: '#faf9f6', ink: '#292524', inkLight: '#78716c', accent: '#a8a29e', border: '#d6d3d1', highlight: '#e7e5e4' };
  await mount(<div className="grid grid-cols-2 gap-4 p-4">{(['magazine', 'minimal', 'newspaper', 'film'] as LayoutStyle[]).map(style => (
    <DayCard key={style} day={date} heightClass="h-40" entry={{ id: style, date, content: '[[林林丨小林]] 一起阅读。' }} theme={{ id: 'test', name: '测试', colors }} layoutStyle={style} />
  ))}</div>);
  check(!document.body.textContent?.includes('[[') && !document.querySelector('button'), 'Gallery export leaked markup or interactive links');
  check(document.querySelectorAll('span.underline').length === 4, 'Gallery export styles lost node underlines');
  await capture('node-gallery-export-mobile');
  await mount(null);
  return 'overview/gallery aliases, canonical navigation, native mouse/touch block gesture isolation, keyboard isolation and four static export styles';
};

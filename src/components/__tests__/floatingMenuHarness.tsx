/**
 * @file floatingMenuHarness.tsx
 * @updated 2026-12-01: Checks the switch and activation dialog without development labels.
 * @input Real preference components, theme assets, local storage and composer-focus utility
 * @output Disposable renderer interaction checks for menu customization and AI input focus
 * @pos Test (Floating menu renderer)
 * @updated 2026-11-04: Covers opt-in, action/icon changes, ordering, hidden slots, theme PNGs and draft focus.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { FloatingWindowPreferences } from '../FloatingWindowPreferences';
import { FLOATING_MENU_CONFIG_KEY, readFloatingMenuSlots } from '../../services/floatingQuickMenuConfig';
import { uiIconService } from '../../services/uiIconService';
import { getFloatingMenuThemedIcon } from '../../services/floatingQuickMenuIcons';
import { scheduleAIComposerFocus } from '../../utils/aiComposerFocus';

const root = createRoot(document.getElementById('root')!);
const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const waitFor = async (check: () => boolean) => {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > 5000) throw new Error('等待界面状态超时');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
};
const button = (text: string) => {
  const match = [...document.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent?.trim() === text);
  if (!match) throw new Error(`未找到按钮：${text}`);
  return match;
};
const control = (label: string) => {
  const match = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`未找到控件：${label}`);
  return match;
};
const selectAction = async (position: number, label: string, action: string) => {
  control(`按钮 ${position} 的功能`).click();
  await waitFor(() => Boolean(document.querySelector('[role="listbox"]')));
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent?.trim() === label);
  assert(option, `找不到功能选项：${label}`);
  option!.click();
  await waitFor(() => readFloatingMenuSlots()[position - 1].action === action);
  await waitFor(() => !control(`按钮 ${position} 的功能`).disabled);
};
const mount = () => flushSync(() => root.render(
  <main className="mx-auto max-w-lg p-5"><FloatingWindowPreferences onToast={() => {}} /></main>
));

const run = async () => {
  const passed: string[] = [];
  localStorage.clear();
  uiIconService.setTheme('default');
  mount();
  assert(control('新版悬浮球').getAttribute('aria-checked') === 'false', '新版未默认关闭');
  control('新版悬浮球').click();
  await waitFor(() => document.body.textContent!.includes('开启新版'));
  assert(!document.body.textContent!.includes('开发中'), '仍显示开发标记');
  button('保留旧版').click();
  await waitFor(() => !document.body.textContent!.includes('开启新版'));
  assert(localStorage.getItem('floating_window_quick_menu_enabled') !== 'true', '取消后仍启用了新版');
  passed.push('默认旧版，取消确认不会开启');

  control('新版悬浮球').click();
  await waitFor(() => document.body.textContent!.includes('开启新版'));
  button('开启新版').click();
  await waitFor(() => control('新版悬浮球').getAttribute('aria-checked') === 'true');
  assert(document.body.textContent!.includes('快捷按钮'), '未显示自定义设置');
  passed.push('明确开启后显示按钮编辑器');

  await selectAction(1, '搜索', 'open_search');
  control('按钮 1 的图标').click();
  await waitFor(() => Boolean(document.querySelector('[role="group"]')));
  button('AI').click();
  await waitFor(() => readFloatingMenuSlots()[0].icon === 'ai');
  await waitFor(() => !control('下移按钮 1').disabled);
  control('下移按钮 1').click();
  await waitFor(() => readFloatingMenuSlots()[1].action === 'open_search');
  assert(readFloatingMenuSlots()[1].icon === 'ai', '移动后自定义图标丢失');
  await selectAction(4, '隐藏', 'none');
  passed.push('自定义功能与图标、调整顺序和隐藏均已保存');

  const saved = localStorage.getItem(FLOATING_MENU_CONFIG_KEY);
  flushSync(() => root.render(null));
  mount();
  assert(localStorage.getItem(FLOATING_MENU_CONFIG_KEY) === saved, '重开设置丢失配置');
  assert(control('按钮 2 的功能').textContent!.includes('搜索'), '重开后显示了错误功能');
  button('恢复默认').click();
  await waitFor(() => readFloatingMenuSlots()[0].action === 'timer');
  passed.push('重新打开保留配置，恢复默认正常');

  uiIconService.setTheme('cat');
  await waitFor(() => [...document.querySelectorAll<HTMLImageElement>('img')].filter(image => image.naturalWidth > 0).length >= 4);
  const png = await getFloatingMenuThemedIcon('ai');
  assert(png?.startsWith('data:image/png;base64,'), '主题图标未能导出原生 PNG');
  passed.push('实际主题图片可显示并导出原生菜单 PNG');

  Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => true });
  const input = document.createElement('textarea');
  input.value = '保留原有草稿';
  let current: HTMLTextAreaElement | null = null;
  const cancel = scheduleAIComposerFocus(() => current);
  await new Promise(resolve => setTimeout(resolve, 60));
  document.body.append(input);
  current = input;
  await waitFor(() => document.activeElement === input);
  assert(input.value === '保留原有草稿' && input.selectionStart === input.value.length, '聚焦改变了草稿或光标位置');
  cancel();
  input.remove();
  passed.push('实际 DOM 延迟挂载后聚焦并保留中文草稿');
  return passed;
};

const prepare = async (theme: string) => {
  uiIconService.setTheme(theme);
  await document.fonts.load('16px VerifiedChinese');
  assert(document.fonts.check('16px VerifiedChinese'), '中文字体未加载');
  if (theme !== 'default') await waitFor(() => [...document.images].filter(image => image.naturalWidth > 0).length >= 4);
};

declare global {
  interface Window { __floatingMenuHarness: { run: typeof run; prepare: typeof prepare }; }
}
window.__floatingMenuHarness = { run, prepare };

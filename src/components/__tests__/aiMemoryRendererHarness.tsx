/** @file aiMemoryRendererHarness.tsx @input Synthetic isolated memory @output Real UI CRUD/theme/mobile smoke @updated 2026-11-11: Checks home folder navigation and inline reminders. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AIBackfillChatSettingsOverlay } from '../ai-chat/AIBackfillChatSettingsOverlay';
import { AIBackfillChatMemorySettingsSection } from '../ai-chat/AIBackfillChatMemorySettingsSection';
import { AIBackfillChatActiveReminders } from '../ai-chat/AIBackfillChatActiveReminders';
import { AIChatHome } from '../ai-chat/AIChatHome';
import { assistantMemoryLibraryService as service } from '../../services/assistantMemoryLibraryService';
import { assistantAgentConfigService } from '../../services/assistantAgentConfigService';
import { dreamService } from '../../services/dreamService';
import { assistantMemoryDreamScheduler } from '../../services/assistantMemoryDreamScheduler';
import { getAIChatTheme } from '../ai-chat/AIBackfillChatTheme';
import { LEGACY_MEMORY_KEY, LEGACY_DREAM_KEY } from '../../constants/assistantMemoryStorageKeys';
declare global { interface Window { __aiMemoryResult?: { passed: string[]; error?: string }; __aiMemoryCapture?: string | null; __setMemoryDark?: (dark: boolean) => void } }
localStorage.clear();
localStorage.setItem(LEGACY_MEMORY_KEY, JSON.stringify({ profileMemory: Array.from({ length: 30 }, (_, i) => `用户记忆 ${i + 1}：喜欢清晰简洁的交流`), workingMemorySummary: '正在写论文的旧摘要', updatedAt: '2026-09-01T00:00:00Z' }));
localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify({ version: 1, updatedAt: '2026-09-01T00:00:00Z', topics: [{ id: 'custom', title: '论文推进', note: '关注实际进展', enabled: true }], entries: [{ id: 'old', topicId: 'custom', content: '上午更适合写作', observedRangeStart: '2026-08-01', observedRangeEnd: '2026-08-10' }] }));
assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true });
const root = createRoot(document.getElementById('root')!);
function Harness() {
  const [enabled, setEnabled] = useState(true); const [dark, setDark] = useState(false);
  window.__setMemoryDark = value => { setDark(value); document.documentElement.classList.toggle('dark', value); document.body.style.backgroundColor = value ? '#20201e' : '#faf9f6'; };
  const theme = getAIChatTheme(true, dark);
  return <div className="relative h-screen"><AIBackfillChatSettingsOverlay isOpen activeTab="memory" onClose={() => {}} onTabChange={() => {}} personaContent={<div />} callContent={<div />} theme={theme}
    memoryContent={<AIBackfillChatMemorySettingsSection theme={theme} enabled={enabled} onEnabledChange={value => { setEnabled(value); assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: value }); }} />} /></div>;
}
root.render(<Harness />);
const passed: string[] = [];
const pause = () => new Promise(resolve => setTimeout(resolve, 70));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const find = (text: string) => [...document.querySelectorAll('button')].find(button => button.textContent?.includes(text))!;
async function click(text: string) { const button = find(text); check(button, `missing button: ${text}`); button.click(); await pause(); }
async function clickLabel(label: string) { const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`); check(button, `missing control: ${label}`); button!.click(); await pause(); }
async function fill(selector: string, text: string) {
  const input = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!; check(input, `missing input ${selector}`);
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true })); await pause();
}
async function capture(name: string) { window.__aiMemoryCapture = name; while (window.__aiMemoryCapture) await pause(); }
async function run() {
  await pause(); await pause();
  check(service.getLibrary().entries.length === 32, 'lossless 30+ migration');
  check(document.body.textContent?.includes('关于我') && document.body.textContent?.includes('发现的规律'), 'default folders');
  check(!document.body.textContent?.includes('活跃 reminders'), 'reminders separate');
  passed.push('four folders / 30+ migration / independent reminders');
  await capture('memory-directory-desktop-light');
  const search = document.querySelector<HTMLInputElement>('input[aria-label="搜索记忆"]')!;
  search.focus();
  check(getComputedStyle(search).outlineColor === 'rgba(0, 0, 0, 0)', 'search focus outline is transparent');
  await fill('input[aria-label="搜索记忆"]', '上午更适合写作');
  check(document.querySelectorAll('article').length === 1, 'directory searches across folders');
  await capture('memory-search-focused-mobile-light');
  check(document.querySelector('button[aria-label="清空搜索"]'), 'clear search control');
  await clickLabel('清空搜索');
  check(!document.querySelectorAll('article').length && document.body.textContent?.includes('关于我'), 'clearing search restores folders');
  await click('关于我'); check(document.querySelectorAll('article').length === 30, 'all 30 memories visible');
  check(!document.querySelector('input[aria-label="搜索记忆"]'), 'folder has no search field');
  passed.push('directory-only search / one-click clear');
  await clickLabel('新建记忆'); await fill('textarea[aria-label="记忆内容"]', '新增记忆：我正在研究个人智能助手。'); await click('保存');
  check(service.getLibrary().entries.some(entry => entry.content.includes('个人智能助手') && entry.userProtected), 'manual creation protected');
  await clickLabel('编辑记忆'); await fill('textarea[aria-label="记忆内容"]', '修改后的记忆：正在完善论文实验。'); await click('保存');
  check(service.getLibrary().entries.some(entry => entry.content.includes('修改后的记忆')), 'edit persisted');
  await clickLabel('删除记忆'); await click('确认删除');
  check(service.getLibrary().entries.some(entry => entry.content.includes('修改后的记忆') && entry.deletedAt), 'deletion tombstone');
  service.importLegacy(JSON.parse(localStorage.getItem(LEGACY_MEMORY_KEY)!));
  check(service.getLibrary().entries.filter(entry => !entry.deletedAt).length === 32, 'old restore does not duplicate');
  passed.push('create / protected edit / delete / legacy retry');
  await capture('memory-folder-mobile-light');
  await clickLabel('返回文件夹'); await clickLabel('新建文件夹'); await fill('input[aria-label="文件夹名称"]', '自定义的长期关注与近期研究'); await click('保存');
  check(service.getLibrary().folders.length === 5, 'custom folder');
  await click('正在做的事'); await clickLabel('新建记忆'); await fill('textarea', '未保存的草稿');
  const back = new Event('lumostime:memory-back', { cancelable: true }); window.dispatchEvent(back); await pause();
  check(back.defaultPrevented && document.body.textContent?.includes('放弃未保存的修改'), 'native back guards unsaved edits');
  await click('放弃修改'); await clickLabel('返回文件夹');
  passed.push('custom folder / native back / unsaved draft');
  await click('立即整理'); await pause(); await pause();
  check(dreamService.listRuns()[0]?.status === 'completed', 'manual Dream');
  check(service.getLibrary().entries.some(entry => entry.content.includes('整理后的进展')), 'Dream canonical write');
  passed.push('manual Dream uses shared library');
  const time = Date.now(); assistantMemoryDreamScheduler.getRuntime(time);
  check(await assistantMemoryDreamScheduler.runDueDream(time) === 'not_due', 'first-day no model');
  check(await assistantMemoryDreamScheduler.runDueDream(time + 86400000) === 'no_evidence', 'automatic catchup/no new evidence');
  passed.push('automatic catchup / no redundant request');
  window.__setMemoryDark!(true); await pause(); await capture('memory-directory-mobile-dark');
  await click('发现的规律'); await capture('memory-folder-desktop-dark');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'no horizontal overflow');
  passed.push('390px and desktop / light-dark / no overflow');
  window.__setMemoryDark!(false); await pause();
  let openedFolder: string | undefined = 'unopened';
  let openedReminders = false;
  const reminder = { id: 'reminder-1', status: 'pending', text: '查看论文进展', dueAt: '2026-11-20T08:00:00Z' } as any;
  root.render(<div className="relative h-screen"><AIChatHome
    assistantReminders={[reminder]} assistantLetters={[]} newspapers={[]} shortcuts={[]} sortedSessions={[]}
    theme={getAIChatTheme(true, false)} isLoading={false} isOverlayOpen={false}
    formatConversationTime={() => ''} getSessionPersona={() => ({} as any)}
    onOpenChat={() => {}} onOpenLetters={() => {}} onOpenNewspapers={() => {}} onOpenLetter={() => {}} onOpenNewspaper={() => {}}
    onOpenMemory={id => { openedFolder = id; }} onOpenReminders={() => { openedReminders = true; }}
    onOpenHistory={() => {}} onOpenSettings={() => {}} onFocusChat={() => {}} onSendShortcut={() => {}}
    onQuickAddTodo={() => {}} onQuickAddNote={() => {}} onQuickAddBackfill={() => {}}
  /></div>); await pause();
  check(document.querySelectorAll('[aria-label="记忆文件夹"] button').length === 5, 'home uses five canonical folders');
  await capture('memory-home-desktop-light');
  await clickLabel('打开关于我文件夹'); check(openedFolder === 'about-me', 'home opens canonical folder');
  await click('查看全部'); check(openedFolder === undefined, 'home opens memory directory');
  await click('查看论文进展'); check(openedReminders, 'home reminder opens call settings');
  passed.push('home canonical folders / direct folder and reminder routing');
  root.render(<div className="mx-auto max-w-xl p-5"><AIBackfillChatActiveReminders
    reminders={[reminder]} drafts={{ text: '', date: '', hour: '' }} composerOpen={false} deleteTarget={null}
    theme={getAIChatTheme(true, false)} onOpenComposer={() => {}} onUpdateDraft={() => {}}
    onCancelComposer={() => {}} onSave={() => {}} onToggleDelete={() => {}} onCancelDelete={() => {}} onConfirmDelete={() => {}}
  /></div>); await pause();
  check(document.querySelector('#assistant-active-reminders')?.textContent?.includes('查看论文进展'), 'active reminder visible inline');
  await capture('memory-inline-reminders-mobile-light');
  passed.push('inline active reminder UI');
  window.__aiMemoryResult = { passed };
}
run().catch(error => { window.__aiMemoryResult = { passed, error: error.stack || String(error) }; });

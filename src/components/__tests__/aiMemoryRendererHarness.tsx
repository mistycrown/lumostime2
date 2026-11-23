/** @file aiMemoryRendererHarness.tsx @input Synthetic isolated memory @output Real UI CRUD/theme/mobile smoke @updated 2026-11-18: Captures the flat coverage calendar in light and dark themes and checks live background refresh. @updated 2026-11-22: Exercises debug capture, viewer opening, independent cache cleanup and configured cadence. @updated 2026-11-23: Checks partial checkpoints are reported as exceptions. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AIBackfillChatSettingsOverlay } from '../ai-chat/AIBackfillChatSettingsOverlay';
import { AIBackfillChatMemorySettingsSection } from '../ai-chat/AIBackfillChatMemorySettingsSection';
import { getMemoryCoverageState } from '../ai-chat/AIBackfillChatMemoryCoverage';
import { AIBackfillChatActiveReminders } from '../ai-chat/AIBackfillChatActiveReminders';
import { AIBackfillChatDebugSettings } from '../ai-chat/AIBackfillChatDebugSettings';
import { AIChatDebugViewerOverlay } from '../ai-chat/AIBackfillChatOverlays';
import { buildDebugBlocks } from '../ai-chat/AIBackfillChatHelpers';
import { aiDebugCacheService } from '../../services/aiDebugCacheService';
import { aiChatStorageService } from '../../services/aiChatStorageService';
import { AI_DEBUG_MODE_KEY } from '../../utils/aiDebugMode';
import { AIChatHome } from '../ai-chat/AIChatHome';
import { assistantMemoryLibraryService as service } from '../../services/assistantMemoryLibraryService';
import { assistantAgentConfigService } from '../../services/assistantAgentConfigService';
import { dreamService } from '../../services/dreamService';
import { assistantMemoryDreamScheduler } from '../../services/assistantMemoryDreamScheduler';
import { assistantMemoryDreamService } from '../../services/assistantMemoryDreamService';
import { assistantMemoryConfigService } from '../../services/assistantMemoryConfigService';
import { getAIChatTheme } from '../ai-chat/AIBackfillChatTheme';
import { LEGACY_MEMORY_KEY, LEGACY_DREAM_KEY } from '../../constants/assistantMemoryStorageKeys';
import type { AISettingsMainTab, DebugViewerState } from '../ai-chat/AIBackfillChatShared';
declare global { interface Window { __aiMemoryResult?: { passed: string[]; error?: string }; __aiMemoryCapture?: string | null; __setMemoryDark?: (dark: boolean) => void } }
localStorage.clear();
localStorage.setItem(LEGACY_MEMORY_KEY, JSON.stringify({ profileMemory: Array.from({ length: 30 }, (_, i) => `用户记忆 ${i + 1}：喜欢清晰简洁的交流`), workingMemorySummary: '正在写论文的旧摘要', updatedAt: '2026-09-01T00:00:00Z' }));
localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify({ version: 1, updatedAt: '2026-09-01T00:00:00Z', topics: [{ id: 'custom', title: '论文推进', note: '关注实际进展', enabled: true }], entries: [{ id: 'old', topicId: 'custom', content: '上午更适合写作', observedRangeStart: '2026-08-01', observedRangeEnd: '2026-08-10' }] }));
assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true });
const root = createRoot(document.getElementById('root')!);
let organizationCommand = '';
let openFolderFromHome: (id: string) => void;
function Harness() {
  const [enabled, setEnabled] = useState(true); const [dark, setDark] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [debugViewer, setDebugViewer] = useState<DebugViewerState | null>(null);
  const [expandedDebugBlocks, setExpandedDebugBlocks] = useState(new Set<string>());
  const [tab, setTab] = useState<AISettingsMainTab>('memory');
  const [initialFolderId, setInitialFolderId] = useState<string | null>(null);
  openFolderFromHome = id => { setInitialFolderId(id); setTab('memory'); };
  window.__setMemoryDark = value => { setDark(value); document.documentElement.classList.toggle('dark', value); document.body.style.backgroundColor = value ? '#20201e' : '#faf9f6'; };
  const theme = getAIChatTheme(true, dark);
  return <div className="relative h-screen"><AIBackfillChatSettingsOverlay isOpen activeTab={tab} onClose={() => {}} onTabChange={next => { if (next === tab) return; setInitialFolderId(null); setTab(next); }} personaContent={<div />} callContent={<AIBackfillChatDebugSettings enabled={debugMode} onChange={value => { localStorage.setItem(AI_DEBUG_MODE_KEY, String(value)); setDebugMode(value); }} onClear={() => aiDebugCacheService.clear()} />} theme={theme}
    memoryContent={<AIBackfillChatMemorySettingsSection theme={theme} debugMode={debugMode} onOpenDebug={setDebugViewer} enabled={enabled} initialFolderId={initialFolderId} onOrganizeRequest={command => { organizationCommand = command; }} onEnabledChange={value => { setEnabled(value); assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: value }); }} />} />
    {debugViewer && <AIChatDebugViewerOverlay viewer={debugViewer} expandedBlockKeys={expandedDebugBlocks} buildBlocks={buildDebugBlocks} onClose={() => setDebugViewer(null)} onToggleBlock={key => setExpandedDebugBlocks(current => new Set([...current, key]))} />}
  </div>;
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
  openFolderFromHome('entities'); await pause();
  check(document.querySelector('.memory-settings h3')?.textContent === '实体', 'homepage entity link opens the selected folder');
  await click('调用设置'); await click('记忆');
  check(document.querySelector('.memory-settings h3')?.textContent === '记忆', 'memory tab clears the previous homepage folder target');
  await click('实体'); await click('人设设置'); await click('记忆');
  check(document.querySelector('.memory-settings h3')?.textContent === '记忆', 'memory tab returns to directory after folder navigation');
  passed.push('homepage folder deep link / memory tab resets to directory');
  check(service.getLibrary().entries.length === 32 && service.getLibrary().aspects?.some(item => item.title === '论文推进'), 'lossless 30+ migration and old topic category');
  check(service.getLibrary().entries.find(entry => entry.content === '上午更适合写作')?.aspectId === service.getLibrary().aspects?.find(item => item.title === '论文推进')?.id, 'old Dream observation belongs inside topic');
  check(document.body.textContent?.includes('关于我') && document.body.textContent?.includes('方面'), 'four fixed sections');
  check(!document.body.textContent?.includes('活跃 reminders'), 'reminders separate');
  check(!document.querySelector('button[aria-label="新增方面"]') && !document.querySelector('button[aria-label="新建记忆"]'), 'directory has no add button');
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
  check(!document.querySelector('button[aria-label="新建记忆"]'), 'about-me has no add button');
  service.applyOperations([{ type: 'create', folderId: 'about-me', title: '个人智能助手研究', content: '我正在研究个人智能助手。' }], { actor: 'user', epoch: service.getLibrary().epoch }); await pause();
  check(service.getLibrary().entries.some(entry => entry.content.includes('个人智能助手') && !('userProtected' in entry)), 'manual creation has no lock metadata');
  await clickLabel('编辑记忆'); await fill('textarea[aria-label="记忆内容"]', '修改后的记忆：正在完善论文实验。'); await click('保存');
  check(service.getLibrary().entries.some(entry => entry.content.includes('修改后的记忆')), 'edit persisted');
  await clickLabel('删除记忆'); await click('确认删除');
  check(service.getLibrary().entries.some(entry => entry.content.includes('修改后的记忆') && entry.deletedAt), 'deletion tombstone');
  service.importLegacy(JSON.parse(localStorage.getItem(LEGACY_MEMORY_KEY)!));
  check(service.getLibrary().entries.filter(entry => !entry.deletedAt).length === 32, 'old restore does not duplicate');
  passed.push('create / edit without locking / delete / legacy retry');
  await capture('memory-folder-mobile-light');
  await clickLabel('返回文件夹'); await click('方面'); await clickLabel('新增方面'); await fill('input[aria-label="方面名称"]', '长期关注与近期研究'); await fill('textarea[aria-label="方面整理说明"]', '关注论文实验的实际进展'); await click('保存');
  const newAspect = service.getLibrary().aspects?.find(item => item.title === '长期关注与近期研究');
  check(service.getLibrary().folders.length === 4 && newAspect?.note === '关注论文实验的实际进展', 'custom concern is a category, not an entry');
  service.updateAspect(newAspect!.id, { note: '关注论文实验的实际进展与待办项目的变化。'.repeat(30) }); await pause();
  const description = document.querySelector<HTMLButtonElement>('button[aria-label="展开方面描述 长期关注与近期研究"]')!;
  check(description?.getAttribute('aria-expanded') === 'false' && description.querySelector('.line-clamp-2'), 'long aspect description starts truncated');
  description.click(); await pause();
  check(description.getAttribute('aria-expanded') === 'true' && !description.querySelector('.line-clamp-2'), 'description click expands independently from navigation');
  description.click(); await pause();
  check(description.getAttribute('aria-expanded') === 'false', 'description click collapses again');
  await click('长期关注与近期研究'); await clickLabel('新建记忆'); await fill('input[aria-label="记忆标题"]', '实验观察'); await fill('textarea[aria-label="记忆内容"]', '记录实验节奏的变化。'); await click('保存');
  check(service.getLibrary().entries.some(entry => entry.title === '实验观察' && entry.aspectId === newAspect?.id), 'observation saved inside aspect category');
  await capture('memory-aspect-detail-mobile-light');
  await clickLabel('返回文件夹'); await clickLabel('返回文件夹'); await click('事件');
  check(!document.querySelector('button[aria-label="新建记忆"]'), 'events has no add button');
  await clickLabel('编辑记忆'); await fill('textarea', '未保存的草稿');
  const back = new Event('lumostime:memory-back', { cancelable: true }); window.dispatchEvent(back); await pause();
  check(back.defaultPrevented && document.body.textContent?.includes('放弃未保存的修改'), 'native back guards unsaved edits');
  await click('放弃修改'); await clickLabel('返回文件夹');
  passed.push('fixed folders / aspect category and content / native back / unsaved draft');
  await click('实体'); check(!document.querySelector('button[aria-label="新建记忆"]'), 'entities has no add button'); await clickLabel('返回文件夹');
  await click('事件'); await clickLabel('编辑记忆');
  await fill('input[aria-label="记忆标题"]', '论文实验'); await fill('input[aria-label="记忆关键词"]', '论文，实验');
  await fill('textarea[aria-label="记忆内容"]', '论文实验正在推进。'); await click('添加时间点');
  await fill('input[aria-label="时间点1日期"]', '20261101'); await fill('textarea[aria-label="时间点1描述"]', '开始初步验证');
  await capture('memory-event-editor-mobile-light'); await click('保存');
  check(service.getLibrary().entries.some(entry => entry.title === '论文实验' && entry.timeline?.[0]?.description === '开始初步验证'), 'event metadata and timeline persisted');
  await clickLabel('返回文件夹');
  passed.push('event title / keywords / written date / timeline');
  await click('在前台整理记忆'); await pause();
  check(organizationCommand === '整理记忆', 'manual organization opens foreground command');
  await click('迁移旧版记忆格式'); await pause();
  check(organizationCommand === '迁移旧版记忆', 'legacy migration opens foreground command');
  passed.push('manual organization and migration route through foreground');
  const calendar = [...document.querySelectorAll('summary')].find(item => item.textContent?.includes('整理日历'))!;
  check(calendar, 'coverage calendar exists'); calendar.click(); await pause();
  const calendarDays = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="六周整理覆盖情况"] button[data-date]')];
  check(calendarDays.length === 42, 'six weeks of selectable dates');
  check(!document.body.textContent?.includes('部分整理'), 'calendar removes partial organization as a normal status');
  check(getMemoryCoverageState({ processed: 0, total: 2 }) === '待整理'
    && getMemoryCoverageState({ processed: 2, total: 2 }) === '已整理'
    && getMemoryCoverageState({ processed: 1, total: 2 }) === '整理异常', 'incomplete processed coverage is explicitly an exception');
  document.querySelector<HTMLInputElement>('input[aria-label="整理开始日期"]')!.click(); await pause();
  calendarDays[28].click(); await pause();
  check(document.querySelector<HTMLInputElement>('input[aria-label="整理开始日期"]')?.value === calendarDays[28].dataset.date?.replace(/-/g, ''), 'calendar picks start date');
  document.querySelector<HTMLInputElement>('input[aria-label="整理结束日期"]')!.click(); await pause();
  calendarDays[41].click(); await pause();
  check(document.querySelector<HTMLInputElement>('input[aria-label="整理结束日期"]')?.value === calendarDays[41].dataset.date?.replace(/-/g, ''), 'calendar picks end date');
  await fill('input[aria-label="整理开始日期"]', '20261101'); await fill('input[aria-label="整理结束日期"]', '20261111');
  await click('整理选定日期'); await pause();
  check(organizationCommand === '整理记忆 20261101-20261111', 'selected historical date range passed to foreground');
  calendar.scrollIntoView(); await capture('memory-calendar-mobile-light');
  passed.push('clickable coverage calendar / digit entry / historical range');
  const beforeBackground = service.getLibrary();
  service.applyOperations(beforeBackground.entries.filter(entry => !entry.deletedAt && entry.folderId === 'events')
    .map(entry => ({ type: 'update', id: entry.id, expectedRevision: entry.revision, eventStatus: 'ended' })),
    { actor: 'user', epoch: beforeBackground.epoch });
  await pause(); await pause();
  const time = Date.now(); assistantMemoryConfigService.saveConfig({ dreamIntervalHours: 24 }); assistantMemoryDreamScheduler.getRuntime(time);
  await click('调用设置');
  const debugSwitch = document.querySelector<HTMLButtonElement>('button[role="switch"]')!;
  debugSwitch.click(); await pause();
  check(localStorage.getItem(AI_DEBUG_MODE_KEY) === 'true', 'visible switch enables shared capture preference');
  await capture('memory-debug-settings-mobile-light');
  await click('记忆');
  const coverageDay = () => document.querySelector<HTMLButtonElement>('button[data-date="2026-11-10"]');
  check(coverageDay()?.title.includes('待整理'), 'source starts unprocessed in the open calendar');
  check(coverageDay()?.querySelector('[aria-hidden="true"]')?.className.includes('h-2.5 w-2.5'), 'coverage marker is large enough to scan');
  check(await assistantMemoryDreamScheduler.runDueDream(time) === 'not_due', 'first-day no model');
  check(await assistantMemoryDreamScheduler.runDueDream(time + 86400000) === 'completed', 'automatic organization runs');
  check(assistantMemoryDreamService.listRuns()[0].changes.length === 0, 'background coverage scenario makes no memory changes');
  await pause(); await pause();
  check(coverageDay()?.title.includes('已整理 1/1'), 'background organization updates the mounted calendar after checkpoint persistence');
  check(document.body.textContent?.includes('记忆整理记录 · 1'), 'background organization updates mounted run history');
  await capture('memory-calendar-organized-mobile-light');
  window.__setMemoryDark!(true); await pause(); await capture('memory-calendar-organized-mobile-dark');
  window.__setMemoryDark!(false); await pause();
  passed.push('automatic catchup / no redundant request');
  await assistantMemoryDreamService.organizeMemory({ reason: 'manual', range: { start: '2026-11-10', end: '2026-11-10' } });
  const actualRun = assistantMemoryDreamService.listRuns()[0];
  assistantMemoryDreamService.saveRun({ ...actualRun, id: 'newest-history', startedAt: new Date().toISOString() });
  await pause();
  const historySummary = [...document.querySelectorAll('summary')].find(item => item.textContent?.startsWith('记忆整理记录'))!;
  historySummary.click(); await pause();
  const runDetails = [...document.querySelectorAll<HTMLDetailsElement>('[data-memory-run]')];
  check(runDetails.length === 3 && runDetails.every(item => !item.open), 'organizer records start individually collapsed');
  runDetails[0].querySelector('summary')!.click(); await pause();
  check(assistantMemoryDreamService.listRuns()[0].debugExchanges?.length, 'organizer keeps request snapshot with debug enabled');
  await click('查看调试');
  check(document.body.textContent?.includes('记忆整理调试'), 'history opens shared debug viewer');
  await click('完整响应体');
  await capture('memory-debug-viewer-mobile-light');
  document.querySelector<HTMLButtonElement>('.ai-chat-overlay-header button')!.click(); await pause();
  const changesBeforeClear = JSON.stringify(assistantMemoryDreamService.listRuns().map(run => run.changes));
  const debugCountBeforeClear = assistantMemoryDreamService.listRuns().reduce((count, run) => count + (run.debugExchanges?.length || 0), 0)
    + (aiChatStorageService.getSessions() as Array<{ messages?: Array<{ debugSections?: unknown[] }> }>).reduce((count, session) => count + (session.messages || []).reduce((messageCount, message) => messageCount + (message.debugSections?.length || 0), 0), 0)
    + (aiChatStorageService.getBackgroundHistory() as Array<{ debugExchange?: unknown }>).filter(entry => entry.debugExchange).length;
  await click('调用设置'); await click('清理调试缓存'); await click('确认清理'); await pause(); await pause();
  check(document.body.textContent?.includes(`已清理 ${debugCountBeforeClear} 条调试记录`), 'cache clear reports exact number of removed records');
  check(assistantMemoryDreamService.listRuns().every(run => !run.debugExchanges), 'cache clear removes all organizer request snapshots');
  check(JSON.stringify(assistantMemoryDreamService.listRuns().map(run => run.changes)) === changesBeforeClear, 'cache clear preserves change and undo history');
  await click('记忆');
  passed.push('visible debug switch / automatic capture / history debug viewer / independent cache clearing');
  check([...document.querySelectorAll('button')].filter(button => button.textContent === '撤回本次整理').length === 1, 'only latest organizer run exposes undo');
  const activeCount = service.getLibrary().entries.filter(entry => !entry.deletedAt).length;
  await click('清空记录'); await click('确认清空记录');
  check(assistantMemoryDreamService.listRuns().length === 0 && document.body.textContent?.includes('暂无整理记录'), 'clear history removes records');
  check(service.getLibrary().entries.filter(entry => !entry.deletedAt).length === activeCount, 'clear history preserves active memories');
  [...document.querySelectorAll('summary')].find(item => item.textContent?.startsWith('已删除的记忆'))!.click(); await pause();
  await click('清空回收站'); await click('确认清空回收站');
  check(!service.getLibrary().entries.some(entry => entry.deletedAt), 'trash is permanently emptied');
  check(service.getLibrary().entries.length === activeCount, 'empty trash preserves active memories');
  passed.push('collapsed organizer records / latest undo only / clear history / empty trash');
  window.__setMemoryDark!(true); await pause(); await capture('memory-directory-mobile-dark');
  await click('方面'); await capture('memory-folder-desktop-dark');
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
  check(document.querySelectorAll('[aria-label="记忆文件夹"] button').length === 4, 'home uses four canonical folders');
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

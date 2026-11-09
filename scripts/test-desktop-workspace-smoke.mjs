/**
 * @file test-desktop-workspace-smoke.mjs
 * @input Local production preview URL and verified Microsoft YaHei font
 * @output Full-app desktop/mobile navigation checks and screenshots in an isolated profile
 * @pos Test runner
 * @updated 2026-11-09: Verifies shortcut subroutes, paged month controls, masonry bounds and responsive navigation.
 */
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const url = process.argv[2] || 'http://127.0.0.1:4173/';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(url)) throw new Error('Expected a local preview origin');
const response = await fetch(url);
if (!response.ok) throw new Error(`Local preview returned HTTP ${response.status}; check its root directory`);
await access('C:/Windows/Fonts/msyh.ttc');
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-workspace-smoke-'));
const run = async (win, origin, outputDirectory) => {
  const passed = [];
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const evaluate = source => win.webContents.executeJavaScript(source);
  const check = (value, message) => { if (!value) throw new Error(message); };
  const until = async (source, message) => {
    for (let i = 0; i < 100; i++) { if (await evaluate(source)) return; await delay(100); }
    throw new Error(message);
  };
  const click = async selector => {
    check(await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`), 'Missing ' + selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await delay(250);
  };
  const capture = async name => {
    await win.webContents.insertCSS('@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif!important}');
    check(await evaluate('document.fonts.load("16px VerifiedChinese", "待办场景档案").then(() => document.fonts.check("16px VerifiedChinese", "待办场景档案"))'), 'Chinese font loaded');
    await fs.writeFile(path.join(outputDirectory, name + '.png'), (await win.webContents.capturePage()).toPNG());
  };
  await win.loadURL(origin);
  await until('Boolean(document.querySelector(".app-workspace"))', 'Application startup');
  await delay(1500);
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-root-header")).display === "none"'), 'Desktop record title hidden');
  check(await evaluate('!document.querySelector(".desktop-today-panel")'), 'Record sidebar removed');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-navigation")).scrollbarWidth === "none"'), 'Rail scrollbar hidden');
  for (const label of ['统计', '搜索', '筛选器', '画廊', '回顾总览', '原则库', '节点', 'AI助手']) {
    check(await evaluate(`Boolean(document.querySelector('.desktop-nav-tools [aria-label="${label}"]'))`), 'Shortcut ' + label);
  }
  check(await evaluate('!document.querySelector(\'.desktop-nav-tools [aria-label="领域"]\')'), 'No redundant scope shortcut');
  for (const [label, title] of [['回顾总览', '回顾总览'], ['原则库', '原则库'], ['节点', '节点']]) {
    await click(`.desktop-nav-tool[aria-label="${label}"]`);
    await until('Boolean(document.querySelector(".desktop-settings-subpage")) && !document.querySelector(".desktop-settings-groups")', label + ' opens directly');
    await until('Boolean([...document.querySelectorAll(".desktop-settings-subpage button")].some(button => button.getAttribute("aria-label") === "返回设置"))', label + ' content loaded');
    check(await evaluate(`document.body.innerText.includes(${JSON.stringify(title)})`), label + ' content');
    await click('.desktop-settings-subpage [aria-label="返回设置"]');
    await until('!document.querySelector(".desktop-settings-host")', label + ' closes back to workspace');
  }
  await click('.desktop-view-choice[aria-label="场景"]');
  await capture('desktop-scene');
  await click('.desktop-nav-tool[aria-label="画廊"]');
  await until('[...document.querySelectorAll("h1,h2")].some(el => el.textContent.trim() === "Gallery")', 'Gallery opens from Record');
  await click('.desktop-nav-item[aria-label="待办"]');
  check(await evaluate('![...document.querySelectorAll("h1,h2")].some(el => el.textContent.trim() === "Gallery")'), 'Primary navigation closes Gallery');
  await click('.desktop-nav-item[aria-label="待办"]');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-root-header")).display === "none"'), 'Desktop todo title hidden');
  await click('.desktop-view-choice[aria-label="月视图"]');
  check(await evaluate('!document.querySelector(".desktop-view-choice[aria-label=\\"批量管理标签\\"]")'), 'Todo schedule subviews hide batch management');
  await click('.desktop-view-choice[aria-label="列表"]');
  await click('.desktop-view-choice[aria-label="批量管理标签"]');
  check(await evaluate('document.body.innerText.includes("Todo Management")'), 'Todo management opens');
  win.reload(); await delay(400); await until('Boolean(document.querySelector(".app-workspace"))', 'Reload after editor');
  await click('.desktop-nav-item[aria-label="索引"]');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-root-header")).display === "none"'), 'Desktop index title hidden');
  check(await evaluate('Boolean(document.querySelector(\'.desktop-view-choice[aria-label="批量管理标签"]\'))'), 'Index management retained');
  await click('.desktop-nav-item[aria-label="档案"]');
  await click('.desktop-view-choice[aria-label="chronicle"]');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-archive-header")).display === "none"'), 'Chronicle title hidden');
  await click('.desktop-view-choice[aria-label="memoir"]');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-journal-header")).display === "none"'), 'Memoir title hidden');
  passed.push('Desktop root titles and record sidebar are removed; management and renamed archive menus remain usable');
  await click('.desktop-nav-item[aria-label="脉络"]');
  await click('.desktop-view-choice[aria-label="bento"]');
  check(await evaluate('Boolean(document.querySelector(\'.desktop-view-choice[aria-label="时间线"]\')) && !document.querySelector(\'.desktop-view-choice[aria-label="待办列表"]\')'), 'Timeline submenu labels');
  check(await evaluate('[...document.querySelectorAll(\'[aria-label="切换待办列表"]\')].some(el => el.getBoundingClientRect().width > 0)'), 'Todo list stays floating');
  await capture('desktop-bento');
  await click('.desktop-nav-item[aria-label="待办"]');
  await click('.desktop-view-choice[aria-label="月视图"]');
  await until('Boolean(document.querySelector(".desktop-month-workspace"))', 'Desktop calendar');
  await click('.desktop-month-page-label');
  check(await evaluate('document.body.innerText.includes("SELECT MONTH")'), 'Desktop month-range button opens month picker');
  await click('button[title="关闭"]');
  await click('[aria-label="显示设置"]');
  check(await evaluate('Boolean(document.querySelector(".desktop-month-display-settings"))'), 'Desktop month display settings');
  await click('[aria-label="显示设置"]');
  await delay(400); await capture('desktop-month');
  passed.push('Timeline uses 时间线/bento with a floating todo-list selector, and Todo uses a week-paged calendar with month and display controls');
  await click('.desktop-nav-toggle');
  check(await evaluate('document.querySelector(".app-workspace").dataset.navCollapsed === "true"'), 'Collapsed navigation');
  await capture('desktop-collapsed');
  win.setContentSize(1280, 720); await delay(250);
  await click('.desktop-nav-toggle');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-brand-name")).whiteSpace === "nowrap"'), 'Workspace brand does not wrap on a compact wide screen');
  check(await evaluate('document.querySelector(".desktop-brand-name").getBoundingClientRect().height <= 24 && document.querySelector(".desktop-brand-name").scrollWidth === document.querySelector(".desktop-brand-name").clientWidth'), 'Workspace brand remains one full line');
  check(await evaluate('!document.querySelector(".desktop-window-titlebar > span") || getComputedStyle(document.querySelector(".desktop-window-titlebar > span")).whiteSpace === "nowrap"'), 'Window title remains on one line');
  await click('.desktop-nav-item[aria-label="记录"]');
  check(await evaluate('document.querySelector(\'.desktop-nav-footer [aria-label="云端同步"]\').getBoundingClientRect().bottom <= innerHeight'), 'Footer remains reachable in a short window');
  await capture('desktop-short-window');
  win.setContentSize(390, 844); await delay(300);
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-navigation")).display === "none"'), 'Phone hides desktop rail');
  check(await evaluate('getComputedStyle(document.querySelector(".desktop-root-header")).display !== "none"'), 'Phone retains record title');
  check(await evaluate('getComputedStyle(document.querySelector(".mobile-navigation")).display !== "none"'), 'Phone retains bottom navigation');
  await capture('mobile-record');
  passed.push('Compact rail and short desktop windows render; phone retains its title and bottom navigation');
  console.log(JSON.stringify({ passed }, null, 2));
};
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Workspace smoke timeout'); app.exit(1); }, 60000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true,
    webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' || event.level === 3) console.error('RENDERER_ERROR=' + event.message);
  });
  try { await (${run.toString()})(win, ${JSON.stringify(url)}, __dirname); }
  catch (error) {
    console.error(error);
    console.log('PAGE_TEXT=' + await win.webContents.executeJavaScript('document.body.innerText'));
    await fs.writeFile(path.join(__dirname, 'failure.png'), (await win.webContents.capturePage()).toPNG());
    console.log('SCREENSHOTS=' + __dirname); app.exit(1); return;
  }
  console.log('SCREENSHOTS=' + __dirname); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(createRequire(import.meta.url)('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });

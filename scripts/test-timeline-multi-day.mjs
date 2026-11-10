/**
 * @file test-timeline-multi-day.mjs
 * @input Local production preview, isolated Electron profile and verified Microsoft YaHei font
 * @output Desktop/mobile interaction checks and screenshots in a temporary directory
 * @pos Test Runner
 * @updated 2026-11-10: Verifies adjustable day counts, alignment, paging, dated completion and retained Bento navigation.
 */
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const origin = process.argv[2] || 'http://127.0.0.1:4173/';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(origin)) throw new Error('Expected a local preview origin');
await access('C:/Windows/Fonts/msyh.ttc');
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-multi-day-'));

const seed = () => {
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const todos = [
    { id: 'reading', categoryId: 'work-list', title: '每日阅读', isCompleted: false, linkedCategoryId: 'work', recurrenceRule: { frequency: 'daily', interval: 1, startDate: dateKey(monday) } },
    { id: 'design', categoryId: 'work-list', title: '整理本周设计稿', isCompleted: false, linkedCategoryId: 'work', scheduledDate: dateKey(today) },
    { id: 'meeting', categoryId: 'work-list', title: '项目讨论', isCompleted: false, linkedCategoryId: 'work', deadlineDate: dateKey(today) }
  ];
  const logs = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return { id: `record-${index}`, categoryId: 'work', activityId: 'reading', startTime: day.getTime() + 9 * 3600000,
      endTime: day.getTime() + 10.5 * 3600000, duration: 5400, note: index % 2 ? '整理思路与笔记' : '阅读与写作' };
  });
  logs.push({ id: 'plan', categoryId: 'work', activityId: 'reading', linkedTodoId: 'design', isPlanned: true,
    startTime: today.getTime() + 11 * 3600000, endTime: today.getTime() + 12 * 3600000, duration: 3600, note: '完成设计初稿' });
  localStorage.setItem('lumostime_categories', JSON.stringify([{ id: 'work', name: '工作', icon: '📖', themeColor: '#6d8272', activities: [{ id: 'reading', name: '阅读', icon: '📖', color: '#6d8272' }] }]));
  localStorage.setItem('lumostime_todoCategories', JSON.stringify([{ id: 'work-list', name: '工作', icon: '📖' }]));
  localStorage.setItem('lumostime_todos', JSON.stringify(todos));
  localStorage.setItem('lumostime_logs', JSON.stringify(logs));
  localStorage.setItem('lumostime_timeline_layout', 'multi-day');
  return { today: dateKey(today), monday: dateKey(monday) };
};

const run = async (win, url, output, seedFunction) => {
  const passed = [];
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const evaluate = async source => {
    try { return await win.webContents.executeJavaScript(source); }
    catch (error) { console.error('FAILED_EVALUATION=' + source); throw error; }
  };
  const check = (condition, label) => { if (!condition) throw new Error(label); };
  const until = async (source, label) => {
    for (let i = 0; i < 100; i++) { if (await evaluate(source)) return; await delay(100); }
    throw new Error(label);
  };
  const click = async selector => {
    check(await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`), 'Missing: ' + selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await delay(150);
  };
  const count = () => evaluate('document.querySelectorAll("[data-overview-date]").length');
  const setCount = async days => {
    await click('[aria-label="展示天数"]');
    await click(`[data-select-value="${days}"]`);
    check(await count() === days, 'Changed day count ' + days);
  };
  const aligned = () => evaluate(`(() => {
    const dates = [...document.querySelectorAll('[data-overview-date]')];
    return dates.every(date => ['data-overview-column', 'data-overview-todos'].every(attribute => {
      const bounds = document.querySelector('[' + attribute + '="' + date.dataset.overviewDate + '"]').getBoundingClientRect();
      const header = date.getBoundingClientRect();
      return Math.abs(bounds.left - header.left) < 1 && Math.abs(bounds.width - header.width) < 1;
    }));
  })()`);
  const capture = async name => {
    await win.webContents.insertCSS('@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif!important}');
    check(await evaluate('document.fonts.load("16px VerifiedChinese", "多日视图每日阅读").then(() => document.fonts.check("16px VerifiedChinese", "多日视图每日阅读"))'), 'Verified Chinese font');
    await fs.writeFile(path.join(output, name + '.png'), (await win.webContents.capturePage()).toPNG());
  };
  const showNine = async () => { await evaluate('document.querySelector("[data-overview-scroll]").scrollTop = 8 * 88'); await delay(100); };
  await win.loadURL(url);
  await until('Boolean(document.querySelector(".app-workspace"))', 'Initial app startup');
  const dates = await evaluate(`(${seedFunction})()`);
  await win.webContents.reload();
  await until('Boolean(document.querySelector(".desktop-nav-item[aria-label=脉络]"))', 'Reloaded app startup');
  await click('.desktop-nav-item[aria-label="脉络"]');
  await until('Boolean(document.querySelector("[data-timeline-overview]"))', 'Default multi-day layout');
  check(await count() === 7, 'Desktop default seven days');
  check(await aligned(), 'Default header/todo/time alignment');
  check(await evaluate('document.querySelector(".calendar-widget-toolbar").parentElement.children.length === 1'), 'Old calendar date strip removed');
  await showNine();
  await capture('desktop-default-seven');
  passed.push('Desktop defaults to seven aligned day columns with a toolbar-only calendar header');

  const sourceTop = await evaluate('document.querySelector("[data-overview-column] [data-schedule-block]").getBoundingClientRect().top');
  await evaluate('document.querySelector("[data-overview-scroll]").scrollTop += 100');
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-column] [data-schedule-block]').getBoundingClientRect().top - ${sourceTop} + 100) < 1`), 'Shared vertical scrolling');
  const oldHeight = await evaluate('document.querySelector("[data-overview-column] [data-schedule-block]").getBoundingClientRect().height');
  await click('[aria-label="放大时间轴"]');
  check(await evaluate(`document.querySelector('[data-overview-column] [data-schedule-block]').getBoundingClientRect().height > ${oldHeight}`), 'Shared zoom');
  check(await evaluate('new Set([...document.querySelectorAll("[data-overview-column]")].map(column => column.getBoundingClientRect().height)).size === 1'), 'Equal zoomed day heights');
  await click('[aria-label="缩小时间轴"]');
  await click(`[data-overview-todos="${dates.monday}"] [aria-label="标记为已完成：每日阅读"]`);
  await until(`Boolean(document.querySelector('[data-overview-todos="${dates.monday}"] [aria-label="标记为未完成：每日阅读"]'))`, 'Explicit recurring completion date');
  check(await evaluate('document.querySelectorAll(\'[data-overview-todos] [aria-label="标记为未完成：每日阅读"]\').length === 1'), 'Other occurrences remain active');
  passed.push('Shared scrolling/zoom and completion for the selected recurring occurrence');

  await showNine();
  await click('[data-log-id="plan"]');
  await until('Boolean(document.querySelector("[aria-label=计划操作]"))', 'Plan actions open');
  await delay(300);
  await click('[aria-label="关闭计划操作"]');
  await setCount(5);
  check(await evaluate('localStorage.getItem("lumostime_timeline_desktop_days") === "5"'), 'Desktop saved count');
  const firstDate = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  await click('[aria-label="后5日"]');
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate !== ${JSON.stringify(firstDate)}`), 'Custom page navigation');
  await click('[aria-label="前5日"]');
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === ${JSON.stringify(firstDate)}`), 'Page round trip');
  await setCount(14);
  check(await evaluate('document.querySelector("[data-overview-horizontal]").scrollWidth > document.querySelector("[data-overview-horizontal]").clientWidth'), 'Fourteen readable columns scroll horizontally');
  await evaluate('document.querySelector("[data-overview-horizontal]").scrollLeft = 300');
  check(await aligned(), 'Horizontal scrolling preserves alignment');
  passed.push('Plan actions, custom paging and fourteen-day horizontal alignment');

  win.setContentSize(390, 844);
  await until('document.querySelectorAll("[data-overview-date]").length === 3', 'Mobile default three days');
  await showNine();
  check(await aligned(), 'Mobile alignment');
  check(await evaluate('Math.abs(document.querySelector("[data-overview-scroll] > div > div").getBoundingClientRect().left - document.querySelector("[data-overview-horizontal]").getBoundingClientRect().left) < 1'), 'Time ruler resets after switching to fewer days');
  check(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'No page-wide horizontal overflow');
  await capture('mobile-default-three');
  await setCount(7);
  await showNine();
  win.webContents.debugger.attach('1.3');
  for (let index = 0; index < 9; index++) {
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: index === 0 ? 'touchStart' : 'touchMove',
      touchPoints: [{ x: 340 - index * 28, y: 600, id: 1 }]
    });
    await delay(30);
  }
  await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until('document.querySelector("[data-overview-horizontal]").scrollLeft > 50', 'Native horizontal touch panning');
  check(await aligned(), 'Touch panning preserves header/todo/time alignment');
  check(await evaluate('Math.abs(document.querySelector("[data-overview-scroll] > div > div").getBoundingClientRect().left - document.querySelector("[data-overview-horizontal]").getBoundingClientRect().left) < 1'), 'Time ruler stays visible during horizontal panning');
  await setCount(3);
  await setCount(2);
  check(await evaluate('localStorage.getItem("lumostime_timeline_mobile_days") === "2"'), 'Mobile saved count');
  await capture('mobile-custom-two');
  win.setContentSize(1440, 900);
  await until('document.querySelectorAll("[data-overview-date]").length === 14', 'Desktop count restored on resize');
  await setCount(5);
  await showNine();
  await capture('desktop-custom-five');
  await click('.desktop-view-choice[aria-label="bento"]');
  check(await evaluate('!document.querySelector("[data-timeline-overview]") && Boolean(document.querySelector("section[aria-label=全天时间轴]"))'), 'Existing Bento still renders');
  await click('.desktop-view-choice[aria-label="多日视图"]');
  await click('.desktop-nav-item[aria-label="脉络"]');
  check(await evaluate('!document.querySelector("[data-timeline-overview]")'), 'Navigation cycles multi-day to timeline');
  await click('.desktop-nav-item[aria-label="脉络"]');
  await click('.desktop-nav-item[aria-label="脉络"]');
  check(await count() === 5, 'Navigation cycles back to multi-day with preference');
  passed.push('Mobile defaults to three days; native horizontal touch keeps the ruler and columns aligned; custom counts persist independently; existing layouts remain reachable');
  console.log(JSON.stringify({ passed }, null, 2));
};

await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Multi-day smoke timeout'); app.exit(1); }, 60000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true,
    webPreferences: { backgroundThrottling: false, offscreen: true } });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' || event.level === 3) console.error('RENDERER_ERROR=' + event.message);
  });
  try { await (${run.toString()})(win, ${JSON.stringify(origin)}, __dirname, ${JSON.stringify(seed.toString())}); }
  catch (error) { console.error(error); await fs.writeFile(path.join(__dirname, 'failure.png'), (await win.webContents.capturePage()).toPNG()); console.log('SCREENSHOTS=' + __dirname); app.exit(1); return; }
  console.log('SCREENSHOTS=' + __dirname); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(createRequire(import.meta.url)('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });

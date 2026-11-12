/**
 * @file test-timeline-multi-day.mjs
 * @input Local production preview, isolated Electron profile and verified Chinese font
 * @output Desktop/mobile calendar, compact agenda, review and native time-editing checks plus screenshots
 * @pos Test Runner
 * @updated 2026-11-12: Covers the two-band view, header calendar/day presets, ghost/solid review markers and transparent gutters.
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
  const key = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const todos = [
    { id: 'reading', categoryId: 'work-list', title: '每日阅读', isCompleted: false, linkedCategoryId: 'work', recurrenceRule: { frequency: 'daily', interval: 1, startDate: key(monday) } },
    { id: 'design', categoryId: 'work-list', title: '整理本周设计稿并核对全部交互细节以及手机桌面两端的显示效果', isCompleted: false, linkedCategoryId: 'work', scheduledDate: key(today) },
    { id: 'meeting', categoryId: 'work-list', title: '项目讨论', isCompleted: false, linkedCategoryId: 'work', deadlineDate: key(today) }
  ];
  const logs = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday); date.setDate(monday.getDate() + index);
    return { id: `record-${index}`, categoryId: 'work', activityId: 'reading', startTime: date.getTime() + 9 * 3600000, endTime: date.getTime() + 10.5 * 3600000, duration: 5400, note: index % 2 ? '整理思路与笔记' : '阅读与写作' };
  });
  logs.push({ id: 'plan', categoryId: 'work', activityId: 'reading', linkedTodoId: 'design', isPlanned: true, startTime: today.getTime() + 11 * 3600000, endTime: today.getTime() + 12 * 3600000, duration: 3600, note: '完成设计初稿' });
  localStorage.setItem('lumostime_categories', JSON.stringify([{ id: 'work', name: '工作', icon: '📖', themeColor: '#6d8272', activities: [{ id: 'reading', name: '阅读', icon: '📖', color: '#6d8272' }] }]));
  localStorage.setItem('lumostime_todoCategories', JSON.stringify([{ id: 'work-list', name: '工作', icon: '📖' }]));
  localStorage.setItem('lumostime_todos', JSON.stringify(todos));
  localStorage.setItem('lumostime_logs', JSON.stringify(logs));
  localStorage.setItem('lumostime_timeline_layout', 'multi-day');
  return { today: key(today), monday: key(monday), sunday: key(sunday), monthEnd: key(monthEnd), nextMonth: key(nextMonth) };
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
    for (let index = 0; index < 100; index++) { if (await evaluate(source)) return; await delay(100); }
    throw new Error(label);
  };
  const click = async selector => {
    check(await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`), 'Missing: ' + selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await delay(150);
  };
  const point = selector => evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  const mouseAt = (type, value) => win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...value, button: 'left', clickCount: 1 });
  const drag = async (selector, delta, hold) => {
    const start = await point(selector); await mouseAt('mousePressed', start); await delay(hold);
    for (let step = 1; step <= 4; step++) { await mouseAt('mouseMoved', { x: start.x, y: start.y + delta * step / 4 }); await delay(30); }
    await mouseAt('mouseReleased', { x: start.x, y: start.y + delta }); await delay(150);
  };
  const count = () => evaluate('document.querySelectorAll("[data-overview-date]").length');
  const openCalendar = () => click('[aria-label="选择日期与展示天数"]');
  const setCount = async days => {
    await openCalendar(); await click(`[data-overview-day-count="${days}"]`); await click('[aria-label="关闭日期选择"]');
    check(await count() === days, 'Calendar changes visible day count to ' + days);
  };
  const jump = async date => {
    await openCalendar(); await click(`[data-overview-calendar-date="${date}"]`);
    await until(`Boolean(document.querySelector('[data-overview-date="${date}"][data-overview-selected=true]'))`, 'Calendar jumps to ' + date);
  };
  const today = async () => {
    await evaluate('[...document.querySelectorAll("[data-overview-navigation] button")].find(button => button.textContent === "今天").click()'); await delay(150);
  };
  const showNine = async () => { await evaluate('document.querySelector("[data-overview-scroll]").scrollTop = 8 * 88'); await delay(150); };
  const aligned = () => evaluate(`(() => {
    return [...document.querySelectorAll('[data-overview-date]')].every(date => ['data-overview-column', 'data-overview-todos'].every(attribute => {
      const bounds = document.querySelector('[' + attribute + '="' + date.dataset.overviewDate + '"]').getBoundingClientRect();
      const header = date.getBoundingClientRect(); return Math.abs(bounds.left - header.left) < 1 && Math.abs(bounds.width - header.width) < 1;
    }));
  })()`);
  const capture = async name => {
    await until('!document.body.innerText.includes("正在加载本地数据")', 'Data ready'); await delay(650);
    await win.webContents.insertCSS('@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif!important}');
    check(await evaluate('document.fonts.load("16px VerifiedChinese", "日期新建日回顾").then(() => document.fonts.check("16px VerifiedChinese", "日期新建日回顾"))'), 'Verified Chinese font');
    await fs.writeFile(path.join(output, name + '.png'), (await win.webContents.capturePage()).toPNG());
  };
  const openReview = async (date, kind) => {
    await click(`[data-overview-review="${date}"] [data-review-kind="${kind}"]`);
    await until(`document.querySelector('header h1')?.innerText.includes('${{ daily: 'Daily Review', weekly: 'Weekly Review', monthly: 'Monthly Review' }[kind]}')`, kind + ' review opens');
    await click('header button'); await until('Boolean(document.querySelector("[data-timeline-overview]"))', 'Returns from review');
    check(await evaluate(`document.querySelector('[data-overview-review="${date}"] [data-review-kind="${kind}"]').dataset.reviewExists === 'true'`), 'Created review switches to solid book');
  };

  await win.loadURL(url); await until('Boolean(document.querySelector(".app-workspace"))', 'App startup');
  const dates = await evaluate(`(${seedFunction})()`); win.webContents.reload();
  await until('Boolean(document.querySelector(".desktop-nav-item[aria-label=脉络]"))', 'Reloaded app');
  await click('.desktop-nav-item[aria-label="脉络"]'); await until('Boolean(document.querySelector("[data-timeline-overview]"))', 'Multi-day renders');
  await until('!document.body.innerText.includes("正在加载本地数据")', 'Initial data ready');
  win.webContents.debugger.attach('1.3');
  check(await count() === 7 && await aligned(), 'Desktop has seven aligned columns');
  check(await evaluate('!document.querySelector("[data-overview-toolbar]") && !document.querySelector("[data-overview-check-band]") && !document.querySelector(\'[aria-label="展示天数"]\') && document.querySelectorAll("[data-overview-divider]").length === 1'), 'No extra range toolbar, dropdown or daily-check band');
  check(await evaluate('[...document.querySelectorAll("[data-overview-gutter]")].every(element => getComputedStyle(element).backgroundColor === "rgba(0, 0, 0, 0)")'), 'All left gutters are transparent');
  check(await evaluate('[...document.querySelectorAll("[data-overview-todo-row]")].every(element => element.getBoundingClientRect().height <= 20.1)'), 'Todos occupy single compact rows');
  check(await evaluate('[...document.querySelectorAll("[data-overview-todo-title]")].some(element => getComputedStyle(element).whiteSpace === "nowrap" && getComputedStyle(element).textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth)'), 'Long todo titles truncate with ellipsis');
  check(await evaluate(`document.querySelector('[data-overview-review="${dates.monday}"] [data-review-kind="daily"]').dataset.reviewExists === 'false'`), 'Missing review uses a ghost book');
  await showNine(); await capture('desktop-seven-days');
  const agendaHeight = await evaluate('document.querySelector("[data-overview-agenda]").clientHeight');
  await drag('[data-overview-divider]', 30, 30);
  check(await evaluate(`Math.abs(document.querySelector('[data-overview-agenda]').clientHeight - ${agendaHeight}) <= 1`), 'Short separator gesture does not resize');
  await drag('[data-overview-divider]', 30, 430);
  check(await evaluate(`document.querySelector('[data-overview-agenda]').clientHeight > ${agendaHeight} + 20`), 'Long press resizes agenda against timeline');
  await openReview(dates.monday, 'daily'); await openReview(dates.sunday, 'weekly');
  await jump(dates.monthEnd); await openReview(dates.monthEnd, 'monthly');
  await openCalendar(); await click('[aria-label="下个月"]');
  await click(`[data-overview-calendar-date="${dates.nextMonth}"]`);
  check(await evaluate(`Boolean(document.querySelector('[data-overview-date="${dates.nextMonth}"]'))`), 'Month navigation chooses another month');
  await today(); check(await evaluate(`Boolean(document.querySelector('[data-overview-date="${dates.today}"]'))`), 'Today returns to current date');
  await openCalendar(); await capture('desktop-calendar'); await click('[aria-label="关闭日期选择"]');
  passed.push('Single-line agendas, period-specific ghost/solid reviews, transparent gutters and header calendar navigation');

  await showNine(); const recordPoint = await point('[data-log-id="record-0"]');
  await mouseAt('mousePressed', recordPoint); await mouseAt('mouseReleased', recordPoint);
  await until('Boolean(document.querySelector(".record-detail-modal"))', 'Record click opens existing detail');
  await click('.record-detail-modal-header button'); await until('!document.querySelector(".record-detail-modal")', 'Detail closes');
  await mouseAt('mousePressed', recordPoint); await delay(620); await mouseAt('mouseReleased', recordPoint);
  await until('Boolean(document.querySelector(\'[data-log-id="record-0"] [aria-label="调整结束时间"]\'))', 'Long press enters existing time editing');
  const blockHeight = await evaluate('document.querySelector(\'[data-log-id="record-0"]\').getBoundingClientRect().height');
  await drag('[data-log-id="record-0"] [aria-label="调整结束时间"]', 25, 30);
  check(await evaluate(`document.querySelector('[data-log-id="record-0"]').getBoundingClientRect().height > ${blockHeight} + 10`), 'Time resize commits');
  await mouseAt('mousePressed', { x: 15, y: 350 }); await mouseAt('mouseReleased', { x: 15, y: 350 }); await delay(350);
  await openReview(dates.monday, 'daily'); await showNine();
  await click(`[data-overview-todos="${dates.monday}"] [aria-label="标记为已完成：每日阅读"]`);
  check(await evaluate('document.querySelectorAll(\'[data-overview-todos] [aria-label="标记为未完成：每日阅读"]\').length === 1'), 'Recurring completion only affects clicked date');
  await click('[data-log-id="plan"]'); await until('Boolean(document.querySelector("[aria-label=计划操作]"))', 'Existing plan actions open');
  await delay(300); await click('[aria-label="关闭计划操作"]');
  passed.push('Unchanged Bento details, native long-press/time resizing, planned-block actions and dated todo completion');

  await setCount(5); const firstDate = await evaluate('document.querySelector("[data-overview-date]").dataset.overviewDate');
  await click('[aria-label="后5日"]'); await click('[aria-label="前5日"]');
  check(await evaluate(`document.querySelector('[data-overview-date]').dataset.overviewDate === '${firstDate}'`), 'Paging returns to the selected range');
  await setCount(14); await evaluate('document.querySelector("[data-overview-horizontal]").scrollLeft = 300');
  check(await aligned(), 'Wide multi-day rows stay aligned');
  win.setContentSize(390, 844); await until('document.querySelectorAll("[data-overview-date]").length === 3', 'Phone default three days');
  await showNine(); check(await aligned(), 'Phone agenda/time alignment'); await capture('mobile-three-days');
  await openCalendar(); await capture('mobile-calendar'); await click('[aria-label="关闭日期选择"]');
  for (const expected of ['timeline', 'timeline-todo', 'multi-day', 'timeline', 'timeline-todo', 'multi-day']) {
    const nav = await point('.mobile-navigation [data-navigation-key="timeline"]');
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...nav, id: 1 }] }); await delay(40);
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(`document.querySelector('.mobile-navigation [data-navigation-key="timeline"]').dataset.timelineLayout === '${expected}'`, 'Phone cycles to ' + expected); await delay(320);
  }
  await setCount(7); await showNine();
  for (let index = 0; index < 9; index++) {
    await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: index === 0 ? 'touchStart' : 'touchMove', touchPoints: [{ x: 340 - index * 28, y: 600, id: 1 }] }); await delay(30);
  }
  await win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until('document.querySelector("[data-overview-horizontal]").scrollLeft > 50', 'Phone pans wider ranges');
  check(await aligned(), 'Touch panning preserves alignment');
  await setCount(2); check(await evaluate('localStorage.getItem("lumostime_timeline_mobile_days") === "2"'), 'Phone count saved');
  await setCount(3); win.setContentSize(320, 640); await delay(300); await showNine();
  check(await evaluate('document.documentElement.scrollWidth <= window.innerWidth && document.querySelector("[data-overview-navigation]").getBoundingClientRect().right <= window.innerWidth'), 'Header fits narrow phone');
  await capture('mobile-narrow'); win.setContentSize(1440, 900);
  await until('document.querySelectorAll("[data-overview-date]").length === 14', 'Desktop count is independent');
  await setCount(5); await showNine(); await capture('desktop-five-days');
  passed.push('Calendar day presets, independent device ranges, phone three-way taps, horizontal touch panning and 320px layout');
  console.log(JSON.stringify({ passed }, null, 2));
};

await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Multi-day smoke timeout'); app.exit(1); }, 90000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, webPreferences: { backgroundThrottling: false, offscreen: true } });
  win.webContents.on('console-message', event => { if (event.level === 'error' || event.level === 3) console.error('RENDERER_ERROR=' + event.message); });
  try { await (${run.toString()})(win, ${JSON.stringify(origin)}, __dirname, ${JSON.stringify(seed.toString())}); }
  catch (error) { console.error(error); await fs.writeFile(path.join(__dirname, 'failure.png'), (await win.webContents.capturePage()).toPNG()); console.log('SCREENSHOTS=' + __dirname); app.exit(1); return; }
  console.log('SCREENSHOTS=' + __dirname); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(createRequire(import.meta.url)('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); process.exitCode = 1; });

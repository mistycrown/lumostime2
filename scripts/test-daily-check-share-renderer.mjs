/**
 * @file test-daily-check-share-renderer.mjs
 * @input Actual overview/detail/share views, production CSS and synthetic daily-review/log records
 * @output Renderer assertions, preview screenshots and real PNG exports in a temporary directory
 * @pos Test Runner
 * @updated 2026-11-15: Verifies paper layouts, metric eligibility, month boundaries and saving on mobile/desktop.
 * @updated 2026-11-15: Verifies individual detail sharing, Song typography and removal of paper-grain controls.
 */
import { createRequire } from 'node:module';
import { access, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const { build } = require('esbuild');
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-daily-share-'));
await access('C:/Windows/Fonts/simsun.ttc');
await build({
  stdin: { resolveDir: root, loader: 'tsx', contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { DailyCheckOverviewView } from './src/views/DailyCheckOverviewView';
import { DailyCheckDetailView } from './src/views/DailyCheckDetailView';
import { DailyCheckShareView } from './src/views/DailyCheckShareView';
import { DailyCheckShareCard } from './src/components/ShareCard/DailyCheckShareCard';
import { getDailyCheckMonthHistory } from './src/utils/dailyCheckStatsUtils';
import { runRegisteredHardwareBackHandler } from './src/utils/hardwareBackHandlerStack';
const root = createRoot(document.getElementById('root'));
const wait = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
const check = (condition, message) => { if (!condition) throw new Error(message); };
const until = async (condition, message) => { for (let i = 0; i < 150; i++) { if (condition()) return; await wait(); } throw new Error(message); };
const button = name => [...(document.querySelector('.daily-check-share-view') || document).querySelectorAll('button')].find(node => node.textContent === name || node.getAttribute('aria-label') === name);
const manual = { id: 'manual', content: '每日阅读', type: 'manual', manualMode: 'binary', isCompleted: false };
const config = { filterExpression: '专注', operator: '>=', targetValue: 90 };
const duration = { id: 'duration', content: '专注时长', type: 'auto', isCompleted: false, autoConfig: { ...config, comparisonType: 'duration' } };
const time = { id: 'time', content: '早起时刻', type: 'auto', isCompleted: false, autoConfig: { ...config, comparisonType: 'earliestStart', operator: '<=', targetValue: 480 } };
const count = { id: 'count', content: '记录次数', type: 'auto', isCompleted: false, autoConfig: { ...config, comparisonType: 'count' } };
const night = { id: 'night', content: '按时入睡', type: 'auto', isCompleted: false, autoConfig: { ...config, comparisonType: 'nightEarliestStart', operator: '<=', targetValue: 1440 } };
const items = [manual, duration, time, count, night];
const checkTemplates = [{ id: 'group', title: '日课', enabled: true, isDaily: true, order: 0, items }];
const dailyReviews = Array.from({ length: 31 }, (_, index) => ({ id: 'review-' + index, date: '2026-08-' + String(index + 1).padStart(2, '0'), checkItems: items.map(item => ({ ...item, isCompleted: item.id === 'manual' && index % 2 === 0 })) }));
const logs = [
  { id: 'log', categoryId: 'reading', activityId: 'books', note: '专注', startTime: new Date(2026, 7, 1, 7, 30).getTime(), endTime: new Date(2026, 7, 1, 8, 45).getTime(), duration: 4500 },
  { id: 'night-log', categoryId: 'reading', activityId: 'books', note: '专注', startTime: new Date(2026, 8, 1, 1, 30).getTime(), endTime: new Date(2026, 8, 1, 7, 30).getTime(), duration: 21600 }
];
const filterContext = { categories: [], scopes: [], todos: [], todoCategories: [] };
const passed = [];
let downloaded, toast;
const click = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function() { downloaded = this.href; };
const props = { item: manual, checkTemplates, dailyReviews, logs, filterContext, currentDate: new Date(2026, 7, 31), onBack: () => {}, onToast: (type, message) => { toast = { type, message }; } };
const capture = async name => { window.__capture = name; await until(() => !window.__capture, 'Screenshot timeout'); };
const mountDetail = itemId => root.render(<DailyCheckDetailView key={itemId} {...filterContext} itemId={itemId} checkTemplates={checkTemplates} reviewTemplates={[]} dailyReviews={dailyReviews} logs={logs} currentDate={props.currentDate} onBack={() => {}} onUpdateDailyReview={() => {}} onRecalculate={() => {}} onToast={props.onToast} />);
const selectItem = async id => { mountDetail(id); await until(() => button('分享日课'), 'Detail did not render'); button('分享日课').click(); await until(() => button('保存日课卡片'), 'Detail share entry failed'); };
const save = async name => {
  downloaded = null; toast = null;
  await until(() => !button('保存日课卡片').disabled, 'Save unavailable');
  button('保存日课卡片').click();
  await until(() => { if (toast?.type === 'error') throw new Error(toast.message); return downloaded && toast?.type === 'success'; }, 'PNG export timeout');
  const image = new Image(); image.src = downloaded; await image.decode();
  window.__exports = { ...window.__exports, [name]: downloaded };
  check(image.naturalWidth === 1470 && image.naturalHeight === 1920, 'Incorrect PNG dimensions');
  const canvas = document.createElement('canvas'); canvas.width = 1470; canvas.height = 1920;
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
  const paper = context.getImageData(735, 30, 1, 1).data;
  check(paper[0] > 230 && paper[1] > 230 && paper[2] > 220, 'Paper background missing');
  if (name === 'stamp') {
    // August 1, 2026 is Saturday: first completed stamp sits in column 6.
    const pixels = context.getImageData((71 + 5 * 58) * 3 - 15, 254 * 3 - 15, 30, 30).data;
    let inkPixels = 0;
    for (let index = 0; index < pixels.length; index += 4) if (pixels[index + 2] > pixels[index] + 25 && pixels[index] < 130) inkPixels++;
    check(inkPixels > 450, 'SVG mask lost the completed ink stamp: ' + inkPixels);
  }
  window.__exports = { ...window.__exports, [name]: downloaded };
};
async function run() {
  root.render(<DailyCheckOverviewView {...filterContext} checkTemplates={checkTemplates} dailyReviews={dailyReviews} logs={logs} currentDate={props.currentDate} onOpenDetail={mountDetail} onBack={() => {}} />);
  await until(() => button('查看每日阅读详情'), 'Overview did not render');
  check(!button('分享日课'), 'Overview still has global sharing');
  button('查看每日阅读详情').click(); await until(() => button('分享日课'), 'Detail did not render');
  button('上个月').click(); await wait(); button('分享日课').click(); await until(() => button('保存日课卡片'), 'Detail share entry failed');
  check(document.querySelector('svg[role="img"]').getAttribute('aria-label').includes('2026.07'), 'Sharing does not preserve the detail month');
  button('返回日课详情').click(); await wait(); check(document.querySelector('h1')?.textContent === manual.content, 'Sharing does not return to the same detail');
  button('下个月').click(); await wait(); button('分享日课').click(); await until(() => button('保存日课卡片'), 'Detail sharing did not reopen');
  check(!document.querySelector('[aria-label="选择分享日课"]'), 'Single-check sharing still allows switching items');
  check(!document.querySelector('[aria-label="纸张纹理"]') && document.querySelectorAll('.daily-check-share-view input[type="range"]').length === 1, 'Paper-grain setting is still present');
  const title = document.querySelector('svg[role="img"] text');
  check(title.getAttribute('font-family').startsWith('"Noto Serif SC"') && !title.getAttribute('font-family').includes('Noto Sans'), 'Card title is not using the default Song font');
  check(button('时间档案').disabled, 'Manual check enables ledger');
  await save('stamp'); await capture('stamp-mobile');
  for (const layout of ['周次考勤卡', '月度统计票据']) { button(layout).click(); await wait(); await save(layout === '周次考勤卡' ? 'punch' : 'receipt'); await capture(layout === '周次考勤卡' ? 'punch-mobile' : 'receipt-mobile'); }
  check(document.querySelector('svg[role="img"]').textContent.includes('52%'), 'Receipt completion rate is not 16/31');
  passed.push('Only individual details open sharing; selected month and return navigation survive; Song typography and a single grain control replace sans/paper controls');
  passed.push('Three general layouts export at 1470×1920 with real completion totals and stamp pixels');
  await selectItem('duration'); check(!button('时间档案').disabled, 'Duration ledger disabled'); button('时间档案').click(); await wait();
  let svg = document.querySelector('svg[role="img"]');
  check(svg.textContent.includes('时长') && svg.textContent.includes('1h 15m') && !svg.textContent.includes('时间戳'), 'Duration ledger does not use actual below-target duration');
  await save('duration'); await capture('duration-mobile');
  await selectItem('time'); button('时间档案').click(); await wait();
  svg = document.querySelector('svg[role="img"]');
  check(svg.textContent.includes('时刻') && svg.textContent.includes('07:30'), 'Clock ledger does not use actual time');
  await save('time'); await capture('time-mobile');
  await selectItem('count'); check(button('时间档案').disabled && button('印章月历').getAttribute('aria-pressed') === 'true', 'Changing to count retains illegal ledger');
  await selectItem('manual'); check(button('时间档案').disabled, 'Manual check enables ledger after item switching');
  passed.push('Ledger eligibility follows automatic duration/time types; actual below-target metrics survive and invalid switches reset layout');
  button('上个月').click(); await wait(); check(document.querySelector('svg[role="img"]').getAttribute('aria-label').includes('2026.07'), 'Previous month fails');
  button('月度统计票据').click(); await wait(); check(document.querySelector('svg[role="img"]').textContent.includes('0%'), 'Missing reviews fabricate records');
  button('下个月').click(); await wait(); button('朱砂红').click(); await wait();
  check(document.querySelector('svg[role="img"] [fill="#985746"]'), 'Ink selection does not update SVG');
  for (const date of [new Date(2024, 1, 1), new Date(2026, 1, 1), new Date(2026, 7, 1)]) {
    const history = getDailyCheckMonthHistory({ itemId: manual.id, anchorDate: date, checkTemplates, dailyReviews, logs, filterContext });
    for (const layout of ['stamp', 'punch', 'receipt']) {
      root.render(<DailyCheckShareCard item={manual} month={date} history={history} layout={layout} ink="#31528A" createdAt={date} />); await wait();
      check(document.querySelector('svg[role="img"]') && !document.body.textContent.includes('NaN'), 'Month geometry fails');
    }
  }
  passed.push('Month navigation, empty months, ink switching, leap February and six-week August render correctly');
  root.render(<DailyCheckShareView key="night" {...props} item={night} currentDate={new Date(2026, 8, 1)} />); await until(() => button('保存日课卡片'), 'Night sharing did not render');
  check(document.querySelector('svg[role="img"]').getAttribute('aria-label').includes('2026.08'), 'Night check loses previous-night month');
  button('时间档案').click(); await wait();
  check(document.querySelector('svg[role="img"]').textContent.includes('01:30 次日'), 'Night ledger loses next-day clock labeling');
  await save('night');
  passed.push('Night-earliest checks retain previous-night ownership across month boundaries');
  let closed = false;
  root.render(<DailyCheckShareView key="hardware-back" {...props} onBack={() => { closed = true; }} />); await wait();
  check(runRegisteredHardwareBackHandler() && closed, 'Hardware back does not close sharing');
  button('周次考勤卡').click(); await wait(); await capture('punch-desktop');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Share page overflows horizontally');
  passed.push('Hardware back closes sharing; mobile and desktop layouts stay within the viewport');
  HTMLAnchorElement.prototype.click = click;
  window.__result = { passed };
}
run().catch(error => { window.__result = { passed, error: error.stack || String(error) }; });
` },
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' },
  plugins: [{ name: 'isolated-overview-icons', setup(builder) {
    builder.onResolve({ filter: /\/IconRenderer$/ }, args => ({ path: args.path, namespace: 'daily-share-icons' }));
    builder.onLoad({ filter: /.*/, namespace: 'daily-share-icons' }, () => ({ contents: 'export const IconRenderer = () => null;', loader: 'js' }));
  } }]
});
const css = (await readdir(path.join(root, 'dist/assets'))).filter(file => file.endsWith('.css'));
await writeFile(path.join(directory, 'test.css'), (await Promise.all(css.map(file => readFile(path.join(root, 'dist/assets', file), 'utf8')))).join('\n'), 'utf8');
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="test.css"><style>@font-face{font-family:"Noto Serif SC";src:local("SimSun");font-weight:100 900}body{font-family:"Noto Serif SC",SimSun,serif}</style><body><div id="root" style="height:100vh"></div><script src="test.js"></script></body></html>', 'utf8');
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = pathname.startsWith('/fonts/') ? path.join(root, 'public', pathname) : path.join(directory, pathname === '/' ? 'index.html' : pathname);
    const data = await readFile(file);
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.woff') ? 'font/woff' : 'text/html; charset=utf-8');
    response.end(data);
  } catch { response.writeHead(404); response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => app.exit(1), 60000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, width: 390, height: 844, webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  window.webContents.on('console-message', (_event, level, message) => { if (level >= 2) console.error(message); });
  await window.loadURL(${JSON.stringify(url)});
  let result;
  for (let i = 0; i < 600; i++) {
    const capture = await window.webContents.executeJavaScript('window.__capture');
    if (capture) {
      if (capture.endsWith('desktop')) window.setSize(1100, 900);
      await new Promise(resolve => setTimeout(resolve, 180));
      await fs.writeFile(path.join(__dirname, capture + '.png'), (await window.webContents.capturePage()).toPNG());
      await window.webContents.executeJavaScript('window.__capture = null');
    }
    result = await window.webContents.executeJavaScript('window.__result');
    if (result) break;
    await new Promise(resolve => setTimeout(resolve, 70));
  }
  const exports = await window.webContents.executeJavaScript('window.__exports || {}');
  for (const [name, value] of Object.entries(exports)) await fs.writeFile(path.join(__dirname, name + '-export.png'), Buffer.from(value.split(',')[1], 'base64'));
  console.log(JSON.stringify({ ...result, directory: __dirname }, null, 2));
  app.exit(result && !result.error ? 0 : 1);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { server.close(); process.exitCode = code ?? 1; });
child.on('error', error => { server.close(); console.error(error); process.exitCode = 1; });

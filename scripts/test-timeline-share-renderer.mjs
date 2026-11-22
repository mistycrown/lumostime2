/**
 * @file test-timeline-share-renderer.mjs
 * @input Actual timeline share view, production CSS, bundled fonts and synthetic daily records
 * @output Renderer assertions, screenshots and real PNG exports in a temporary directory
 * @pos Test Runner
 * @updated 2026-11-22: Verifies the dual-track layout has no hover effect and the block layout keeps only the inline sleep fold icon.
 * @updated 2026-11-22: Verifies treemap labels follow the rendered tile size.
 * @updated 2026-11-21: Verifies the five workshop layouts, light paper, tag colors and color sequences.
 * @updated 2026-11-18: Verifies both templates, daily boundaries, long images and return navigation.
 * @updated 2026-11-18: Covers terminal/spine layouts, theme backgrounds and real goal progress.
 * @updated 2026-11-18: Checks exported progress ink stays within its brackets.
 */
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-timeline-share-'));
await require('esbuild').build({
  stdin: { resolveDir: root, loader: 'tsx', contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TimelineShareView } from './src/views/TimelineShareView';
import { buildTimelineShareData, getTimelineExportLogs } from './src/utils/timelineShare';
import { runRegisteredHardwareBackHandler } from './src/utils/hardwareBackHandlerStack';
const root = createRoot(document.getElementById('root'));
localStorage.setItem('lumostime_ui_icon_theme', 'plant');
const wait = (ms = 70) => new Promise(resolve => setTimeout(resolve, ms));
const check = (condition, message) => { if (!condition) throw new Error(message); };
const until = async (condition, message) => { for (let i = 0; i < 300; i++) { if (condition()) return; await wait(); } throw new Error(message); };
const button = name => [...document.querySelectorAll('button')].find(node => node.textContent === name || node.getAttribute('aria-label') === name);
const capture = async name => { window.__capture = name; await until(() => !window.__capture, 'Screenshot timeout'); };
const date = new Date(2026, 10, 18);
const at = (h, m) => new Date(2026, 10, 18, h, m).getTime();
const makeLog = (id, start, end, patch = {}) => ({ id, categoryId: 'learn', activityId: id, startTime: at(...start), endTime: at(...end), duration: (at(...end) - at(...start)) / 1000, ...patch });
const logs = [makeLog('sleep', [0, 30], [7, 30]), makeLog('wash', [7, 30], [7, 50]), makeLog('read', [9, 0], [11, 0], { focusScore: 4, scopeIds: ['scope'], linkedTodoId: 'book', progressIncrement: 20, note: '《百年孤独》第3章' }), makeLog('code', [14, 0], [16, 30], { focusScore: 5, note: '尝试新的 LLM API' }), makeLog('sport', [17, 0], [18, 0], { categoryId: 'health', focusScore: 4, note: '有氧运动 5km' })];
const categories = [
  { id: 'learn', name: '学习', themeColor: '#4F6C84', activities: ['睡觉', '洗护', '书籍文献', '代码编程'].map((name, i) => ({ id: logs[i].id, name })) },
  { id: 'health', name: '运动', themeColor: '#B46F62', activities: [{ id: 'sport', name: '运动健身' }] }
];
const todos = [{ id: 'book', title: '看完《百年孤独》', isProgress: true, completedUnits: 20, totalAmount: 400 }];
const scopes = [{ id: 'scope', name: '博雅通识' }];
let downloaded, toast, closed = 0;
HTMLAnchorElement.prototype.click = function() { downloaded = { href: this.href, filename: this.download }; };
const props = { date, logs, categories, todos, scopes, onBack: () => { closed++; }, onToast: (type, message) => { toast = { type, message }; } };
const mount = async (key, patch = {}) => { root.render(<TimelineShareView key={key} {...props} {...patch} />); await wait(150); };
const save = async name => {
  downloaded = null; toast = null;
  await until(() => !button('保存时间轴图片').disabled, 'Save unavailable');
  const card = document.querySelector('.timeline-share-card');
  const height = card.offsetHeight;
  button('保存时间轴图片').click();
  await until(() => { if (toast?.type === 'error') throw new Error(toast.message); return downloaded && toast?.type === 'success'; }, 'PNG export timeout');
  const image = new Image(); image.src = downloaded.href; await image.decode();
  check(downloaded.filename.includes('2026-11-18'), 'Export filename loses selected day');
  check(image.naturalHeight > 0 && image.naturalHeight <= 16384, 'Full export height/resolution incorrect');
  check(Math.abs(image.naturalWidth / image.naturalHeight - 375 / height) < 0.002, 'PNG does not preserve the entire 375px card aspect ratio');
  if (!name.startsWith('long')) check(image.naturalWidth === 1125, 'Normal card is not exported at 3x');
  const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
  check(ctx.getImageData(15, 15, 1, 1).data[3] === 255, 'Paper background is transparent');
  const background = getComputedStyle(card).backgroundColor.match(/\\d+/g).map(Number);
  const pixel = ctx.getImageData(15, 15, 1, 1).data;
  check(background.slice(0, 3).every((channel, index) => Math.abs(channel - pixel[index]) <= 8), 'Export loses the selected template background');
  window.__exports = { ...window.__exports, [name]: downloaded.href };
  for (const bar of card.querySelectorAll('.tm-ascii-bar')) {
    const graphic = bar.querySelector('svg');
    let bounds;
    if (graphic) bounds = graphic.getBoundingClientRect();
    else {
      const range = document.createRange();
      const closing = [...bar.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.includes(']'));
      range.setStart(bar.firstChild, 0); range.setEnd(closing, closing.textContent.indexOf(']') + 1);
      bounds = range.getBoundingClientRect();
    }
    const cardBounds = card.getBoundingClientRect();
    const scale = image.naturalWidth / cardBounds.width;
    const rowBounds = bar.getBoundingClientRect();
    const x = Math.round((bounds.left - cardBounds.left) * scale);
    const y = Math.floor((rowBounds.top - cardBounds.top) * scale);
    const width = Math.round(bounds.width * scale);
    const height = Math.ceil(rowBounds.height * scale);
    const inkRows = (left, right) => {
      const pixels = ctx.getImageData(x + left, y, right - left, height).data;
      const rows = [];
      for (let row = 0; row < height; row++) for (let col = 0; col < right - left; col++) {
        const offset = (row * (right - left) + col) * 4;
        if (pixels[offset + 2] > 60 && pixels[offset + 1] > 50 && pixels[offset + 2] - pixels[offset] > 40) { rows.push(row); break; }
      }
      check(rows.length > 0, 'Progress ink is missing');
      return [Math.min(...rows), Math.max(...rows)];
    };
    const bracket = inkRows(0, Math.round(width / 12));
    const fill = inkRows(Math.round(width / 6), Math.round(width * 5 / 6));
    check(fill[0] >= bracket[0] && fill[1] <= bracket[1], 'Progress fill exceeds bracket bounds: ' + JSON.stringify({ bracket, fill }));
  }
};
async function run() {
  const denseDurations = [432, 120, 108, 60, 60, 50, 50, 49, 45, 45, 45, 40, 35, 30, 25, 20];
  const denseActivities = ['sleep', 'read', 'code', 'wash'];
  let denseMinute = 0;
  const denseLogs = denseDurations.map((minutes, index) => {
    const start = denseMinute;
    denseMinute += minutes;
    return makeLog('dense-' + index, [Math.floor(start / 60), start % 60], [Math.floor(denseMinute / 60), denseMinute % 60], { activityId: denseActivities[index % denseActivities.length] });
  });
  const planned = { ...logs[0], id: 'planned', isPlanned: true };
  const crossing = { ...logs[0], id: 'crossing', endTime: new Date(2026, 10, 19, 1).getTime() };
  const previous = { ...logs[0], id: 'previous', startTime: new Date(2026, 10, 17, 23).getTime() };
  const source = [logs[4], crossing, logs[0], previous, planned, ...logs.slice(1, 4)];
  check(getTimelineExportLogs(source, date).map(log => log.id).join() === logs.map(log => log.id).join(), 'Daily filtering, planning exclusion or sorting differs from text export');
  check(source[0].id === 'sport', 'Export mutates source order');
  const data = buildTimelineShareData(props);
  check(data.duration === '12h 50m' && data.averageFocus === '4.3' && data.dateLabel === '2026-11-18 周三', 'Daily summary is incorrect');
  check(data.entries[2].todoLabel.includes('+ 20') && data.entries[2].progress === 5, 'Actual todo progress missing');
  await mount('normal');
  await until(() => !button('保存时间轴图片').disabled, 'Bundled Chinese fonts failed to load');
  for (const [name, id] of [['瑞士网格', 'swiss'], ['书刊目录', 'editorial'], ['暗夜终端', 'terminal'], ['极简轨道', 'muji']]) {
    button(name).click(); await wait();
    const card = document.querySelector('.card-' + id);
    check(card && card.textContent.includes('12h 50m') && card.textContent.includes('4.3'), 'Template lacks daily summary');
    check(card.textContent.includes('%博雅通识') && card.textContent.includes('@看完《百年孤独》') && card.textContent.includes('有氧运动 5km'), 'Template loses linked metadata or final record');
    check(card.querySelectorAll('.sw-row, .ed-item, .tm-entry, .mj-item').length === 5, 'Template loses records');
    check((card.textContent.match(/LUMOSTIME/g) || []).length === 1, 'Template needs one brand label');
    check(getComputedStyle(card).fontFamily.includes('Timeline Share'), 'Explicit Chinese font missing');
    check(![...card.querySelectorAll('*')].some(node => node.scrollWidth > node.clientWidth + 2 && node.clientWidth > 0), 'Template content overflows');
    if (id === 'terminal') {
      check(getComputedStyle(card.querySelector('.tm-stat-focus')).color === 'rgb(52, 211, 153)', 'Terminal average focus loses its green accent');
      check(card.querySelector('.tm-ascii-bar').textContent.includes('20/400') && card.querySelector('.tm-ascii-bar svg').getAttribute('aria-label') === '进度 20/400', 'Terminal progress is not based on the actual todo');
      check([...card.querySelectorAll('.tm-tree')].every(tree => tree.lastElementChild.querySelector('.tm-glyph').textContent === '└─'), 'Terminal tree has an unclosed final branch');
    }
    if (id === 'muji') check(card.querySelectorAll('.mj-node.solid').length === 3 && card.querySelector('.mj-hair-fill').style.width === '5%', 'Spine focus nodes or progress are incorrect');
    await save(id);
    await capture(id + '-mobile');
  }
  for (const [name, id, rowClass] of [['比例积木', 'blocks', '.blk-row'], ['时间点阵', 'grid', '.grd-item'], ['面积拼图', 'treemap', '.tmp-row'], ['双轨刻度', 'dual', '.dul-entry'], ['宣纸刻本', 'book', '.bok-item']]) {
    button(name).click(); await wait(260);
    const card = document.querySelector('.timeline-share-card');
    check(card?.classList.contains('tl-tpl-' + id), 'Workshop template did not render: ' + name);
    check(card.textContent.includes('12h 50m') && card.textContent.includes('4.3'), 'Workshop template loses daily summary');
    check(card.textContent.includes('%博雅通识') && card.textContent.includes('@看完《百年孤独》') && card.textContent.includes('有氧运动 5km'), 'Workshop template loses linked metadata');
    check(card.querySelectorAll(rowClass).length === 5, 'Workshop template loses records: ' + name);
    check(card.scrollWidth <= card.clientWidth + 2, 'Workshop template overflows horizontally: ' + name);
    if (id === 'blocks') {
      check(!card.querySelector('.blk-fold-cut'), 'Block layout still renders the full-width fold divider');
      check(card.querySelector('.blk-row .blk-dur svg'), 'Block layout loses the inline fold icon beside the duration');
    }
    if (id === 'grid') check(card.querySelectorAll('.grd-cell.filled').length > 0, 'Grid matrix has no filled slots');
    if (id === 'treemap') {
      check(card.querySelectorAll('.tmp-tile').length === 5, 'Treemap loses tiles');
      check(getComputedStyle(card.querySelector('.tmp-tile')).getPropertyValue('--cat').trim() !== '', 'Treemap tiles lose tag colors');
      const tiles = [...card.querySelectorAll('.tmp-tile')];
      const tileWidth = tile => parseFloat(tile.style.width) / 100 * 339;
      const tileHeight = tile => parseFloat(tile.style.height) / 100 * 212;
      check(tiles.filter(tile => tile.textContent.trim()).every(tile => tileWidth(tile) >= 30 && tileHeight(tile) >= 24), 'Treemap names render in tiles that are too small');
      check(tiles.filter(tile => tile.querySelector('.tmp-tile-dur')).every(tile => tileWidth(tile) >= 42 && tileHeight(tile) >= 37), 'Treemap durations render without enough room');
      check(tiles.find(tile => tile.textContent.includes('运动健身'))?.textContent.includes('1h'), 'Treemap loses the name of a medium tile');
    }
    if (id === 'dual') {
      await until(() => card.querySelectorAll('.dul-svg path').length === 5, 'Dual-track curves did not connect');
      const dualEntry = card.querySelector('.dul-entry');
      const entryOpacity = getComputedStyle(dualEntry).opacity;
      card.querySelector('[data-dual-card]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await wait();
      check(!card.querySelector('.dul-stage.has-hover') && getComputedStyle(dualEntry).opacity === entryOpacity, 'Dual-track layout still changes on hover');
    }
    if (id === 'book') check(card.querySelector('.bok-noise') && card.querySelectorAll('.bok-seal').length > 0, 'Book page loses grain or focus seals');
    await save('workshop-' + id);
    await capture('workshop-' + id + '-mobile');
  }
  button('比例积木').click(); await wait();
  const tagColor = getComputedStyle(document.querySelector('.blk-row')).getPropertyValue('--cat').trim().toLowerCase();
  check(tagColor === '#4f6c84', 'Workshop layout does not use the stored tag color');
  check(getComputedStyle([...document.querySelectorAll('.blk-row')].pop()).getPropertyValue('--cat').trim().toLowerCase() === '#b46f62', 'Workshop layout does not use each category tag color');
  check(getComputedStyle(document.querySelector('.timeline-share-card')).backgroundColor === 'rgb(250, 248, 244)', 'Workshop card is not using the light paper background');
  button('糖果活力').click(); await wait();
  check(getComputedStyle(document.querySelector('.blk-row')).getPropertyValue('--cat').trim().toLowerCase() === '#ff6b6b', 'Color sequence does not drive tag colors');
  check(getComputedStyle([...document.querySelectorAll('.blk-row')].pop()).getPropertyValue('--cat').trim().toLowerCase() === '#ffb703', 'Color sequence does not reach every category');
  await save('workshop-sequence');
  await capture('workshop-sequence-mobile');
  button('标签颜色').click(); await wait();
  check(getComputedStyle(document.querySelector('.blk-row')).getPropertyValue('--cat').trim().toLowerCase() === tagColor, 'Tag color mode does not restore the stored tag color');
  await mount('dense-treemap', { logs: denseLogs });
  button('面积拼图').click(); await wait(260);
  const denseTiles = [...document.querySelectorAll('.tmp-tile')];
  check(denseTiles.filter(tile => tile.textContent.trim()).length >= 12, 'Dense treemap hides too many names');
  check(denseTiles.filter(tile => tile.querySelector('.tmp-tile-dur')).length >= 8, 'Dense treemap hides too many durations');
  await save('workshop-treemap-dense');
  await capture('workshop-treemap-dense-mobile');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Mobile preview overflows');
  check(runRegisteredHardwareBackHandler() && closed === 1, 'Android back does not close share');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); check(closed === 2, 'Escape does not close share');
  button('返回脉络').click(); check(closed === 3, 'Header back does not return to timeline');
  await mount('progress-boundaries', {
    logs: [0, 20, 400].map(value => ({ ...logs[2], id: 'progress-' + value, linkedTodoId: 'todo-' + value })),
    todos: [0, 20, 400].map(value => ({ ...todos[0], id: 'todo-' + value, completedUnits: value }))
  });
  button('暗夜终端').click(); await wait();
  await save('terminal-progress-boundaries');
  await capture('terminal-progress-boundaries-mobile');
  await mount('long', { logs: Array.from({ length: 75 }, (_, i) => ({ ...logs[2], id: String(i), note: '长备注第一行\\n第二行 <script>保持纯文本</script>\\n' + '中英文长备注与数字123'.repeat(5) })) });
  button('书刊目录').click(); await wait();
  const main = document.querySelector('main');
  check(main.scrollHeight > main.clientHeight && document.querySelectorAll('.ed-item').length === 75, 'Long timeline cannot scroll to every entry');
  check(!document.querySelector('.timeline-share-card script'), 'Notes are interpreted as HTML');
  await save('long');
  for (const [name, id] of [['暗夜终端', 'terminal'], ['极简轨道', 'muji']]) {
    button(name).click(); await wait();
    check(document.querySelectorAll('.tm-entry, .mj-item').length === 75, 'New template loses long-timeline entries');
    await save('long-' + id);
  }
  await mount('empty', { logs: [] });
  check(button('保存时间轴图片').disabled && document.querySelector('main').textContent.includes('当日无记录可导出'), 'Empty state can export');
  await mount('unknown', { logs: [{ ...logs[0], categoryId: 'deleted', activityId: 'deleted' }], todos: [], scopes: [] });
  check(document.querySelector('.timeline-share-card').textContent.includes('未知') && document.querySelector('.sw-metric-val:last-child'), 'Deleted metadata crashes card');
  check(document.querySelectorAll('.sw-meta-tags, .sw-note, .sw-focus-dots').length === 0 && document.querySelector('.timeline-share-card').textContent.includes('N/A'), 'Absent metadata leaves empty details');
  for (const name of ['暗夜终端', '极简轨道']) {
    button(name).click(); await wait();
    check(document.querySelector('.timeline-share-card').textContent.includes('N/A'), 'New template invents a focus score');
    check(!document.querySelector('.tm-tree, .mj-inline-meta, .mj-goal-block, .mj-note, .mj-focus-tag'), 'New template leaves empty metadata');
  }
  button('瑞士网格').click(); await wait();
  await capture('swiss-narrow');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Narrow mobile preview overflows');
  await mount('desktop'); button('书刊目录').click(); await wait(); await capture('editorial-desktop');
  window.__result = { passed: ['daily boundaries and planned exclusion match text export', 'all nine templates export full 1125px PNGs with correct backgrounds and real metadata', 'terminal progress ink stays inside brackets at 0%, 5% and 100%', 'terminal branches and spine focus nodes/progress use real data', 'workshop tag colors and color sequences apply to the light card', 'dense treemap keeps names on medium tiles and truncates only tiny tiles', 'bundled Chinese fonts load; mobile cards fit; absent metadata stay hidden', '75 multiline records export completely in editorial, terminal and spine layouts', 'header, Escape and Android back return correctly; empty/missing metadata remain safe'] };
}
run().catch(error => { window.__result = { error: error.stack || String(error) }; });
` },
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' },
  external: ['/fonts/*']
});
const postcss = require('postcss');
const styles = await postcss([require('tailwindcss')({ content: ['./src/views/TimelineShareView.tsx'], theme: { extend: {} } })])
  .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
await writeFile(path.join(directory, 'test.css'), styles.css + '\n' + await readFile(path.join(directory, 'test.css'), 'utf8'), 'utf8');
await writeFile(path.join(directory, 'index.html'), '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="test.css"><body><div id="root" style="height:100vh"></div><script src="test.js"></script></body></html>', 'utf8');
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = pathname.startsWith('/fonts/') ? path.join(root, 'public', pathname) : path.join(directory, pathname === '/' ? 'index.html' : pathname);
    const data = await readFile(file);
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.woff') ? 'font/woff' : 'text/html; charset=utf-8');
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
setTimeout(() => app.exit(1), 120000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, width: 390, height: 844, webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  await window.loadURL(${JSON.stringify(url)});
  let result;
  for (let i = 0; i < 1200; i++) {
    const capture = await window.webContents.executeJavaScript('window.__capture');
    if (capture) {
      if (capture.endsWith('desktop')) window.setSize(1100, 900);
      if (capture.endsWith('narrow')) window.setSize(320, 720);
      await new Promise(resolve => setTimeout(resolve, 180));
      await fs.writeFile(path.join(__dirname, capture + '.png'), (await window.webContents.capturePage()).toPNG());
      await window.webContents.executeJavaScript('window.__capture = null');
    }
    result = await window.webContents.executeJavaScript('window.__result');
    if (result) break;
    await new Promise(resolve => setTimeout(resolve, 70));
  }
  if (result?.error) await fs.writeFile(path.join(__dirname, 'failure.png'), (await window.webContents.capturePage()).toPNG());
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

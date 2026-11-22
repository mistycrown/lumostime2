/**
 * @file test-system-scroll-capture.mjs
 * @input Bundled Android scrolling adapter and real hidden Chromium layouts
 * @output Assertions for target selection, tile scrolling, clipping, and session restoration
 * @pos Offline system scroll capture verification; Android callback rendering needs a device
 * @updated 2026-11-18: Exercises nested scroll capture without mocked DOM geometry.
 * @updated 2026-11-20: Verifies the real mobile Bento layout when a preview URL is supplied.
 */
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const preview = process.argv[2];
if (preview && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(preview)) {
  throw new Error('Expected a local preview origin');
}
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-scroll-capture-'));
const adapter = await readFile('android/app/src/main/assets/lumos-scroll-capture.js', 'utf8');
const seedBento = async () => {
  const date = new Date();
  const today = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  localStorage.setItem('lumos_default_view', 'TIMELINE');
  localStorage.setItem('lumostime_timeline_layout', 'timeline-todo');
  localStorage.setItem('lumostime_timeline_todo_sidebar_collapsed', 'false');
  localStorage.setItem('lumostime_timeline_todo_sidebar_ratio', '0.7');
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('lumostime_app_storage');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const transaction = db.transaction('app_data', 'readwrite');
    const todos = Array.from({ length: 30 }, (_, index) => ({
      id: 'capture-' + index, categoryId: 'capture', title: 'Capture task ' + index,
      scheduledDate: today, isCompleted: false
    }));
    transaction.objectStore('app_data').put({ key: 'todos', value: todos });
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
};
await writeFile(path.join(directory, 'adapter.js'), adapter, 'utf8');
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
const watchdog = setTimeout(() => { console.error('Scroll capture verification timed out'); app.exit(1); }, 45000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 390, height: 844, useContentSize: true,
    webPreferences: { contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const adapter = await fs.readFile(path.join(__dirname, 'adapter.js'), 'utf8');
  const run = script => win.webContents.executeJavaScript(script);
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1,
    'Expected pixel coordinate ' + actual + ' to be within 1 CSS pixel of ' + expected);
  const api = command => run('window.__lumosScrollCapture.' + command);
  const fixture = async (body, css = '') => {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
      '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}'
      + '*{box-sizing:border-box}.scroller{overflow-y:auto;position:absolute;left:0;right:0;top:56px;bottom:60px}'
      + '.content{height:3200px;background:linear-gradient(#ddd,#444)}' + css + '</style>' + body));
    await run(adapter);
  };
  const passed = [];

  await fixture('<header style="height:56px">Timeline</header><main id="main" class="scroller"><div class="content"></div></main><nav style="position:fixed;bottom:0;height:60px">Navigation</nav>');
  const initial = await api('search()');
  near(initial.top, 56);
  near(initial.bottom, await run('innerHeight - 60'));
  assert.equal(await run('document.querySelectorAll("style").length'), 1, 'search must not mutate capture styles');
  assert.equal(await api('accessibilityScroll(1)'), true, 'accessibility forward action finds the visible page scroller');
  near(await run('document.querySelector("#main").scrollTop'), (await run('document.querySelector("#main").clientHeight')) * 0.8);
  assert.equal(await api('accessibilityScroll(-1)'), true, 'accessibility backward action scrolls the same page scroller');
  near(await run('document.querySelector("#main").scrollTop'), 0);
  await api('end(1)');
  await run('document.querySelector("#main").scrollTop = 450');
  await api('search()');
  assert.deepEqual(await api('start(1)'), initial);
  let tile = await api('scroll(1, 700)');
  near(tile.delta, 700);
  near(await run('document.querySelector("#main").scrollTop'), 1150);
  tile = await api('scroll(1, -900)');
  near(tile.delta, -450);
  tile = await api('scroll(1, 10000)');
  near(tile.delta, await run('document.querySelector("#main").scrollHeight - document.querySelector("#main").clientHeight - 450'));
  assert.equal(await api('scroll(999, 0)'), null, 'stale request must not scroll');
  assert.equal(await api('search()'), null, 'capture target remains pinned');
  assert.deepEqual(await api('end(1)'), { restored: true });
  near(await run('document.querySelector("#main").scrollTop'), 450);
  assert.equal(await run('document.querySelectorAll("style").length'), 1);
  passed.push('Nested timeline: bounds exclude header/navigation, signed deltas clamp at both ends, position restores');

  await fixture('<main id="main" class="scroller" data-scroll-capture="primary" data-scroll-capture-sync="bento" style="right:42%"><div class="content"></div></main><aside id="modal" class="scroller" data-scroll-capture-sync="bento" style="left:60%;top:56px;bottom:60px"><div class="content"></div></aside>');
  near((await api('search()')).top, 56);
  await run('window.setTimeout = (callback, delay) => { window.__accessibilityTimeoutDelay = delay; return 1; }; true');
  assert.equal(await api('accessibilityScroll(1)'), true);
  assert.equal(await run('window.__accessibilityTimeoutDelay'), 30000, 'MIUI fallback keeps the capture session alive during interaction pauses');
  assert.ok((await run('document.querySelector("#modal").scrollTop')) > 0, 'accessibility scrolling moves the sidebar');
  assert.ok((await run('document.querySelector("#main").scrollTop')) > 0, 'accessibility scrolling also moves the primary scroller');
  await run('document.querySelector("#modal").scrollTop = 0');
  await run('document.querySelector("#main").scrollTop = 0');
  await api('end(1)');
  await api('search()');
  await api('start(2)'); await api('scroll(2, 100)');
  assert.ok((await run('document.querySelector("#modal").scrollTop')) > 0, 'system capture scrolling moves the sidebar');
  assert.ok((await run('document.querySelector("#main").scrollTop')) > 0);
  await api('end(2)');
  passed.push('Bento timeline and sidebar scroll together through accessibility and system tile requests');

  await fixture('<main class="scroller"><div class="content"></div><aside style="position:fixed;inset:0;background:white">Blocking overlay</aside></main>');
  assert.equal(await api('search()'), null, 'fixed child overlay must not expose its underlying scrolling ancestor');
  await fixture('<main id="main" class="scroller" data-scroll-capture="primary"><div class="content"></div><aside style="position:fixed;inset:0;background:white">Capture overlay</aside></main>');
  assert.ok(await api('search()'), 'explicitly marked primary scroller remains available when a capture overlay covers its sampling points');
  await fixture('<main class="scroller" aria-hidden="true"><div class="content"></div></main>');
  assert.equal(await api('search()'), null);
  await fixture('<main class="scroller" data-scroll-capture="exclude"><div class="content"></div></main>');
  assert.equal(await api('search()'), null);
  await fixture('<main class="scroller" style="display:none"><div class="content"></div></main><textarea style="height:100px">' + 'line\\n'.repeat(100) + '</textarea>');
  assert.equal(await api('search()'), null, 'text inputs are not page scroll capture targets');
  await fixture('<main class="scroller"><div style="height:20px">Short page</div></main>');
  assert.equal(await api('search()'), null);
  passed.push('Occluded, hidden, excluded, input-only, and non-scrollable content declines capture');

  await fixture('<main id="main" class="scroller"><div class="sticky" style="position:sticky;top:0;visibility:visible!important">Sticky</div><div class="content"></div></main><button id="floating" data-scroll-capture-overlay="true" style="position:fixed;right:12px;bottom:90px">Floating</button>', '#main{scroll-behavior:smooth;scroll-snap-type:y mandatory}');
  await run('document.querySelector("#main").style.scrollBehavior="auto"; document.querySelector("#main").scrollTop=320; document.querySelector("#main").style.removeProperty("scroll-behavior")');
  await api('search()'); await api('start(3)');
  assert.equal(await run('getComputedStyle(document.querySelector(".sticky")).visibility'), 'hidden');
  assert.equal(await run('getComputedStyle(document.querySelector("#floating")).visibility'), 'hidden');
  assert.equal(await run('getComputedStyle(document.querySelector("#main")).scrollBehavior'), 'auto');
  await api('scroll(3, 400)');
  near(await run('document.querySelector("#main").scrollTop'), 720);
  await api('end(3)');
  near(await run('document.querySelector("#main").scrollTop'), 320);
  assert.equal(await run('getComputedStyle(document.querySelector("#main")).scrollBehavior'), 'smooth');
  assert.equal(await run('document.querySelector(".sticky").style.getPropertyPriority("visibility")'), 'important');
  assert.equal(await run('getComputedStyle(document.querySelector(".sticky")).visibility'), 'visible');
  assert.equal(await run('document.querySelector("#floating").style.getPropertyValue("visibility")'), '');
  await api('search()'); await api('start(4)');
  assert.notEqual(await api('start(4)'), null, 'starting the same session is idempotent');
  assert.equal(await api('start(999)'), null, 'a different session cannot replace an active capture');
  assert.equal(await api('end(3)'), null, 'old completion cannot end a newer capture');
  assert.notEqual(await api('scroll(4, 50)'), null);
  await api('end(4)');
  passed.push('Sticky/floating controls and smooth scrolling restore exactly; session IDs isolate late requests');

  await fixture('<main id="main" class="scroller" style="scroll-behavior:smooth!important;scroll-snap-type:y mandatory!important"><div class="content"></div></main>');
  await api('search()'); await api('start(8)'); await api('scroll(8, 300)');
  near(await run('document.querySelector("#main").scrollTop'), 300);
  await api('end(8)');
  assert.equal(await run('document.querySelector("#main").style.getPropertyValue("scroll-behavior")'), 'smooth');
  assert.equal(await run('document.querySelector("#main").style.getPropertyPriority("scroll-behavior")'), 'important');
  assert.equal(await run('document.querySelector("#main").style.getPropertyPriority("scroll-snap-type")'), 'important');
  passed.push('Inline important scrolling styles cannot animate tiles and are restored');

  await fixture('<section style="position:absolute;inset:100px 30px;overflow:hidden"><main class="scroller" style="top:-50px;bottom:-50px"><div class="content"></div></main></section>');
  const clipped = await api('search()');
  near(clipped.left, 30); near(clipped.top, 100);
  near(clipped.bottom, await run('innerHeight - 100'));
  passed.push('Capture bounds respect ancestor clipping');

  await fixture('<main id="main" class="scroller"><div class="content"></div></main>');
  await api('search()'); await api('start(5)');
  await run('document.querySelector("#main").remove()');
  assert.equal(await api('scroll(5, 100)'), null, 'navigation must not scroll a detached target');
  await api('end(5)');
  assert.equal(await run('document.querySelectorAll("style").length'), 1);
  passed.push('Navigation during capture cleans up safely');

  await fixture('<div style="height:3200px">Document scrolling</div>', 'html,body{overflow:visible;height:auto}');
  assert.equal((await api('search()')).top, 0);
  await api('start(6)');
  near((await api('scroll(6, 500)')).delta, 500);
  await api('end(6)');
  assert.equal(await run('window.scrollY'), 0);
  passed.push('Document scrolling also captures and restores');

  await win.setSize(844, 390);
  await fixture('<main class="scroller"><div class="content"></div></main>');
  const landscape = await api('search()');
  near(landscape.right, await run('document.querySelector(".scroller").clientWidth'));
  await api('start(7)'); near((await api('scroll(7, 123.5)')).delta, 123.5); await api('end(7)');
  passed.push('Landscape layout uses the current viewport');

  const preview = ${JSON.stringify(preview ?? '')};
  if (preview) {
    win.setContentSize(390, 844);
    const waitFor = async selector => {
      for (let i = 0; i < 100; i++) {
        if (await run('Boolean(document.querySelector(' + JSON.stringify(selector) + '))')) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error('Missing ' + selector);
    };
    await win.loadURL(preview);
    await waitFor('.app-workspace');
    await run(${JSON.stringify('(' + seedBento.toString() + ')()')});
    await win.loadURL(preview);
    await waitFor('section[aria-label="全天时间轴"] > div');
    await waitFor('aside[aria-label="待办与日课"] > .overflow-y-auto');
    await run(adapter);
    const state = () => run(\`(() => {
      const canvas = document.querySelector('section[aria-label="全天时间轴"] > div');
      const sidebar = document.querySelector('aside[aria-label="待办与日课"] > .overflow-y-auto');
      return { canvas: canvas.getBoundingClientRect().toJSON(), canvasTop: canvas.scrollTop,
        canvasRange: canvas.scrollHeight - canvas.clientHeight, sidebar: sidebar.getBoundingClientRect().toJSON(),
        sidebarTop: sidebar.scrollTop, sidebarRange: sidebar.scrollHeight - sidebar.clientHeight };
    })()\`);
    await run(\`document.querySelector('section[aria-label="全天时间轴"] > div').scrollTop = 320\`);
    const bento = await state();
    assert.ok(bento.sidebarRange > 0 && bento.sidebar.width > bento.canvas.width, 'The wider Bento sidebar really scrolls: ' + JSON.stringify(bento));
    assert.ok(bento.canvasRange > bento.canvas.height, 'The timeline spans more than two viewports');
    const target = await api('search()');
    assert.ok(target && Math.abs(target.left - bento.canvas.left) < 1 && Math.abs(target.right - bento.canvas.right) < 1,
      'Bento capture must select the timeline: ' + JSON.stringify({ target, bento }));
    assert.deepEqual(await api('start(9)'), target);
    near((await api('scroll(9, 500)')).delta, 500);
    near((await state()).canvasTop, bento.canvasTop + 500);
    assert.equal((await state()).sidebarTop, bento.sidebarTop);
    near((await api('scroll(9, 10000)')).delta, bento.canvasRange - bento.canvasTop);
    near((await api('scroll(9, -10000)')).delta, -bento.canvasTop);
    await api('end(9)');
    near((await state()).canvasTop, bento.canvasTop);
    passed.push('Mobile Bento captures the full timeline beyond one screen, even with a wider scrollable sidebar, and restores position');
  }
  console.log(JSON.stringify({ passed, directory: __dirname }, null, 2));
  clearTimeout(watchdog);
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
child.on('error', (error) => { console.error(error); process.exitCode = 1; });

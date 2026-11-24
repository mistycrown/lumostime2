/**
 * @file test-goal-cutover-renderer.mjs
 * @input Production web build and synthetic legacy goal collections.
 * @output Isolated Electron migration, reload and scope navigation assertions.
 * @pos Renderer smoke runner
 * @updated 2026-11-24: Checks inline goal editing, AddLogModal-style item editing, summary progress charts and back navigation.
 */
import { createServer } from 'node:http';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-goal-cutover-'));
const dist = path.resolve('dist');
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/seed') { response.setHeader('Content-Type', 'text/html'); response.end('<html><body>Seed</body></html>'); return; }
    const target = path.resolve(dist, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!target.startsWith(dist + path.sep)) { response.writeHead(403).end(); return; }
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
    response.setHeader('Content-Type', types[path.extname(target)] || 'application/octet-stream');
    response.end(await readFile(target));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const run = async (win, origin, outputDirectory) => {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  win.webContents.on('console-message', details => { if (details.level === 'error') console.error(`[renderer:error] ${details.message}`); });
  const evaluate = source => win.webContents.executeJavaScript(source);
  const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  const check = (value, message) => { if (!value) throw new Error(message); };
  const until = async source => {
    for (let i = 0; i < 200; i++) { if (await evaluate(source)) return; await delay(100); }
    throw new Error('Timed out: ' + source);
  };
  const clickLabel = async (label, selector = 'button') => {
    check(await evaluate(`(() => { const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find(item => item.getAttribute('aria-label') === ${JSON.stringify(label)} || item.textContent.trim() === ${JSON.stringify(label)} || item.textContent.includes(${JSON.stringify(label)})); if (!button) return false; button.click(); return true; })()`), 'Missing action ' + label);
    await delay(300);
  };
  await win.loadURL(origin + '/seed');
  await evaluate(`(async () => {
    const request = indexedDB.open('lumostime_app_storage', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('app_data', { keyPath: 'key' }); request.result.createObjectStore('app_meta', { keyPath: 'key' }); };
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const transaction = db.transaction(['app_data'], 'readwrite');
    const store = transaction.objectStore('app_data');
    const date = new Date(); const today = date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
    const series = { id:'probe-series', title:'Migration single goal', scopeId:'probe-scope', metric:'duration_raw', targetValue:3600, startDate:today, endDate:today, status:'active', createdAt:'2026-01-01T00:00:00.000Z', updatedAt:'2026-01-01T00:00:00.000Z' };
    const phase = { id:'probe-phase', title:'Checkpoint only', scopeId:'probe-scope', majorGoalId:'probe-series', metric:'duration_raw', targetValue:1800, startDate:today, endDate:today, status:'active' };
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const logs = Array.from({ length:40 }, (_, index) => ({ id:'synthetic-log-' + index, activityId:'probe-activity', categoryId:'probe-category', title:'Synthetic record ' + index, scopeIds:['probe-scope'], startTime:dayStart.getTime() + index * 180000, endTime:dayStart.getTime() + index * 180000 + 60000, duration:60 }));
    const values = { categories:[], scopes:[{ id:'probe-scope', name:'Migration scope', icon:'', description:'Migration smoke test', order:0, themeColor:'#607060' }], goals:[phase], majorGoals:[series], logs, todos:[], todoCategories:[], dailyReviews:[] };
    Object.entries(values).forEach(([key,value]) => store.put({key,value}));
    await new Promise((resolve,reject) => { transaction.oncomplete = resolve; transaction.onabort = () => reject(transaction.error); });
    db.close();
  })()`);
  await win.loadURL(origin + '/');
  await until('Boolean(document.querySelector(".app-workspace"))');
  await clickLabel('索引', '.desktop-nav-item');
  check(await evaluate('document.querySelectorAll(".desktop-nav-item").length === 5'), 'No extra primary navigation item');
  await clickLabel('Index', '.desktop-view-choice');
  await until('Boolean(document.querySelector("#scopes-content"))');
  check(await evaluate('document.querySelector("#tags-content").textContent.includes("标签数据") && document.querySelector("#tags-content").textContent.includes("领域数据")'), 'Both groups live in Tags');
  check(await evaluate('!document.querySelector("#tags-content").textContent.includes("Migration single goal")'), 'Scope data does not duplicate goals');
  await clickLabel('批量管理领域');
  await until('!document.querySelector("#tags-content")');
  await clickLabel('取消领域管理');
  await until('Boolean(document.querySelector("#tags-content"))');
  await clickLabel('Goals', '.desktop-view-choice');
  await until('Boolean(document.querySelector("#goals-content"))');
  check(await evaluate('document.querySelectorAll("#goals-content article h3").length === 1'), 'One migrated container');
  check(await evaluate('!document.querySelector("#goals-content").textContent.includes("合并旧目标")'), 'No merge action');
  await clickLabel('Migration single goal');
  await until('Boolean(document.querySelector("#goal-detail-content"))');
  await clickLabel('推进项');
  check(await evaluate('[...document.querySelectorAll("#goal-detail-content [role=img]")].some(node => node.getAttribute("aria-label").includes("1 个阶段完成度"))'), 'Legacy phase remains represented in checkpoint progress');
  check(await evaluate('document.querySelector("#goal-detail-content").textContent.includes("汇总 40 条记录") && !document.querySelector("#goal-detail-content").textContent.includes("Synthetic record") && document.querySelectorAll("[aria-label*=周期分段累计数据] > div").length === 1'), 'Many logs render as one period aggregate rather than individual rows');
  check(await evaluate('[...document.querySelectorAll("#goal-detail-content [role=tab]")].map(node => node.textContent.trim()).join("|") === "细节|推进项|完成统计曲线"'), 'Independent detail tabs are present');
  check(await evaluate('!document.querySelector("#goal-detail-content button[aria-label=查看使用提示]")'), 'Detail has no repeated hints');
  check(await evaluate('!document.querySelector(".mobile-navigation")'), 'Bottom navigation is hidden in goal detail');
  await clickLabel('完成统计曲线');
  check(await evaluate('Boolean(document.querySelector("#goal-detail-content [role=img][aria-label*=贡献分布]"))'), 'Detail exposes the contribution chart');
  await fs.writeFile(path.join(outputDirectory, 'goal-detail-desktop.png'), (await win.webContents.capturePage()).toPNG());
  await clickLabel('返回');
  await until('!document.querySelector("#goal-detail-content") && Boolean(document.querySelector("#goals-content"))');
  await clickLabel('Migration single goal');
  await until('Boolean(document.querySelector("#goal-detail-content"))');
  await clickLabel('细节');
  await clickLabel('编辑');
  check(await evaluate('Boolean(document.querySelector("#goal-detail-content input")) && !document.querySelector("#goal-detail-content [role=dialog]")'), 'Goal container edits inline in the Details tab');
  await evaluate(`(() => { const input = document.querySelector('#goal-detail-content input'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, 'Unsaved draft'); input.dispatchEvent(new Event('input', { bubbles:true })); })()`);
  await clickLabel('取消');
  check(await evaluate('document.querySelector("#goal-detail-content h1").textContent.includes("Migration single goal") && !document.querySelector("#goal-detail-content h1").textContent.includes("Unsaved draft")'), 'Cancel discards the inline goal draft');
  await clickLabel('编辑');
  await evaluate(`(() => { const input = document.querySelector('#goal-detail-content input'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(input, 'Migration single goal updated'); input.dispatchEvent(new Event('input', { bubbles:true })); })()`);
  await clickLabel('保存细节');
  await until('document.querySelector("#goal-detail-content h1").textContent.includes("Migration single goal updated")');
  await win.setSize(390, 844);
  await delay(300);
  await clickLabel('推进项');
  await clickLabel('编辑推进项：Migration single goal');
  check(await evaluate('Boolean(document.querySelector(".record-detail-modal-backdrop [role=dialog]")) && document.querySelector(".record-detail-modal-backdrop").classList.contains("animate-fadeIn") && document.querySelector(".record-detail-modal").classList.contains("animate-slideUp")'), 'Item editing uses the AddLogModal sheet treatment');
  check(await evaluate('!document.querySelector(".record-detail-modal").textContent.includes("符合记录")'), 'Item editor does not render log rows');
  await fs.writeFile(path.join(outputDirectory, 'goal-item-editor-mobile.png'), (await win.webContents.capturePage()).toPNG());
  await clickLabel('关闭', '[role=dialog] button');
  await clickLabel('返回');
  await until('!document.querySelector("#goal-detail-content") && Boolean(document.querySelector("#goals-content"))');
  await win.reload();
  await until('Boolean(document.querySelector(".app-workspace"))');
  await clickLabel('索引', '.desktop-nav-item');
  await clickLabel('Goals', '.desktop-view-choice');
  await until('Boolean(document.querySelector("#goals-content"))');
  await clickLabel('查看使用提示');
  await until('Boolean(document.querySelector("[role=dialog]"))');
  check(await evaluate('document.querySelector("[role=dialog]").textContent.includes("新版目标功能使用说明") && document.querySelector("[role=dialog]").textContent.includes("支持两种形态") && !document.querySelector("[role=dialog]").textContent.includes("数值推进")'), 'Approved guide is available on overview');
  await fs.writeFile(path.join(outputDirectory, 'goal-usage-guide.png'), (await win.webContents.capturePage()).toPNG());
  await clickLabel('好的', '[role=dialog] button');
  await clickLabel('新建目标');
  await clickLabel('+ 手动里程碑');
  await clickLabel('里程碑形态');
  check(await evaluate('[...document.querySelectorAll("[role=option]")].map(node => node.textContent.trim()).join("|") === "单次勾选|多阶段勾选"'), 'Milestone editor offers only two forms');
  await fs.writeFile(path.join(outputDirectory, 'goal-milestone-options.png'), (await win.webContents.capturePage()).toPNG());
  await clickLabel('多阶段勾选', '[role=option]');
  check(await evaluate('Boolean(document.querySelector("[placeholder=阶段名称]")) && !document.querySelector("[role=dialog]").textContent.includes("数值推进")'), 'Staged milestones remain editable without numeric controls');
  await clickLabel('关闭', '[role=dialog] button');
  await win.reload();
  await until('Boolean(document.querySelector(".app-workspace"))');
  await clickLabel('索引', '.desktop-nav-item');
  await clickLabel('Goals', '.desktop-view-choice');
  await until('Boolean(document.querySelector("#goals-content"))');
  check(await evaluate('document.querySelectorAll("#goals-content article h3").length === 1'), 'Reload keeps a single migrated goal');
  await win.setSize(390, 844);
  await delay(250);
  check(await evaluate('document.querySelectorAll("#goals-content h1").length === 0 && [...document.querySelectorAll("header h1")].some(node => node.textContent.trim() === "目标")'), 'Mobile goals surface has one shared title');
  await fs.writeFile(path.join(outputDirectory, 'goal-overview-mobile.png'), (await win.webContents.capturePage()).toPNG());
  await evaluate(`new Promise((resolve,reject) => { const request=indexedDB.open('lumostime_app_storage',1); request.onsuccess=()=>{ const db=request.result; const transaction=db.transaction('app_data','readonly'); const store=transaction.objectStore('app_data'); const result={}; for (const key of ['goals','majorGoals','goals_v2']) { const query=store.get(key); query.onsuccess=()=>result[key]=query.result.value; } transaction.oncomplete=()=>{db.close(); if(result.goals.length!==1 || result.majorGoals.length!==1 || result.goals_v2.length!==1 || result.goals_v2[0].items.length!==1 || result.goals_v2[0].items[0].checkpoints.length!==1) reject(new Error('Migration hierarchy or rollback snapshot lost')); else resolve(true);}; }; request.onerror=()=>reject(request.error); })`);
  await win.webContents.insertCSS('@font-face{font-family:VerifiedChinese;src:local("Microsoft YaHei")}body,.font-serif{font-family:VerifiedChinese,"Microsoft YaHei",serif!important}');
  check(await evaluate('document.fonts.load("16px VerifiedChinese", "目标领域").then(() => document.fonts.check("16px VerifiedChinese", "目标领域"))'), 'Verified Chinese font');
  await fs.writeFile(path.join(outputDirectory, 'scope-cutover.png'), (await win.webContents.capturePage()).toPNG());
  console.log(JSON.stringify({ passed: ['Legacy series migrated with its checkpoint', 'Goal Details edits save and cancel inline', 'Goal item editing uses the AddLogModal sheet', 'Many logs appear only as bounded period aggregates', 'Goal back navigation returns to the overview', 'Contribution chart renders', 'One scope row and shared detail navigation', 'Mobile goals view has one title', 'Approved guide appears only on the overview', 'Milestone editor offers boolean and stages only', 'Reload preserves authoritative collection', 'Legacy rollback snapshots retained'], screenshots: ['scope-cutover.png', 'goal-detail-desktop.png', 'goal-item-editor-mobile.png', 'goal-overview-mobile.png', 'goal-usage-guide.png', 'goal-milestone-options.png'].map(name => path.join(outputDirectory, name)) }, null, 2));
};

await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
app.commandLine.appendSwitch('disable-background-networking');
setTimeout(() => { console.error('Goal cutover smoke timeout'); app.exit(1); }, 60000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show:false, width:1440, height:960, webPreferences:{ contextIsolation:true, backgroundThrottling:false, offscreen:true } });
  try { await (${run.toString()})(win, ${JSON.stringify(origin)}, __dirname); app.exit(0); }
  catch(error) { console.error(error); console.error(await win.webContents.executeJavaScript('document.body.innerText')); app.exit(1); }
});
`, 'utf8');
const environment = { ...process.env };
delete environment.ELECTRON_RUN_AS_NODE;
const child = spawn(createRequire(import.meta.url)('electron'), [path.join(directory, 'main.cjs')], { env: environment, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { server.close(); process.exitCode = code ?? 1; });
child.on('error', error => { console.error(error); server.close(); process.exitCode = 1; });

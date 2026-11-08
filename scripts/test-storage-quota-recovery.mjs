/**
 * @file test-storage-quota-recovery.mjs
 * @input Real Electron localStorage/IndexedDB, injected quotas and an isolated profile
 * @output Regression smoke results for scene safety, legacy recovery, cache bounds and reload persistence
 * @updated 2026-11-08: Verifies storage safety without opening user data or contacting cloud services.
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-storage-quota-'));
await build({
  stdin: {
    sourcefile: 'storage-quota-smoke.ts', loader: 'ts', resolveDir: process.cwd(),
    contents: `
import { StorageRepository, LOCAL_STORAGE_RECOVERY_META_KEY } from './src/repositories/storageRepository';
import { loadSceneGroupStateFromStorage, saveSceneGroupStateToStorage } from './src/utils/sceneGroupStorage';
import { resolvePrincipleCard } from './src/utils/principleGroupUtils';
const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const bytes = () => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!)
  .reduce((total, key) => total + (key.length + localStorage.getItem(key)!.length) * 2, 0);
const keys = () => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!);
const run = async () => {
  const repository = new StorageRepository();
  if (location.search.includes('restart')) {
    assert((await repository.getData<any[]>('todos'))[0].id === 'latest', 'Core data must survive reload');
    assert((await repository.getMeta<any[]>(LOCAL_STORAGE_RECOVERY_META_KEY))[0].value[0].id === 'alternate', 'Conflicting recovery copy must survive reload');
    assert(loadSceneGroupStateFromStorage().groups.length === 2, 'Scene groups must survive reload');
    assert(!keys().some(key => key.startsWith('lumostime_repo:')), 'No legacy core copies should return after reload');
    return { passed: ['Durable core data and conflict archive survive reload', 'Scene groups survive reload', 'Legacy core copies stay released'] };
  }
  await repository.setData('todos', [{ id: 'current' }]);
  localStorage.setItem('lumostime_repo:data:todos', JSON.stringify([{ id: 'alternate', content: 'x'.repeat(512 * 1024) }]));
  localStorage.setItem('lumostime_repo:batch-journal', JSON.stringify([{ namespace: 'data', key: 'logs', value: [{ id: 'journal' }] }]));
  localStorage.setItem('unrelated-padding', 'p'.repeat(256 * 1024));
  let quota = bytes();
  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key: string, value: string) {
    key = String(key); value = String(value);
    const previous = this.getItem(key);
    const nextBytes = bytes() - (previous === null ? 0 : (key.length + previous.length) * 2) + (key.length + value.length) * 2;
    if (nextBytes > quota) throw new DOMException('Injected quota', 'QuotaExceededError');
    originalSetItem.call(this, key, value);
  };
  const before = bytes();
  const recovered = new StorageRepository();
  assert((await recovered.getData<any[]>('todos'))[0].id === 'current', 'Do not guess which conflicting copy is newer');
  assert((await recovered.getData<any[]>('logs'))[0].id === 'journal', 'Recover interrupted journal atomically in IndexedDB');
  assert((await recovered.getMeta<any[]>(LOCAL_STORAGE_RECOVERY_META_KEY))[0].value[0].content.length === 512 * 1024, 'Preserve the entire alternate copy');
  const releasedDuplicateBytes = before - bytes();
  assert(releasedDuplicateBytes > 1024 * 1024, 'Release duplicated localStorage bytes after durable recovery');
  assert(localStorage.getItem('unrelated-padding') !== null, 'Keep unrelated user data');
  quota = Infinity;
  const slot = (id: string, count: number) => ({ id, name: id, icon: '', startTime: '08:00', endTime: '18:00',
    cards: Array.from({ length: count }, (_, index) => ({ id: id + index, type: 'timer', title: 'Timer', action: { type: 'none' } })) });
  const state = { version: 1, switchMode: 'manual', activeGroupId: 'large', groups: [
    { id: 'large', name: 'Alpha', timeSlots: [slot('large', 30)], autoSwitch: { mode: 'disabled' } },
    { id: 'small', name: 'Small', timeSlots: [slot('small', 1)], autoSwitch: { mode: 'disabled' } }
  ] } as any;
  localStorage.setItem('sceneGroupState', JSON.stringify(state));
  localStorage.setItem('sceneTimeSlots', JSON.stringify(state.groups[1].timeSlots));
  quota = bytes();
  const sceneBefore = localStorage.getItem('sceneGroupState');
  for (let index = 0; index < 100; index += 1) assert(loadSceneGroupStateFromStorage().groups.length === 2, 'Read must preserve complete groups');
  assert(localStorage.getItem('sceneGroupState') === sceneBefore, 'Read must not rewrite scenes');
  state.groups[0].name = 'Bravo';
  saveSceneGroupStateToStorage(state);
  assert(loadSceneGroupStateFromStorage().groups[0].name === 'Bravo', 'Legacy mirror failure must not undo the authoritative save');
  const saved = localStorage.getItem('sceneGroupState');
  let rejected = false;
  try { saveSceneGroupStateToStorage({ ...state, groups: [...state.groups, { ...state.groups[0], id: 'extra' }] }); }
  catch { rejected = true; }
  assert(rejected && localStorage.getItem('sceneGroupState') === saved, 'Reject failed edits without replacing saved scenes');
  quota = Infinity;
  localStorage.setItem('lumostime_principles', JSON.stringify([{ id: 'principle', title: 'Choice', frontText: 'Front', backText: 'Back' }]));
  const card = { id: 'card', type: 'principle', title: '', principleSource: 'random', action: { type: 'none' } } as any;
  for (let day = 0; day < 730; day += 1) {
    resolvePrincipleCard(card, new Date(2024, 0, 1 + day));
  }
  assert(keys().filter(key => key.startsWith('principle_random_')).length === 1, 'Two years of daily choices must occupy one daily cache');
  const originalOpen = indexedDB.open;
  let failOnce = true;
  indexedDB.open = function(...args: any[]) {
    if (failOnce) { failOnce = false; throw new Error('Injected transient database open failure'); }
    return originalOpen.apply(this, args as any);
  } as any;
  const retrying = new StorageRepository();
  rejected = false;
  try { await retrying.setData('todos', [{ id: 'failed' }]); } catch { rejected = true; }
  assert(rejected && !keys().some(key => key.startsWith('lumostime_repo:')), 'An IDB failure must not spill core data into localStorage');
  await retrying.setData('todos', [{ id: 'latest' }]);
  assert((await retrying.getData<any[]>('todos'))[0].id === 'latest', 'Retry IndexedDB after a transient failure');
  indexedDB.open = originalOpen;
  Storage.prototype.setItem = originalSetItem;
  return { released_duplicate_bytes: releasedDuplicateBytes,
    passed: ['Real IDB recovery with zero localStorage headroom', 'Complete conflict copy archived before cleanup',
      'Scene groups retained under quota pressure and failed edits', 'Two years of random-choice caches remain bounded',
      'Transient IDB failure retries without localStorage spill'] };
};
void run().then(result => { (window as any).__storageQuotaResult = result; })
  .catch(error => { (window as any).__storageQuotaResult = { error: String(error?.stack || error) }; });
`
  },
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js')
});
await writeFile(path.join(directory, 'index.html'), '<!doctype html><meta charset="utf-8"><script src="test.js"></script>', 'utf8');
const server = createServer(async (request, response) => {
  try {
    const filename = request.url?.startsWith('/test.js') ? 'test.js' : 'index.html';
    response.setHeader('Content-Type', filename === 'test.js' ? 'text/javascript' : 'text/html; charset=utf-8');
    response.end(await readFile(path.join(directory, filename)));
  } catch { response.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Missing local smoke server');
const url = `http://127.0.0.1:${address.port}/`;
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Storage smoke exceeded 45 seconds'); app.exit(1); }, 45000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, backgroundThrottling: false } });
  const results = [];
  for (const suffix of ['', '?restart']) {
    await window.loadURL(${JSON.stringify(url)} + suffix);
    let result;
    for (let attempt = 0; attempt < 800; attempt += 1) {
      result = await window.webContents.executeJavaScript('window.__storageQuotaResult');
      if (result) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!result || result.error) throw new Error(result?.error || 'Renderer timeout');
    results.push(result);
  }
  console.log(JSON.stringify(results, null, 2));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => { server.close(); process.exitCode = code ?? 1; });
child.on('error', error => { server.close(); console.error(error); process.exitCode = 1; });

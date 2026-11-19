/**
 * @file test-ai-storage-recovery.mjs
 * @updated 2026-11-19: Verifies retained reset reasons and cross-window refresh against real IndexedDB.
 * @updated 2026-11-15: Verifies rejected AI resets preserve real IndexedDB records across reload and explicit replacements remain durable.
 * @updated 2026-11-09: Checks migrated-cache failures and unread startup protection across a real page reload.
 * @updated 2026-11-08: Seeds a bounded emergency copy before testing recovery of a larger unsaved conversation.
 * @input Injected browser localStorage quota, real IndexedDB and an isolated Electron profile
 * @output Offline capacity recovery and durable conversation persistence smoke results
 * @pos Test Runner
 * @updated 2026-11-04: Verifies recovery with a deterministic quota against real browser persistence.
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const directory = await mkdtemp(path.join(tmpdir(), 'lumostime-ai-storage-'));
await build({
  stdin: {
    sourcefile: 'ai-storage-smoke.ts', loader: 'ts', resolveDir: process.cwd(),
    contents: `
import { aiChatStorageService, AI_CHAT_STORAGE_READY_EVENT, AI_CHAT_STORAGE_SIGNAL_KEY } from './src/services/aiChatStorageService';
import { assistantBackupService } from './src/services/assistantBackupService';
import { CHAT_PERSONAS_KEY } from './src/components/ai-chat/AIBackfillChatInitialization';
import { runSyncCycle } from './src/utils/syncProtocol';
import { getLatestAIChatDiagnostic } from './src/utils/aiChatDiagnostics';
const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const run = async () => {
  if (new URLSearchParams(location.search).has('peer')) {
    await aiChatStorageService.flush();
    const publishCount = () => { (window as any).__peerSessions = aiChatStorageService.getSessions().length; };
    window.addEventListener('storage', async (event) => {
      if (event.key !== AI_CHAT_STORAGE_SIGNAL_KEY) return;
      await aiChatStorageService.refreshSessions();
      publishCount();
    });
    publishCount();
    return { passed: [] };
  }
  const browserDatabase = window.indexedDB;
  let failFirstOpen = true;
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: {
    open: (...args: Parameters<IDBFactory['open']>) => {
      if (failFirstOpen) { failFirstOpen = false; throw new Error('simulated transient open failure'); }
      return browserDatabase.open(...args);
    }
  } });
  if (sessionStorage.getItem('ai-storage-smoke-restart') === 'true') {
    let readyEvents = 0;
    window.addEventListener(AI_CHAT_STORAGE_READY_EVENT, () => { readyEvents += 1; });
    await aiChatStorageService.initialize();
    assert(!aiChatStorageService.isReady(), 'An unread startup archive must not be announced as empty/ready');
    assert(readyEvents === 0, 'Failed startup must not trigger placeholder-session persistence');
    await aiChatStorageService.flush();
    const sessions = aiChatStorageService.getSessions() as any[];
    assert(sessions[0]?.id === 'legacy-session', 'Restart must recover the original conversation');
    assert(sessions[0].messages[0].content === 'A'.repeat(128 * 1024) + 'tail'.repeat(128 * 1024), 'Restart lost message text');
    if (sessionStorage.getItem('ai-chat-restore-checked') === 'true') {
      const blocked = getLatestAIChatDiagnostic();
      assert(blocked?.source === 'cloud_restore' && blocked.reason === 'history_reset' && blocked.outcome === 'blocked',
        'The blocked reset reason must survive a renderer reload');
      assert(localStorage.getItem(CHAT_PERSONAS_KEY)?.includes('custom-persona'), 'Rejected restore lost the custom persona after reload');
      await assistantBackupService.applyBackupPayload({ chat: { sessions: [], personas: [] } }, { mode: 'replace' });
      const confirmed = getLatestAIChatDiagnostic();
      assert(confirmed?.source === 'backup_restore' && confirmed.outcome === 'confirmed'
        && confirmed.before?.messages === 1 && confirmed.after?.messages === 0, 'Missing confirmed reset message counts');
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = browserDatabase.open('lumostime_ai_storage_v1');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const stored = await new Promise<unknown>((resolve, reject) => {
        const request = database.transaction('chat_sessions').objectStore('chat_sessions').get('current');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      database.close();
      assert(JSON.stringify(stored) === '[]', 'Explicit replacement did not commit to IndexedDB');
      return { passed: ['Blocked AI reset preserves the full conversation and custom persona after reload',
        'Reset reason survives reload and a confirmed replacement records before/after message counts',
        'Explicit empty restore commits to the real database before reporting completion'] };
    }

    localStorage.setItem(CHAT_PERSONAS_KEY, JSON.stringify([{ id: 'custom-persona', name: 'My persona' }]));
    let rejected = false;
    try { await assistantBackupService.applyBackupPayload({ chat: { sessions: [], personas: [] } }); }
    catch (error) { rejected = (error as Error).name === 'AIChatRestoreError'; }
    assert(rejected, 'An unconfirmed empty restore was accepted');
    rejected = false;
    try { await assistantBackupService.applyBackupPayload({ chat: { sessions: 'invalid' } }, { mode: 'replace' }); }
    catch (error) { rejected = (error as Error).name === 'AIChatRestoreError'; }
    assert(rejected, 'An explicit restore accepted malformed chat data');
    assert((aiChatStorageService.getSessions() as any[])[0]?.messages[0].content === sessions[0].messages[0].content,
      'Rejected restores changed the conversation');

    const local = { aiData: { chat: { sessions, personas: [{ id: 'custom-persona', name: 'My persona' }] } } };
    const remote = { aiData: { chat: { sessions: [{ id: 'placeholder', messages: [] }], personas: [] } } };
    let applied = false;
    const result = await runSyncCycle({
      readLocal: () => local, readRemote: async () => remote,
      readCheckpoint: () => null, legacyPending: () => false,
      acknowledge: () => { throw new Error('Blocked restore was acknowledged'); },
      upload: async () => { throw new Error('Blocked restore performed an upload'); },
      prepareRestore: async () => { throw new Error('Blocked restore started transferring data'); },
      applyRestore: async () => { applied = true; }, backupRemote: async () => {}
    });
    assert(result.direction === 'conflict' && !applied, 'Automatic sync failed to protect existing conversations');
    sessionStorage.setItem('ai-chat-restore-checked', 'true');
    return { passed: ['Unread startup database stays unready after an injected open failure',
      'Retry after page reload restores the entire durable conversation',
      'Malformed and unconfirmed empty AI restores leave stored conversations untouched',
      'Automatic AI reset stops before transfer and requires a conflict choice'], reload: true };
  }
  const originalText = 'A'.repeat(128 * 1024);
  aiChatStorageService.setSessions([{ id: 'legacy-session', messages: [{ id: 'message', content: originalText }] }]);
  await aiChatStorageService.initialize();
  assert(!aiChatStorageService.isIndexedDbReady(), 'Expected the first database attempt to fail');
  const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!);
  const legacyKey = keys.find((key) => localStorage.getItem(key)?.includes('legacy-session'));
  assert(legacyKey, 'Expected the durable legacy conversation before recovery');
  const browserSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key: string, value: string) {
    key = String(key); value = String(value);
    let bytes = 0;
    for (let index = 0; index < this.length; index += 1) {
      const storedKey = this.key(index)!;
      bytes += (storedKey.length + (this.getItem(storedKey)?.length || 0)) * 2;
    }
    const previous = this.getItem(key);
    bytes += ((previous === null ? key.length : 0) + value.length - (previous?.length || 0)) * 2;
    if (bytes > 2 * 1024 * 1024) throw new DOMException('Injected browser storage quota', 'QuotaExceededError');
    return browserSetItem.call(this, key, value);
  };
  let filled = false;
  let fillError = '';
  for (let index = 0; index < 200; index += 1) {
    try { localStorage.setItem('capacity-test-padding-' + index, 'p'.repeat(128 * 1024)); }
    catch (error) { fillError = String((error as Error).name) + ': ' + String((error as Error).message);
      filled = (error as Error).name === 'QuotaExceededError'; break; }
  }
  assert(filled, 'Expected the injected browser quota exception; keys=' + localStorage.length + '; error=' + fillError);
  const latestText = originalText + 'tail'.repeat(128 * 1024);
  aiChatStorageService.setSessions([{ id: 'legacy-session', messages: [{ id: 'message', content: latestText }] }]);
  assert(!localStorage.getItem(legacyKey!)?.includes('tail'), 'The oversized legacy replacement should have failed');
  await aiChatStorageService.flush();
  assert(aiChatStorageService.isIndexedDbReady(), 'Expected database recovery');
  assert(localStorage.getItem(legacyKey!) === null, 'Expected the committed legacy copy to be released');
  const request = browserDatabase.open('lumostime_ai_storage_v1');
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  const stored = await new Promise<any[]>((resolve, reject) => {
    const read = database.transaction('chat_sessions', 'readonly').objectStore('chat_sessions').get('current');
    read.onsuccess = () => resolve(read.result); read.onerror = () => reject(read.error);
  });
  database.close();
  assert(stored[0].messages[0].content === latestText, 'Expected the entire latest message in durable IndexedDB');
  localStorage.setItem('sync-capacity-test', 'checkpoint');
  assert(localStorage.getItem('sync-capacity-test') === 'checkpoint', 'Expected capacity for critical small writes');
  assert(localStorage.getItem('capacity-test-padding-0') !== null, 'Recovery must not clear unrelated data');
  const browserTransaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function(names: any, mode?: any, options?: any) {
    if (names === 'background_history' && mode === 'readwrite') throw new Error('Injected history transaction failure');
    return browserTransaction.call(this, names, mode, options);
  };
  aiChatStorageService.setBackgroundHistory([{ id: 'new-background-history' }]);
  for (let attempt = 0; attempt < 100 && aiChatStorageService.isIndexedDbReady(); attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert(!aiChatStorageService.isIndexedDbReady(), 'Expected fallback after the history write failed');
  assert((aiChatStorageService.getSessions() as any[])[0]?.messages[0].content === latestText,
    'Own legacy cleanup was mistaken for conversation deletion');
  IDBDatabase.prototype.transaction = browserTransaction;
  const browserNow = Date.now;
  Date.now = () => browserNow() + 31_000;
  try { await aiChatStorageService.flush(); } finally { Date.now = browserNow; }
  assert((aiChatStorageService.getSessions() as any[])[0]?.messages[0].content === latestText,
    'Recovery replaced the migrated conversation');
  sessionStorage.setItem('ai-storage-smoke-restart', 'true');
  return { passed: ['Quota pressure injected against real browser storage', 'Transient IndexedDB failure recovered',
    'Latest unsaved conversation persisted without text loss', 'Committed legacy copy released',
    'Small checkpoint writes resume without clearing unrelated data',
    'History transaction failure preserves migrated conversation through recovery'], reload: true };
};
void run().then(result => { (window as any).__storageResult = result; })
  .catch(error => { (window as any).__storageResult = { error: String(error?.stack || error) }; });
`
  },
  bundle: true, platform: 'browser', format: 'iife', outfile: path.join(directory, 'test.js'),
  loader: { '.md': 'text' },
  define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}' }
});
await writeFile(path.join(directory, 'index.html'), '<!doctype html><meta charset="utf-8"><script src="test.js"></script>', 'utf8');
const server = createServer(async (request, response) => {
  try {
    const filename = request.url === '/test.js' ? 'test.js' : 'index.html';
    response.setHeader('Content-Type', filename === 'test.js' ? 'text/javascript' : 'text/html; charset=utf-8');
    response.end(await readFile(path.join(directory, filename)));
  } catch { response.writeHead(500).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Missing local test server address');
const testUrl = `http://127.0.0.1:${address.port}/`;
await writeFile(path.join(directory, 'main.cjs'), `
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
app.setPath('userData', path.join(__dirname, 'profile'));
setTimeout(() => { console.error('Storage smoke exceeded 45 seconds'); app.exit(1); }, 45000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, backgroundThrottling: false } });
  let peer;
  await window.loadURL(${JSON.stringify(testUrl)});
  let result;
  const passed = [];
  for (let phase = 0; phase < 3; phase += 1) {
    result = undefined;
    for (let attempt = 0; attempt < 400; attempt += 1) {
      result = await window.webContents.executeJavaScript('window.__storageResult');
      if (result) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    passed.push(...(result?.passed || []));
    if (!result?.reload || result.error) break;
    if (phase === 1) {
      peer = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, backgroundThrottling: false } });
      await peer.loadURL(${JSON.stringify(testUrl + '?peer')});
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (await peer.webContents.executeJavaScript('window.__peerSessions === 1')) break;
        if (attempt === 99) throw new Error('Peer renderer did not load the existing conversation');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }
    await window.loadURL(${JSON.stringify(testUrl)});
  }
  if (peer && result && !result.error) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await peer.webContents.executeJavaScript('window.__peerSessions === 0')) break;
      if (attempt === 99) throw new Error('Peer renderer kept the old conversation after a committed replacement');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    passed.push('A separate renderer reloads committed sessions from the same IndexedDB profile');
  }
  console.log(JSON.stringify(result ? { ...result, passed } : { error: 'Renderer timeout' }, null, 2));
  app.exit(result && !result.error ? 0 : 1);
}).catch(error => { console.error(error); app.exit(1); });
`, 'utf8');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require('electron'), [path.join(directory, 'main.cjs')], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', (code) => { server.close(); process.exitCode = code ?? 1; });
child.on('error', (error) => { server.close(); console.error(error); process.exitCode = 1; });

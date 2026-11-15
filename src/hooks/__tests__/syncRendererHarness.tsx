/**
 * @file syncRendererHarness.tsx
 * @updated 2026-11-15: Exercises AI reset conflicts, explicit replacements and preflight rejection before unrelated state changes.
 * @updated 2026-11-03: Verifies idle audits avoid backup reads and legacy/burst changes still synchronize.
 * @updated 2026-10-07: Exercises daily backup background deferral, latest data and restart recovery.
 * @updated 2026-10-07: Verifies node-category-only uploads and classification restore.
 * @updated 2026-10-06: Verifies node-only edits upload and restored aliases/descriptions survive.
 * @input Real React hook renders with isolated contexts and cloud adapter
 * @output Machine-readable integration results for the Electron test runner
 * @pos Test (Cloud Sync Renderer)
 * @updated 2026-10-04: Verifies modern navigation events schedule appearance uploads.
 * @updated 2026-10-04: Verifies appearance restoration preserves synchronized sticker metadata.
 * @updated 2026-10-22: Verifies no-op checks and edit preflights transfer no full snapshot bodies.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { useSyncManager } from '../useSyncManager';
import { backupRead, Capacitor, cloud, lifecycle, state, update, webdavService } from './syncHarnessMocks';
import { hasPendingLocalDataEdit } from '../../utils/localDataTimestamp';
import { DAILY_BACKUP_STATE_PREFIX } from '../../utils/dailyBackupScheduler';
import { getCloudDestinationIdentity } from '../../utils/syncUtils';

declare global {
  interface Window { __syncTestResult?: { passed: string[]; error?: string }; }
}
const passed: string[] = [];
let manager: ReturnType<typeof useSyncManager>;
const Probe = () => {
  manager = useSyncManager();
  return <div>{manager.isApplyingCloud ? 'applying' : 'ready'}</div>;
};
let root = createRoot(document.getElementById('root')!);
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const until = async (predicate: () => boolean, label: string) => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 5000) throw new Error('Timeout: ' + label);
    await delay(10);
  }
};
const main = () => cloud.files.get('lumostime_backup.json');
const uploads = () => cloud.uploads.filter(name => name === 'lumostime_backup.json').length;
const nodeFixture = { id: 'node-1', name: '小林', aliases: ['林林'], categoryId: 'people', description: '节点简介', createdAt: 1, updatedAt: 2 };
const nodeCategoryFixture = { id: 'people', name: '人物', createdAt: 1, updatedAt: 2 };
const edit = (text: string) => update('data', { logs: [{ id: 'log-1', startTime: 1, endTime: 2, note: text }] });
const waitIdle = () => until(() => !state.settings.isSyncing, 'idle');

async function run() {
  root.render(<Probe />);
  await until(() => !!main() && !state.settings.isSyncing, 'startup upload');
  check(uploads() === 1, 'startup should upload once');
  await delay(250);
  check(uploads() === 1, 'generated export dates must not cause uploads');
  passed.push('startup and no-op export metadata');

  await delay(500);
  const idleBackupReads = backupRead.count;
  await delay(700);
  check(backupRead.count === idleBackupReads, 'Unchanged idle audits rebuilt the full backup');
  passed.push('unchanged idle storage audits perform no full backup reads');

  localStorage.setItem('test-theme', 'legacy-write-without-event');
  await until(() => main().appearanceData.storage.theme === 'legacy-write-without-event' && !state.settings.isSyncing, 'legacy storage write');
  passed.push('legacy storage writers without events are still detected and uploaded');

  await delay(500);
  const readsBeforeBurst = backupRead.count;
  for (let index = 0; index < 25; index += 1) window.dispatchEvent(new Event('color-scheme-changed'));
  check(backupRead.count === readsBeforeBurst, 'A notification burst rebuilt backups synchronously');
  await delay(350);
  check(backupRead.count === readsBeforeBurst + 1, `A notification burst produced ${backupRead.count - readsBeforeBurst} checks instead of one`);
  passed.push('25 same-turn notifications coalesce into one content check');

  const readsBeforeCheck = cloud.reads;
  const bodiesBeforeCheck = cloud.fullReads;
  await manager.handleQuickSync();
  await waitIdle();
  check(cloud.reads > readsBeforeCheck, 'no-op sync must still check the server');
  check(cloud.fullReads === bodiesBeforeCheck, 'unchanged checks must not download full JSON bodies');
  passed.push('unchanged sync checks use server-confirmed cached snapshots');

  backupRead.notifyOnRead = true;
  window.dispatchEvent(new Event('color-scheme-changed'));
  backupRead.notifyOnRead = false;
  const beforeReentrantUploads = uploads();
  await delay(250);
  check(uploads() === beforeReentrantUploads, 'nested data notifications should not cause recursive edits');
  passed.push('snapshot tracking ignores reentrant notifications');

  const bodiesBeforeEdit = cloud.fullReads;
  edit('first');
  await until(() => main().logs[0]?.note === 'first' && !state.settings.isSyncing, 'first edit');
  check(cloud.fullReads === bodiesBeforeEdit + 1, 'edit preflights must reuse versions; full read is required only for upload verification');
  passed.push('edit upload downloads one full body for verification only');
  localStorage.setItem('test-theme', 'new-theme');
  window.dispatchEvent(new Event('color-scheme-changed'));
  await until(() => main().appearanceData.storage.theme === 'new-theme' && !state.settings.isSyncing, 'appearance');
  check(main().logs[0].note === 'first', 'long-lived appearance listener uploaded old logs');
  passed.push('long-lived callbacks read latest React data');

  update('data', { nodes: [nodeFixture] });
  await until(() => main().nodes?.[0]?.description === '节点简介' && !state.settings.isSyncing, 'node-only edit upload');
  check(main().nodes[0].aliases[0] === '林林', 'Node aliases missing from backup');
  passed.push('node-only metadata edits enter the cloud backup');
  update('data', { nodeCategories: [nodeCategoryFixture] });
  await until(() => main().nodeCategories?.[0]?.name === '人物' && !state.settings.isSyncing, 'node category upload');
  passed.push('node-category-only edits enter the cloud backup');

  for (const event of ['navigationBackgroundChange', 'navigationBackgroundModeChange', 'navigationTransparencyChange']) {
    localStorage.setItem('test-theme', event);
    window.dispatchEvent(new Event(event));
    await until(() => main().appearanceData.storage.theme === event && !state.settings.isSyncing, event);
  }
  passed.push('modern navigation appearance events trigger automatic uploads');

  update('category', { majorGoals: [{ id: 'goal-1', title: 'new goal' }] });
  await until(() => main().majorGoals.length === 1 && !state.settings.isSyncing, 'major goals');
  passed.push('major-goal-only edits trigger upload without DOM input');

  let release!: () => void;
  let entered = false;
  cloud.uploadGate = () => new Promise<void>(resolve => { entered = true; release = resolve; });
  edit('during-upload-a');
  await until(() => entered, 'upload gate');
  edit('during-upload-b');
  await delay(20);
  check(hasPendingLocalDataEdit(), 'edit should remain pending');
  cloud.uploadGate = null;
  release();
  await until(() => main().logs[0].note === 'during-upload-b' && !state.settings.isSyncing, 'follow-up upload');
  check(!hasPendingLocalDataEdit(), 'latest edit should now be acknowledged');
  passed.push('edits during transfer are uploaded in the next batch');

  cloud.files.set('lumostime_backup.json', { ...main(), logs: [{ id: 'cloud', startTime: 1, endTime: 2, note: 'remote-new' }], syncRevision: 'remote-new' });
  entered = false;
  cloud.backupGate = () => new Promise<void>(resolve => { entered = true; release = resolve; });
  window.dispatchEvent(new Event('online'));
  await until(() => entered, 'restore backup gate');
  edit('keep-local-edit');
  await delay(20);
  cloud.backupGate = null;
  release();
  await until(() => manager.syncConflictModalState.isOpen, 'concurrent restore conflict');
  check(state.data.logs[0].note === 'keep-local-edit', 'restore overwrote a new local edit');
  passed.push('restore aborts when local data changes during preparation');

  const restoredStickerSets = [{ id: 'theme:unused:sticker-set-garden', name: 'Garden', stickerIds: ['flower'], status: 'active', createdAt: 1, updatedAt: 1 }];
  const restoredStickers = [{ id: 'flower', setId: restoredStickerSets[0].id, imageFilename: 'flower.webp', sortOrder: 0, status: 'active', createdAt: 1, updatedAt: 1 }];
  cloud.files.set('lumostime_backup.json', {
    ...main(), logs: [{ id: 'cloud', startTime: 1, endTime: 2, note: 'remote-newer' }], syncRevision: 'remote-newer',
    customStickerSets: restoredStickerSets, customStickers: restoredStickers,
    nodes: [{ ...nodeFixture, description: '云端简介' }],
    nodeCategories: [nodeCategoryFixture]
  });
  await manager.handleConflictDownload();
  await until(() => manager.syncConflictModalState.isOpen, 'rechecked conflict');
  check(state.data.logs[0].note === 'keep-local-edit', 'stale conflict choice was applied');
  await waitIdle();
  await manager.handleConflictDownload();
  await until(() => state.data.logs[0].note === 'remote-newer' && !state.settings.isSyncing, 'restore committed');
  check(JSON.stringify(state.settings.customStickerSets) === JSON.stringify(restoredStickerSets), 'appearance restore overwrote synchronized sticker sets');
  check(JSON.stringify(state.settings.customStickers) === JSON.stringify(restoredStickers), 'appearance restore overwrote synchronized sticker images');
  check(state.data.nodes[0]?.description === '云端简介' && state.data.nodes[0]?.aliases[0] === '林林', 'Node metadata did not restore');
  check(state.data.nodeCategories[0]?.id === 'people' && state.data.nodes[0]?.categoryId === 'people', 'Node categories did not restore');
  passed.push('cloud restore preserves node aliases and descriptions');
  passed.push('appearance restoration preserves synchronized sticker metadata');
  const before = uploads();
  await delay(250);
  check(uploads() === before, 'restored data was uploaded again');
  check(!manager.isApplyingCloud && !state.settings.isRestoring.current, 'restore lock leaked');
  passed.push('conflict revalidation and React restore completion without echo uploads');

  update('settings', { manualSyncMode: true });
  await delay(30);
  edit('manual edit');
  await delay(250);
  check(uploads() === before, 'manual mode unexpectedly uploaded');
  await manager.handleManualUpload();
  check(main().logs[0].note === 'manual edit', 'manual upload missed latest state');
  passed.push('manual and automatic transfers use the same coordinator');

  const dailyKey = DAILY_BACKUP_STATE_PREFIX + encodeURIComponent(getCloudDestinationIdentity(webdavService as any));
  const seedMissedBackup = () => localStorage.setItem(dailyKey, JSON.stringify({
    time: '22:00', nextDueAt: Date.now() - 86_400_000, pendingSince: null
  }));
  const dailyState = () => JSON.parse(localStorage.getItem(dailyKey)!);
  let visibility = 'hidden';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  seedMissedBackup();
  const beforeDaily = uploads();
  update('settings', { dailyBackupEnabled: true });
  await delay(50);
  edit('latest scheduled backup');
  await delay(50);
  check(uploads() === beforeDaily, 'background daily backup unexpectedly uploaded');
  check(dailyState().pendingSince !== null, 'missed daily backup was not persisted');

  Capacitor.native = true;
  lifecycle.callback({ isActive: false });
  visibility = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  await delay(50);
  check(uploads() === beforeDaily, 'visible native WebView backed up while the app was inactive');
  lifecycle.callback({ isActive: true });
  lifecycle.callback({ isActive: true });
  window.dispatchEvent(new Event('online'));
  await until(() => main().logs[0].note === 'latest scheduled backup' && !state.settings.isSyncing && dailyState().pendingSince === null, 'daily foreground catch-up');
  check(uploads() === beforeDaily + 1, 'duplicate lifecycle events caused multiple daily backups');
  check(dailyState().nextDueAt > Date.now(), 'successful backup did not schedule tomorrow');
  check(cloud.uploads.some(name => name.startsWith('backups/cloud_backup_')), 'scheduled overwrite skipped cloud safety backup');
  passed.push('manual daily backup persists missed work, respects native foreground and uploads latest data once');

  update('settings', { dailyBackupEnabled: false });
  await delay(20);
  seedMissedBackup();
  cloud.failReads = true;
  edit('daily offline edit');
  update('settings', { dailyBackupEnabled: true });
  await until(() => dailyState().pendingSince !== null && cloud.reads > 0 && !state.settings.isSyncing, 'failed daily backup remains pending');
  const beforeRestart = uploads();
  await delay(50);
  check(uploads() === beforeRestart, 'failed backup overwrote cloud data');
  root.unmount();
  cloud.failReads = false;
  root = createRoot(document.getElementById('root')!);
  root.render(<Probe />);
  await until(() => main().logs[0].note === 'daily offline edit' && !state.settings.isSyncing && dailyState().pendingSince === null, 'restart daily catch-up');
  passed.push('daily upload failure survives remount and retries before the next scheduled time');
  update('settings', { dailyBackupEnabled: false });
  await delay(20);
  Capacitor.native = false;

  cloud.failReads = true;
  update('settings', { manualSyncMode: false });
  await delay(50);
  edit('offline edit');
  const offlineUploads = uploads();
  await delay(150);
  check(uploads() === offlineUploads, 'network failure was treated as missing cloud');
  cloud.failReads = false;
  window.dispatchEvent(new Event('online'));
  await until(() => main().logs[0].note === 'offline edit' && !state.settings.isSyncing, 'reconnect');
  passed.push('network failure preserves edits and reconnect retries');

  Capacitor.native = true;
  const readsBeforeBackground = backupRead.count;
  localStorage.setItem('test-theme', 'native-background-edit');
  window.dispatchEvent(new Event('color-scheme-changed'));
  lifecycle.callback({ isActive: false });
  check(backupRead.count > readsBeforeBackground && hasPendingLocalDataEdit(), 'Native backgrounding did not flush a pending content check');
  lifecycle.callback({ isActive: true });
  await until(() => main().appearanceData.storage.theme === 'native-background-edit' && !state.settings.isSyncing, 'native pending check flush');
  Capacitor.native = false;
  passed.push('native backgrounding flushes pending preference edits before timers can suspend');

  const localAI = { chat: {
    sessions: [{ id: 'ai-session', messages: [{ id: 'ai-message', role: 'user', content: 'Keep my chat.', createdAt: 1 }] }],
    personas: [{ id: 'custom-persona', name: 'Custom' }]
  } };
  backupRead.aiData = localAI;
  window.dispatchEvent(new Event('lumostime:ai-backup-changed'));
  await until(() => main().aiData.chat.sessions?.[0]?.id === 'ai-session' && !state.settings.isSyncing, 'AI history upload');
  cloud.files.set('lumostime_backup.json', { ...main(), syncRevision: 'blank-ai-remote', aiData: { chat: { sessions: [], personas: [] } } });
  window.dispatchEvent(new Event('online'));
  await until(() => manager.syncConflictModalState.isOpen, 'AI reset conflict');
  check(backupRead.aiData === localAI, 'Automatic sync erased local AI history');
  await manager.handleConflictDownload();
  await until(() => !state.settings.isSyncing && !manager.syncConflictModalState.isOpen, 'confirmed AI replacement');
  check(backupRead.restoreMode === 'replace', 'Explicit conflict choice did not authorize a replacement');
  check(JSON.stringify(backupRead.aiData) === JSON.stringify({ chat: { sessions: [], personas: [] } }), 'Confirmed AI replacement was not applied');
  passed.push('automatic AI resets require a conflict choice and explicit replacement still works');

  const logsBeforeRejectedRestore = state.data.logs;
  backupRead.restoreError = new Error('Invalid AI backup');
  let rejected = false;
  try { await manager.handleLocalDataUpdate({ logs: [], aiData: { chat: { sessions: 'invalid' } } }); }
  catch { rejected = true; }
  backupRead.restoreError = null;
  check(rejected && state.data.logs === logsBeforeRejectedRestore, 'Invalid AI backup partially changed other application data');
  passed.push('AI restore preflight runs before changing other application records');

  root.unmount();
  await delay(20);
  check(lifecycle.removed, 'native listener leaked after unmount');
  passed.push('listener and queue cleanup');
  window.__syncTestResult = { passed };
}

run().catch(error => {
  root.unmount();
  window.__syncTestResult = { passed, error: error?.stack || String(error) };
});

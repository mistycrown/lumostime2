/**
 * @file imageManagementHarness.tsx
 * @input Real settings view, IndexedDB storage, shared references and ZIP services
 * @output Renderer assertions and desktop/mobile screenshot checkpoints using synthetic data
 * @updated 2026-11-03: Replays bundled avatar/mood defaults without creating false missing-file warnings.
 * @updated 2026-11-03: Exercises rebuild, shared theme/content files, saved presets, draft protection, export and cleanup.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { DataManagementView } from '../../views/settings/DataManagementView';
import { imageService } from '../../services/imageService';
import { imageExportService } from '../../services/imageExportService';
import { THEME_KEYS, TIMEPAL_KEYS } from '../../constants/storageKeys';
import { savePersistedActiveSessions } from '../../utils/sessionPersistence';
import { useImageManager } from '../../hooks/useImageManager';
import { timePalCustomService } from '../../services/timePalCustomService';

declare global { interface Window {
  __imageManagementResult?: { passed: string[]; error?: string };
  __imageManagementCapture?: string | null;
} }
const passed: string[] = [];
const delay = () => new Promise(resolve => setTimeout(resolve, 50));
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const until = async (predicate: () => boolean) => {
  for (let attempt = 0; attempt < 200; attempt++) { if (predicate()) return; await delay(); }
  throw new Error('Renderer timeout: ' + document.body.innerText);
};
const click = (label: string) => {
  const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === label);
  check(button && !button.disabled, 'Missing/enabled button: ' + label);
  button!.click();
};
const capture = async (name: string) => {
  window.__imageManagementCapture = name;
  await until(() => !window.__imageManagementCapture);
};

async function run() {
  localStorage.clear();
  const pixel = await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=')).blob();
  const photo = await imageService.saveImage(pixel);
  const theme = await imageService.saveImage(pixel, 'theme');
  await imageService.writeImage(`thumb_${theme}`, pixel);
  await imageService.writeImage('thumb_orphan.png', pixel);
  await imageService.writeImage('draft.png', pixel);
  await imageService.writeImage('thumb_draft.png', pixel);
  await imageService.writeImage('saved-card.png', pixel);
  localStorage.setItem('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: theme }, { imageFilename: photo }]));
  localStorage.setItem('lumostime_ai_chat_personas_v1', JSON.stringify(['default', 'cat', 'professor', 'sister'].map(name => ({ avatarImage: `/aipic/${name}.webp` }))));
  localStorage.setItem(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([{ snapshot: { storage: {
    'lumostime_card_background_groups_v1': JSON.stringify([{ imageFilenames: ['saved-card.png'] }])
  } } }]));
  savePersistedActiveSessions([{ id: 'draft', activityId: 'work', categoryId: 'category', activityName: 'Work', activityIcon: 'W', startTime: 100, images: ['draft.png'] }]);
  const logs = [{ id: 'log', images: [photo, 'missing.png'] }] as any;
  const root = createRoot(document.getElementById('root')!);
  root.render(<DataManagementView {...{
    logs, todos: [], dailyReviews: [{ date: '2026-01-01', moodEmoji: 'image:/sticker/water1/04' }] as any,
    weeklyReviews: [], monthlyReviews: [], categories: [],
    todoCategories: [], scopes: [], nodes: [], nodeCategories: [], collections: [], collectionEntries: [],
    onBack() {}, onExport() {}, onImport() {}, onReset() {}, onClearData() {},
    onToast(kind: string, message: string) { console.log('TEST_TOAST', kind, message); },
    onCleanupCloudBackups: async () => {}, onCheckCloudImageConsistency: async () => '',
    onSyncCloudImages: async () => ({ message: '', report: '' })
  }} />);
  await until(() => document.body.innerText.includes('共 8 个'));
  check(document.body.innerText.includes('日志/待办 1 张，主题 3 张，共用 1 张'), 'Wrong group summary');
  passed.push('Shared image counts and saved theme resources');
  click('修复图片列表');
  await until(() => !![...document.querySelectorAll('button')].find(button => button.textContent === '开始修复'));
  click('开始修复');
  await until(() => document.body.innerText.includes('# 图片列表重建报告'));
  check(document.body.innerText.includes('引用但本地缺失：2 个文件'), 'Rebuild hid missing files');
  check(!document.body.innerText.includes('/aipic/') && !document.body.innerText.includes('/sticker/'), 'Bundled defaults were reported as missing user files');
  check(document.body.innerText.includes('来源：日志「log」'), 'Missing file report did not identify its referring record');
  check(imageService.getReferencedImagesList().includes('missing.png'), 'Rebuild dropped a recovery reference');
  passed.push('Rebuild report and recovery references');
  await capture('image-management-desktop');
  await capture('image-management-mobile');

  const downloads = new Map<string, Blob>();
  const createUrl = URL.createObjectURL.bind(URL);
  URL.createObjectURL = blob => { const url = createUrl(blob); downloads.set(url, blob as Blob); return url; };
  const clickAnchor = HTMLAnchorElement.prototype.click;
  const archives: Blob[] = [];
  HTMLAnchorElement.prototype.click = function () { if (this.download.endsWith('.zip')) archives.push(downloads.get(this.href)!); else clickAnchor.call(this); };
  try {
    click('导出图片');
    await until(() => document.body.innerText.includes('已打包 5 张，8 个文件'));
    check(archives.length === 1, 'Unexpected ZIP count');
    const zip = await JSZip.loadAsync(await archives[0].arrayBuffer());
    check(Object.keys(zip.files).length === 8, 'Actual archive entries differ from UI');
    check(!!zip.file('saved-card.png') && !!zip.file('thumb_draft.png'), 'Full backup omitted saved theme or draft');
    passed.push('ZIP entries agree with displayed image/file counts');
  } finally { URL.createObjectURL = createUrl; HTMLAnchorElement.prototype.click = clickAnchor; }

  click('执行清理（删除图片）');
  await until(() => !![...document.querySelectorAll('button')].find(button => button.textContent === '删除'));
  click('删除');
  await until(() => document.body.innerText.includes('共 6 个'));
  const remaining = await imageService.listImages();
  check(remaining.length === 6 && remaining.includes('draft.png') && remaining.includes('saved-card.png'), 'Cleanup removed protected resources');
  check(!remaining.includes(`thumb_${theme}`) && !remaining.includes('thumb_orphan.png'), 'Cleanup retained obsolete files');
  check((await imageExportService.getExportImageSummary()).totalFiles === remaining.length, 'Cleanup left stale export counts');
  passed.push('Cleanup deletes obsolete files, preserves drafts/presets and refreshes summary');

  localStorage.setItem(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([{
    id: 'shared-timepal', name: 'Shared', createdAt: 1, updatedAt: 1,
    stageFilenames: [photo, theme, 'saved-card.png', 'draft.png', 'saved-card.png']
  }]));
  await timePalCustomService.deleteItem('shared-timepal');
  check((await imageService.listImages()).length === 6, 'TimePal deletion removed shared or saved resources');
  passed.push('TimePal removal preserves content, saved themes and draft images');

  const probeHost = document.createElement('div');
  document.body.appendChild(probeHost);
  const probeRoot = createRoot(probeHost);
  const missingImages = ['missing.png'];
  let observedImages: string[] = [];
  let readCompleted = false;
  const originalRead = imageService.getImageUrl;
  imageService.getImageUrl = async () => { readCompleted = true; return null; };
  function MissingImageProbe() {
    const { images } = useImageManager(missingImages);
    React.useEffect(() => { observedImages = images; }, [images]);
    return null;
  }
  try {
    probeRoot.render(<MissingImageProbe />);
    await until(() => readCompleted);
    await delay();
    check(observedImages.includes('missing.png'), 'Attachment hook silently dropped a recoverable reference');
    passed.push('Attachment editor keeps unreadable image references for later recovery');
  } finally { imageService.getImageUrl = originalRead; probeRoot.unmount(); probeHost.remove(); }
  window.__imageManagementResult = { passed };
}
run().catch(error => { window.__imageManagementResult = { passed, error: error.stack || String(error) }; });

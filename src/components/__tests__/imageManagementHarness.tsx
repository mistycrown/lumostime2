/**
 * @file imageManagementHarness.tsx
 * @updated 2026-11-03: Reproduces private TimePal deletion with real IndexedDB and checks checkbox-only bulk selection.
 * @input Real settings view, IndexedDB storage, shared references and ZIP services
 * @output Renderer assertions and desktop/mobile screenshot checkpoints using synthetic data
 * @updated 2026-11-03: Tests cloud recovery, selectable invalid references, cancellation and persistence.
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
import { imageMissingReferenceService } from '../../services/imageMissingReferenceService';
import { getStoredCustomStickerState } from '../../services/customStickerAssetService';
import { cloudFiles } from './imageManagementMocks';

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
  let latestLogs = logs;
  function TestHost() {
    const [records, setRecords] = React.useState(logs);
    const reviews = [{ date: '2026-01-01', moodEmoji: 'image:/sticker/water1/04' }] as any;
    return <DataManagementView {...{
    logs: records, todos: [], dailyReviews: reviews,
    weeklyReviews: [], monthlyReviews: [], categories: [],
    todoCategories: [], scopes: [], nodes: [], nodeCategories: [], collections: [], collectionEntries: [],
    onBack() {}, onExport() {}, onImport() {}, onReset() {}, onClearData() {},
    onToast(kind: string, message: string) { console.log('TEST_TOAST', kind, message); },
    onCleanupCloudBackups: async () => {}, onCheckCloudImageConsistency: async () => '',
    onSyncCloudImages: async () => ({ message: '', report: '' }),
    onRemoveMissingImageReferences: (preview: any, selected: string[]) => imageMissingReferenceService.remove(
      { logs: records, todos: [], dailyReviews: reviews, ...getStoredCustomStickerState() }, preview, selected,
      async updated => { latestLogs = updated.logs; setRecords(updated.logs); }
    )
  }} />;
  }
  root.render(<TestHost />);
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

  const beforePrivateManifest = imageService.getReferencedImageManifest();
  const beforePrivatePresets = localStorage.getItem(THEME_KEYS.CUSTOM_PRESETS)!;
  const privateStages = Array.from({ length: 5 }, (_, i) => `private-pal-${i}.png`);
  for (const filename of privateStages) await imageService.writeImage(filename, pixel);
  const privatePal = { id: 'private-pal', name: 'Private pal', stageFilenames: privateStages, createdAt: 1, updatedAt: 1 };
  localStorage.setItem(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([privatePal]));
  localStorage.setItem(TIMEPAL_KEYS.TYPE, 'custom:private-pal');
  localStorage.setItem(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([...JSON.parse(beforePrivatePresets), {
    id: 'old-copy', timePal: 'custom:private-pal', snapshot: { storage: {
      [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([privatePal]), [TIMEPAL_KEYS.TYPE]: 'custom:private-pal'
    } }
  }]));
  localStorage.setItem('lumos_referenced_images', JSON.stringify([...beforePrivateManifest.content, ...beforePrivateManifest.theme, ...privateStages]));
  await timePalCustomService.deleteItem('private-pal');
  check(!(await imageService.listImages()).some(filename => privateStages.includes(filename)), 'Private TimePal files survived deletion');
  check(!imageService.getReferencedImagesList().some(filename => privateStages.includes(filename)), 'Legacy manifest retained deleted stages');
  check(!localStorage.getItem(THEME_KEYS.CUSTOM_PRESETS)!.includes('private-pal'), 'Saved catalogs retained deleted TimePal references');
  localStorage.setItem(THEME_KEYS.CUSTOM_PRESETS, beforePrivatePresets);
  imageService.updateReferencedImageManifest(beforePrivateManifest);
  passed.push('Deleting a private TimePal releases all five IndexedDB files and old snapshot/manifest references');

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
  cloudFiles.set('missing.png', await pixel.arrayBuffer());
  localStorage.setItem(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([{
    id: 'lost', name: 'Lost custom pal', stageFilenames: Array.from({ length: 5 }, (_, i) => `lost-pal-${i}.png`)
  }]));
  localStorage.setItem(TIMEPAL_KEYS.TYPE, 'custom:lost');
  click('清除无效引用');
  await until(() => document.body.innerText.includes('云端已恢复 1 个文件 · 无效引用图片 5 张'));
  check((await imageService.listImages()).includes('missing.png'), 'Cloud image was not restored before selection');
  check(latestLogs[0].images.includes('missing.png'), 'Restoration removed a valid link');
  await capture('image-unlink-desktop');
  await capture('image-unlink-mobile');
  const selectAll = document.querySelector<HTMLInputElement>('input[aria-label="全选无效图片引用"]')!;
  check(!!selectAll && !selectAll.checked && !selectAll.indeterminate, 'Missing unchecked select-all checkbox');
  check(![...document.querySelectorAll('button')].some(button => ['全选', '取消全选'].includes(button.textContent?.trim() || '')), 'Select-all still displays text');
  const firstItem = document.querySelector<HTMLInputElement>('[data-image-missing-preview] label input')!;
  firstItem.click();
  await delay();
  check(selectAll.indeterminate && !selectAll.checked, 'Partial selection is not shown as indeterminate');
  selectAll.click();
  await delay();
  check(selectAll.checked && !selectAll.indeterminate, 'Select-all did not select all rows');
  selectAll.click();
  await delay();
  check(!selectAll.checked && !firstItem.checked, 'Select-all did not clear selected rows');
  selectAll.click();
  await delay();
  click('清除所选引用（5 张）');
  await until(() => document.body.innerText.includes('清除无效图片引用'));
  click('取消');
  await delay();
  check(JSON.parse(localStorage.getItem(TIMEPAL_KEYS.CUSTOM_ITEMS)!)[0].stageFilenames.length === 5, 'Cancel modified references');
  click('清除所选引用（5 张）');
  await until(() => document.body.innerText.includes('清除无效图片引用'));
  click('清除引用');
  await until(() => localStorage.getItem(TIMEPAL_KEYS.CUSTOM_ITEMS) === '[]');
  check(localStorage.getItem(TIMEPAL_KEYS.TYPE) === 'cat', 'Removed TimePal remained selected');
  check(latestLogs[0].images.includes('missing.png'), 'Unlinking removed recovered content');
  check(!imageService.getReferencedImagesList().some(name => name.startsWith('lost-pal-')), 'Manifest retained removed links');
  click('清除无效引用');
  await until(() => document.body.innerText.includes('无效引用图片 0 张'));
  passed.push('Standalone unlink restores cloud images first, previews sources, respects cancel and persistently removes selected invalid links');
  window.__imageManagementResult = { passed };
}
run().catch(error => { window.__imageManagementResult = { passed, error: error.stack || String(error) }; });

/**
 * @file imageMissingReferenceService.test.ts
 * @input Missing/present/partially recoverable images, live records, settings and saved schemes
 * @output Selective unlinking, persistence, stale preview and rollback regressions
 * @updated 2026-11-03: Proves built-ins and recoverable images are never removal candidates and removed links do not reappear.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TIMEPAL_KEYS, THEME_KEYS } from '../constants/storageKeys';
import { collectSettingsImageReferences, getImageSettingsSnapshot, pruneSettingsImageReferences } from './settingsImageReferenceService';
import { imageService } from './imageService';
import { buildMissingImageReferencePreview, imageMissingReferenceService, planMissingImageReferenceRemoval, type ImageReferenceData } from './imageMissingReferenceService';
import { getActiveSessionImageFiles } from '../utils/sessionPersistence';
import { syncService } from './syncService';

vi.mock('./imageService', () => ({ imageService: { listImages: vi.fn(), updateReferencedImageManifest: vi.fn(), notifyImagesChanged: vi.fn() } }));
vi.mock('./syncService', () => ({ syncService: { getActiveStorageService: vi.fn(), restoreImage: vi.fn() } }));
vi.mock('../utils/sessionPersistence', () => ({ getActiveSessionImageFiles: vi.fn(() => new Set()) }));

const data = (): ImageReferenceData => ({
  logs: [{ id: 'log', title: 'gone.png', note: 'gone.png', images: ['gone.png', 'keep.png'] }] as any,
  todos: [{ id: 'todo', title: 'Keep this task', coverImage: 'gone.png' }] as any,
  dailyReviews: [{ id: 'custom', date: '2026-01-01', moodEmoji: 'image:gone.png' },
    { id: 'builtin', date: '2026-01-02', moodEmoji: 'image:/sticker/water1/04' }] as any,
  customStickerSets: [{ id: 'set', status: 'active', stickerIds: ['gone', 'keep'] }] as any,
  customStickers: [{ id: 'gone', setId: 'set', status: 'active', imageFilename: 'gone.png' },
    { id: 'keep', setId: 'set', status: 'active', imageFilename: 'keep.png' }] as any
});

let values: Map<string, string>;
let cloud: any;
beforeEach(() => {
  vi.resetAllMocks();
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  });
  vi.mocked(getActiveSessionImageFiles).mockReturnValue(new Set());
  vi.mocked(imageService.listImages).mockResolvedValue(['keep.png', 'thumb_keep.png']);
  cloud = { getConfig: () => ({ bucketName: 'test' }), checkConnection: vi.fn().mockResolvedValue({ success: true }) };
  vi.mocked(syncService.getActiveStorageService).mockReturnValue(cloud);
  vi.mocked(syncService.restoreImage).mockRejectedValue(Object.assign(new Error('missing'), { code: 'NoSuchKey' }));
});
afterEach(() => vi.unstubAllGlobals());

describe('missing image reference preview and removal', () => {
  it('excludes built-ins, originals with missing thumbnails, thumbnail-only images and active drafts', () => {
    const input = data();
    input.logs[0].images = ['gone.png', 'original.png', 'thumb_only.png', 'draft.png'];
    const preview = buildMissingImageReferencePreview(input, ['original.png', 'thumb_only.png', 'keep.png'], {}, ['draft.png']);
    expect(preview.candidates.map(item => item.filename)).toEqual(['gone.png']);
    expect(preview.candidates[0].sources).toContain('日志「gone.png」');
  });

  it('unlinks selected images from real fields while preserving notes, built-ins and unrelated images', () => {
    const input = data();
    const result = planMissingImageReferenceRemoval(input, {}, ['gone.png']);
    expect(result.data.logs[0]).toMatchObject({ title: 'gone.png', note: 'gone.png', images: ['keep.png'] });
    expect(result.data.todos[0]).not.toHaveProperty('coverImage');
    expect(result.data.dailyReviews[0]).not.toHaveProperty('moodEmoji');
    expect(result.data.dailyReviews[1].moodEmoji).toBe('image:/sticker/water1/04');
    expect(result.data.customStickers.map(sticker => sticker.id)).toEqual(['keep']);
    expect(result.data.customStickerSets[0].stickerIds).toEqual(['keep']);
    expect(input.logs[0].images).toEqual(['gone.png', 'keep.png']);
  });

  it('removes selected references from current and saved catalogs, mappings, package assets and avatars', () => {
    const snapshot = {
      lumos_custom_backgrounds: JSON.stringify([{ id: 'gone', name: 'gone.png', imageFilename: 'gone.png' }, { id: 'keep', imageFilename: 'keep.png' }]),
      [THEME_KEYS.CURRENT_BACKGROUND]: 'gone',
      [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([{ id: 'old', name: 'Old pal', stageFilenames: Array(5).fill('gone.png') }]),
      [TIMEPAL_KEYS.TYPE]: 'custom:old',
      'lumostime_ui_icon_custom_assets_v1': JSON.stringify({ theme: { home: 'gone.png', timer: 'keep.png' } }),
      'lumostime_ai_chat_personas_v1': JSON.stringify([{ id: 'persona', name: 'Keep persona', avatarImage: 'gone.png' }, { id: 'builtin', avatarImage: '/aipic/cat.webp' }]),
      'lumostime_card_background_groups_v1': JSON.stringify([{ id: 'cards', imageFilenames: ['gone.png', 'keep.png'] }]),
      'lumostime_card_background_current_v1': 'cards',
      [THEME_KEYS.IMPORTED_THEME_PACKAGES]: JSON.stringify([{ id: 'pack', imageAssets: { 'stickers/a.webp': 'gone.png', 'stickers/b.webp': 'keep.png' }, previewImageFilename: 'gone.png', description: 'gone.png' }]),
      [THEME_KEYS.CUSTOM_PRESETS]: JSON.stringify([{ name: 'Old theme', snapshot: { storage: {
        [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([{ id: 'old', stageFilenames: Array(5).fill('gone.png') }]),
        [TIMEPAL_KEYS.TYPE]: 'custom:old'
      } } }])
    };
    const result = pruneSettingsImageReferences(snapshot, new Set(['gone.png', 'thumb_gone.png']));
    expect([...collectSettingsImageReferences(result)]).toEqual(['keep.png']);
    expect(result[THEME_KEYS.CURRENT_BACKGROUND]).toBe('default');
    expect(result[TIMEPAL_KEYS.TYPE]).toBe('cat');
    expect(JSON.parse(result[TIMEPAL_KEYS.CUSTOM_ITEMS]!)).toEqual([]);
    expect(JSON.parse(result['lumostime_ai_chat_personas_v1']!)[0]).toEqual({ id: 'persona', name: 'Keep persona' });
    expect(JSON.parse(result['lumostime_ai_chat_personas_v1']!)[1].avatarImage).toBe('/aipic/cat.webp');
    expect(result['lumostime_card_background_current_v1']).toBe('cards');
    expect(JSON.parse(result[THEME_KEYS.IMPORTED_THEME_PACKAGES]!)[0]).toEqual({
      id: 'pack', imageAssets: { 'stickers/b.webp': 'keep.png' }, description: 'gone.png'
    });
    const saved = JSON.parse(result[THEME_KEYS.CUSTOM_PRESETS]!)[0].snapshot.storage;
    expect(saved[TIMEPAL_KEYS.TYPE]).toBe('cat');
    expect(JSON.parse(saved[TIMEPAL_KEYS.CUSTOM_ITEMS])).toEqual([]);
  });

  it('preserves usable fallback sources and keeps the indexes of partially retained TimePal stages', () => {
    const snapshot = {
      lumos_custom_backgrounds: JSON.stringify([{ id: 'fallback', imageFilename: 'gone.png', url: '/background/default.webp' }]),
      [THEME_KEYS.CURRENT_BACKGROUND]: 'fallback',
      [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([{ id: 'partial', stageFilenames: ['gone.png', 'keep.png', 'keep.png', 'keep.png', 'keep.png'] }]),
      [TIMEPAL_KEYS.TYPE]: 'custom:partial'
    };
    const result = pruneSettingsImageReferences(snapshot, new Set(['gone.png']));
    expect(JSON.parse(result.lumos_custom_backgrounds!)).toEqual([{ id: 'fallback', url: '/background/default.webp' }]);
    expect(result[THEME_KEYS.CURRENT_BACKGROUND]).toBe('fallback');
    expect(JSON.parse(result[TIMEPAL_KEYS.CUSTOM_ITEMS]!)[0].stageFilenames).toEqual(['', 'keep.png', 'keep.png', 'keep.png', 'keep.png']);
    expect(result[TIMEPAL_KEYS.TYPE]).toBe('cat');
  });

  it('prunes both legacy-array and structured achievement packs without dropping retained icons', () => {
    const key = 'lumostime_achievement_bottle_custom_icon_packs_v1';
    const result = pruneSettingsImageReferences({ [key]: JSON.stringify({
      legacy: ['gone.png', 'keep.png'], current: { name: 'Icons', filenames: ['gone.png', 'keep.png'] }, empty: ['gone.png']
    }), [THEME_KEYS.ACHIEVEMENT_BOTTLE_ICON_PACK]: 'empty' }, new Set(['gone.png']));
    expect(JSON.parse(result[key]!)).toEqual({ legacy: ['keep.png'], current: { name: 'Icons', filenames: ['keep.png'] } });
    expect(result[THEME_KEYS.ACHIEVEMENT_BOTTLE_ICON_PACK]).toBe('star1');
  });

  it('persists real settings and updates the manifest without deleting files or creating tombstones', async () => {
    values.set('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'gone.png' }]));
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    const apply = vi.fn(async (_data: ImageReferenceData) => {});
    expect(await imageMissingReferenceService.remove(input, preview, ['gone.png'], apply)).toEqual({ removedImages: 1, removedFiles: 2 });
    expect(JSON.parse(values.get('lumos_custom_backgrounds')!)).toEqual([]);
    const updated = apply.mock.calls[0][0];
    expect(buildMissingImageReferencePreview(updated, ['keep.png', 'thumb_keep.png'], getImageSettingsSnapshot()).candidates).toEqual([]);
    expect(imageService.updateReferencedImageManifest).toHaveBeenCalledWith({ content: ['keep.png', 'thumb_keep.png'], theme: ['keep.png'] });
    expect(values.get('lumos_deleted_images')).toBeUndefined();
  });

  it.each(['original', 'thumbnail', 'draft', 'references', 'settings'])('rejects stale previews after %s changes', async reason => {
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    if (reason === 'original') vi.mocked(imageService.listImages).mockResolvedValue(['gone.png']);
    if (reason === 'thumbnail') vi.mocked(imageService.listImages).mockResolvedValue(['thumb_gone.png']);
    if (reason === 'draft') vi.mocked(getActiveSessionImageFiles).mockReturnValue(new Set(['gone.png']));
    if (reason === 'references') input.logs = [...input.logs, { id: 'new', images: ['gone.png'] } as any];
    if (reason === 'settings') values.set('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'gone.png' }]));
    const apply = vi.fn();
    await expect(imageMissingReferenceService.remove(input, preview, ['gone.png'], apply)).rejects.toThrow('状态已变化');
    expect(apply).not.toHaveBeenCalled();
  });

  it('restores settings and record data if the persistence callback fails', async () => {
    values.set('lumos_custom_backgrounds', JSON.stringify([{ imageFilename: 'gone.png' }]));
    const before = new Map(values);
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    const apply = vi.fn().mockRejectedValueOnce(new Error('write failed')).mockResolvedValueOnce(undefined);
    await expect(imageMissingReferenceService.remove(input, preview, ['gone.png'], apply)).rejects.toThrow('write failed');
    expect(values).toEqual(before);
    expect(apply).toHaveBeenLastCalledWith(input);
    expect(imageService.updateReferencedImageManifest).not.toHaveBeenCalled();
  });

  it('restores actual cloud objects even when no cloud manifest lists them', async () => {
    const files = ['keep.png', 'thumb_keep.png'];
    vi.mocked(imageService.listImages).mockImplementation(async () => [...files]);
    vi.mocked(syncService.restoreImage).mockImplementation(async filename => {
      if (filename === 'thumb_gone.png') { files.push(filename); return; }
      throw Object.assign(new Error('missing'), { status: 404 });
    });
    const preview = await imageMissingReferenceService.preview(data());
    expect(preview.candidates).toEqual([]);
    expect(preview.restoredFiles).toBe(1);
    expect(imageService.notifyImagesChanged).toHaveBeenCalledOnce();
  });

  it.each(['disconnected', 'connection', 'network', 'permission', 'bucket', 'empty'])('blocks unlinking when cloud verification fails: %s', async reason => {
    if (reason === 'disconnected') vi.mocked(syncService.getActiveStorageService).mockReturnValue(null);
    if (reason === 'connection') cloud.checkConnection.mockResolvedValue(false);
    if (reason === 'network') vi.mocked(syncService.restoreImage).mockRejectedValue(new Error('network'));
    if (reason === 'permission') vi.mocked(syncService.restoreImage).mockRejectedValue({ status: 403 });
    if (reason === 'bucket') vi.mocked(syncService.restoreImage).mockRejectedValue({ code: 'NoSuchBucket', statusCode: 404 });
    if (reason === 'empty') vi.mocked(syncService.restoreImage).mockRejectedValue(new Error('empty cloud file'));
    await expect(imageMissingReferenceService.preview(data())).rejects.toThrow();
    expect(imageService.updateReferencedImageManifest).not.toHaveBeenCalled();
  });

  it('rejects unverified previews and cloud configuration changes', async () => {
    const input = data();
    const apply = vi.fn();
    const forged = buildMissingImageReferencePreview(input, [], {});
    await expect(imageMissingReferenceService.remove(input, forged, ['gone.png'], apply)).rejects.toThrow('云端检查');
    const preview = await imageMissingReferenceService.preview(input);
    cloud.getConfig = () => ({ bucketName: 'another' });
    await expect(imageMissingReferenceService.remove(input, preview, ['gone.png'], apply)).rejects.toThrow('云端检查');
    expect(apply).not.toHaveBeenCalled();
  });

  it('rechecks the cloud before unlinking and preserves newly recoverable references', async () => {
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    vi.mocked(syncService.restoreImage).mockImplementation(async filename => {
      vi.mocked(imageService.listImages).mockResolvedValue(['keep.png', filename]);
    });
    const apply = vi.fn();
    await expect(imageMissingReferenceService.remove(input, preview, ['gone.png'], apply)).rejects.toThrow('状态已变化');
    expect(apply).not.toHaveBeenCalled();
  });

  it('preserves concurrent record edits made during a slow cloud recheck', async () => {
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    const edited = { ...input, logs: [{ ...input.logs[0], note: 'new note' }] };
    const apply = vi.fn(async (_data: ImageReferenceData) => {});
    await imageMissingReferenceService.remove(input, preview, ['gone.png'], apply, () => edited);
    expect(apply.mock.calls[0][0].logs[0].note).toBe('new note');
  });

  it('blocks concurrent image-reference edits made during the cloud recheck', async () => {
    const input = data();
    const preview = await imageMissingReferenceService.preview(input);
    const edited = { ...input, logs: [...input.logs, { id: 'new', images: ['gone.png'] } as any] };
    const apply = vi.fn();
    await expect(imageMissingReferenceService.remove(input, preview, ['gone.png'], apply, () => edited)).rejects.toThrow('状态已变化');
    expect(apply).not.toHaveBeenCalled();
  });
});

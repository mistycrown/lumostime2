/**
 * @file timePalCustomService.test.ts
 * @input Legacy/grouped manifests, TimePal catalogs, saved themes and shared image references
 * @output Native deletion, persistent unlinking, shared-file protection and metadata rollback regressions
 * @updated 2026-11-03: Reproduces deleted TimePals surviving in snapshot catalogs or stale legacy content groups.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Filesystem } from '@capacitor/filesystem';
import { TIMEPAL_KEYS, THEME_KEYS, USER_DATA_KEYS } from '../constants/storageKeys';
import { imageService } from './imageService';
import { timePalCustomService } from './timePalCustomService';
import { getSettingsReferencedImages } from './settingsImageReferenceService';
import { getActiveSessionImageFiles } from '../utils/sessionPersistence';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { mkdir: vi.fn().mockResolvedValue(undefined), deleteFile: vi.fn(), readdir: vi.fn() }, Directory: { Data: 'DATA' }
}));
vi.mock('../utils/sessionPersistence', () => ({ getActiveSessionImageFiles: vi.fn(() => new Set()) }));

let values: Map<string, string>;
const filenames = Array.from({ length: 5 }, (_, i) => `timepal_custom_deleted_${i + 1}.png`);
const target = { id: 'deleted', name: 'Deleted pal', stageFilenames: filenames, createdAt: 1, updatedAt: 1 };
beforeEach(() => {
  vi.clearAllMocks();
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  });
  vi.mocked(Filesystem.deleteFile).mockResolvedValue(undefined);
  vi.mocked(Filesystem.readdir).mockResolvedValue({ files: [] });
  vi.mocked(getActiveSessionImageFiles).mockReturnValue(new Set());
  values.set(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([target]));
  values.set(TIMEPAL_KEYS.TYPE, 'custom:deleted');
  values.set('lumos_referenced_images', JSON.stringify(filenames));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('custom TimePal deletion', () => {
  it.each(['legacy', 'grouped'])('removes five private stage files, saved catalog copies and cached references with a %s manifest', async format => {
    if (format === 'grouped') imageService.updateReferencedImageManifest({ content: [], theme: filenames });
    values.set(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([
      { id: 'selected', timePal: 'custom:deleted', snapshot: { version: 1, storage: {
        [TIMEPAL_KEYS.TYPE]: 'custom:deleted', [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([target]), keep: 'unchanged'
      } } },
      { id: 'unselected', timePal: 'cat', snapshot: { version: 1, storage: {
        [TIMEPAL_KEYS.TYPE]: 'cat', [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([target])
      } } }
    ]));
    expect(await timePalCustomService.deleteItem(target.id)).toBe(true);
    expect(JSON.parse(values.get(TIMEPAL_KEYS.CUSTOM_ITEMS)!)).toEqual([]);
    expect(values.get(TIMEPAL_KEYS.TYPE)).toBe('none');
    const presets = JSON.parse(values.get(THEME_KEYS.CUSTOM_PRESETS)!);
    expect(presets[0].timePal).toBe('none');
    expect(presets[0].snapshot.storage[TIMEPAL_KEYS.TYPE]).toBe('none');
    expect(presets[0].snapshot.storage.keep).toBe('unchanged');
    expect(presets[1].timePal).toBe('cat');
    presets.forEach((preset: any) => expect(JSON.parse(preset.snapshot.storage[TIMEPAL_KEYS.CUSTOM_ITEMS])).toEqual([]));
    expect(new Set(vi.mocked(Filesystem.deleteFile).mock.calls.map(([input]) => input.path)))
      .toEqual(new Set(filenames.flatMap(name => [`images/${name}`, `images/thumb_${name}`])));
    expect(imageService.getReferencedImagesList()).toEqual([]);
    expect([...getSettingsReferencedImages()]).toEqual([]);
    expect((await imageService.rebuildReferencedImageManifest([])).missingReferences).toEqual([]);
  });

  it('preserves stages shared by logs, another TimePal, saved backgrounds or an active timer', async () => {
    const other = { ...target, id: 'other', stageFilenames: [filenames[1]] };
    values.set(TIMEPAL_KEYS.CUSTOM_ITEMS, JSON.stringify([target, other]));
    values.set(USER_DATA_KEYS.LOGS, JSON.stringify([{ id: 'log', images: [filenames[0]] }]));
    values.set(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([{ timePal: 'cat', snapshot: { storage: {
      [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify([target, other]),
      lumos_custom_backgrounds: JSON.stringify([{ imageFilename: filenames[2] }])
    } } }]));
    vi.mocked(getActiveSessionImageFiles).mockReturnValue(new Set([filenames[3]]));
    await timePalCustomService.deleteItem(target.id);
    expect(vi.mocked(Filesystem.deleteFile).mock.calls.map(([input]) => input.path))
      .toEqual([`images/${filenames[4]}`, `images/thumb_${filenames[4]}`]);
    expect(imageService.getReferencedImageManifest()).toEqual({
      content: [filenames[0]], theme: [filenames[1], filenames[2]]
    });
    expect(JSON.parse(values.get(TIMEPAL_KEYS.CUSTOM_ITEMS)!)).toEqual([other]);
  });

  it('clears references even if the stage files were already absent', async () => {
    vi.mocked(Filesystem.deleteFile).mockRejectedValue(new Error('file not found'));
    await timePalCustomService.deleteItem(target.id);
    expect(imageService.getReferencedImagesList()).toEqual([]);
    expect([...getSettingsReferencedImages()]).toEqual([]);
  });

  it('rolls back metadata and never deletes images when a saved catalog cannot be written', async () => {
    values.set(THEME_KEYS.CUSTOM_PRESETS, JSON.stringify([{ timePal: 'custom:deleted' }]));
    const before = new Map(values);
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === THEME_KEYS.CUSTOM_PRESETS) throw new Error('quota exceeded');
      write(key, value);
    });
    await expect(timePalCustomService.deleteItem(target.id)).rejects.toThrow('quota exceeded');
    expect(values).toEqual(before);
    expect(Filesystem.deleteFile).not.toHaveBeenCalled();
  });

  it('does not remove files or modify catalogs if the id is unknown', async () => {
    const before = new Map(values);
    expect(await timePalCustomService.deleteItem('unknown')).toBe(false);
    expect(values).toEqual(before);
    expect(Filesystem.deleteFile).not.toHaveBeenCalled();
  });
});

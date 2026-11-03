/**
 * @file timePalCustomService.ts
 * @updated 2026-11-03: Unlinks deleted TimePals from saved preset catalogs/selections and releases legacy manifest references.
 * @updated 2026-11-03: Removes metadata before reference-aware deletion to preserve saved-theme/shared stage images.
 * @description 自定义时光小友服务 - 负责本地校验、保存、读取和删除，并通过图片引用清单参与云同步。
 * @input 用户上传的 5 张图片（建议 1:1 PNG）、名称
 * @output 自定义时光小友元数据（localStorage）和本地图片文件（imageService）
 * @pos Service (TimePal Customization)
 * @updated 2026-08-10: Registers TimePal stage images in the canonical image list for export, sync, and cleanup protection.
 * @updated 2026-09-25: Keeps TimePal stage images in the theme image manifest group.
 */
import { THEME_KEYS, TIMEPAL_KEYS, storage } from '../constants/storageKeys';
import { CUSTOM_TIMEPAL_PREFIX, extractCustomTimePalId } from '../constants/timePalConfig';
import { imageService } from './imageService';
import { getSettingsReferencedImages } from './settingsImageReferenceService';
import { markLocalDataEdited } from '../utils/localDataTimestamp';

export interface CustomTimePalItem {
    id: string;
    name: string;
    stageFilenames: [string, string, string, string, string];
    createdAt: number;
    updatedAt: number;
}

interface ValidationResult {
    valid: boolean;
    message?: string;
}

const CUSTOM_TIMEPAL_EVENT = 'timepal-custom-changed';
const STAGE_COUNT = 5;

class TimePalCustomService {
    /**
     * 获取全部自定义时光小友，按创建时间升序
     */
    getAllItems(): CustomTimePalItem[] {
        const items = storage.getJSON<CustomTimePalItem[]>(TIMEPAL_KEYS.CUSTOM_ITEMS, []);
        return [...items].sort((a, b) => a.createdAt - b.createdAt);
    }

    /**
     * 根据 ID 获取自定义时光小友
     */
    getItemById(id: string): CustomTimePalItem | null {
        return this.getAllItems().find(item => item.id === id) || null;
    }

    /**
     * 根据选择值（custom:<id>）获取自定义时光小友
     */
    getItemBySelection(selection: string): CustomTimePalItem | null {
        const customId = extractCustomTimePalId(selection);
        if (!customId) {
            return null;
        }
        return this.getItemById(customId);
    }

    /**
     * 获取某个阶段对应文件名（level: 1-5）
     */
    getStageFilename(selection: string, level: number): string | null {
        const item = this.getItemBySelection(selection);
        if (!item) {
            return null;
        }

        if (level < 1 || level > STAGE_COUNT) {
            return null;
        }

        return item.stageFilenames[level - 1] || null;
    }

    /**
     * 生成自定义选择值
     */
    getSelectionValue(id: string): string {
        return `${CUSTOM_TIMEPAL_PREFIX}${id}`;
    }

    /**
     * 添加自定义时光小友
     */
    async addItem(name: string, stageFiles: File[]): Promise<CustomTimePalItem> {
        const trimmedName = name.trim();
        const nameValidation = this.validateName(trimmedName);
        if (!nameValidation.valid) {
            throw new Error(nameValidation.message || '名称校验失败');
        }

        const fileValidation = await this.validateStageFiles(stageFiles);
        if (!fileValidation.valid) {
            throw new Error(fileValidation.message || '图片校验失败');
        }

        const now = Date.now();
        const id = `custom_tp_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const stageFilenames = stageFiles.map((file, idx) => {
            const ext = this.getSafeExtension(file);
            return `timepal_custom_${id}_${idx + 1}.${ext}`;
        }) as [string, string, string, string, string];
        const writtenFilenames: string[] = [];

        try {
            for (let i = 0; i < stageFiles.length; i++) {
                const filename = stageFilenames[i];
                const file = stageFiles[i];
                await imageService.writeImage(filename, file);
                writtenFilenames.push(filename);
            }
        } catch (error) {
            // 回滚已写入文件
            await Promise.all(
                writtenFilenames.map(filename =>
                    imageService.deleteImageLocalOnly(filename).catch(() => undefined)
                )
            );
            throw error;
        }

        const newItem: CustomTimePalItem = {
            id,
            name: trimmedName,
            stageFilenames,
            createdAt: now,
            updatedAt: now,
        };

        const items = this.getAllItems();
        items.push(newItem);
        this.saveItems(items);
        stageFilenames.forEach(filename => imageService.addToReferencedList(filename, false, 'theme'));
        this.emitChanged();

        return newItem;
    }

    /**
     * 删除小友及保存方案中的同一条目录记录，保留其他用途仍引用的图片
     */
    async deleteItem(id: string): Promise<boolean> {
        const items = this.getAllItems();
        const target = items.find(item => item.id === id);
        if (!target) {
            return false;
        }

        // Resolve old flat manifests while the original catalog can still classify stage images as theme assets.
        const manifest = imageService.getReferencedImageManifest();
        const selection = this.getSelectionValue(id);
        const keys = [TIMEPAL_KEYS.CUSTOM_ITEMS, TIMEPAL_KEYS.TYPE, THEME_KEYS.CUSTOM_PRESETS];
        const before = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
        const presets = JSON.parse(before[THEME_KEYS.CUSTOM_PRESETS] || '[]');
        if (!Array.isArray(presets)) throw new Error('无法读取保存方案，已取消删除');
        const nextPresets = presets.map(preset => {
            if (!preset || typeof preset !== 'object' || Array.isArray(preset)) return preset;
            const snapshot = preset?.snapshot?.storage;
            if (snapshot && (typeof snapshot !== 'object' || Array.isArray(snapshot))) throw new Error('无法读取方案快照，已取消删除');
            const nextStorage = snapshot ? { ...snapshot } : undefined;
            if (nextStorage) {
                const catalog = JSON.parse(nextStorage[TIMEPAL_KEYS.CUSTOM_ITEMS] || '[]');
                if (!Array.isArray(catalog)) throw new Error('无法读取方案中的小友目录，已取消删除');
                if (catalog.some(item => item?.id === id)) {
                    nextStorage[TIMEPAL_KEYS.CUSTOM_ITEMS] = JSON.stringify(catalog.filter(item => item?.id !== id));
                }
                if (nextStorage[TIMEPAL_KEYS.TYPE] === selection) nextStorage[TIMEPAL_KEYS.TYPE] = 'none';
            }
            return {
                ...preset,
                ...(preset?.timePal === selection ? { timePal: 'none' } : {}),
                ...(nextStorage ? { snapshot: { ...preset.snapshot, storage: nextStorage } } : {})
            };
        });
        const changes: Record<string, string> = { [TIMEPAL_KEYS.CUSTOM_ITEMS]: JSON.stringify(items.filter(item => item.id !== id)) };
        if (before[TIMEPAL_KEYS.TYPE] === selection) changes[TIMEPAL_KEYS.TYPE] = 'none';
        if (JSON.stringify(nextPresets) !== JSON.stringify(presets)) changes[THEME_KEYS.CUSTOM_PRESETS] = JSON.stringify(nextPresets);
        try {
            Object.entries(changes).forEach(([key, value]) => localStorage.setItem(key, value));
        } catch (error) {
            Object.keys(changes).forEach(key => {
                if (localStorage.getItem(key) === before[key]) return;
                if (before[key] === null) localStorage.removeItem(key);
                else localStorage.setItem(key, before[key]);
            });
            throw error;
        }
        const stageFiles = new Set(target.stageFilenames.filter(Boolean));
        const retainedThemeFiles = getSettingsReferencedImages();
        imageService.updateReferencedImageManifest({
            content: manifest.content,
            theme: manifest.theme.filter(filename => !stageFiles.has(filename) || retainedThemeFiles.has(filename))
        });
        await Promise.all(
            [...stageFiles].map(filename =>
                imageService.deleteImage(filename).catch(error => console.warn('[TimePalCustom] 阶段图片删除失败，保留为未引用文件待清理', filename, error))
            )
        );
        try { markLocalDataEdited(); } catch (error) { console.error('[TimePalCustom] 标记同步修改失败', error); }
        if (typeof window !== 'undefined') {
            if (changes[THEME_KEYS.CUSTOM_PRESETS]) window.dispatchEvent(new Event('lumostime:custom-presets-changed'));
            if (changes[TIMEPAL_KEYS.TYPE]) window.dispatchEvent(new Event('timepal-type-changed'));
        }
        this.emitChanged();
        return true;
    }

    /**
     * 校验名称
     */
    validateName(name: string): ValidationResult {
        if (!name) {
            return { valid: false, message: '请输入时间小友名称' };
        }
        if (name.length > 20) {
            return { valid: false, message: '名称不能超过 20 个字符' };
        }

        const existed = this.getAllItems().some(item => item.name === name);
        if (existed) {
            return { valid: false, message: '该名称已存在，请更换名称' };
        }

        return { valid: true };
    }

    /**
     * 校验阶段图片
     */
    async validateStageFiles(stageFiles: File[]): Promise<ValidationResult> {
        if (!Array.isArray(stageFiles) || stageFiles.length !== STAGE_COUNT) {
            return { valid: false, message: '请上传 5 张阶段图片' };
        }

        for (let i = 0; i < stageFiles.length; i++) {
            const file = stageFiles[i];
            const stageLabel = `第 ${i + 1} 阶段`;

            if (!file) {
                return { valid: false, message: `${stageLabel}图片不能为空` };
            }
            if (!file.type.startsWith('image/')) {
                return { valid: false, message: `${stageLabel}请选择图片文件` };
            }
        }

        return { valid: true };
    }

    private saveItems(items: CustomTimePalItem[]): void {
        storage.setJSON(TIMEPAL_KEYS.CUSTOM_ITEMS, items);
    }

    private emitChanged(): void {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(CUSTOM_TIMEPAL_EVENT));
        }
    }

    private getSafeExtension(file: File): string {
        const byMime = file.type.split('/')[1]?.toLowerCase();
        if (byMime && /^[a-z0-9]+$/.test(byMime)) {
            if (byMime === 'jpeg') return 'jpg';
            return byMime;
        }

        const byName = file.name.split('.').pop()?.toLowerCase();
        if (byName && /^[a-z0-9]+$/.test(byName)) {
            if (byName === 'jpeg') return 'jpg';
            return byName;
        }

        return 'png';
    }
}

export const timePalCustomService = new TimePalCustomService();
export const TIMEPAL_CUSTOM_CHANGED_EVENT = CUSTOM_TIMEPAL_EVENT;

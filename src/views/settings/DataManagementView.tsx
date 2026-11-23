/**
 * @file DataManagementView.tsx
 * @updated 2026-11-03: Uses a checkbox-only select-all control with partial-selection feedback.
 * @updated 2026-11-03: Restores cloud images before previewing and confirming selected invalid-reference removal.
 * @updated 2026-11-03: Displays shared inventory/rebuild/export results and serializes all image maintenance.
 * @description 数据管理页面 - 备份、导入、导出、清理等
 * @updated 2026-10-26: Labels cloud image repair as local-authoritative synchronization and serializes image maintenance controls.
 * @updated 2026-10-23: Adds date- and section-selectable journal PDF export alongside Excel.
 * @updated 2026-07-21: Replaced backup and image-list native confirmations with in-app confirmation modals and dark-mode image controls.
 * @updated 2026-03-24: 图片备份支持自定义每包张数的分块导出，降低移动端导出时的内存压力。
 * @updated 2026-10-23: Passes Collections and review template groups into journal export.
 */
import React, { useState, useRef } from 'react';
import { ChevronLeft, Database, Download, Upload, Trash2, Cloud, FileSpreadsheet, ImageIcon, Search, RefreshCw, Package } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { ToastType } from '../../components/Toast';
import { Log, Category, DailyReview, MonthlyReview, NodeCategory, NoteNode, DataCollection, DataCollectionEntry, TodoItem, TodoCategory, Scope, WeeklyReview, GoalV2, CheckTemplate } from '../../types';
import { getStoredCustomStickerState } from '../../services/customStickerAssetService';
import excelExportService from '../../services/excelExportService';
import { imageService } from '../../services/imageService';
import { imageCleanupService } from '../../services/imageCleanupService';
import { imageExportService, type ImageExportProgress, type ImageExportSummary } from '../../services/imageExportService';
import { ConfirmModal } from '../../components/ConfirmModal';
import { JournalPdfExportPanel } from './JournalPdfExportPanel';
import type { Goal, MajorGoal, ReviewTemplate } from '../../types';
import { imageMissingReferenceService, type MissingImageReferencePreview } from '../../services/imageMissingReferenceService';

interface DataManagementViewProps {
    onBack: () => void;
    onExport: () => void;
    onImport: (file: File) => void;
    onReset: () => void;
    onClearData: () => void;
    onToast: (type: ToastType, message: string) => void;
    logs: Log[];
    dailyReviews: DailyReview[];
    weeklyReviews: WeeklyReview[];
    monthlyReviews: MonthlyReview[];
    categories: Category[];
    todos: TodoItem[];
    todoCategories: TodoCategory[];
    scopes: Scope[];
    nodes: NoteNode[];
    nodeCategories: NodeCategory[];
    collections: DataCollection[];
    collectionEntries: DataCollectionEntry[];
    goals?: Goal[];
    goalsV2?: GoalV2[];
    majorGoals?: MajorGoal[];
    checkTemplates?: CheckTemplate[];
    reviewTemplates?: ReviewTemplate[];
    onCleanupCloudBackups: () => Promise<void>;
    onCheckCloudImageConsistency: () => Promise<string>;
    onSyncCloudImages: () => Promise<{ message: string; report: string }>;
    onRemoveMissingImageReferences?: (preview: MissingImageReferencePreview, selected: string[]) => Promise<{ removedImages: number; removedFiles: number }>;
}

export const DataManagementView: React.FC<DataManagementViewProps> = ({
    onBack,
    onExport,
    onImport,
    onReset,
    onClearData,
    onToast,
    logs,
    dailyReviews,
    weeklyReviews,
    monthlyReviews,
    categories,
    todos,
    todoCategories,
    scopes,
    nodes,
    nodeCategories,
    collections,
    collectionEntries,
    goals = [],
    goalsV2 = [],
    majorGoals = [],
    checkTemplates = [],
    reviewTemplates = [],
    onCleanupCloudBackups,
    onCheckCloudImageConsistency,
    onSyncCloudImages,
    onRemoveMissingImageReferences
}) => {
    const isNativePlatform = Capacitor.isNativePlatform();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const imageZipInputRef = useRef<HTMLInputElement>(null);
    const [confirmReset, setConfirmReset] = useState(false);
    const [confirmClear, setConfirmClear] = useState(false);
    const [isCheckingImages, setIsCheckingImages] = useState(false);
    const [isCleaningImages, setIsCleaningImages] = useState(false);
    const [imageCleanupReport, setImageCleanupReport] = useState<string>('');
    const [imageRebuildReport, setImageRebuildReport] = useState('');
    const [imageExportReport, setImageExportReport] = useState('');
    const [missingReferencePreview, setMissingReferencePreview] = useState<MissingImageReferencePreview | null>(null);
    const [selectedMissingReferences, setSelectedMissingReferences] = useState<string[]>([]);
    const [isRemovingMissingReferences, setIsRemovingMissingReferences] = useState(false);
    const [missingReferenceProgress, setMissingReferenceProgress] = useState<string | null>(null);
    const [isMissingReferenceConfirmOpen, setIsMissingReferenceConfirmOpen] = useState(false);
    const [isImageCleanupConfirmOpen, setIsImageCleanupConfirmOpen] = useState(false);
    const [isFixImageListConfirmOpen, setIsFixImageListConfirmOpen] = useState(false);
    const [isCleaningBackups, setIsCleaningBackups] = useState(false);
    const [isBackupCleanupConfirmOpen, setIsBackupCleanupConfirmOpen] = useState(false);
    const [isCheckingCloudImages, setIsCheckingCloudImages] = useState(false);
    const [isSyncingCloudImages, setIsSyncingCloudImages] = useState(false);
    const [cloudConsistencyReport, setCloudConsistencyReport] = useState('');
    const [isCloudImageSyncConfirmOpen, setIsCloudImageSyncConfirmOpen] = useState(false);
    const [isExportingImages, setIsExportingImages] = useState(false);
    const [isImportingImages, setIsImportingImages] = useState(false);
    const [imageExportProgress, setImageExportProgress] = useState<ImageExportProgress | null>(null);
    const [imageExportSummary, setImageExportSummary] = useState<ImageExportSummary | null>(null);
    const [imageChunkSizeInput, setImageChunkSizeInput] = useState('');
    const lastImageExportProgressAt = useRef(0);
    const isImageMaintenanceBusy = isCheckingImages || isCleaningImages || isCheckingCloudImages || isSyncingCloudImages || isImportingImages || isExportingImages || isRemovingMissingReferences || missingReferenceProgress !== null;

    // Excel Export State
    const [excelStartDate, setExcelStartDate] = useState(new Date());
    const [excelEndDate, setExcelEndDate] = useState(new Date());
    const [excelStartInput, setExcelStartInput] = useState('');
    const [excelEndInput, setExcelEndInput] = useState('');
    const [isExportingExcel, setIsExportingExcel] = useState(false);

    const formatDateTo8Digits = (date: Date): string => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}${month}${day}`;
    };

    const parse8DigitsToDate = (str: string): Date | null => {
        if (str.length !== 8) return null;
        const year = parseInt(str.substring(0, 4));
        const month = parseInt(str.substring(4, 6)) - 1;
        const day = parseInt(str.substring(6, 8));
        const date = new Date(year, month, day);
        if (isNaN(date.getTime())) return null;
        return date;
    };

    React.useEffect(() => {
        const today = new Date();
        setExcelStartInput(formatDateTo8Digits(today));
        setExcelEndInput(formatDateTo8Digits(today));
    }, []);

    React.useEffect(() => {
        let cancelled = false;

        const loadImageExportSummary = async () => {
            try {
                const { customStickerSets, customStickers } = getStoredCustomStickerState();
                const references = imageService.buildReferencedImageManifest(logs, todos, dailyReviews, customStickerSets, customStickers);
                const summary = await imageExportService.getExportImageSummary(references);
                if (cancelled) {
                    return;
                }

                setImageExportSummary(summary);
                setImageChunkSizeInput((currentValue) => currentValue || String(summary.totalImages || ''));
            } catch (error) {
                console.error('加载图片导出信息失败:', error);
            }
        };

        const handleImageListChanged = () => {
            void loadImageExportSummary();
        };

        void loadImageExportSummary();
        window.addEventListener('imageListChanged', handleImageListChanged as EventListener);

        return () => {
            cancelled = true;
            window.removeEventListener('imageListChanged', handleImageListChanged as EventListener);
        };
    }, [logs, todos, dailyReviews]);

    const setExcelQuickRange = (type: string) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let newStartDate: Date;
        let newEndDate: Date;

        switch (type) {
            case 'today':
                newStartDate = today;
                newEndDate = today;
                break;
            case 'yesterday':
                const yesterday = new Date(today);
                yesterday.setDate(yesterday.getDate() - 1);
                newStartDate = yesterday;
                newEndDate = yesterday;
                break;
            case 'thisWeek':
                const thisWeekStart = new Date(today);
                const dayOfWeek = today.getDay();
                const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                thisWeekStart.setDate(today.getDate() - daysFromMonday);
                newStartDate = thisWeekStart;
                newEndDate = today;
                break;
            case 'lastWeek':
                const lastWeekEnd = new Date(today);
                const currentDayOfWeek = today.getDay();
                const daysToLastSunday = currentDayOfWeek === 0 ? 0 : currentDayOfWeek;
                lastWeekEnd.setDate(today.getDate() - daysToLastSunday - 1);
                const lastWeekStart = new Date(lastWeekEnd);
                lastWeekStart.setDate(lastWeekEnd.getDate() - 6);
                newStartDate = lastWeekStart;
                newEndDate = lastWeekEnd;
                break;
            case 'thisMonth':
                const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
                newStartDate = monthStart;
                newEndDate = today;
                break;
            case 'lastMonth':
                const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
                newStartDate = lastMonthStart;
                newEndDate = lastMonthEnd;
                break;
            case 'thisYear':
                const yearStart = new Date(today.getFullYear(), 0, 1);
                newStartDate = yearStart;
                newEndDate = today;
                break;
            case 'all':
                newStartDate = new Date(2020, 0, 1);
                newEndDate = today;
                break;
            default:
                return;
        }

        setExcelStartDate(newStartDate);
        setExcelEndDate(newEndDate);
        setExcelStartInput(formatDateTo8Digits(newStartDate));
        setExcelEndInput(formatDateTo8Digits(newEndDate));
    };

    const handleExcelExport = async () => {
        setIsExportingExcel(true);
        try {
            const result = await excelExportService.exportLogsToExcel(
                logs,
                categories,
                todos,
                todoCategories,
                scopes,
                excelStartDate,
                excelEndDate,
                { nodes, nodeCategories, collections, collectionEntries, dailyReviews, weeklyReviews, monthlyReviews }
            );

            if (result.mode === 'native' && result.savedPath) {
                onToast('success', `Excel导出成功：${result.savedPath}`);
            } else {
                onToast('success', `Excel导出成功：${result.filename}`);
            }
        } catch (error: any) {
            console.error('Excel导出失败:', error);
            onToast('error', `Excel导出失败: ${error.message}`);
        } finally {
            setIsExportingExcel(false);
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            onImport(file);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleResetClick = () => {
        if (confirmReset) {
            onReset();
            setConfirmReset(false);
        } else {
            setConfirmReset(true);
            setTimeout(() => setConfirmReset(false), 3000);
        }
    };

    const handleClearClick = () => {
        if (confirmClear) {
            onClearData();
            setConfirmClear(false);
        } else {
            setConfirmClear(true);
            setTimeout(() => setConfirmClear(false), 3000);
        }
    };

    const handleConfirmFixImageList = async () => {
        setIsFixImageListConfirmOpen(false);
        setIsCheckingImages(true);
        try {
            const { customStickerSets, customStickers } = getStoredCustomStickerState();
            const result = await imageService.rebuildReferencedImageManifest(logs, todos, dailyReviews, customStickerSets, customStickers);
            setImageRebuildReport(result.report);
            onToast(result.inventory.missingFiles.length ? 'info' : 'success', '重建完成：原图 ' + result.inventory.available.originalFiles + ' 个，缩略图 ' + result.inventory.available.thumbnailFiles + ' 个，缺失 ' + result.inventory.missingFiles.length + ' 个文件');
        } catch (error: any) {
            console.error('Failed to rebuild image list:', error);
            onToast('error', `修复失败: ${error.message}`);
        } finally {
            setIsCheckingImages(false);
        }
    };

    const handleCheckUnreferencedImages = async () => {
        setIsCheckingImages(true);
        setImageCleanupReport('');
        try {
            const { customStickerSets, customStickers } = getStoredCustomStickerState();
            const report = await imageCleanupService.generateCleanupReport(logs, todos, dailyReviews, customStickerSets, customStickers);
            setImageCleanupReport(report);
            onToast('success', '检查完成');
        } catch (error: any) {
            console.error('检查未引用图片失败:', error);
            onToast('error', `检查失败: ${error.message}`);
        } finally {
            setIsCheckingImages(false);
        }
    };

    const handleCheckMissingReferences = async () => {
        setMissingReferenceProgress('检查云端连接…');
        setSelectedMissingReferences([]);
        try {
            const stickers = getStoredCustomStickerState();
            const preview = await imageMissingReferenceService.preview({ logs, todos, dailyReviews, ...stickers },
                (completed, total) => setMissingReferenceProgress(`检查云端并恢复 ${completed}/${total}`));
            setMissingReferencePreview(preview);
            setImageRebuildReport('');
            setImageCleanupReport('');
            onToast('success', `已从云端恢复 ${preview.restoredFiles || 0} 个文件，剩余无效引用图片 ${preview.candidates.length} 张`);
        } catch (error: any) {
            setMissingReferencePreview(null);
            onToast('error', `检查失败：${error.message}`);
        } finally {
            setMissingReferenceProgress(null);
        }
    };

    const handleRemoveMissingReferences = async () => {
        setIsMissingReferenceConfirmOpen(false);
        if (!missingReferencePreview || !onRemoveMissingImageReferences) return;
        setIsRemovingMissingReferences(true);
        try {
            const result = await onRemoveMissingImageReferences(missingReferencePreview, selectedMissingReferences);
            setMissingReferencePreview(null);
            setSelectedMissingReferences([]);
            setImageRebuildReport('');
            setImageCleanupReport('');
            onToast('success', `已清除 ${result.removedImages} 张图片的失效引用（${result.removedFiles} 个文件引用）`);
        } catch (error: any) {
            setMissingReferencePreview(null);
            setSelectedMissingReferences([]);
            onToast('error', `清除失败：${error.message}`);
        } finally {
            setIsRemovingMissingReferences(false);
        }
    };

    const handleConfirmImageCleanup = async () => {
        setIsImageCleanupConfirmOpen(false);
        setIsCleaningImages(true);
        try {
            const { customStickerSets, customStickers } = getStoredCustomStickerState();
            const result = await imageCleanupService.cleanupUnreferencedImages(logs, {
                deleteLocal: true,
                deleteRemote: true
            }, todos, dailyReviews, customStickerSets, customStickers);

            let message = `清理完成（文件）: 本地-${result.deletedLocal}, 远程-${result.deletedRemote}`;
            if (result.errors.length > 0) {
                message += `, 失败-${result.errors.length}`;
            }

            const report = await imageCleanupService.generateCleanupReport(logs, todos, dailyReviews, customStickerSets, customStickers);
            setImageCleanupReport(message + '\n' + result.errors.join('\n') + '\n\n' + report);
            onToast(result.errors.length ? 'info' : 'success', message);
        } catch (error: any) {
            console.error('清理图片失败:', error);
            onToast('error', `清理失败: ${error.message}`);
        } finally {
            setIsCleaningImages(false);
        }
    };

    const handleCleanupBackups = async () => {
        setIsCleaningBackups(true);
        await onCleanupCloudBackups();
        setIsCleaningBackups(false);
    };

    const handleConfirmBackupCleanup = async () => {
        setIsBackupCleanupConfirmOpen(false);
        setIsCleaningBackups(true);
        try {
            await onCleanupCloudBackups();
        } finally {
            setIsCleaningBackups(false);
        }
    };

    const handleCheckCloudConsistency = async () => {
        setIsCheckingCloudImages(true);
        try {
            const report = await onCheckCloudImageConsistency();
            setCloudConsistencyReport(report);
        } catch (error: any) {
            console.error('检查云端图片一致性失败:', error);
            onToast('error', `检查失败: ${error.message}`);
        } finally {
            setIsCheckingCloudImages(false);
        }
    };

    const handleConfirmCloudImageSync = async () => {
        setIsCloudImageSyncConfirmOpen(false);
        setIsSyncingCloudImages(true);
        try {
            const result = await onSyncCloudImages();
            setCloudConsistencyReport(result.report);
        } catch (error: any) {
            console.error('同步云端图片失败:', error);
            onToast('error', `同步失败: ${error.message}`);
        } finally {
            setIsSyncingCloudImages(false);
        }
    };

    const handleExportImages = async () => {
        setIsExportingImages(true);
        setImageExportReport('');
        setImageExportProgress({
            stage: 'preparing',
            message: '正在准备导出...',
            current: 0,
            total: 0,
            percent: 0
        });
        lastImageExportProgressAt.current = 0;
        try {
            const parsedChunkSize = parseInt(imageChunkSizeInput, 10);
            const fallbackChunkSize = imageExportSummary?.totalImages;
            const { customStickerSets, customStickers } = getStoredCustomStickerState();
            const references = imageService.buildReferencedImageManifest(logs, todos, dailyReviews, customStickerSets, customStickers);
            const result = await imageExportService.exportImagesToZip({
                references,
                chunkSize: Number.isFinite(parsedChunkSize) && parsedChunkSize > 0
                    ? parsedChunkSize
                    : fallbackChunkSize,
                onProgress: (progress) => {
                    const now = Date.now();
                    const shouldForceUpdate =
                        progress.stage === 'done' ||
                        progress.stage === 'writing' ||
                        progress.current === progress.total;

                    if (!shouldForceUpdate && now - lastImageExportProgressAt.current < 100) {
                        return;
                    }

                    lastImageExportProgressAt.current = now;
                    setImageExportProgress(progress);
                }
            });

            setImageChunkSizeInput(String(result.chunkSize));
            setImageExportSummary(result.summary);
            const message = '已打包 ' + result.totalImages + ' 张，' + result.totalFiles
                + ' 个文件（原图 ' + result.exportedOriginals + ' 个，缩略图 ' + result.exportedThumbnails
                + ' 个），共 ' + result.totalChunks + ' 包，失败 ' + result.failedFiles.length + ' 个文件';
            setImageExportReport(message
                + (result.savedPaths?.length ? '\n保存位置：\n' + result.savedPaths.join('\n') : '')
                + (result.failedFiles.length ? '\n失败明细：\n' + result.failedFiles.map(file => file.filename + '：' + file.message).join('\n') : ''));
            onToast(result.failedFiles.length ? 'info' : 'success', message);
        } catch (error: any) {
            console.error('图片导出失败:', error);
            setImageExportReport('图片导出失败：' + error.message);
            onToast('error', `图片导出失败: ${error.message}`);
        } finally {
            setIsExportingImages(false);
            setTimeout(() => setImageExportProgress(null), 1200);
        }
    };

    const handleImageZipFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!file.name.endsWith('.zip')) {
            onToast('error', '请选择ZIP格式的文件');
            return;
        }

        setIsImportingImages(true);
        try {
            const result = await imageExportService.importImagesFromZip(file);
            const message = `导入完成: 成功 ${result.success} 个文件, 跳过 ${result.skipped} 个文件${result.failed > 0 ? `, 失败 ${result.failed} 个文件` : ''}`;
            onToast(result.failed ? 'info' : 'success', message);
        } catch (error: any) {
            console.error('图片导入失败:', error);
            onToast('error', `图片导入失败: ${error.message}`);
        } finally {
            setIsImportingImages(false);
            if (imageZipInputRef.current) {
                imageZipInputRef.current.value = '';
            }
        }
    };

    return (
        <div className="data-management-view fixed inset-0 z-50 bg-[#fdfbf7] flex flex-col font-serif animate-in slide-in-from-right duration-300 pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center gap-3 px-4 h-14 border-b border-stone-100 bg-[#fdfbf7]/80 backdrop-blur-md sticky top-0">
                <button onClick={onBack} className="text-stone-400 hover:text-stone-600 p-1">
                    <ChevronLeft size={24} />
                </button>
                <span className="text-stone-800 font-bold text-lg">数据管理</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-40">
                {/* 备份与恢复 */}
                <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-3 text-stone-600 mb-2">
                        <Database size={24} />
                        <h3 className="font-bold text-lg">备份与恢复</h3>
                    </div>
                    <p className="text-sm text-stone-500 mb-4 leading-relaxed">
                        将您的所有数据（时间记录、待办事项、分类设置等）导出为 JSON 文件，或从备份文件中恢复数据。
                    </p>

                    <div className="grid grid-cols-1 gap-3">
                        <button
                            onClick={onExport}
                            className="flex items-center justify-center gap-2 w-full py-3 bg-stone-800 text-white rounded-xl font-medium active:scale-[0.98] transition-transform"
                        >
                            <Download size={18} />
                            导出数据备份
                        </button>

                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-700 rounded-xl font-medium active:scale-[0.98] transition-transform hover:bg-stone-50"
                        >
                            <Upload size={18} />
                            导入数据备份
                        </button>
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            accept=".json"
                            className="hidden"
                        />
                    </div>

                    <div className="pt-6 mt-2 border-t border-stone-100">
                        <button
                            onClick={handleResetClick}
                            className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-medium active:scale-[0.98] transition-all ${confirmReset
                                ? 'bg-red-500 text-white shadow-lg shadow-red-200'
                                : 'bg-stone-50 text-stone-400 hover:bg-red-50 hover:text-red-400'
                                }`}
                        >
                            <Trash2 size={18} />
                            {confirmReset ? "确认重置？此操作不可撤销" : "重置所有数据为默认值"}
                        </button>

                        <button
                            onClick={handleClearClick}
                            className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-medium active:scale-[0.98] transition-all mt-3 ${confirmClear
                                ? 'bg-red-600 text-white shadow-lg shadow-red-200'
                                : 'bg-white border border-red-200 text-red-500 hover:bg-red-50'
                                }`}
                        >
                            <Trash2 size={18} />
                            {confirmClear ? "确认清空现存数据？分类结构将保留" : "清空现存数据（保留分类标签）"}
                        </button>
                    </div>
                </div>

                {/* 云端备份清理 */}
                <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-3 text-stone-600 mb-2">
                        <Cloud size={24} />
                        <h3 className="font-bold text-lg">云端备份清理</h3>
                    </div>
                    <p className="text-sm text-stone-500 mb-4 leading-relaxed">
                        检查云端存储（WebDAV/S3）的 backups 文件夹，保留最新的一个备份，清理所有旧备份以节省空间。
                    </p>

                    <button
                        onClick={() => setIsBackupCleanupConfirmOpen(true)}
                        disabled={isCleaningBackups}
                        className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-medium active:scale-[0.98] transition-transform ${isCleaningBackups
                            ? 'bg-stone-400 text-white cursor-not-allowed'
                            : 'bg-white border border-stone-200 text-stone-800 hover:bg-stone-50'
                            }`}
                    >
                        {isCleaningBackups ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                清理中...
                            </>
                        ) : (
                            <>
                                <Trash2 size={18} />
                                清理旧备份（只保留最新）
                            </>
                        )}
                    </button>

                    <div className="pt-4 border-t border-stone-100 space-y-3">
                        <p className="text-xs font-bold text-stone-400 uppercase tracking-widest px-1">云端图片一致性</p>
                        <p className="text-sm text-stone-500 leading-relaxed">
                            重建图片列表后，以本地列表为准对照云端，补传缺失图片、删除多余图片，并更新云端图片列表。
                        </p>

                        <button
                            onClick={handleCheckCloudConsistency}
                            disabled={isImageMaintenanceBusy}
                            className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-800 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-stone-50"
                        >
                            {isCheckingCloudImages ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-stone-400 border-t-transparent rounded-full animate-spin" />
                                    检查中...
                                </>
                            ) : (
                                <>
                                    <Search size={18} />
                                    检查本地和云端图片一致性
                                </>
                            )}
                        </button>

                        <button
                            onClick={() => setIsCloudImageSyncConfirmOpen(true)}
                            disabled={isImageMaintenanceBusy}
                            className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-800 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-stone-50"
                        >
                            {isSyncingCloudImages ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-stone-400 border-t-transparent rounded-full animate-spin" />
                                    同步中...
                                </>
                            ) : (
                                <>
                                    <RefreshCw size={18} />
                                    按本地同步云端图片
                                </>
                            )}
                        </button>

                        {cloudConsistencyReport && (
                            <div className="mt-2 p-4 bg-stone-50 rounded-xl">
                                <h4 className="font-medium text-stone-700 mb-2">一致性检查报告</h4>
                                <div className="text-sm text-stone-600 whitespace-pre-line max-h-56 overflow-y-auto">
                                    {cloudConsistencyReport}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <JournalPdfExportPanel
                    data={{ logs, categories, todos, todoCategories, scopes, dailyReviews, weeklyReviews, monthlyReviews, goals, goalsV2, majorGoals, checkTemplates, collections, collectionEntries, reviewTemplates }}
                    onToast={onToast}
                />

                {/* Excel导出 */}
                <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-3 text-stone-600 mb-2">
                        <FileSpreadsheet size={24} />
                        <h3 className="font-bold text-lg">导出为xlsx</h3>
                    </div>
                    <p className="text-sm text-stone-500 mb-4 leading-relaxed">
                        选择日期范围并导出时间记录到Excel文件
                    </p>

                    <div className="space-y-3">
                        <p className="text-xs font-bold text-stone-400 uppercase tracking-widest px-1">时间范围</p>
                        <div className="flex items-center gap-2">
                            <div className="flex-1">
                                <label className="text-xs text-stone-400 mb-1 block px-1">起始时间</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={8}
                                    value={excelStartInput}
                                    onChange={(e) => {
                                        const value = e.target.value.replace(/\D/g, '');
                                        setExcelStartInput(value);
                                        if (value.length === 8) {
                                            const date = parse8DigitsToDate(value);
                                            if (date) setExcelStartDate(date);
                                        }
                                    }}
                                    className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-300"
                                />
                            </div>
                            <span className="text-stone-300 mt-5">-</span>
                            <div className="flex-1">
                                <label className="text-xs text-stone-400 mb-1 block px-1">结束时间</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={8}
                                    value={excelEndInput}
                                    onChange={(e) => {
                                        const value = e.target.value.replace(/\D/g, '');
                                        setExcelEndInput(value);
                                        if (value.length === 8) {
                                            const date = parse8DigitsToDate(value);
                                            if (date) setExcelEndDate(date);
                                        }
                                    }}
                                    className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-300"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <p className="text-xs font-bold text-stone-400 uppercase">快捷选择</p>
                        <div className="flex flex-wrap gap-2">
                            <button onClick={() => setExcelQuickRange('today')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">今天</button>
                            <button onClick={() => setExcelQuickRange('yesterday')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">昨天</button>
                            <button onClick={() => setExcelQuickRange('thisWeek')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">本周</button>
                            <button onClick={() => setExcelQuickRange('lastWeek')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">上周</button>
                            <button onClick={() => setExcelQuickRange('thisMonth')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">本月</button>
                            <button onClick={() => setExcelQuickRange('lastMonth')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">上月</button>
                            <button onClick={() => setExcelQuickRange('thisYear')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">今年</button>
                            <button onClick={() => setExcelQuickRange('all')} className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg transition-colors">全部</button>
                        </div>
                    </div>

                    <button
                        onClick={handleExcelExport}
                        disabled={isExportingExcel}
                        className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl font-medium active:scale-[0.98] transition-all shadow-lg ${isExportingExcel
                            ? 'bg-stone-400 text-white cursor-not-allowed'
                            : 'bg-stone-800 text-white shadow-stone-300 hover:bg-stone-900'
                            }`}
                    >
                        {isExportingExcel ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                导出中...
                            </>
                        ) : (
                            <>
                                <FileSpreadsheet size={18} />
                                导出Excel
                            </>
                        )}
                    </button>
                </div>

                {/* 图片管理 */}
                <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-3 text-stone-800 mb-2">
                        <ImageIcon size={24} />
                        <h3 className="font-bold text-lg">图片管理</h3>
                    </div>
                    <p className="text-sm text-stone-500 mb-4 leading-relaxed">
                        导出、导入和管理日志、待办及主题资源图片
                    </p>

                    {/* 图片导出导入 */}
                    <div className="space-y-3 pb-4 border-b border-stone-100">
                        <p className="text-xs font-bold text-stone-400 uppercase tracking-widest px-1">图片备份</p>
                        <div className="space-y-2 px-1">
                            <div className="flex items-center justify-between gap-3">
                                <label htmlFor="image-chunk-size" className="text-sm font-medium text-stone-700">
                                    每包图片张数
                                </label>
                                {imageExportSummary && (
                                    <span className="text-xs text-stone-400">
                                        当前共 {imageExportSummary.totalImages} 张
                                    </span>
                                )}
                            </div>
                            {imageExportSummary && (
                                <div className="text-xs text-stone-500 leading-relaxed whitespace-pre-line">
                                    {'本地文件：原图 ' + imageExportSummary.originalFiles + ' 个，缩略图 ' + imageExportSummary.thumbnailFiles + ' 个，共 ' + imageExportSummary.totalFiles + ' 个\n'
                                    + '日志/待办 ' + imageExportSummary.contentImages + ' 张，主题 ' + imageExportSummary.themeImages + ' 张，共用 ' + imageExportSummary.sharedImages + ' 张\n'
                                    + '其他本地文件 ' + imageExportSummary.unreferencedFiles + ' 个，引用缺失 ' + imageExportSummary.missingFiles + ' 个，孤立缩略图 ' + imageExportSummary.orphanedThumbnails + ' 个'}
                                </div>
                            )}
                            <input
                                id="image-chunk-size"
                                type="text"
                                inputMode="numeric"
                                value={imageChunkSizeInput}
                                onChange={(e) => {
                                    const value = e.target.value.replace(/\D/g, '');
                                    setImageChunkSizeInput(value);
                                }}
                                placeholder={imageExportSummary ? String(imageExportSummary.totalImages) : '留空则单包导出'}
                                className="data-image-input w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-300"
                            />
                            <p className="text-[11px] leading-relaxed text-stone-400">
                                默认值等于当前全部图片张数，不改就是单包导出；改小后会拆成多个 ZIP 压缩包。
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={handleExportImages}
                                disabled={isImageMaintenanceBusy}
                                className="flex items-center justify-center gap-2 py-3 bg-stone-800 text-white rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isExportingImages ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        {imageExportProgress ? `导出中 ${Math.round(imageExportProgress.percent)}%` : '导出中...'}
                                    </>
                                ) : (
                                    <>
                                        <Package size={18} />
                                        导出图片
                                    </>
                                )}
                            </button>

                            <button
                                onClick={() => imageZipInputRef.current?.click()}
                                disabled={isImageMaintenanceBusy}
                                className="flex items-center justify-center gap-2 py-3 bg-white border border-stone-200 text-stone-700 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-stone-50"
                            >
                                {isImportingImages ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-stone-400 border-t-transparent rounded-full animate-spin" />
                                        导入中...
                                    </>
                                ) : (
                                    <>
                                        <Upload size={18} />
                                        导入图片
                                    </>
                                )}
                            </button>
                            <input
                                type="file"
                                ref={imageZipInputRef}
                                onChange={handleImageZipFileChange}
                                accept=".zip"
                                className="hidden"
                            />
                        </div>
                        {isExportingImages && imageExportProgress && (
                            <div className="space-y-2 px-1">
                                <div className="flex items-center justify-between text-xs text-stone-500">
                                    <span className="truncate pr-2">{imageExportProgress.message}</span>
                                    <span className="font-mono text-stone-700">
                                        {Math.round(imageExportProgress.percent)}%
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-stone-700 rounded-full transition-all duration-200"
                                        style={{ width: `${Math.max(0, Math.round(imageExportProgress.percent))}%` }}
                                    />
                                </div>
                                {isNativePlatform && (
                                    <p className="text-[11px] leading-relaxed text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                                        移动端导出较慢，建议优先使用电脑端导出。
                                    </p>
                                )}
                            </div>
                        )}
                        <p className="text-xs text-stone-400 px-1">
                            导出所有图片为ZIP压缩包；分块导出时，导入阶段把各个 ZIP 逐个导入即可。
                        </p>
                    </div>

                    {imageExportReport && (
                        <div className="text-sm text-stone-600 whitespace-pre-line max-h-48 overflow-y-auto">
                            {imageExportReport}
                        </div>
                    )}

                    {imageRebuildReport && (
                        <div className="text-sm text-stone-600 whitespace-pre-line max-h-64 overflow-y-auto">
                            {imageRebuildReport}
                        </div>
                    )}

                    {/* 图片清理 */}
                    <div className="space-y-3 pt-2">
                        <p className="text-xs font-bold text-stone-400 uppercase tracking-widest px-1">图片清理</p>
                        <div className="grid grid-cols-1 gap-3">
                            {onRemoveMissingImageReferences && (
                                <button onClick={handleCheckMissingReferences} disabled={isImageMaintenanceBusy}
                                    className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-800 rounded-xl font-medium disabled:opacity-50">
                                    <Search size={18} />{missingReferenceProgress || (isRemovingMissingReferences ? '复查云端并清除…' : '清除无效引用')}
                                </button>
                            )}
                            <button
                                onClick={() => setIsFixImageListConfirmOpen(true)}
                                disabled={isImageMaintenanceBusy}
                                className="data-image-action data-image-primary-action flex items-center justify-center gap-2 w-full py-3 bg-blue-500 text-white rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-600"
                            >
                                {isCheckingImages ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        修复中...
                                    </>
                                ) : (
                                    <>
                                        <RefreshCw size={18} />
                                        修复图片列表
                                    </>
                                )}
                            </button>

                            <button
                                onClick={handleCheckUnreferencedImages}
                                disabled={isImageMaintenanceBusy}
                                className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-800 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-stone-50"
                            >
                                {isCheckingImages ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-stone-400 border-t-transparent rounded-full animate-spin" />
                                        检查中...
                                    </>
                                ) : (
                                    <>
                                        <Search size={18} />
                                        检查未引用图片
                                    </>
                                )}
                            </button>

                            <button
                                onClick={() => setIsImageCleanupConfirmOpen(true)}
                                disabled={isImageMaintenanceBusy}
                                className="flex items-center justify-center gap-2 w-full py-3 bg-white border border-stone-200 text-stone-800 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed hover:bg-stone-50"
                            >
                                {isCleaningImages ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-stone-400 border-t-transparent rounded-full animate-spin" />
                                        清理中...
                                    </>
                                ) : (
                                    <>
                                        <Trash2 size={18} />
                                        执行清理（删除图片）
                                    </>
                                )}
                            </button>
                        </div>

                        {missingReferencePreview && (
                            <div data-image-missing-preview className="space-y-3 border-t border-stone-100 pt-3">
                                <div className="flex items-center justify-between gap-3 text-sm text-stone-600">
                                    <span>云端已恢复 {missingReferencePreview.restoredFiles || 0} 个文件 · 无效引用图片 {missingReferencePreview.candidates.length} 张</span>
                                    {!!missingReferencePreview.candidates.length && (
                                        <input type="checkbox" aria-label="全选无效图片引用" disabled={isImageMaintenanceBusy}
                                            checked={selectedMissingReferences.length === missingReferencePreview.candidates.length}
                                            ref={element => { if (element) element.indeterminate = selectedMissingReferences.length > 0 && selectedMissingReferences.length < missingReferencePreview.candidates.length; }}
                                            onChange={event => setSelectedMissingReferences(event.target.checked ? missingReferencePreview.candidates.map(item => item.filename) : [])}
                                            className="h-4 w-4 shrink-0 accent-stone-700 focus-visible:outline-stone-500 cursor-pointer" />
                                    )}
                                </div>
                                <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
                                    {missingReferencePreview.candidates.map(item => (
                                        <label key={item.filename} className="flex items-start gap-3 py-3 cursor-pointer">
                                            <input type="checkbox" disabled={isImageMaintenanceBusy} checked={selectedMissingReferences.includes(item.filename)}
                                                onChange={event => setSelectedMissingReferences(current => event.target.checked ? [...current, item.filename] : current.filter(filename => filename !== item.filename))}
                                                className="mt-1 accent-stone-700 focus-visible:outline-stone-500" />
                                            <span className="min-w-0">
                                                <span className="block break-all text-xs font-mono text-stone-700">{item.filename}</span>
                                                <span className="block text-xs text-stone-500 whitespace-pre-line">{item.sources.join('\n')}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                {!!missingReferencePreview.candidates.length && (
                                    <button disabled={isImageMaintenanceBusy || !selectedMissingReferences.length} onClick={() => setIsMissingReferenceConfirmOpen(true)}
                                        className="w-full py-3 border border-stone-300 text-stone-700 rounded-xl font-medium disabled:opacity-50">
                                        清除所选引用（{selectedMissingReferences.length} 张）
                                    </button>
                                )}
                            </div>
                        )}

                        {imageCleanupReport && (
                            <div className="mt-4 p-4 bg-stone-50 rounded-xl">
                                <h4 className="font-medium text-stone-700 mb-2">清理报告</h4>
                                <div className="text-sm text-stone-600 whitespace-pre-line max-h-40 overflow-y-auto">
                                    {imageCleanupReport}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmModal
                isOpen={isBackupCleanupConfirmOpen}
                onClose={() => setIsBackupCleanupConfirmOpen(false)}
                onConfirm={handleConfirmBackupCleanup}
                title="清理旧备份"
                description="将检查云端 backups 文件夹，仅保留最新的一个备份文件，其余备份将被永久删除。此操作不可撤销。"
                confirmText="清理旧备份"
                cancelText="取消"
                type="danger"
            />
            <ConfirmModal
                isOpen={isMissingReferenceConfirmOpen}
                onClose={() => setIsMissingReferenceConfirmOpen(false)}
                onConfirm={handleRemoveMissingReferences}
                title="清除无效图片引用"
                description={`已核对云端，将再次尝试恢复所选 ${selectedMissingReferences.length} 张图片。仅清除无法恢复的图片在日志、待办和主题方案中的引用，不删除文件。`}
                confirmText="清除引用"
                type="warning"
            />
            <ConfirmModal
                isOpen={isFixImageListConfirmOpen}
                onClose={() => setIsFixImageListConfirmOpen(false)}
                onConfirm={handleConfirmFixImageList}
                title="修复图片列表"
                description="将重新扫描日志、待办与全部主题资源，核对本地原图和缩略图，并列出缺失文件。"
                confirmText="开始修复"
                cancelText="取消"
                type="warning"
            />
            <ConfirmModal
                isOpen={isImageCleanupConfirmOpen}
                onClose={() => setIsImageCleanupConfirmOpen(false)}
                onConfirm={handleConfirmImageCleanup}
                title="确认删除图片"
                description="确定要删除所有未引用的图片吗？此操作将同时删除本地和远程图片，且无法撤销！"
                confirmText="删除"
                cancelText="取消"
                type="danger"
            />
            <ConfirmModal
                isOpen={isCloudImageSyncConfirmOpen}
                onClose={() => setIsCloudImageSyncConfirmOpen(false)}
                onConfirm={handleConfirmCloudImageSync}
                title="按本地同步云端图片"
                description="将以本地图片列表和本地实际图片文件为准，补传云端缺失图片、删除云端多余图片，并重写云端图片列表。此操作不可撤销。"
                confirmText="开始同步"
                cancelText="取消"
                type="danger"
            />
        </div>
    );
};

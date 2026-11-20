/**
 * @file DailyReviewView.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-10-17: Enables daily log detail dialogs on category/activity statistics rows.
 * @updated 2026-10-16: Commits edits after a short pause and on field blur, with exit/background saving as a fallback.
 * @updated 2026-10-11: Enables note-style autocomplete in guide answers using full log history.
 * @input Daily Review Data, Logs, Templates
 * @output Updated Review Data, Generated Narrative
 * @updated 2026-10-04: Buffer review edits until exit/backgrounding and discard drafts before deletion.
 * @pos View (Review System)
 * @description The interface for conducting a daily review. Supports answering template questions (Data/Guide tabs) and generating/editing an AI-assisted narrative summary.
 * @updated 2026-07-30: Reused shared daily check template expansion so disabled template items stay excluded on reload.
 * @updated 2026-07-30: Uses the shared auto-check change detector so auto-item refreshes ignore harmless reordering.
 * @updated 2026-05-16: Moved the daily newspaper entry under AI narrative, added one-tap AI chat generation, and added delete confirmation for newspapers.
 * @updated 2026-05-05: Clamp horizontal overflow in Daily Review so narrow Android WebViews do not get stretched by tab content.
 * @updated 2026-04-25: Let floating read-edit toggles inherit button theme colors so default UI icons remain visible on accent-theme white buttons.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { PrivacyText } from '../components/PrivacyText';
import React, { useState, useMemo, useEffect } from 'react';
import { ChevronLeft, Trash2, Sparkles, Edit3, RefreshCw, Calendar } from 'lucide-react';
import { DailyReview, ReviewTemplate, ReviewAnswer, Category, Log, TodoCategory, TodoItem, Scope, ReviewQuestion, NarrativeTemplate, CheckTemplate, CheckItem } from '../types';
import * as LucideIcons from 'lucide-react';
import { IconRenderer } from '../components/IconRenderer';
import { useSettings } from '../contexts/SettingsContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { NarrativeStyleSelectionModal } from '../components/NarrativeStyleSelectionModal';
import { FloatingButton } from '../components/FloatingButton';
import { UIIcon } from '../components/UIIcon';
import { CheckItemStreakBadge } from '../components/CheckItemStreakBadge';
import { CountInputModal } from '../components/CountInputModal';
import { 
    useReviewState, 
    ReviewGuideTab, 
    ReviewNarrativeTab,
    formatDate,
    formatDuration,
    getTemplateDisplayInfo
} from '../components/ReviewView';
import { calculateMonthlyStats } from '../utils/reviewStatsUtils';
import { hasAutoCheckItemCompletionChanges, updateAutoCheckItems } from '../utils/autoCheckUtils';
import { normalizeCheckItem } from '../utils/checkItemNormalizer';
import { buildCheckCategorySyncMap, buildDailyCheckItems } from '../utils/dailyCheckUtils';
import { useNavigation } from '../contexts/NavigationContext';
import { useAIChatWindow } from '../contexts/AIChatWindowContext';
import { useBufferedRecord } from '../hooks/useBufferedRecord';

interface DailyReviewViewProps {
    review: DailyReview;
    date: Date;
    initialTab?: TabType;
    templates: ReviewTemplate[];
    checkTemplates: CheckTemplate[];
    categories: Category[];
    logs: Log[];
    todos: TodoItem[];
    todoCategories: TodoCategory[];
    scopes: Scope[];
    dailyReviews: DailyReview[]; // 所有日报数据，用于计算坚持天数
    customNarrativeTemplates?: NarrativeTemplate[];
    onDelete: () => void;
    onUpdateReview: (review: DailyReview) => void;
    onGenerateNarrative: (review: DailyReview, statsText: string, timelineText: string, promptTemplate?: string) => Promise<string>;
    addToast: (type: 'success' | 'error' | 'info', message: string) => void;
    onOpenNewspaper?: (date: Date) => void;
}

type TabType = 'check' | 'data' | 'guide' | 'narrative';

const StatsView = React.lazy(() => import('./StatsView').then((module) => ({ default: module.StatsView })));

const StatsViewFallback: React.FC = () => (
    <div className="flex min-h-[320px] items-center justify-center text-sm text-stone-400">
        统计视图加载中...
    </div>
);

const getCountMetrics = (item: CheckItem) => {
    const target = Math.max(1, Math.floor(item.targetCount || 1));
    const currentRaw = typeof item.currentCount === 'number'
        ? item.currentCount
        : (item.isCompleted ? target : 0);
    const current = Math.min(Math.max(0, Math.floor(currentRaw)), target);
    return {
        current,
        target,
        isCompleted: current >= target
    };
};

export const DailyReviewView: React.FC<DailyReviewViewProps> = ({
    review: savedReview,
    date,
    initialTab,
    templates,
    checkTemplates,
    categories,
    logs,
    todos,
    todoCategories,
    scopes,
    dailyReviews,
    customNarrativeTemplates,
    onDelete,
    onUpdateReview: saveReview,
    onGenerateNarrative,
    addToast,
    onOpenNewspaper
}) => {
    const { value: review, update: onUpdateReview, commit: commitReview, discard: discardReview } = useBufferedRecord(savedReview, saveReview, 500);
    const { setIsDailyNewspaperOpen, setCurrentDailyNewspaperDate } = useNavigation();
    const { openAIChat } = useAIChatWindow();
    const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'check');
    
    // Use shared review state hook
    const {
        answers,
        setAnswers,
        summary,
        setSummary,
        narrative,
        setNarrative,
        isGenerating,
        setIsGenerating,
        isStyleModalOpen,
        setIsStyleModalOpen,
        isDeleteSummaryConfirmOpen,
        setIsDeleteSummaryConfirmOpen,
        isDeleteNarrativeConfirmOpen,
        setIsDeleteNarrativeConfirmOpen,
        isReadingMode,
        setIsReadingMode,
        toggleReadingMode
    } = useReviewState({
        initialAnswers: review.answers || [],
        initialSummary: review.summary || '',
        initialNarrative: review.narrative || '',
        storageKey: 'dailyReview_guideMode'
    });

    // Mood Emoji State
    const [moodEmoji, setMoodEmoji] = useState<string | undefined>(review.moodEmoji);

    // Check Items Logic
    const [checkItems, setCheckItems] = useState<CheckItem[]>(() => {
        return (review.checkItems || []).map(item => normalizeCheckItem(item));
    });
    const [isClearCheckConfirmOpen, setIsClearCheckConfirmOpen] = useState(false);
    const [isReloadConfirmOpen, setIsReloadConfirmOpen] = useState(false);
    const [isReloadGuideConfirmOpen, setIsReloadGuideConfirmOpen] = useState(false);
    const [isClearGuideConfirmOpen, setIsClearGuideConfirmOpen] = useState(false);
    const [isDeleteNewspaperConfirmOpen, setIsDeleteNewspaperConfirmOpen] = useState(false);
    
    // Count Input Modal State
    const [countInputModal, setCountInputModal] = useState<{
        isOpen: boolean;
        itemId: string;
        currentCount: number;
        targetCount: number;
        content: string;
    }>({
        isOpen: false,
        itemId: '',
        currentCount: 0,
        targetCount: 1,
        content: ''
    });

    // Sync state when review prop changes (e.g. deletion and re-creation)
    useEffect(() => {
        const migratedItems = (review.checkItems || []).map(item => normalizeCheckItem(item));
        setCheckItems(migratedItems);
        setAnswers(review.answers || []);
        setSummary(review.summary || '');
        setNarrative(review.narrative || '');
        setMoodEmoji(review.moodEmoji);
    }, [review]);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [initialTab, review.id]);

    // 当切换到引导或叙事标签时，根据内容自动切换阅读/编辑模式（仅在标签切换时触发）
    useEffect(() => {
        if (activeTab === 'guide') {
            // 引导标签：检查是否有回答内容
            const hasAnswers = answers.some(a => a.answer && a.answer.trim() !== '');
            setIsReadingMode(hasAnswers);
        } else if (activeTab === 'narrative') {
            // 叙事标签：检查是否有一句话总结或AI叙事内容
            const hasContent = (summary && summary.trim() !== '') || (narrative && narrative.trim() !== '');
            setIsReadingMode(hasContent);
        }
    }, [activeTab]); // 只依赖 activeTab，仅在标签切换时触发

    // 更新自动日课状态（当切换到日课标签或数据变化时）
    useEffect(() => {
        if (activeTab === 'check' && checkItems.length > 0) {
            const context = {
                categories,
                scopes,
                todos,
                todoCategories
            };
            const updatedItems = updateAutoCheckItems(checkItems, logs, context, date);

            if (hasAutoCheckItemCompletionChanges(checkItems, updatedItems)) {
                setCheckItems(updatedItems);
                onUpdateReview({ ...review, checkItems: updatedItems, updatedAt: Date.now() });
            }
        }
    }, [activeTab, checkItems, categories, date, logs, onUpdateReview, review, scopes, todos, todoCategories]);

    // Check for "Today"
    const isToday = useMemo(() => {
        const now = new Date();
        return date.getDate() === now.getDate() &&
            date.getMonth() === now.getMonth() &&
            date.getFullYear() === now.getFullYear();
    }, [date]);

    const handleToggleCheckItem = (id: string) => {
        const item = checkItems.find(i => i.id === id);
        console.log('[DailyReview] 点击日课:', { id, type: item?.type, content: item?.content });
        // 自动类型的日课不允许手动切换
        if (item?.type === 'auto') {
            console.log('[DailyReview] 阻止自动日课切换');
            return;
        }

        // 次数类型：点击行默认 +1
        if (item?.manualMode === 'count') {
            handleAdjustCheckItemCount(id, 1);
            return;
        }

        const newItems = checkItems.map(item => {
            if (item.id !== id) return item;
            const isCompleted = !item.isCompleted;
            return {
                ...item,
                isCompleted,
                currentCount: isCompleted ? 1 : 0,
                targetCount: 1
            };
        });
        setCheckItems(newItems);
        onUpdateReview({ ...review, checkItems: newItems, updatedAt: Date.now() });
    };

    // 点击复选框：对于已完成的次数类型日课，重置为 0
    const handleCheckboxClick = (id: string, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        
        const item = checkItems.find(i => i.id === id);
        if (!item || item.type === 'auto') return;

        // 如果是次数类型且已完成，重置为 0
        if (item.manualMode === 'count' && item.isCompleted) {
            const newItems = checkItems.map(i => {
                if (i.id !== id) return i;
                return {
                    ...i,
                    currentCount: 0,
                    isCompleted: false
                };
            });
            setCheckItems(newItems);
            onUpdateReview({ ...review, checkItems: newItems, updatedAt: Date.now() });
        }
    };

    // 打开次数输入模态框
    const handleOpenCountInput = (id: string, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        
        const item = checkItems.find(i => i.id === id);
        if (!item || item.type === 'auto' || item.manualMode !== 'count') return;

        const { current, target } = getCountMetrics(item);
        setCountInputModal({
            isOpen: true,
            itemId: id,
            currentCount: current,
            targetCount: target,
            content: item.content
        });
    };

    // 确认设置次数
    const handleConfirmCount = (count: number) => {
        const newItems = checkItems.map(item => {
            if (item.id !== countInputModal.itemId) return item;
            return {
                ...item,
                currentCount: count,
                isCompleted: count >= (item.targetCount || 1)
            };
        });
        setCheckItems(newItems);
        onUpdateReview({ ...review, checkItems: newItems, updatedAt: Date.now() });
    };

    const handleAdjustCheckItemCount = (id: string, delta: number) => {
        const newItems = checkItems.map(item => {
            if (item.id !== id) return item;
            if (item.type === 'auto') return item;
            if (item.manualMode !== 'count') {
                const isCompleted = delta > 0;
                return {
                    ...item,
                    isCompleted,
                    currentCount: isCompleted ? 1 : 0,
                    targetCount: 1
                };
            }

            const { current, target } = getCountMetrics(item);
            const nextCurrent = Math.min(target, Math.max(0, current + delta));
            return {
                ...item,
                targetCount: target,
                currentCount: nextCurrent,
                isCompleted: nextCurrent >= target
            };
        });
        setCheckItems(newItems);
        onUpdateReview({ ...review, checkItems: newItems, updatedAt: Date.now() });
    };



    const handleClearCheckItems = () => {
        setCheckItems([]);
        onUpdateReview({ ...review, checkItems: [], updatedAt: Date.now() });
        setIsClearCheckConfirmOpen(false);
        addToast('success', '日课已清空');
    };

    const confirmReloadFromTemplate = () => {
        // 1. Get functional templates
        const dailyTemplates = checkTemplates
            .filter(t => t.enabled && t.isDaily)
            .sort((a, b) => a.order - b.order);

        console.log('[DailyReview] 日课模板:', dailyTemplates);

        // 2. Map to CheckItems
        const newItems: CheckItem[] = buildDailyCheckItems(checkTemplates);
        const checkCategorySyncToTimeline = buildCheckCategorySyncMap(checkTemplates);

        console.log('[DailyReview] 创建的日课项:', newItems);

        // 3. 更新自动日课状态
        const context = {
            categories,
            scopes,
            todos,
            todoCategories
        };
        const updatedItems = updateAutoCheckItems(newItems, logs, context, date);

        // 4. Update state
        setCheckItems(updatedItems);
        onUpdateReview({
            ...review,
            checkItems: updatedItems,
            checkCategorySyncToTimeline,
            updatedAt: Date.now()
        });
        setIsReloadConfirmOpen(false);
        addToast('success', '已重新导入模板');
    };

    // 获取当天的logs（保留以便可能在其他地方使用）
    const dayLogs = useMemo(() => {
        const start = new Date(date);
        start.setHours(0, 0, 0, 0);
        const end = new Date(date);
        end.setHours(23, 59, 59, 999);

        return logs.filter(log =>
            log.startTime >= start.getTime() &&
            log.endTime <= end.getTime()
        );
    }, [logs, date]);

    // 注意：以下stats计算仅用于AI叙事生成，数据展示由StatsView处理
    const stats = useMemo(() => 
        calculateMonthlyStats(dayLogs, categories, todos, todoCategories, scopes),
        [dayLogs, categories, todos, todoCategories, scopes]
    );

    // 获取用于显示的模板列表 (用于渲染模板卡片)
    const templatesForDisplay = useMemo(() => {
        return review.templateSnapshot ||
            templates
                .filter(t => t.isDailyTemplate)
                .sort((a, b) => a.order - b.order);
    }, [review.templateSnapshot, templates]);

    // 更新答案
    const updateAnswer = (questionId: string, question: string, answer: string) => {
        const newAnswers = [...answers];
        const existingIndex = newAnswers.findIndex(a => a.questionId === questionId);

        if (existingIndex >= 0) {
            newAnswers[existingIndex] = { questionId, question, answer };
        } else {
            newAnswers.push({ questionId, question, answer });
        }

        setAnswers(newAnswers);

        // 保存到页面草稿，短暂停顿、失焦或退出时提交
        const updatedReview = {
            ...review,
            answers: newAnswers,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // 重新从模板导入引导问题
    const confirmReloadGuideFromTemplate = () => {
        // 从当前模板重新生成 templateSnapshot
        const newTemplateSnapshot = templates
            .filter(t => t.isDailyTemplate)
            .sort((a, b) => a.order - b.order)
            .map(t => ({
                id: t.id,
                title: t.title,
                questions: t.questions,
                order: t.order,
                syncToTimeline: t.syncToTimeline
            }));

        // 清空现有答案（因为问题可能已经改变）
        const updatedReview = {
            ...review,
            templateSnapshot: newTemplateSnapshot,
            answers: [],
            updatedAt: Date.now()
        };
        
        onUpdateReview(updatedReview);
        setAnswers([]);
        setIsReloadGuideConfirmOpen(false);
        addToast('success', '已重新导入模板');
    };

    // 清空当前引导
    const confirmClearGuide = () => {
        const updatedReview = {
            ...review,
            templateSnapshot: [],
            answers: [],
            updatedAt: Date.now()
        };
        
        onUpdateReview(updatedReview);
        setAnswers([]);
        setIsClearGuideConfirmOpen(false);
        addToast('success', '已清空引导内容');
    };

    // 切换模板的syncToTimeline状态
    const toggleTemplateSyncToTimeline = (templateId: string) => {
        if (!review.templateSnapshot) return;

        const updatedSnapshot = review.templateSnapshot.map(t =>
            t.id === templateId
                ? { ...t, syncToTimeline: !t.syncToTimeline }
                : t
        );

        const updatedReview = {
            ...review,
            templateSnapshot: updatedSnapshot,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // 切换日课分组的syncToTimeline状态
    const toggleCheckCategorySyncToTimeline = (category: string) => {
        const currentSyncState = review.checkCategorySyncToTimeline || {};
        const newSyncState = {
            ...currentSyncState,
            [category]: !currentSyncState[category]
        };

        const updatedReview = {
            ...review,
            checkCategorySyncToTimeline: newSyncState,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // 生成叙事 - Step 1: Open Modal
    const handleGenerateNarrative = () => {
        setIsStyleModalOpen(true);
    };

    // 生成叙事 - Step 2: Execute with Selected Template
    const handleSelectStyle = async (template: NarrativeTemplate) => {
        setIsStyleModalOpen(false);
        setIsGenerating(true);
        try {
            // 生成统计文本
            const statsText = `总时长：${formatDuration(stats.totalDuration)}\n\n` +
                `标签统计：\n${stats.categoryStats.map(c =>
                    `- ${c.name}: ${formatDuration(c.duration)} (${c.percentage.toFixed(1)}%)`
                ).join('\n')}\n\n` +
                `待办统计：\n${stats.todoStats.map(t =>
                    `- ${t.name}: ${formatDuration(t.duration)} (${t.percentage.toFixed(1)}%)`
                ).join('\n')}\n\n` +
                `领域统计：\n${stats.scopeStats.map(s =>
                    `- ${s.name}: ${formatDuration(s.duration)} (${s.percentage.toFixed(1)}%)`
                ).join('\n')}`;

            // 生成 check 项统计文本
            const checkText = (() => {
                if (!checkItems || checkItems.length === 0) return '';

                const completed = checkItems.filter(item => item.isCompleted);
                const total = checkItems.length;
                const percentage = total > 0 ? ((completed.length / total) * 100).toFixed(1) : '0.0';

                // 按分类分组
                const byCategory: Record<string, CheckItem[]> = {};
                checkItems.forEach(item => {
                    const cat = item.category || '其他';
                    if (!byCategory[cat]) byCategory[cat] = [];
                    byCategory[cat].push(item);
                });

                let text = `\n\n日课完成情况：\n总完成率：${completed.length}/${total} (${percentage}%)\n\n`;

                Object.entries(byCategory).forEach(([category, items]) => {
                    text += `${category}：\n`;
                    items.forEach(item => {
                        const status = item.isCompleted ? '✓' : '✗';
                        if (item.type !== 'auto' && item.manualMode === 'count') {
                            const { current, target } = getCountMetrics(item);
                            text += `  ${status} ${item.content} (${current}/${target}次)\n`;
                        } else {
                            text += `  ${status} ${item.content}\n`;
                        }
                    });
                    text += '\n';
                });

                return text;
            })();

            // 生成时间轴文本
            const timelineText = dayLogs.map(log => {
                const cat = categories.find(c => c.id === log.categoryId);
                const act = cat?.activities.find(a => a.id === log.activityId);
                const startTime = new Date(log.startTime);
                const endTime = new Date(log.endTime);
                return `${startTime.getHours()}:${String(startTime.getMinutes()).padStart(2, '0')}-${endTime.getHours()}:${String(endTime.getMinutes()).padStart(2, '0')} ${act?.name || ''} ${log.note ? '- ' + log.note : ''}`;
            }).join('\n');

            const generated = await onGenerateNarrative(review, statsText + checkText, timelineText, template.prompt);
            setNarrative(generated);

            const updatedReview = {
                ...review,
                narrative: generated,
                narrativeUpdatedAt: Date.now(),
                isEdited: false,
                updatedAt: Date.now()
            };
            onUpdateReview(updatedReview);
        } catch (error) {
            console.error('生成叙事失败:', error);
            addToast('error', '生成叙事失败');
        } finally {
            setIsGenerating(false);
        }
    };

    // 更新手动叙事草稿
    const handleSummaryChange = (value: string) => {
        setSummary(value);
        
        const updatedReview = {
            ...review,
            summary: value,
            summaryUpdatedAt: Date.now(),
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // 删除手动叙事
    const handleDeleteSummary = () => {
        setIsDeleteSummaryConfirmOpen(true);
    };

    const confirmDeleteSummary = async () => {
        try {
            const updatedReview = {
                ...review,
                summary: '',
                summaryUpdatedAt: undefined,
                updatedAt: Date.now()
            };
            await onUpdateReview(updatedReview);
            setSummary('');
            addToast('success', '手动叙事已删除');
        } catch (error) {
            console.error('Failed to delete summary', error);
            addToast('error', '删除失败');
        } finally {
            setIsDeleteSummaryConfirmOpen(false);
        }
    };

    // 心情选择器处理
    const handleMoodChange = (emoji: string) => {
        setMoodEmoji(emoji);
        const updatedReview = {
            ...review,
            moodEmoji: emoji,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    const handleMoodClear = () => {
        setMoodEmoji(undefined);
        const updatedReview = {
            ...review,
            moodEmoji: undefined,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // 更新 AI 叙事草稿
    const handleNarrativeChange = (value: string) => {
        setNarrative(value);

        const updatedReview = {
            ...review,
            narrative: value,
            narrativeUpdatedAt: Date.now(),
            isEdited: true,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    const handleDeleteNarrative = () => {
        setIsDeleteNarrativeConfirmOpen(true);
    };

    const handleOpenNewspaper = () => {
        if (!review.aiNewspaper) {
            return;
        }

        setCurrentDailyNewspaperDate(date);
        setIsDailyNewspaperOpen(true);
        onOpenNewspaper?.(date);
    };

    const handleGenerateNewspaper = () => {
        commitReview();
        openAIChat({
            targetDate: date,
            initialInputText: `小报 ${review.date}`
        });
    };

    const handleDeleteNewspaper = () => {
        setIsDeleteNewspaperConfirmOpen(true);
    };

    const confirmDeleteNarrative = async () => {
        try {
            const updatedReview = {
                ...review,
                narrative: '',
                narrativeUpdatedAt: undefined,
                updatedAt: Date.now()
            };
            await onUpdateReview(updatedReview);
            setNarrative('');
            addToast('success', 'AI 叙事已删除');
        } catch (error) {
            console.error('Failed to delete narrative', error);
            addToast('error', '删除失败');
        } finally {
            setIsDeleteNarrativeConfirmOpen(false);
        }
    };

    const confirmDeleteNewspaper = async () => {
        try {
            const updatedReview = {
                ...review,
                aiNewspaper: undefined,
                updatedAt: Date.now()
            };
            await onUpdateReview(updatedReview);
            addToast('success', 'AI 小报已删除');
        } catch (error) {
            console.error('Failed to delete newspaper', error);
            addToast('error', '删除失败');
        } finally {
            setIsDeleteNewspaperConfirmOpen(false);
        }
    };

    return (
        <div
            className="h-full bg-[#faf9f6] overflow-y-auto overflow-x-hidden no-scrollbar pb-24 px-7 pt-4"
            onBlurCapture={(event) => {
                if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
                    commitReview();
                }
            }}
        >
            {/* Date Display Section */}
            <div className="mb-6 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-3">
                        <span className="text-stone-300 font-normal">&amp;</span>
                        {formatDate(date)}
                    </h1>
                </div>
                <button
                    onClick={() => { discardReview(); onDelete(); }}
                    className="text-stone-400 hover:text-red-600 p-1 transition-colors"
                >
                    <Trash2 size={20} />
                </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex gap-6 border-b border-stone-200 mb-8 overflow-x-auto no-scrollbar">
                {(['check', 'data', 'guide', 'narrative'] as TabType[]).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-3 text-sm font-serif tracking-wide whitespace-nowrap transition-colors ${activeTab === tab
                            ? 'text-stone-900 border-b-2 border-stone-900 font-bold'
                            : 'text-stone-400 hover:text-stone-600'
                            }`}
                    >
                        {{ check: '日课', data: '数据', guide: '引导', narrative: '叙事' }[tab]}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="space-y-6 min-w-0">
                {/* Tab 0: Check - Daily Checklist */}
                {/* Tab 0: Check - Daily Checklist (Grouped & Printing Style) */}
                {activeTab === 'check' && (
                    <div className="animate-in fade-in duration-300 pb-40">
                        {checkItems.length === 0 ? (
                            <div className="text-center py-12">
                                <p className="text-stone-400">今日无日课</p>
                                <p className="text-xs text-stone-300 mt-2">在设置中配置每日模板，然后点击下方"重新从模板导入"</p>
                            </div>
                        ) : (
                            <div className="space-y-8">
                                {(() => {
                                    // Group items by category (or '默认' if none)
                                    const groupedItems: { [key: string]: CheckItem[] } = {};
                                    // Preserve order: first by templates order (if implicit in list), then unclassified
                                    checkItems.forEach(item => {
                                        const cat = item.category || '默认';
                                        if (!groupedItems[cat]) groupedItems[cat] = [];
                                        groupedItems[cat].push(item);
                                    });

                                    return Object.entries(groupedItems).map(([category, items]) => {
                                        // 从模板中获取该分组的 icon
                                        const template = checkTemplates.find(t => t.title === category);
                                        const categoryIcon = template?.icon;
                                        const categoryUiIcon = template?.uiIcon;
                                        
                                        return (
                                        <div key={category} className="space-y-2">
                                            {/* Category Header */}
                                            {category !== '默认' && items.length > 0 && (
                                                <div className="flex items-center justify-between border-b border-stone-200 pb-1 mb-2">
                                                    <h3 className="text-sm font-bold text-stone-900 font-serif">
                                                        {(categoryIcon || categoryUiIcon) && (
                                                            <IconRenderer 
                                                                icon={categoryIcon || ''} 
                                                                uiIcon={categoryUiIcon}
                                                                size={14}
                                                                className="inline-block align-middle mr-1"
                                                            />
                                                        )}
                                                        <span className="align-middle"><PrivacyText kind="group">{category}</PrivacyText></span>
                                                    </h3>
                                                    {/* syncToTimeline toggle */}
                                                    <button
                                                        onClick={() => toggleCheckCategorySyncToTimeline(category)}
                                                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                                                            review.checkCategorySyncToTimeline?.[category]
                                                                ? 'bg-stone-800 text-white'
                                                                : 'bg-stone-100 text-stone-400'
                                                        }`}
                                                        title={review.checkCategorySyncToTimeline?.[category] ? '已同步到时间轴' : '未同步到时间轴'}
                                                    >
                                                        <Calendar size={14} />
                                                    </button>
                                                </div>
                                            )}

                                            {/* Items List - No background card, printing style */}
                                            <div className="space-y-1 pl-1">
                                                {items.map((item) => {
                                                    const isCountMode = item.type !== 'auto' && item.manualMode === 'count';
                                                    const countMetrics = isCountMode ? getCountMetrics(item) : null;

                                                    return (
                                                        <div
                                                            key={item.id}
                                                            className={`flex items-center gap-4 py-2 px-1 group transition-opacity ${item.isCompleted ? 'opacity-50' : ''} ${item.type === 'auto' ? 'cursor-default' : 'cursor-pointer'}`}
                                                            onClick={(e) => {
                                                                if (item.type === 'auto') {
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    console.log('[DailyReview] 阻止自动日课点击');
                                                                    return;
                                                                }
                                                                handleToggleCheckItem(item.id);
                                                            }}
                                                        >
                                                            {/* Checkbox: Black/White, small, aligned */}
                                                            <button
                                                                className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                                                                    item.type === 'auto'
                                                                        ? 'pointer-events-none'
                                                                        : isCountMode && item.isCompleted
                                                                            ? 'cursor-pointer'
                                                                            : 'pointer-events-none'
                                                                } ${
                                                                    item.type === 'auto'
                                                                        ? item.isCompleted
                                                                            ? 'bg-blue-600 border-blue-600 text-white'
                                                                            : 'border-blue-400 text-transparent'
                                                                        : item.isCompleted
                                                                            ? 'bg-stone-900 border-stone-900 text-white'
                                                                            : 'border-stone-400 text-transparent'
                                                                }`}
                                                                onClick={(e) => handleCheckboxClick(item.id, e)}
                                                            >
                                                                <LucideIcons.Check size={10} strokeWidth={3} />
                                                            </button>

                                                            <div className="flex-1 min-w-0 flex items-center gap-2">
                                                                {/* Icon and Text in same container */}
                                                                <p className={`flex-1 text-[15px] font-serif leading-relaxed transition-all ${item.isCompleted ? 'text-stone-400 line-through decoration-stone-300' : 'text-stone-900'}`}>
                                                                    {(item.icon || item.uiIcon) && (
                                                                        <IconRenderer
                                                                            icon={item.icon || ''}
                                                                            uiIcon={item.uiIcon}
                                                                            size={14}
                                                                            className="inline-block align-middle mr-1"
                                                                        />
                                                                    )}
                                                                    <span className="align-middle"><PrivacyText kind="check">{item.content}</PrivacyText></span>
                                                                    {isCountMode && countMetrics && (
                                                                        <button
                                                                            className="ml-2 text-xs text-stone-500 hover:text-stone-700 hover:underline align-middle transition-colors cursor-pointer"
                                                                            onClick={(e) => handleOpenCountInput(item.id, e)}
                                                                        >
                                                                            {countMetrics.current}/{countMetrics.target} 次
                                                                        </button>
                                                                    )}
                                                                </p>

                                                                <CheckItemStreakBadge
                                                                    checkItemContent={item.content}
                                                                    dailyReviews={dailyReviews}
                                                                    targetDate={date}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        );
                                    });
                                })()}
                            </div>
                        )}

                        <div className="mt-12 mb-8 flex flex-col items-center gap-4">
                            <button
                                onClick={() => setIsReloadConfirmOpen(true)}
                                className="flex items-center gap-2 text-stone-400 hover:text-stone-600 transition-colors text-sm"
                            >
                                <RefreshCw size={14} />
                                <span>重新从模板导入</span>
                            </button>

                            {checkItems.length > 0 && (
                                <button
                                    onClick={() => setIsClearCheckConfirmOpen(true)}
                                    className="flex items-center gap-2 text-stone-400 hover:text-red-500 transition-colors text-sm"
                                >
                                    <Trash2 size={14} />
                                    <span>清空当日日课</span>
                                </button>
                            )}
                        </div>

                        <ConfirmModal
                            isOpen={isClearCheckConfirmOpen}
                            onClose={() => setIsClearCheckConfirmOpen(false)}
                            onConfirm={handleClearCheckItems}
                            title="清空日课"
                            description="确定要清空当前的所有日课条目吗？此操作无法撤销。"
                            confirmText="清空"
                            cancelText="取消"
                            type="danger"
                        />

                        <ConfirmModal
                            isOpen={isReloadConfirmOpen}
                            onClose={() => setIsReloadConfirmOpen(false)}
                            onConfirm={confirmReloadFromTemplate}
                            title="重新导入模板"
                            description="确定要重新导入日课模板吗？这将覆盖当前的所有日课条目（包括已完成状态）。"
                            confirmText="重新导入"
                            cancelText="取消"
                            type="info"
                        />
                    </div>
                )}

                {/* Tab 1: Data - 使用 StatsView 组件 */}
                {activeTab === 'data' && (
                    <div className="animate-in fade-in duration-300 -mx-7 -mt-4 pb-6">
                        <React.Suspense fallback={<StatsViewFallback />}>
                        <StatsView
                            logs={logs}
                            categories={categories}
                            currentDate={date}
                            onBack={() => { }} // Daily Review 不需要返回按钮
                            isFullScreen={false}
                            onToggleFullScreen={() => { }}
                            todos={todos}
                            todoCategories={todoCategories}
                            scopes={scopes}
                            hideControls={false}  // 显示控制栏 (用于切换视图)
                            hideRangeControls={true} // 隐藏左侧时间范围切换 (日/周/月/年) - 保持日视图简单
                            hideDateNavigation={true} // 隐藏日期导航 - 页面已有
                            enableLogDetails
                            forcedRange="day"    // 强制为日视图
                            allowedViews={['pie', 'matrix', 'schedule']} // 允许切换：环形图 / 矩阵图 / 日程
                        />
                        </React.Suspense>
                    </div>
                )}

                {/* Tab 2: Guide */}
                {activeTab === 'guide' && (
                    <div className="space-y-6 animate-in fade-in duration-300 pb-40">
                        <ReviewGuideTab
                            history={logs}
                            templates={templatesForDisplay}
                            answers={answers}
                            isReadingMode={isReadingMode}
                            onUpdateAnswer={updateAnswer}
                            onToggleSyncToTimeline={toggleTemplateSyncToTimeline}
                        />
                        
                        {/* 重新从模板导入按钮 */}
                        <div className="mt-12 mb-8 flex flex-col items-center gap-4">
                            <button
                                onClick={() => setIsReloadGuideConfirmOpen(true)}
                                className="flex items-center gap-2 text-stone-400 hover:text-stone-600 transition-colors text-sm"
                            >
                                <RefreshCw size={14} />
                                <span>重新从模板导入</span>
                            </button>
                            <button
                                onClick={() => setIsClearGuideConfirmOpen(true)}
                                className="flex items-center gap-2 text-stone-400 hover:text-red-500 transition-colors text-sm"
                            >
                                <Trash2 size={14} />
                                <span>清空当前引导</span>
                            </button>
                        </div>

                        {/* 重新导入引导模板确认对话框 */}
                        <ConfirmModal
                            isOpen={isReloadGuideConfirmOpen}
                            onClose={() => setIsReloadGuideConfirmOpen(false)}
                            onConfirm={confirmReloadGuideFromTemplate}
                            title="重新导入模板"
                            description="将从最新的模板重新生成引导问题。当前的所有回答将被清空。确定要继续吗？"
                            confirmText="确认导入"
                            type="warning"
                        />

                        {/* 清空引导确认对话框 */}
                        <ConfirmModal
                            isOpen={isClearGuideConfirmOpen}
                            onClose={() => setIsClearGuideConfirmOpen(false)}
                            onConfirm={confirmClearGuide}
                            title="清空当前引导"
                            description="确定要清空所有引导问题和回答吗？此操作无法撤销。"
                            confirmText="确认清空"
                            type="danger"
                        />
                    </div>
                )}

                {/* Tab 3: Narrative */}
                {activeTab === 'narrative' && (
                    <div className="space-y-4 animate-in fade-in duration-300 relative min-h-[50vh] min-w-0 pb-40">
                        <ReviewNarrativeTab
                            summary={summary}
                            narrative={narrative}
                            isGenerating={isGenerating}
                            isReadingMode={isReadingMode}
                            moodEmoji={moodEmoji}
                            newspaperTitle={review.aiNewspaper?.title}
                            date={review.date}
                            onSummaryChange={handleSummaryChange}
                            onNarrativeChange={handleNarrativeChange}
                            onMoodChange={handleMoodChange}
                            onMoodClear={handleMoodClear}
                            onOpenNewspaper={review.aiNewspaper ? handleOpenNewspaper : undefined}
                            onGenerateNewspaper={!review.aiNewspaper ? handleGenerateNewspaper : undefined}
                            onDeleteNewspaper={review.aiNewspaper ? handleDeleteNewspaper : undefined}
                            onGenerateNarrative={handleGenerateNarrative}
                            onDeleteSummary={handleDeleteSummary}
                            onDeleteNarrative={handleDeleteNarrative}
                        />
                    </div>
                )}
            </div>

            {/* Floating Action Button for Guide Tab */}
            {activeTab === 'guide' && templates.filter(t => t.isDailyTemplate).length > 0 && (
                <FloatingButton
                    onClick={toggleReadingMode}
                    position="custom"
                    className="fixed bottom-16 right-6"
                >
                    <UIIcon 
                        type={isReadingMode ? "editing" : "reading"}
                        fallbackIcon={isReadingMode ? Edit3 : LucideIcons.BookOpen}
                        size={24}
                    />
                </FloatingButton>
            )}

            {/* Floating Action Button for Narrative Tab */}
            {activeTab === 'narrative' && (
                <FloatingButton
                    onClick={toggleReadingMode}
                    position="custom"
                    className="fixed bottom-16 right-6"
                >
                    <UIIcon 
                        type={isReadingMode ? "editing" : "reading"}
                        fallbackIcon={isReadingMode ? Edit3 : LucideIcons.BookOpen}
                        size={24}
                    />
                </FloatingButton>
            )}
            {/* Narrative Style Selection Modal */}
            <NarrativeStyleSelectionModal
                isOpen={isStyleModalOpen}
                onClose={() => setIsStyleModalOpen(false)}
                onSelect={handleSelectStyle}
                customTemplates={customNarrativeTemplates}
                period="daily"
            />

            {/* Delete Summary Confirmation Modal */}
            <ConfirmModal
                isOpen={isDeleteSummaryConfirmOpen}
                onClose={() => setIsDeleteSummaryConfirmOpen(false)}
                onConfirm={confirmDeleteSummary}
                title="删除手动叙事？"
                description="确定要删除这条总结吗？此操作无法撤销。"
                confirmText="确认删除"
                type="danger"
            />

            {/* Delete Narrative Confirmation Modal */}
            <ConfirmModal
                isOpen={isDeleteNarrativeConfirmOpen}
                onClose={() => setIsDeleteNarrativeConfirmOpen(false)}
                onConfirm={confirmDeleteNarrative}
                title="删除 AI 叙事？"
                description="确定要删除当前生成的 AI 叙事吗？此操作无法撤销，需要重新生成。"
                confirmText="确认删除"
                type="danger"
            />

            <ConfirmModal
                isOpen={isDeleteNewspaperConfirmOpen}
                onClose={() => setIsDeleteNewspaperConfirmOpen(false)}
                onConfirm={confirmDeleteNewspaper}
                title="删除 AI 小报？"
                description="确定要删除这一天的小报吗？此操作无法撤销，需要重新生成。"
                confirmText="确认删除"
                type="danger"
            />

            {/* Count Input Modal */}
            <CountInputModal
                isOpen={countInputModal.isOpen}
                currentCount={countInputModal.currentCount}
                targetCount={countInputModal.targetCount}
                itemContent={countInputModal.content}
                onClose={() => setCountInputModal({ ...countInputModal, isOpen: false })}
                onConfirm={handleConfirmCount}
            />
        </div>
    );
};


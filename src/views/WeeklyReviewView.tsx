/**
 * @updated 2026-11-25: Adds item-based focus entry with add, edit and delete controls.
 * @updated 2026-10-04: Buffer review edits until exit/backgrounding and discard drafts before deletion.
 * @file WeeklyReviewView.tsx
 * @updated 2026-10-11: Enables note-style autocomplete in guide answers using full log history.
 * @input WeeklyReview Data, Logs, Stats, Templates
 * @output Review Updates, Narrative Generation
 * @pos View (Review Modal)
 * @description The interface for conducting Weekly Reviews. Integrates statistics visualization, guided reflection templates, and AI-assisted narrative generation.
 * @updated 2026-06-07: Added weekly AI newspaper entry, one-tap chat generation, dedicated newspaper opening, and guarded delete flow inside the narrative tab.
 * @updated 2026-08-09: Planned timeline blocks are excluded from weekly review statistics.
 * @updated 2026-05-11: Added optional initial-tab support so external jumps can open Weekly Review directly on the `叙事` tab after AI writeback.
 * @updated 2026-04-25: Let floating read-edit toggles inherit button theme colors so default UI icons remain visible on accent-theme white buttons.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ChevronLeft, Trash2, Sparkles, Edit3, RefreshCw, X, Calendar, Plus } from 'lucide-react';
import { WeeklyReview, ReviewTemplate, ReviewAnswer, Category, Log, TodoCategory, TodoItem, Scope, ReviewQuestion, NarrativeTemplate, DailyReview, GoalV2, CheckTemplate } from '../types';
import { COLOR_OPTIONS } from '../constants';
import * as LucideIcons from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { NarrativeStyleSelectionModal } from '../components/NarrativeStyleSelectionModal';
import { FloatingButton } from '../components/FloatingButton';
import { UIIcon } from '../components/UIIcon';
import { IconRenderer } from '../components/IconRenderer';
import { 
    useReviewState, 
    ReviewGuideTab, 
    ReviewNarrativeTab,
    formatWeeklyTitleDate,
    formatDuration,
    getTemplateDisplayInfo
} from '../components/ReviewView';
import { 
    calculateMonthlyStats,
    generateCheckItemStatsText,
    formatDuration as utilFormatDuration
} from '../utils/reviewStatsUtils';
import { useNavigation } from '../contexts/NavigationContext';
import { useAIChatWindow } from '../contexts/AIChatWindowContext';
import { useBufferedRecord } from '../hooks/useBufferedRecord';
import { filterCountableLogs } from '../utils/statLogUtils';
import { GoalReviewOverview } from '../components/GoalReviewOverview';
import { getWeeklyFocusItems } from '../utils/weeklyReviewFocus';

interface WeeklyReviewViewProps {
    review: WeeklyReview;
    weekStartDate: Date;
    weekEndDate: Date;
    templates: ReviewTemplate[];
    categories: Category[];
    logs: Log[];
    todos: TodoItem[];
    todoCategories: TodoCategory[];
    scopes: Scope[];
    dailyReviews: DailyReview[];
    goalsV2?: GoalV2[];
    checkTemplates?: CheckTemplate[];
    customNarrativeTemplates?: NarrativeTemplate[];
    onDelete: () => void;
    onUpdateReview: (review: WeeklyReview) => void;
    onGenerateNarrative: (review: WeeklyReview, statsText: string, promptTemplate?: string) => Promise<string>;
    onClose: () => void;
    addToast: (type: 'success' | 'error' | 'info', message: string) => void;
    initialTab?: TabType;
}

type TabType = 'data' | 'guide' | 'narrative' | 'focus';

const StatsView = React.lazy(() => import('./StatsView').then((module) => ({ default: module.StatsView })));

const StatsViewFallback: React.FC = () => (
    <div className="flex min-h-[320px] items-center justify-center text-sm text-stone-400">
        统计视图加载中...
    </div>
);

export const WeeklyReviewView: React.FC<WeeklyReviewViewProps> = ({
    review: savedReview,
    weekStartDate,
    weekEndDate,
    templates,
    categories,
    logs,
    todos,
    todoCategories,
    scopes,
    dailyReviews,
    goalsV2 = [],
    checkTemplates = [],
    customNarrativeTemplates,
    onDelete,
    onUpdateReview: saveReview,
    onGenerateNarrative,
    onClose,
    addToast,
    initialTab
}) => {
    const { value: review, update: onUpdateReview, commit: commitReview, discard: discardReview } = useBufferedRecord(savedReview, saveReview);
    const {
        setCurrentWeeklyNewspaperStart,
        setCurrentWeeklyNewspaperEnd,
        setIsWeeklyNewspaperOpen
    } = useNavigation();
    const { openAIChat } = useAIChatWindow();
    const onToast = addToast;
    const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'data');
    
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
        storageKey: 'weeklyReview_guideMode'
    });

    const [isReloadConfirmOpen, setIsReloadConfirmOpen] = useState(false);
    const [isClearGuideConfirmOpen, setIsClearGuideConfirmOpen] = useState(false);
    const [isDeleteNewspaperConfirmOpen, setIsDeleteNewspaperConfirmOpen] = useState(false);
    const [isFocusComposerOpen, setIsFocusComposerOpen] = useState(false);
    const [focusItemDraft, setFocusItemDraft] = useState('');
    const focusItemInputRef = useRef<HTMLInputElement>(null);
    const focusItems = useMemo(() => getWeeklyFocusItems(review.focus || []), [review.focus]);

    useEffect(() => {
        if (isFocusComposerOpen) {
            focusItemInputRef.current?.focus();
        }
    }, [isFocusComposerOpen]);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    useEffect(() => {
        setAnswers(review.answers || []);
        setSummary(review.summary || '');
        setNarrative(review.narrative || '');
    }, [review]);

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

    // 获取本周的logs
    const weekLogs = useMemo(() => {
        const start = new Date(weekStartDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(weekEndDate);
        end.setHours(23, 59, 59, 999);

        return logs.filter(log =>
            log.startTime >= start.getTime() &&
            log.endTime <= end.getTime()
        );
    }, [logs, weekStartDate, weekEndDate]);
    const countableWeekLogs = useMemo(() => filterCountableLogs(weekLogs), [weekLogs]);

    // 统计本周数据（用于AI叙事生成）
    const stats = useMemo(() => 
        calculateMonthlyStats(countableWeekLogs, categories, todos, todoCategories, scopes),
        [countableWeekLogs, categories, todos, todoCategories, scopes]
    );

    // 获取用于显示的模板列表 (用于渲染模板卡片)
    const templatesForDisplay = useMemo(() => {
        return review.templateSnapshot ||
            templates
                .filter(t => t.isWeeklyTemplate)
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

        // 保存到页面草稿，退出时提交
        const updatedReview = {
            ...review,
            answers: newAnswers,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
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

    // 重新从模板导入
    const confirmReloadFromTemplate = () => {
        // 从当前模板重新生成 templateSnapshot
        const newTemplateSnapshot = templates
            .filter(t => t.isWeeklyTemplate)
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
        setIsReloadConfirmOpen(false);
        onToast?.('success', '已重新导入模板');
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

    // 生成叙事 - Step 1: Open Modal
    const handleGenerateNarrative = () => {
        setIsStyleModalOpen(true);
    };

    // 生成叙事 - Step 2: Execute with Selected Template
    const handleOpenNewspaper = () => {
        if (!review.aiNewspaper) {
            return;
        }

        setCurrentWeeklyNewspaperStart(weekStartDate);
        setCurrentWeeklyNewspaperEnd(weekEndDate);
        setIsWeeklyNewspaperOpen(true);
    };

    const handleGenerateNewspaper = () => {
        commitReview();
        openAIChat({
            initialInputText: `周小报 ${review.weekStartDate}`
        });
    };

    const handleDeleteNewspaper = () => {
        setIsDeleteNewspaperConfirmOpen(true);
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
            console.error('Failed to delete weekly newspaper', error);
            addToast('error', '删除失败');
        } finally {
            setIsDeleteNewspaperConfirmOpen(false);
        }
    };

    const saveFocusItems = (nextFocusItems: string[]) => {
        onUpdateReview({ ...review, focus: nextFocusItems, updatedAt: Date.now() });
    };

    const handleSaveFocusItem = () => {
        const nextItem = focusItemDraft.trim();
        if (!nextItem) {
            focusItemInputRef.current?.focus();
            return;
        }

        saveFocusItems([...focusItems, nextItem]);
        setFocusItemDraft('');
        setIsFocusComposerOpen(false);
    };

    const handleSelectStyle = async (template: NarrativeTemplate) => {
        setIsStyleModalOpen(false);
        setIsGenerating(true);
        try {
            // 生成每日详细统计
            const dailyStatsText = (() => {
                const daysOfWeek = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
                let text = '每日统计详情：\n';

                // 为了按顺序显示（假设周一开始），需要根据 weekStartDate
                const startDay = new Date(weekStartDate);
                startDay.setHours(0, 0, 0, 0);

                for (let i = 0; i < 7; i++) {
                    const currentDay = new Date(startDay);
                    currentDay.setDate(startDay.getDate() + i);
                    const dayStart = currentDay.getTime();
                    const dayEnd = dayStart + 86400000 - 1;

                    const dayLogs = countableWeekLogs.filter(log =>
                        log.startTime >= dayStart && log.endTime <= dayEnd
                    );

                    if (dayLogs.length === 0) continue;

                    const dayDuration = dayLogs.reduce((acc, log) => acc + (log.endTime - log.startTime) / 1000, 0);
                    const dayLabel = `${currentDay.getMonth() + 1}/${currentDay.getDate()} ${daysOfWeek[currentDay.getDay()]}`;

                    text += `\n【${dayLabel}】 总时长：${formatDuration(dayDuration)}\n`;

                    // 当天的分类统计
                    const dayCategories = new Map<string, number>();
                    dayLogs.forEach(log => {
                        const catName = categories.find(c => c.id === log.categoryId)?.name || '未知';
                        const duration = (log.endTime - log.startTime) / 1000;
                        dayCategories.set(catName, (dayCategories.get(catName) || 0) + duration);
                    });

                    // 排序并添加到文本
                    Array.from(dayCategories.entries())
                        .sort((a, b) => b[1] - a[1]) // 按时长降序
                        .forEach(([name, duration]) => {
                            text += `  - ${name}: ${formatDuration(duration)}\n`;
                        });
                }
                return text;
            })();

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
                ).join('\n')}\n\n` +
                dailyStatsText;

            // 生成本周 check 项汇总统计
            const checkText = generateCheckItemStatsText(dailyReviews, weekStartDate, weekEndDate);

            const generated = await onGenerateNarrative(review, statsText + checkText, template.prompt);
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

    return (
        <div className="h-full bg-[#faf9f6] flex flex-col overflow-hidden px-7 pt-4">
            {/* Date Display Section */}
            <div className="mb-6 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-3">
                        <span className="text-stone-300 font-normal">&</span>
                        {formatWeeklyTitleDate(weekStartDate, weekEndDate)}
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
            <div className="flex gap-6 border-b border-stone-200 mb-3 overflow-x-auto no-scrollbar">
                {(['data', 'guide', 'narrative', 'focus'] as TabType[]).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-3 text-sm font-serif tracking-wide whitespace-nowrap transition-colors ${activeTab === tab
                            ? 'text-stone-900 border-b-2 border-stone-900 font-bold'
                            : 'text-stone-400 hover:text-stone-600'
                            }`}
                    >
                        {{ data: '数据', guide: '引导', narrative: '叙事', focus: '聚焦' }[tab]}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-hidden flex flex-col -mx-7">
                {/* Tab 1: Data - 使用 StatsView 组件 */}
                {activeTab === 'data' && (
                    <div className="flex-1 overflow-hidden animate-in fade-in duration-300">
                        <div className="space-y-4 overflow-y-auto px-7 pb-4">
                            <GoalReviewOverview goals={goalsV2} logs={logs} todos={todos} scopes={scopes} todoCategories={todoCategories} dailyReviews={dailyReviews} checkTemplates={checkTemplates} startDate={weekStartDate} endDate={weekEndDate} periodLabel="本周" />
                        </div>
                        <React.Suspense fallback={<StatsViewFallback />}>
                        <StatsView
                            logs={logs}
                            categories={categories}
                            currentDate={weekStartDate}
                            onBack={() => { }} // Weekly Review 不需要返回按钮
                            isFullScreen={false}
                            onToggleFullScreen={() => { }}
                            todos={todos}
                            todoCategories={todoCategories}
                            scopes={scopes}
                            dailyReviews={dailyReviews}
                            forcedRange="week"   // 强制为周视图
                            hideRangeControls={true} // 隐藏左侧时间范围切换
                            hideDateNavigation={true} // 隐藏前后切换
                            allowedViews={['pie', 'line', 'schedule', 'check']} // 添加 check 视图
                        />
                        </React.Suspense>
                    </div>
                )}

                {/* Tab 2: Guide */}
                {activeTab === 'guide' && (
                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-6 animate-in fade-in duration-300 pb-40 px-7">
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
                                onClick={() => setIsReloadConfirmOpen(true)}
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
                    </div>
                )}

                {/* Tab 3: Narrative */}
                {activeTab === 'narrative' && (
                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-4 animate-in fade-in duration-300 pb-40 px-7">
                        <ReviewNarrativeTab
                            summary={summary}
                            narrative={narrative}
                            isGenerating={isGenerating}
                            isReadingMode={isReadingMode}
                            newspaperTitle={review.aiNewspaper?.title}
                            newspaperEmptyText="本周暂无小报，点击生成"
                            onSummaryChange={handleSummaryChange}
                            onNarrativeChange={handleNarrativeChange}
                            onGenerateNarrative={handleGenerateNarrative}
                            onDeleteSummary={handleDeleteSummary}
                            onDeleteNarrative={handleDeleteNarrative}
                            onOpenNewspaper={review.aiNewspaper ? handleOpenNewspaper : undefined}
                            onGenerateNewspaper={!review.aiNewspaper ? handleGenerateNewspaper : undefined}
                            onDeleteNewspaper={review.aiNewspaper ? handleDeleteNewspaper : undefined}
                        />
                    </div>
                )}
                {activeTab === 'focus' && (
                    <div className="flex-1 overflow-y-auto no-scrollbar animate-in fade-in duration-300 px-7 pb-12">
                        <section>
                            <div className="mb-4 flex items-end justify-between gap-4">
                                <h3 className="text-[11px] font-bold uppercase tracking-[0.28em] text-stone-400">本周聚焦事项</h3>
                                <button
                                    type="button"
                                    onClick={() => setIsFocusComposerOpen(true)}
                                    className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 transition-colors hover:text-stone-900"
                                >
                                    <Plus size={12} />
                                    <span>添加聚焦</span>
                                </button>
                            </div>

                            {isFocusComposerOpen && (
                                <div className="border-t border-stone-200/80 py-4">
                                    <div className="flex items-start gap-3">
                                        <input
                                            ref={focusItemInputRef}
                                            type="text"
                                            value={focusItemDraft}
                                            onChange={(event) => setFocusItemDraft(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') {
                                                    event.preventDefault();
                                                    handleSaveFocusItem();
                                                }
                                            }}
                                            placeholder="输入聚焦事项，回车可直接保存"
                                            className="min-w-0 flex-1 bg-transparent text-base font-semibold text-stone-800 outline-none placeholder:text-stone-300"
                                        />
                                        <button type="button" onClick={handleSaveFocusItem} className="shrink-0 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 transition-colors hover:text-stone-900">保存</button>
                                        <button type="button" onClick={() => { setIsFocusComposerOpen(false); setFocusItemDraft(''); }} className="shrink-0 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-300 transition-colors hover:text-stone-500">取消</button>
                                    </div>
                                </div>
                            )}

                            {focusItems.length > 0 && (
                                <div className="border-t border-stone-200/80">
                                    {focusItems.map((item, index) => (
                                        <div key={'weekly-focus-item-' + index} className="flex items-center gap-3 border-b border-stone-200/70 py-3">
                                            <input
                                                type="text"
                                                value={item}
                                                onChange={(event) => {
                                                    const nextItems = [...focusItems];
                                                    nextItems[index] = event.target.value;
                                                    saveFocusItems(nextItems);
                                                }}
                                                aria-label={'编辑聚焦事项 ' + (index + 1)}
                                                className="min-w-0 flex-1 bg-transparent text-base font-semibold text-stone-700 outline-none focus:text-stone-900"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => saveFocusItems(focusItems.filter((_, itemIndex) => itemIndex !== index))}
                                                aria-label={'删除聚焦事项 ' + (index + 1)}
                                                className="shrink-0 p-1 text-stone-300 transition-colors hover:text-red-500"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </div>

            {/* Floating Action Button for Guide Tab */}
            {activeTab === 'guide' && templates.filter(t => t.isWeeklyTemplate).length > 0 && (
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
                period="weekly"
            />

            <ConfirmModal
                isOpen={isDeleteNewspaperConfirmOpen}
                onClose={() => setIsDeleteNewspaperConfirmOpen(false)}
                onConfirm={confirmDeleteNewspaper}
                title="删除 AI 小报？"
                description="确定要删除这一周的小报吗？此操作无法撤销，需要重新生成。"
                confirmText="确认删除"
                type="danger"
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

            {/* Reload Template Confirmation Modal */}
            <ConfirmModal
                isOpen={isReloadConfirmOpen}
                onClose={() => setIsReloadConfirmOpen(false)}
                onConfirm={confirmReloadFromTemplate}
                title="重新导入模板"
                description="将从最新的模板重新生成引导问题。当前的所有回答将被清空。确定要继续吗？"
                confirmText="确认导入"
                type="warning"
            />

            {/* Clear Guide Confirmation Modal */}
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
    );
};


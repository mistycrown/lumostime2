/**
 * @file MonthlyReviewView.tsx
 * @updated 2026-10-11: Enables note-style autocomplete in guide answers using full log history.
 * @input Month Log Data, Review Data, Templates
 * @output Update Review Data, Generate Narrative
 * @updated 2026-10-04: Buffer review edits until exit/backgrounding and discard drafts before deletion.
 * @pos View (Review System)
 * @description A comprehensive view for conducting monthly reviews. Includes tabs for statistical data, guided questions (Review Guide), and an AI-assisted narrative editor.
 * @updated 2026-06-07: Added monthly AI newspaper entry, one-tap chat generation, dedicated newspaper opening, and guarded delete flow inside the narrative tab.
 * @updated 2026-05-13: Added optional `initialTab` support so external entry points like AI template writeback cards can jump directly into the monthly narrative tab.
 * @updated 2026-04-25: Let floating read-edit toggles inherit button theme colors so default UI icons remain visible on accent-theme white buttons.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useState, useMemo, useEffect } from 'react';
import { ChevronLeft, Trash2, Edit3, RefreshCw, X, Calendar } from 'lucide-react';
import { MonthlyReview, ReviewTemplate, ReviewAnswer, Category, Log, TodoCategory, TodoItem, Scope, ReviewQuestion, NarrativeTemplate, DailyReview, GoalV2, CheckTemplate } from '../types';
import { COLOR_OPTIONS } from '../constants';
import * as LucideIcons from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { NarrativeStyleSelectionModal } from '../components/NarrativeStyleSelectionModal';
import { AIQuoteGenerator } from '../components/AIQuoteGenerator';
import { FloatingButton } from '../components/FloatingButton';
import { UIIcon } from '../components/UIIcon';
import { IconRenderer } from '../components/IconRenderer';
import { 
    useReviewState, 
    ReviewGuideTab, 
    ReviewNarrativeTab,
    formatMonthlyTitleDate,
    formatDuration,
    getTemplateDisplayInfo
} from '../components/ReviewView';
import { 
    calculateMonthlyStats,
    generateCompleteMonthlyStatsText
} from '../utils/reviewStatsUtils';
import { useNavigation } from '../contexts/NavigationContext';
import { useAIChatWindow } from '../contexts/AIChatWindowContext';
import { useBufferedRecord } from '../hooks/useBufferedRecord';
import { GoalReviewOverview } from '../components/GoalReviewOverview';

interface MonthlyReviewViewProps {
    review: MonthlyReview;
    monthStartDate: Date;
    monthEndDate: Date;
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
    onUpdateReview: (review: MonthlyReview) => void;
    onGenerateNarrative: (review: MonthlyReview, statsText: string, promptTemplate?: string) => Promise<string>;
    addToast: (type: 'success' | 'error' | 'info', message: string) => void;
    onClose?: () => void;
    initialTab?: TabType;
}

type TabType = 'data' | 'guide' | 'narrative' | 'cite';

const StatsView = React.lazy(() => import('./StatsView').then((module) => ({ default: module.StatsView })));

const StatsViewFallback: React.FC = () => (
    <div className="flex min-h-[320px] items-center justify-center text-sm text-stone-400">
        统计视图加载中...
    </div>
);

export const MonthlyReviewView: React.FC<MonthlyReviewViewProps> = ({
    review: savedReview,
    monthStartDate,
    monthEndDate,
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
    addToast,
    onClose,
    initialTab
}) => {
    const { value: review, update: onUpdateReview, commit: commitReview, discard: discardReview } = useBufferedRecord(savedReview, saveReview);
    const {
        setCurrentMonthlyNewspaperStart,
        setCurrentMonthlyNewspaperEnd,
        setIsMonthlyNewspaperOpen
    } = useNavigation();
    const { openAIChat } = useAIChatWindow();
    const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'data');
    const [cite, setCite] = useState(review.cite || '');
    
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
        storageKey: 'monthlyReview_guideMode'
    });

    const [isReloadConfirmOpen, setIsReloadConfirmOpen] = useState(false);
    const [isClearGuideConfirmOpen, setIsClearGuideConfirmOpen] = useState(false);
    const [isAIQuoteGeneratorOpen, setIsAIQuoteGeneratorOpen] = useState(false);
    const [isDeleteNewspaperConfirmOpen, setIsDeleteNewspaperConfirmOpen] = useState(false);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    useEffect(() => {
        setAnswers(review.answers || []);
        setSummary(review.summary || '');
        setNarrative(review.narrative || '');
        setCite(review.cite || '');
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

    // Get logs for the month
    const monthLogs = useMemo(() => {
        const start = new Date(monthStartDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(monthEndDate);
        end.setHours(23, 59, 59, 999);

        return logs.filter(log =>
            log.startTime >= start.getTime() &&
            log.endTime <= end.getTime()
        );
    }, [logs, monthStartDate, monthEndDate]);

    // Stats calculation for AI Narrative
    const stats = useMemo(() => 
        calculateMonthlyStats(monthLogs, categories, todos, todoCategories, scopes),
        [monthLogs, categories, todos, todoCategories, scopes]
    );

    // 获取月报模板questions
    const enabledQuestions = useMemo(() => {
        // 优先使用快照 (创建即归档)
        // 如果快照不存在,回退到全局templates (兼容旧数据)
        const templatesToUse = review.templateSnapshot ||
            templates
                .filter(t => t.isMonthlyTemplate)
                .sort((a, b) => a.order - b.order);

        return templatesToUse.flatMap(t => t.questions);
    }, [review.templateSnapshot, templates]);

    // 获取用于显示的模板列表 (用于渲染模板卡片)
    const templatesForDisplay = useMemo(() => {
        return review.templateSnapshot ||
            templates
                .filter(t => t.isMonthlyTemplate)
                .sort((a, b) => a.order - b.order);
    }, [review.templateSnapshot, templates]);

    // Update Answer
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
            .filter(t => t.isMonthlyTemplate)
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

    // Update Cite
    const handleCiteChange = (newCite: string) => {
        setCite(newCite);
        const updatedReview = {
            ...review,
            cite: newCite,
            updatedAt: Date.now()
        };
        onUpdateReview(updatedReview);
    };

    // Generate Narrative - Open Modal
    const handleGenerateNarrative = () => {
        setIsStyleModalOpen(true);
    };

    // Generate Narrative - Execute
    const handleOpenNewspaper = () => {
        if (!review.aiNewspaper) {
            return;
        }

        setCurrentMonthlyNewspaperStart(monthStartDate);
        setCurrentMonthlyNewspaperEnd(monthEndDate);
        setIsMonthlyNewspaperOpen(true);
    };

    const handleGenerateNewspaper = () => {
        commitReview();
        openAIChat({
            initialInputText: `月小报 ${review.monthStartDate}`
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
            console.error('Failed to delete monthly newspaper', error);
            addToast('error', '删除失败');
        } finally {
            setIsDeleteNewspaperConfirmOpen(false);
        }
    };

    const handleSelectStyle = async (template: NarrativeTemplate) => {
        setIsStyleModalOpen(false);
        setIsGenerating(true);
        try {
            // 使用统一的统计文本生成函数
            const statsText = generateCompleteMonthlyStatsText(
                monthLogs,
                categories,
                todos,
                todoCategories,
                scopes,
                dailyReviews,
                monthStartDate,
                monthEndDate
            );

            const generated = await onGenerateNarrative(review, statsText, template.prompt);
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

    const dateRange = `${monthStartDate.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })} - ${monthEndDate.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}`;

    return (
        <div className="h-full bg-[#faf9f6] overflow-y-auto no-scrollbar pb-24 px-7 pt-4">
            {/* Date Display Section */}
            <div className="mb-6 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-3">
                        <span className="text-stone-300 font-normal">&</span>
                        {formatMonthlyTitleDate(monthStartDate)}
                    </h1>
                </div>
                <button
                    onClick={() => { discardReview(); onDelete(); }}
                    className="p-2 text-stone-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="删除此回顾"
                >
                    <Trash2 size={20} />
                </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex gap-6 border-b border-stone-200 mb-8 overflow-x-auto no-scrollbar">
                {(['data', 'guide', 'narrative', 'cite'] as TabType[]).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-3 text-sm font-serif tracking-wide whitespace-nowrap transition-colors ${activeTab === tab
                            ? 'text-stone-900 border-b-2 border-stone-900 font-bold'
                            : 'text-stone-400 hover:text-stone-600'
                            }`}
                    >
                        {{ data: '数据', guide: '引导', narrative: '叙事', cite: '引言' }[tab]}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="space-y-6">
                {/* 1. Data Tab */}
                {activeTab === 'data' && (
                    <div className="animate-in fade-in duration-300 -mx-7 -mt-4 pb-6">
                        <div className="px-7 pt-4">
                            <GoalReviewOverview goals={goalsV2} logs={logs} todos={todos} scopes={scopes} todoCategories={todoCategories} dailyReviews={dailyReviews} checkTemplates={checkTemplates} startDate={monthStartDate} endDate={monthEndDate} periodLabel="本月" />
                        </div>
                        <React.Suspense fallback={<StatsViewFallback />}>
                        <StatsView
                            logs={logs}
                            categories={categories}
                            currentDate={monthStartDate} // Start of month
                            onBack={() => { }} // No back implemented inside
                            isFullScreen={false}
                            onToggleFullScreen={() => { }}
                            todos={todos}
                            todoCategories={todoCategories}
                            scopes={scopes}
                            dailyReviews={dailyReviews}
                            onToast={addToast}
                            onTitleChange={() => { }}
                            onDateChange={() => { }}
                            hideRangeControls={true} // Hide range selector (day/week/month)
                            hideDateNavigation={true} // Hide date navigation
                            // forcedView="pie"  <- User wants to switch views
                            forcedRange="month" // Force month range
                            allowedViews={['pie', 'line', 'schedule', 'check']} // 添加 check 视图
                        />
                        </React.Suspense>
                    </div>
                )}

                {/* 4. Cite Tab */}
                {activeTab === 'cite' && (
                    <div className="animate-in fade-in duration-300 pb-24">
                        <textarea
                            value={cite}
                            onChange={(e) => handleCiteChange(e.target.value)}
                            className="w-full bg-white border border-stone-200 rounded-xl p-4 text-stone-800 outline-none focus:border-stone-400 transition-all resize-none text-lg leading-relaxed text-center placeholder-stone-300"
                            rows={6}
                            placeholder="输入一句能代表这个月的话..."
                        />
                        
                        {/* AI 灵感按钮 */}
                        <div className="mt-4 flex justify-center">
                            <button
                                onClick={() => setIsAIQuoteGeneratorOpen(true)}
                                className="py-2 text-stone-400 hover:text-stone-600 transition-colors flex items-center gap-2 text-sm"
                            >
                                <Edit3 size={14} />
                                <span>向 AI 找找灵感</span>
                            </button>
                        </div>
                        
                        <p className="text-xs text-stone-400 mt-4 text-center">
                            这句话将显示在 Memoir 页面顶部的引用卡片中
                        </p>
                    </div>
                )}

                {/* 2. Guide Tab */}
                {
                    activeTab === 'guide' && (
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
                    )
                }

                {/* 3. Narrative Tab */}
                {
                    activeTab === 'narrative' && (
                        <div className="space-y-4 animate-in fade-in duration-300 relative min-h-[50vh] pb-40">
                            <ReviewNarrativeTab
                                summary={summary}
                                narrative={narrative}
                                isGenerating={isGenerating}
                                isReadingMode={isReadingMode}
                                newspaperTitle={review.aiNewspaper?.title}
                                newspaperEmptyText="本月暂无小报，点击生成"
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
                    )
                }
            </div >

            {/* Floating Action Button for Guide Tab */}
            {
                activeTab === 'guide' && enabledQuestions.length > 0 && (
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
                )
            }

            {/* Floating Action Button for Narrative Tab */}
            {
                activeTab === 'narrative' && (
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
                )
            }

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

            {/* Narrative Style Selection Modal */}
            <NarrativeStyleSelectionModal
                isOpen={isStyleModalOpen}
                onClose={() => setIsStyleModalOpen(false)}
                onSelect={handleSelectStyle}
                customTemplates={customNarrativeTemplates}
                period="monthly"
            />

            <ConfirmModal
                isOpen={isDeleteNewspaperConfirmOpen}
                onClose={() => setIsDeleteNewspaperConfirmOpen(false)}
                onConfirm={confirmDeleteNewspaper}
                title="删除 AI 小报？"
                description="确定要删除这个月的小报吗？此操作无法撤销，需要重新生成。"
                confirmText="确认删除"
                type="danger"
            />

            {/* AI Quote Generator Modal */}
            {isAIQuoteGeneratorOpen && (
                <AIQuoteGenerator
                    monthStartDate={monthStartDate}
                    monthEndDate={monthEndDate}
                    onSelectQuote={handleCiteChange}
                    onClose={() => setIsAIQuoteGeneratorOpen(false)}
                    addToast={addToast}
                />
            )}
        </div >
    );
};



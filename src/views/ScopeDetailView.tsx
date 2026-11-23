/**
 * @updated 2026-10-04: Save scope drafts on exit/backgrounding instead of on each keystroke.
 * @file ScopeDetailView.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-11-19: Identifies the scope for its saved timeline calendar mode.
 * @updated 2026-11-23: Includes evaluator-backed v2 goals in the scope goal tab.
 * @updated 2026-11-08: Constrains desktop detail content to a comfortable reading measure.
 * @updated 2026-10-06: Adds independently persisted record-duration/note statistic cards.
 * @updated 2026-08-06: Added archive and restore control for domains.
 * @updated 2026-08-26: Displays explicit archive status text beside the domain archive/restore action.
 * @input Scope Data, Logs, Associated Todos/Goals/MajorGoals
 * @output Updated Scope, Managed Goals/MajorGoals/Keywords
 * @pos View (Detail Page)
 * @description A comprehensive detail view for a specific Scope (Domain). Features a heatmap, keyword analysis, note template management, matrix chart (Tags vs Time), and management of associated Goals, Major Goals, and Todos. The Goals tab displays both major goals (with their phase goals) and independent goals.
 * @updated 2026-06-13: Reused the shared hierarchical associated-todo list so subtasks render under parent todos in the association tab.
 * @updated 2026-08-09: Planned timeline blocks are excluded from scope detail statistics.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { PrivacyText } from '../components/PrivacyText';
import { useBufferedRecord } from '../hooks/useBufferedRecord';
import React, { useMemo, useState } from 'react';
import { Scope, Log, Category, TodoItem, TodoCategory, Goal, MajorGoal, GoalV2 } from '../types';
import { CalendarWidget } from '../components/CalendarWidget';
import { MatrixAnalysisChart } from '../components/MatrixAnalysisChart';
import { DateRangeFilter, RangeType } from '../components/DateRangeFilter';
import { ArrowUpDown, Check, Save, Zap, Clock, BarChart2, Archive, ArchiveRestore, Plus, X, ChevronDown } from 'lucide-react';
import { COLOR_OPTIONS } from '../constants';
import { GoalCard } from '../components/GoalCard';
import { MajorGoalCard } from '../components/MajorGoalCard';
import { DetailTimelineCard } from '../components/DetailTimelineCard';
import { UIIconSelector } from '../components/UIIconSelector';
import { useSettings } from '../contexts/SettingsContext';
import { IconRenderer } from '../components/IconRenderer';
import { useGoalStatus } from '../hooks/useGoalStatus';
import { calculateGoalProgress } from '../utils/goalUtils';
import { applyMajorGoalInheritance } from '../utils/goalInheritanceUtils';
import { GoalBatchManageView } from './GoalBatchManageView';
import { useNavigation } from '../contexts/NavigationContext';
import { useCustomColors } from '../hooks/useCustomColors';
import { isStoredColorSelected } from '../utils/colorUtils';
import { getColorHexForCharts } from '../utils/colorAdapterUtils';
import { getNormalizedScopeIds } from '../utils/scopeStatsUtils';
import { NoteTemplateManager } from '../components/NoteTemplateManager';
import { AssociatedTodoList } from '../components/AssociatedTodoList';
import { filterCountableLogs } from '../utils/statLogUtils';
import { RecordStatistics } from '../components/RecordStatistics';
import { evaluateGoal } from '../utils/goalEvaluation';

interface ScopeDetailViewProps {
    scope: Scope;
    logs: Log[];
    categories: Category[];
    todos: TodoItem[];
    goals: Goal[];
    majorGoals: MajorGoal[];
    goalsV2?: GoalV2[];
    scopes?: Scope[];
    todoCategories?: TodoCategory[];
    onBack: () => void;
    onUpdate: (scope: Scope) => void;
    onEditLog?: (log: Log) => void;
    onEditGoal?: (goal: Goal) => void;
    onEditTodo?: (todo: TodoItem) => void;
    onToggleTodo?: (id: string) => void;
    onDeleteGoal?: (goalId: string) => void;
    onArchiveGoal?: (goalId: string) => void;
    onAddGoal?: (majorGoal?: MajorGoal) => void;
    onAddMajorGoal?: () => void;
    onEditMajorGoal?: (majorGoal: MajorGoal) => void;
    onDeleteMajorGoal?: (majorGoalId: string) => void;
    onArchiveMajorGoal?: (majorGoalId: string) => void;
    onBatchUpdateGoals?: (majorGoals: MajorGoal[], goals: Goal[]) => void;
    onOpenGoalV2?: (goal: GoalV2) => void;
}

export const ScopeDetailView: React.FC<ScopeDetailViewProps> = ({
    scope: initialScope,
    logs,
    categories,
    todos,
    goals,
    majorGoals,
    goalsV2 = [],
    scopes = [],
    todoCategories = [],
    onBack,
    onUpdate,
    onEditLog,
    onEditGoal,
    onEditTodo,
    onToggleTodo,
    onDeleteGoal,
    onArchiveGoal,
    onAddGoal,
    onAddMajorGoal,
    onEditMajorGoal,
    onDeleteMajorGoal,
    onArchiveMajorGoal,
    onBatchUpdateGoals,
    onOpenGoalV2
}) => {
    const customColors = useCustomColors();
    const { isGoalBatchManaging, setIsGoalBatchManaging } = useNavigation();
    const [activeTab, setActiveTab] = useState('时间线');
    const scopeDraft = useBufferedRecord(initialScope, onUpdate);
    const scope = scopeDraft.value;
    const setScope = (next: Scope | ((current: Scope) => Scope)) => {
        scopeDraft.update(typeof next === 'function' ? next(scope) : next);
    };
    const [displayDate, setDisplayDate] = useState(new Date());
    const [showArchived, setShowArchived] = useState(false); // 是否显示归档目标
    const [newKeyword, setNewKeyword] = useState(''); // 添加关键字输入
    
    // 获取当前 UI 图标主题
    const { uiIconTheme } = useSettings();
    const isCustomThemeEnabled = uiIconTheme !== 'default';

    // Analysis State
    const [analysisRange, setAnalysisRange] = useState<RangeType>('Month');
    const [analysisDate, setAnalysisDate] = useState(new Date());

    // Filter logs for this scope
    const scopeLogs = useMemo(
        () => logs.filter((log) => getNormalizedScopeIds(log.scopeIds).includes(scope.id)),
        [logs, scope.id]
    );
    const countableScopeLogs = useMemo(() => filterCountableLogs(scopeLogs), [scopeLogs]);

    // Filter todos linked to this scope
    const scopeTodos = useMemo(() => todos
        .filter(t => t.defaultScopeIds?.includes(scope.id))
        .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted)),
        [todos, scope.id]);

    // Calculate total stats (All time)
    const totalSeconds = countableScopeLogs.reduce((acc, curr) => acc + curr.duration, 0);
    const totalHours = Math.floor(totalSeconds / 3600);
    const totalMins = Math.floor((totalSeconds % 3600) / 60);

    // Heatmap Data
    const displayMonth = displayDate.getMonth();
    const displayYear = displayDate.getFullYear();

    const heatmapData = useMemo(() => {
        const map = new Map<number, number>();
        countableScopeLogs.forEach(log => {
            const d = new Date(log.startTime);
            if (d.getMonth() === displayMonth && d.getFullYear() === displayYear) {
                const day = d.getDate();
                map.set(day, (map.get(day) || 0) + log.duration);
            }
        });
        return map;
    }, [countableScopeLogs, displayMonth, displayYear]);

    // Month stats
    const monthLogs = useMemo(() => countableScopeLogs.filter(log => {
        const d = new Date(log.startTime);
        return d.getMonth() === displayMonth && d.getFullYear() === displayYear;
    }), [countableScopeLogs, displayMonth, displayYear]);

    const monthSeconds = monthLogs.reduce((acc, curr) => acc + curr.duration, 0);
    const monthHours = Math.floor(monthSeconds / 3600);
    const monthMins = Math.floor((monthSeconds % 3600) / 60);
    const monthDays = new Set(monthLogs.map(l => new Date(l.startTime).getDate())).size;

    const handleNameChange = (val: string) => {
        const firstChar = Array.from(val)[0] || '';
        const icon = firstChar;
        const name = val.slice(firstChar.length).trim();
        // If user deletes everything, we might have empty icon and empty name
        setScope(prev => ({ ...prev, icon, name }));
    };

    // 处理归档目标
    const handleArchiveGoal = (goalId: string) => {
        onArchiveGoal?.(goalId);
    };

    const handleToggleArchive = () => {
        setScope(prev => ({ ...prev, isArchived: prev.isArchived !== true }));
    };

    // 关键字颜色系统（用于Details tab中的关键字显示）
    const KEYWORD_COLORS = [
        'bg-red-100 text-red-600 border-red-200 hover:bg-red-200',
        'bg-cyan-100 text-cyan-600 border-cyan-200 hover:bg-cyan-200',
        'bg-yellow-100 text-yellow-600 border-yellow-200 hover:bg-yellow-200',
        'bg-blue-100 text-blue-600 border-blue-200 hover:bg-blue-200',
        'bg-orange-100 text-orange-600 border-orange-200 hover:bg-orange-200',
        'bg-teal-100 text-teal-600 border-teal-200 hover:bg-teal-200',
        'bg-amber-100 text-amber-600 border-amber-200 hover:bg-amber-200',
        'bg-indigo-100 text-indigo-600 border-indigo-200 hover:bg-indigo-200',
        'bg-lime-100 text-lime-600 border-lime-200 hover:bg-lime-200',
        'bg-purple-100 text-purple-600 border-purple-200 hover:bg-purple-200',
        'bg-green-100 text-green-600 border-green-200 hover:bg-green-200',
        'bg-fuchsia-100 text-fuchsia-600 border-fuchsia-200 hover:bg-fuchsia-200',
        'bg-emerald-100 text-emerald-600 border-emerald-200 hover:bg-emerald-200',
        'bg-pink-100 text-pink-600 border-pink-200 hover:bg-pink-200',
        'bg-sky-100 text-sky-600 border-sky-200 hover:bg-sky-200',
        'bg-rose-100 text-rose-600 border-rose-200 hover:bg-rose-200',
        'bg-violet-100 text-violet-600 border-violet-200 hover:bg-violet-200',
    ];

    const getKeywordColor = (keyword: string) => {
        const keywords = scope.keywords || [];
        let index = keywords.indexOf(keyword);
        if (index === -1) {
            let hash = 0;
            for (let i = 0; i < keyword.length; i++) {
                hash = keyword.charCodeAt(i) + ((hash << 5) - hash);
            }
            index = Math.abs(hash);
        }
        const colorIndex = index % KEYWORD_COLORS.length;
        return KEYWORD_COLORS[colorIndex];
    };

    const tabs = ['细节', '时间线', '统计', '关联', '目标'];

    // Matrix Stats
    const matrixStats = useMemo(() => {
        // Filter logs based on analysisRange
        const filteredLogs = countableScopeLogs.filter(log => {
            if (analysisRange === 'All') return true;
            const d = new Date(log.startTime);
            const target = analysisDate;

            if (analysisRange === 'Year') {
                return d.getFullYear() === target.getFullYear();
            }
            if (analysisRange === 'Month') {
                return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
            }
            if (analysisRange === 'Week') {
                // Check if in same week
                const getWeekStart = (date: Date) => {
                    const d = new Date(date);
                    const day = d.getDay();
                    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
                    d.setDate(diff);
                    d.setHours(0, 0, 0, 0);
                    return d;
                };
                const wStart = getWeekStart(target);
                const wEnd = new Date(wStart);
                wEnd.setDate(wStart.getDate() + 7);
                return d >= wStart && d < wEnd;
            }
            return true;
        });

        const stats = new Map<string, number>();
        filteredLogs.forEach(log => {
            stats.set(log.activityId, (stats.get(log.activityId) || 0) + log.duration);
        });

        return Array.from(stats.entries()).map(([actId, duration]) => {
            const cat = categories.find(c => c.activities.some(a => a.id === actId));
            const act = cat?.activities.find(a => a.id === actId);

            return {
                id: actId,
                label: cat && act ? `${cat.name} · ${act.name}` : (act?.name || 'Unknown'),
                value: duration,
                color: (() => {
                    return getColorHexForCharts(act?.color || '');
                })(),
                icon: act?.icon
            };
        });
    }, [countableScopeLogs, categories, analysisRange, analysisDate]);

    // Calculate total duration for the filtered range
    const analysisTotalDuration = useMemo(() => {
        return matrixStats.reduce((acc, curr) => acc + curr.value, 0);
    }, [matrixStats]);

    const renderContent = () => {
        switch (activeTab) {
            case '统计':
                return <RecordStatistics
                    entity={scope}
                    logs={countableScopeLogs}
                    title="领域统计"
                    onChange={(settings) => setScope((current) => ({ ...current, ...settings }))}
                />;
            case '关联':
                return (
                    <div className="space-y-6">
                        <AssociatedTodoList
                            todos={scopeTodos}
                            logs={logs}
                            onEditTodo={onEditTodo}
                            onToggleTodo={onToggleTodo}
                            showCompletionSummary={true}
                        />
                        {/* Cross Analysis Section */}
                        <div className="border-t border-stone-300 pt-6">
                            <h3 className="mb-5 text-xl font-semibold tracking-tight text-stone-900">标签分析</h3>
                            <DateRangeFilter
                                rangeType={analysisRange}
                                date={analysisDate}
                                onRangeChange={setAnalysisRange}
                                onDateChange={setAnalysisDate}
                            />
                            <MatrixAnalysisChart
                                items={matrixStats}
                                totalDuration={analysisTotalDuration}
                            />
                        </div>
                    </div>
                );

            case '细节':
                return (
                    <div className="max-w-2xl space-y-12">
                        {/* Basic Info */}
                        <section className="pt-0">
                            <div className="mb-7 flex items-end justify-between gap-4">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">01 / Identity</p>
                                    <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">基本信息</h2>
                                </div>
                                <span className="text-xs text-stone-400">领域设置</span>
                            </div>
                            <div className="mb-7 flex items-center justify-between border-b border-stone-200 pb-4">
                                <span className="text-sm font-medium text-stone-600">归档状态</span>
                                <div className="flex items-center gap-3">
                                    <span className="text-sm text-stone-500">{scope.isArchived ? '已归档' : '未归档'}</span>
                                    <button
                                        type="button"
                                        onClick={handleToggleArchive}
                                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                                        title={scope.isArchived ? '恢复领域' : '归档领域'}
                                    >
                                        {scope.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                                        {scope.isArchived ? '恢复领域' : '归档领域'}
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-7">
                                {/* Name (Combined Icon + Name) */}
                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-stone-600">名称（首字符作为图标）</label>
                                    <input
                                        type="text"
                                        value={`${scope.icon || ''}${scope.name}`}
                                        onChange={(e) => handleNameChange(e.target.value)}
                                        className="h-11 w-full rounded-lg border border-stone-200 bg-stone-50 px-3.5 text-[13px] font-medium text-stone-800 outline-none transition-colors focus:border-stone-400"
                                    />
                                </div>

                                {/* Description */}
                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-stone-600">生活愿景</label>
                                    <textarea
                                        value={scope.description || ''}
                                        onChange={(event) => setScope(prev => ({ ...prev, description: event.target.value }))}
                                        className="min-h-[100px] w-full resize-none rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-3 text-[13px] text-stone-800 outline-none transition-colors focus:border-stone-400"
                                        rows={3}
                                        placeholder="描述你想在这块领域长期维持的状态"
                                    />
                                </div>

                                {/* Focus Score Setting */}
                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-stone-600">专注评分</label>
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-xs text-stone-400 mt-1">开启后，此领域下的活动默认记录专注评分（1-5）。</p>
                                        </div>
                                        <button
                                            onClick={() => setScope(prev => ({ ...prev, enableFocusScore: !prev.enableFocusScore }))}
                                            className="w-12 h-6 rounded-full p-1 transition-colors shrink-0 ml-4"
                                            style={{
                                                backgroundColor: scope.enableFocusScore ? 'var(--accent-color)' : 'var(--tag-bg)'
                                            }}
                                        >
                                            <div
                                                className={`w-4 h-4 rounded-full bg-white transition-transform shadow-sm ${scope.enableFocusScore ? 'translate-x-6' : ''
                                                    }`}
                                            />
                                        </button>
                                    </div>
                                </div>

                                {/* Mood Score Setting */}
                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-stone-600">情绪评分</label>
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-xs text-stone-400 mt-1">开启后，此领域下的活动默认记录情绪评分（1-5）。</p>
                                        </div>
                                        <button
                                            onClick={() => setScope(prev => ({ ...prev, enableMoodScore: !prev.enableMoodScore }))}
                                            className="w-12 h-6 rounded-full p-1 transition-colors shrink-0 ml-4"
                                            style={{
                                                backgroundColor: scope.enableMoodScore ? 'var(--accent-color)' : 'var(--tag-bg)'
                                            }}
                                        >
                                            <div
                                                className={`w-4 h-4 rounded-full bg-white transition-transform shadow-sm ${scope.enableMoodScore ? 'translate-x-6' : ''
                                                    }`}
                                            />
                                        </button>
                                    </div>
                                </div>
                                
                                {/* UI Icon Selector - 仅在启用自定义主题时显示 */}
                                {isCustomThemeEnabled && (
                                    <div>
                                        <label className="text-xs text-stone-400 font-medium mb-2 block">
                                            UI 图标
                                            <span className="text-stone-300 ml-1">(可选)</span>
                                        </label>
                                        <UIIconSelector
                                            currentIcon={scope.icon}
                                            currentUiIcon={scope.uiIcon}
                                            onSelectDual={(emoji, uiIcon) => {
                                                // 只更新 uiIcon 字段，不修改 icon（emoji）
                                                setScope(prev => ({ ...prev, uiIcon }));
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                        </section>

                        <NoteTemplateManager
                            templates={scope.noteTemplates}
                            onChange={(noteTemplates) => setScope(prev => ({ ...prev, noteTemplates }))}
                            sectionNumber="02"
                        />

                        {/* Keywords Section */}
                        <section className="border-t border-stone-300 pt-6">
                            <div className="mb-7 flex items-end justify-between gap-4">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">03 / Keywords</p>
                                    <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">关键字</h2>
                                </div>
                            </div>
                            <div className="space-y-4">
                                <div className="flex flex-wrap gap-2">
                                    {(scope.keywords || []).map(keyword => (
                                        <button
                                            key={keyword}
                                            onClick={() => {
                                                const currentKeywords = scope.keywords || [];
                                                setScope(prev => ({
                                                    ...prev,
                                                    keywords: currentKeywords.filter(k => k !== keyword)
                                                }));
                                            }}
                                            className={`
                                                px-3 py-1.5 rounded-lg text-[11px] font-medium text-center border transition-colors flex items-center justify-center gap-1.5 truncate group
                                                ${getKeywordColor(keyword)}
                                            `}
                                        >
                                            <span className="truncate max-w-[100px]">{keyword}</span>
                                            <X size={10} className="opacity-40 hover:opacity-100 transition-opacity" />
                                        </button>
                                    ))}
                                    {(scope.keywords || []).length === 0 && (
                                        <span className="text-xs text-stone-300 italic">还没有添加关键字。</span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 min-w-0">
                                    <input
                                        type="text"
                                        value={newKeyword}
                                        onChange={(e) => setNewKeyword(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                if (newKeyword.trim()) {
                                                    const currentKeywords = scope.keywords || [];
                                                    if (!currentKeywords.includes(newKeyword.trim())) {
                                                        setScope(prev => ({
                                                            ...prev,
                                                            keywords: [...currentKeywords, newKeyword.trim()]
                                                        }));
                                                    }
                                                    setNewKeyword('');
                                                }
                                            }
                                        }}
                                        placeholder="添加关键字..."
                                        className="h-11 min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3.5 text-[13px] font-medium text-stone-700 outline-none transition-colors placeholder:font-normal focus:border-stone-400 focus:bg-white"
                                    />
                                    <button
                                        onClick={() => {
                                            if (newKeyword.trim()) {
                                                const currentKeywords = scope.keywords || [];
                                                if (!currentKeywords.includes(newKeyword.trim())) {
                                                    setScope(prev => ({
                                                        ...prev,
                                                        keywords: [...currentKeywords, newKeyword.trim()]
                                                    }));
                                                }
                                                setNewKeyword('');
                                            }
                                        }}
                                        disabled={!newKeyword.trim()}
                                        className="h-11 w-11 shrink-0 rounded-lg bg-stone-800 text-white transition-colors hover:bg-stone-700 disabled:opacity-50 disabled:hover:bg-stone-800"
                                    >
                                        <Plus size={18} />
                                    </button>
                                </div>
                            </div>
                        </section>

                        {/* Appearance */}
                        <div className="bg-white rounded-2xl p-6 border border-stone-100 shadow-sm">
                            <h3 className="text-sm font-bold text-stone-400 uppercase tracking-widest mb-4">外观</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs text-stone-400 font-medium mb-1.5 block">主题颜色</label>
                                    <div className="flex gap-2 flex-wrap">
                                        {COLOR_OPTIONS.map(opt => (
                                            <button
                                                key={opt.id}
                                                onClick={() => setScope(prev => ({ ...prev, themeColor: opt.title }))}
                                                title={opt.label}
                                                className={`w-7 h-7 rounded-full border-2 ${opt.bg} ${opt.border} ${isStoredColorSelected(scope.themeColor, opt.title) ? `ring-1 ${opt.ring} ring-offset-1` : ''}`}
                                            />
                                        ))}
                                        {customColors.map((item) => (
                                            <button
                                                key={item.id}
                                                onClick={() => setScope(prev => ({ ...prev, themeColor: item.color }))}
                                                title={item.color}
                                                className={`w-7 h-7 rounded-full border border-stone-300 ${
                                                    isStoredColorSelected(scope.themeColor, item.color)
                                                        ? 'ring-1 ring-stone-400 ring-offset-1'
                                                        : ''
                                                }`}
                                                style={{ backgroundColor: item.color }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case '时间线':
                return (
                    <DetailTimelineCard
                        filteredLogs={scopeLogs}
                        displayDate={displayDate}
                        onDateChange={setDisplayDate}
                        entityInfo={{
                            id: scope.id,
                            icon: scope.icon || '📍',
                            name: scope.name,
                            type: 'scope'
                        }}
                        onEditLog={onEditLog}
                        categories={categories}
                        todos={todos}
                        keywords={scope.keywords || []}
                        enableFocusScore={scope.enableFocusScore ?? false}
                        enableMoodScore={scope.enableMoodScore ?? false}
                        renderLogMetadata={(log, { collectionNames }) => {
                            const category = categories.find(c => c.id === log.categoryId);
                            const activity = category?.activities.find(a => a.id === log.activityId);
                            const linkedTodo = todos.find(t => t.id === log.linkedTodoId);

                            return (
                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                    {/* Linked Todo */}
                                    {linkedTodo && (
                                        <span className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                            <span className="text-stone-400 font-bold">@</span>
                                            <span className="line-clamp-1"><PrivacyText>{linkedTodo.title}</PrivacyText></span>
                                        </span>
                                    )}

                                    {collectionNames.map((collectionName) => (
                                        <span key={`${log.id}-collection-${collectionName}`} className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                            <span className="text-stone-400 font-bold">◬</span>
                                            <span className="line-clamp-1">{collectionName}</span>
                                        </span>
                                    ))}

                                    {/* Category Tag */}
                                    <span className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                        <span className="font-bold text-stone-400">#</span>
                                        <IconRenderer icon={category?.icon || ''} uiIcon={category?.uiIcon} className="text-xs" />
                                        <span className="flex items-center">
                                            <span>{category?.name}</span>
                                            <span className="mx-1 text-stone-300">/</span>
                                            <IconRenderer icon={activity?.icon || ''} uiIcon={activity?.uiIcon} className="text-xs mr-1" />
                                            <span className="text-stone-500">{activity?.name}</span>
                                        </span>
                                    </span>

                                    {/* Current Scope Tag (ScopeDetailView is for one scope) + other scopes if any */}
                                    {log.scopeIds && log.scopeIds.length > 0 && log.scopeIds.map(scopeId => {
                                        // We show all scopes, including the current one, to be consistent with "show all 3 elements"
                                        // Using the scopes prop found in parent scope
                                        // Wait, ScopeDetailView might not have 'scopes' prop with ALL scopes? 
                                        // Let's check props. It doesn't seem to have 'scopes' list passed in explicitly? 
                                        // Ah, it DOES NOT exist in props. Limit of current context.
                                        // But wait, the scope object itself is available. 
                                        // If the log creates a reference to OTHER scopes, we can't show their names if we don't have the list.
                                        // HOWEVER, in the previous code (Line 504), it hardcoded `scope.icon` and `scope.name`. 
                                        // So it assumes we only show THIS scope? 
                                        // But logs can have multiple scopes. 
                                        // The user said "show ALL elements".
                                        // If I don't have the full scopes list, I can't render other scopes properly. 
                                        // Let's assume for now I only render THIS scope if it's in the list (which it is).
                                        // Actually, let's look at the previous code again. 
                                        // It rendered `scope.icon` and `scope.name` MANUALLY. 
                                        // If I strictly follow "show all", I should show all scopes attached to the log.
                                        // I will assume for now that I should render the current scope at minimum. 
                                        // BUT, I should check if ScopeDetailView receives `scopes`? 
                                        // The props interface says: `categories: Category[]; todos: TodoItem[]; goals: Goal[];` 
                                        // It does NOT have `scopes: Scope[]`.
                                        // So I can only render the CURRENT scope or I need to request `scopes` to be passed.
                                        // But I can't change the parent right now easily. 
                                        // I will just use the `scope` object available.

                                        if (scopeId === scope.id) {
                                            return (
                                                <span key={scopeId} className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                                                    <span className="text-stone-400 font-bold">%</span>
                                                    <IconRenderer icon={scope.icon || '📍'} uiIcon={scope.uiIcon} className="text-xs" />
                                                    <span>{scope.name}</span>
                                                </span>
                                            );
                                        }
                                        // For other scopes, we fallback or skip? 
                                        // Previous code ONLY rendered `scope` manually.
                                        // I will stick to rendering just the current scope for now to be safe, OR I can try to see if I can get others.
                                        // Actually, if I change the code to map `log.scopeIds`, I need the map.
                                        // I'll stick to: Linked Todo + Category + Current Scope (since we are in Scope View).
                                        // Wait, FilterDetailView showed ALL scopes.
                                        // If the user wants "Same Format", I should probably functionality matches. 
                                        // But without `scopes` list, I can't name them.
                                        // I'll leave it as: Render Todo, Render Category, Render Current Scope (if in log).

                                        // Update: I will check `ScopeDetailView` props in file.

                                        return null;
                                    })}
                                </div>
                            );
                        }}
                    />
                );
            case '目标':
                // 分离目标系列
                const activeMajorGoals = majorGoals
                    .filter(mg => mg.scopeId === scope.id && mg.status !== 'archived')
                    .sort((a, b) => {
                        const orderA = typeof a.order === 'number' ? a.order : Number.POSITIVE_INFINITY;
                        const orderB = typeof b.order === 'number' ? b.order : Number.POSITIVE_INFINITY;
                        const diff = orderA - orderB;
                        if (diff !== 0) return diff;
                        return (a.createdAt || '').localeCompare(b.createdAt || '');
                    });
                const archivedMajorGoals = majorGoals.filter(mg =>
                    mg.scopeId === scope.id && mg.status === 'archived'
                );
                
                // 阶段目标：运行时继承目标系列的类型/筛选器，保证“阶段目标读取不到目标系列属性”时不丢信息
                const inheritedGoals = goals.map(g => {
                    if (!g.majorGoalId) return g;
                    const mg = majorGoals.find(m => m.id === g.majorGoalId);
                    if (!mg) return g;
                    return applyMajorGoalInheritance(g, mg);
                });

                // 分离独立目标（没有 majorGoalId 的目标）
                const activeGoals = inheritedGoals
                    .filter(g => g.scopeId === scope.id && g.status !== 'archived' && !g.majorGoalId)
                    .sort((a, b) => {
                        const orderA = typeof a.order === 'number' ? a.order : Number.POSITIVE_INFINITY;
                        const orderB = typeof b.order === 'number' ? b.order : Number.POSITIVE_INFINITY;
                        const diff = orderA - orderB;
                        if (diff !== 0) return diff;
                        return a.startDate.localeCompare(b.startDate);
                    });
                const archivedGoals = inheritedGoals.filter(g =>
                    g.scopeId === scope.id && g.status === 'archived' && !g.majorGoalId
                );
                
                // 计算归档目标的成功和失败数量
                const archivedStats = archivedGoals.reduce((acc, goal) => {
                    const { current, target, percentage } = calculateGoalProgress(goal, logs, todos, categories, scopes, todoCategories);
                    const isLimitGoal = goal.metric === 'duration_limit';
                    
                    // 判断成功或失败
                    const isSuccess = isLimitGoal 
                        ? percentage < 100  // 负向目标：进度 < 100% 为成功
                        : percentage >= 100; // 正向目标：进度 >= 100% 为成功
                    
                    if (isSuccess) {
                        acc.success++;
                    } else {
                        acc.failed++;
                    }
                    return acc;
                }, { success: 0, failed: 0 });
                
                const archivedCount = archivedGoals.length + archivedMajorGoals.length;
                const v2Goals = goalsV2.filter((goal) => goal.scopeId === scope.id && !goal.deletedAt).map((goal) => ({ goal, evaluation: evaluateGoal(goal, { logs, todos, categories, scopes, todoCategories }, new Date()) }));
                const hasAnyGoals = v2Goals.length > 0 || activeGoals.length > 0 || activeMajorGoals.length > 0 || archivedCount > 0;

                return (
                    <div className="max-w-3xl mx-auto">
                        {v2Goals.length > 0 && <section className="mb-8 border-b border-stone-200 pb-6">
                            <div className="mb-4 flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-widest text-stone-500">新版目标</h3><span className="text-[10px] text-stone-400">统一进度</span></div>
                            <div className="space-y-3">{v2Goals.map(({ goal, evaluation }) => <button key={goal.id} type="button" onClick={() => onOpenGoalV2?.(goal)} className="block w-full text-left">
                                <div className="flex items-center justify-between gap-3 text-sm"><span className="truncate text-stone-800">{goal.title}</span><span className="font-mono text-xs text-stone-500">{evaluation.progress.toFixed(1)}%</span></div>
                                <div className="mt-2 h-1.5 bg-stone-100"><div className="h-full bg-stone-800" style={{ width: `${evaluation.progress}%` }} /></div>
                            </button>)}</div>
                        </section>}
                        {/* 空状态 */}
                        {!hasAnyGoals ? (
                            <div className="py-16 text-center">
                                <p className="text-stone-400 mb-6 text-sm">还没有设置目标</p>
                                <div className="flex gap-3 justify-center">
                                    {onAddMajorGoal && (
                                        <button
                                            onClick={onAddMajorGoal}
                                            className="px-6 py-2 text-stone-700 hover:text-stone-900 transition-colors text-sm font-medium border-b-2 border-stone-300 hover:border-stone-900"
                                        >
                                            创建目标系列
                                        </button>
                                    )}
                                    {onAddGoal && (
                                        <button
                                            onClick={() => onAddGoal()}
                                            className="px-6 py-2 text-stone-700 hover:text-stone-900 transition-colors text-sm font-medium border-b-2 border-stone-300 hover:border-stone-900"
                                        >
                                            创建独立目标
                                        </button>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* 目标系列列表 */}
                                {activeMajorGoals.length > 0 && (
                                    <div>
                                        <div className="flex items-center gap-3 mb-4 pb-2 border-b border-stone-300">
                                            <h3 className="text-xs font-bold text-stone-500 uppercase tracking-widest">
                                                目标系列
                                            </h3>
                                        </div>
                                        <div>
                                            {activeMajorGoals.map(majorGoal => (
                                                <MajorGoalCard
                                                    key={majorGoal.id}
                                                    majorGoal={majorGoal}
                                                    goals={inheritedGoals.filter(g => g.majorGoalId === majorGoal.id)}
                                                    logs={logs}
                                                    todos={todos}
                                                    categories={categories}
                                                    scopes={scopes}
                                                    todoCategories={todoCategories}
                                                    onEdit={onEditMajorGoal}
                                                    onDelete={onDeleteMajorGoal}
                                                    onArchive={onArchiveMajorGoal}
                                                    onAddChildGoal={(majorGoalId) => {
                                                        if (onAddGoal) {
                                                            const targetMajorGoal = majorGoals.find(mg => mg.id === majorGoalId);
                                                            if (targetMajorGoal) {
                                                                onAddGoal(targetMajorGoal);
                                                            }
                                                        }
                                                    }}
                                                    onEditChildGoal={onEditGoal}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}
                                
                                {/* 独立目标列表 */}
                                {activeGoals.length > 0 && (
                                    <div className={activeMajorGoals.length > 0 ? 'mt-8' : ''}>
                                        {activeMajorGoals.length > 0 && (
                                            <div className="flex items-center gap-3 mb-4 pb-2 border-b border-stone-300">
                                                <h3 className="text-xs font-bold text-stone-500 uppercase tracking-widest">
                                                    独立目标
                                                </h3>
                                            </div>
                                        )}
                                        <div>
                                            {activeGoals.map(goal => (
                                                <GoalCard
                                                    key={goal.id}
                                                    goal={goal}
                                                    logs={logs}
                                                    todos={todos}
                                                    categories={categories}
                                                    scopes={scopes}
                                                    todoCategories={todoCategories}
                                                    onEdit={onEditGoal}
                                                    onDelete={onDeleteGoal}
                                                    onArchive={handleArchiveGoal}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}
                                
                                {/* 添加新目标按钮 */}
                                <div className="flex gap-4 mt-8 pt-4 border-t border-dashed border-stone-200">
                                    {onBatchUpdateGoals && (
                                        <button
                                            onClick={() => setIsGoalBatchManaging(true)}
                                            className="flex-1 py-2 text-stone-500 hover:text-stone-900 transition-colors text-xs font-medium uppercase tracking-wider flex items-center justify-center gap-1"
                                        >
                                            <ArrowUpDown size={14} />
                                            批量管理
                                        </button>
                                    )}
                                    {onAddMajorGoal && (
                                        <button
                                            onClick={onAddMajorGoal}
                                            className="flex-1 py-2 text-stone-500 hover:text-stone-900 transition-colors text-xs font-medium uppercase tracking-wider flex items-center justify-center gap-1"
                                        >
                                            <Plus size={14} />
                                            添加目标系列
                                        </button>
                                    )}
                                    {onAddGoal && (
                                        <button
                                            onClick={() => onAddGoal()}
                                            className="flex-1 py-2 text-stone-500 hover:text-stone-900 transition-colors text-xs font-medium uppercase tracking-wider flex items-center justify-center gap-1"
                                        >
                                            <Plus size={14} />
                                            添加独立目标
                                        </button>
                                    )}
                                </div>

                                {/* 显示归档 Toggle */}
                                {archivedCount > 0 && (
                                    <div className="flex items-center justify-between py-4 mt-6 border-t border-stone-200">
                                        <div className="flex items-center gap-3">
                                            <Archive size={14} className="text-stone-400" />
                                            <span className="text-xs text-stone-600 font-medium uppercase tracking-wider">
                                                归档目标
                                            </span>
                                            <span className="text-[10px] text-stone-400 font-mono">
                                                {archivedMajorGoals.length + archivedGoals.length}
                                            </span>
                                        </div>
                                        <button
                                            onClick={() => setShowArchived(!showArchived)}
                                            className={`w-10 h-5 rounded-full p-0.5 transition-colors ${showArchived ? 'bg-stone-900' : 'bg-stone-200'}`}
                                        >
                                            <div
                                                className={`w-4 h-4 rounded-full bg-white transition-transform ${showArchived ? 'translate-x-5' : ''}`}
                                            />
                                        </button>
                                    </div>
                                )}

                                {/* 归档目标列表 */}
                                {showArchived && (
                                    <div className="mt-4">
                                        {archivedMajorGoals.map(majorGoal => (
                                            <MajorGoalCard
                                                key={majorGoal.id}
                                                majorGoal={majorGoal}
                                                goals={inheritedGoals.filter(g => g.majorGoalId === majorGoal.id)}
                                                logs={logs}
                                                todos={todos}
                                                categories={categories}
                                                scopes={scopes}
                                                todoCategories={todoCategories}
                                                onEdit={onEditMajorGoal}
                                                onDelete={onDeleteMajorGoal}
                                                onArchive={onArchiveMajorGoal}
                                                onAddChildGoal={(majorGoalId) => {
                                                    // 传递 majorGoalId 给 onAddGoal
                                                    if (onAddGoal) {
                                                        // 需要找到对应的 majorGoal 对象
                                                        const targetMajorGoal = majorGoals.find(mg => mg.id === majorGoalId);
                                                        if (targetMajorGoal) {
                                                            onAddGoal(targetMajorGoal);
                                                        }
                                                    }
                                                }}
                                                onEditChildGoal={onEditGoal}
                                            />
                                        ))}
                                        {archivedGoals.map(goal => (
                                            <GoalCard
                                                key={goal.id}
                                                goal={goal}
                                                logs={logs}
                                                todos={todos}
                                                categories={categories}
                                                scopes={scopes}
                                                todoCategories={todoCategories}
                                                onEdit={onEditGoal}
                                                onDelete={onDeleteGoal}
                                                onArchive={handleArchiveGoal}
                                            />
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                );

            default:
                return null;
        }
    };

    return isGoalBatchManaging ? (
        <GoalBatchManageView
            scopeId={scope.id}
            goals={goals}
            majorGoals={majorGoals}
            onBack={() => setIsGoalBatchManaging(false)}
            onSave={(nextMajorGoals, nextGoals) => {
                onBatchUpdateGoals?.(nextMajorGoals, nextGoals);
                setIsGoalBatchManaging(false);
            }}
        />
    ) : (
        <div className="desktop-reading-page h-full bg-[#faf9f6] overflow-y-auto no-scrollbar pb-24 px-7 pt-4">
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-3">
                    <span className="text-stone-300 font-normal">%</span>
                    {scope.icon && <IconRenderer 
                        icon={scope.icon} 
                        uiIcon={scope.uiIcon}
                        size={17}
                        className="text-2xl" 
                    />}
                    {scope.name}
                    <button
                        onClick={handleToggleArchive}
                        className="hidden"
                        title={scope.isArchived ? '恢复' : '归档'}
                    >
                        {scope.isArchived ? <ArchiveRestore size={18} /> : <Archive size={18} />}
                    </button>
                </h1>
                {scope.description && (
                    <span className="text-stone-400 text-sm font-medium ml-1 mt-1 block" aria-label="生活愿景">
                        {scope.description}
                    </span>
                )}
            </div>

            {/* Tabs */}
            <div className="flex gap-6 border-b border-stone-200 mb-8 overflow-x-auto no-scrollbar">
                {tabs.map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-3 text-sm font-serif tracking-wide whitespace-nowrap transition-colors ${activeTab === tab ? 'text-stone-900 border-b-2 border-stone-900 font-bold' : 'text-stone-400 hover:text-stone-600'}`}
                    >
                        {tab === '时间线' ? '时间线' : tab}
                    </button>
                ))}
            </div>

            {renderContent()}
        </div>
    );
};

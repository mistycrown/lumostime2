/**
 * @file ScopeView.tsx
 * @updated 2026-11-08: Presents desktop scopes in a responsive two-column index.
 * @updated 2026-08-06: Added archived domain index section.
 * @input Scope List, Log Statistics
 * @output Navigation to Scope Detail
 * @pos View (Main Tab)
 * @description The main landing page for the "Scopes" (Domains) feature. Displays a card list of all active scopes with summary statistics (Total Time, Monthly Time).
 * @updated 2026-08-09: Planned timeline blocks are excluded from scope overview statistics.
 * @updated 2026-09-26: Removes the extra transparent-title-bar background mask from the scope index.
 * @updated 2026-11-03: Match scope-detail goal progress by inheriting series rules and providing the full filter context to cards.
 * @updated 2026-11-18: Show current-period cards and expired cards with undismissed alerts; hide future goals.
 * @updated 2026-11-18: Separate goal-state alerts from the scope title and description.
 * @updated 2026-11-23: Shows v2 goal containers in each scope summary and routes to their detail workspace.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useMemo, useState } from 'react';
import { Scope, Goal, Log, TodoCategory, Category, TodoItem, MajorGoal, GoalV2 } from '../types';
import { GoalCard } from '../components/GoalCard';
import { GoalStatusAlert } from '../components/GoalStatusAlert';
import { Settings2, Archive, ChevronDown, ChevronRight } from 'lucide-react';
import { IconRenderer } from '../components/IconRenderer';
import { useGoalStatus } from '../hooks/useGoalStatus';
import { getNormalizedScopeIds } from '../utils/scopeStatsUtils';
import { filterCountableLogs } from '../utils/statLogUtils';
import { applyMajorGoalInheritance } from '../utils/goalInheritanceUtils';
import { getGoalDateRange } from '../utils/goalUtils';
import { evaluateGoal } from '../utils/goalEvaluation';


interface ScopeViewProps {
    scopes: Scope[];
    logs: Log[];
    goals: Goal[];
    majorGoals: MajorGoal[]; // 添加目标系列
    goalsV2?: GoalV2[];
    todos: TodoItem[];
    categories?: Category[];
    todoCategories?: TodoCategory[];
    onScopeClick: (scopeId: string) => void;
    onManageClick: () => void;
    onArchiveGoal?: (goalId: string) => void;
    onExtendGoal?: (goalId: string, days: number) => void;
    onIncreaseGoalTarget?: (goalId: string, increaseAmount: number) => void;
    onAddGoal?: (scopeId: string, templateGoal?: Goal, majorGoalId?: string) => void; // 修改：支持传递目标系列ID
    onOpenGoalV2?: (goal: GoalV2) => void;
}

export const ScopeView: React.FC<ScopeViewProps> = ({
    scopes,
    logs,
    goals = [],
    majorGoals = [],
    goalsV2 = [],
    todos = [],
    categories = [],
    todoCategories = [],
    onScopeClick,
    onManageClick,
    onArchiveGoal,
    onExtendGoal,
    onIncreaseGoalTarget,
    onAddGoal,
    onOpenGoalV2
}) => {
    // 用于管理已关闭的提示
    const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(new Set());
    const [showArchivedScopes, setShowArchivedScopes] = useState(false);
    // 用于跟踪刚刚归档的目标（显示第二步）
    const [recentlyArchivedGoals, setRecentlyArchivedGoals] = useState<Set<string>>(new Set());
    const inheritedGoals = useMemo(() => goals.map(goal => {
        const majorGoal = majorGoals.find(item => item.id === goal.majorGoalId);
        return majorGoal ? applyMajorGoalInheritance(goal, majorGoal) : goal;
    }), [goals, majorGoals]);
    const now = Date.now();

    // Calculate stats for each scope
    const scopeStats = useMemo(() => {
        const stats = new Map<string, { allTime: number; thisMonth: number }>();

        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        filterCountableLogs(logs).forEach(log => {
            const scopeIds = getNormalizedScopeIds(log.scopeIds);
            if (scopeIds.length === 0) return;

            scopeIds.forEach(scopeId => {
                const current = stats.get(scopeId) || { allTime: 0, thisMonth: 0 };
                current.allTime += log.duration;

                const logDate = new Date(log.startTime);
                if (logDate.getMonth() === currentMonth && logDate.getFullYear() === currentYear) {
                    current.thisMonth += log.duration;
                }

                stats.set(scopeId, current);
            });
        });

        return stats;
    }, [logs]);

    // Filter active scopes and sort by order
    const activeScopes = useMemo(() =>
        scopes.filter(s => !s.isArchived).sort((a, b) => a.order - b.order),
        [scopes]
    );
    const archivedScopes = useMemo(() =>
        scopes.filter(s => s.isArchived).sort((a, b) => a.order - b.order),
        [scopes]
    );

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return h > 0 ? `${h}h ${m}m` : `${m}m`;
    };

    const handleDismissAlert = (goalId: string) => {
        setDismissedAlerts(prev => new Set(prev).add(goalId));
        // 同时从最近归档列表中移除
        setRecentlyArchivedGoals(prev => {
            const newSet = new Set(prev);
            newSet.delete(goalId);
            return newSet;
        });
    };

    const handleExtend = (goalId: string, days: number) => {
        onExtendGoal?.(goalId, days);
    };

    const handleIncreaseTarget = (goalId: string, increaseAmount: number) => {
        onIncreaseGoalTarget?.(goalId, increaseAmount);
    };

    const handleArchive = (goalId: string) => {
        onArchiveGoal?.(goalId);
        // 标记为最近归档，以便显示第二步
        setRecentlyArchivedGoals(prev => new Set(prev).add(goalId));
    };

    // 为每个领域找到需要提示的目标（成功和失败分别显示）
    const ScopeGoalAlert: React.FC<{ scopeId: string }> = ({ scopeId }) => {
        // 包含活跃目标和最近归档的目标
        const allRelevantGoals = inheritedGoals.filter(g =>
            g.scopeId === scopeId && 
            (g.status === 'active' || recentlyArchivedGoals.has(g.id))
        );

        // 计算每个目标的状态
        const goalsWithStatus = allRelevantGoals.map(goal => ({
            goal,
            statusInfo: useGoalStatus(goal, logs, todos, categories, scopes, todoCategories)
        }));

        // 分别找出完成和失败的目标
        const completedGoals = goalsWithStatus
            .filter(({ statusInfo }) => statusInfo.isCompleted)
            .filter(({ goal }) => !dismissedAlerts.has(goal.id));

        const failedGoals = goalsWithStatus
            .filter(({ statusInfo }) => statusInfo.isFailed)
            .filter(({ goal }) => !dismissedAlerts.has(goal.id));

        if (completedGoals.length === 0 && failedGoals.length === 0) return null;

        return (
            <div className="scope-goal-alert-stack mt-4">
                {/* 显示所有完成的目标提示 */}
                {completedGoals.map(({ goal, statusInfo }) => (
                    <GoalStatusAlert
                        key={goal.id}
                        goal={goal}
                        statusInfo={statusInfo}
                        majorGoals={majorGoals}
                        onArchive={handleArchive}
                        onExtend={handleExtend}
                        onIncreaseTarget={handleIncreaseTarget}
                        onCreate={(templateGoal, majorGoalId) => onAddGoal?.(scopeId, templateGoal, majorGoalId)}
                        onDismiss={() => handleDismissAlert(goal.id)}
                    />
                ))}
                
                {/* 显示所有失败的目标提示 */}
                {failedGoals.map(({ goal, statusInfo }) => (
                    <GoalStatusAlert
                        key={goal.id}
                        goal={goal}
                        statusInfo={statusInfo}
                        majorGoals={majorGoals}
                        onArchive={handleArchive}
                        onExtend={handleExtend}
                        onIncreaseTarget={handleIncreaseTarget}
                        onCreate={(templateGoal, majorGoalId) => onAddGoal?.(scopeId, templateGoal, majorGoalId)}
                        onDismiss={() => handleDismissAlert(goal.id)}
                    />
                ))}
            </div>
        );
    };

    return (
        <div 
            className="relative isolate h-full bg-[#faf9f6] overflow-y-auto pb-24 no-scrollbar"
            id="scopes-content"
        >
            {/* Scope Cards */}
            <div className="desktop-scope-grid p-6 space-y-3">
                {activeScopes.length === 0 ? (
                    <div className="col-span-full text-center py-16">
                        <Settings2 size={48} className="mx-auto text-stone-300 mb-4" />
                        <p className="text-stone-400 mb-4">还没有领域</p>
                        <button
                            onClick={onManageClick}
                            className="px-6 py-3 bg-stone-900 text-white rounded-xl font-medium hover:bg-stone-800 transition-colors"
                        >
                            创建第一个领域
                        </button>
                    </div>
                ) : (
                    activeScopes.map(scope => {
                        const stats = scopeStats.get(scope.id) || { allTime: 0, thisMonth: 0 };
                        const scopeGoals = inheritedGoals.filter(goal => {
                            if (goal.scopeId !== scope.id || goal.status !== 'active') return false;
                            const { start, end } = getGoalDateRange(goal.startDate, goal.endDate);
                            // 过期目标在提醒关闭前保留进度卡片。
                            return now >= start && (now <= end || !dismissedAlerts.has(goal.id));
                        });
                        const v2Goals = goalsV2.filter((goal) => goal.scopeId === scope.id && !goal.deletedAt && goal.status !== 'archived').map((goal) => ({ goal, evaluation: evaluateGoal(goal, { logs, todos, categories, scopes, todoCategories }, new Date()) }));

                        return (
                            <div
                                key={scope.id}
                                className="bg-white/80 backdrop-blur-md rounded-xl p-4 border border-stone-100 shadow-sm hover:shadow-md transition-all"
                            >
                                <div
                                    onClick={() => onScopeClick(scope.id)}
                                    className="flex items-center justify-between gap-4 cursor-pointer"
                                >
                                    {/* Left: Icon + Title + Description */}
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                        <IconRenderer 
                                            icon={scope.icon} 
                                            uiIcon={scope.uiIcon}
                                            size={20}
                                            className="text-2xl flex-shrink-0" 
                                        />
                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-base font-bold text-stone-900 truncate">
                                                {scope.name}
                                            </h3>
                                            {scope.description && (
                                                <p className="text-sm text-stone-500 truncate">
                                                    {scope.description}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Right: Time Stats */}
                                    <div className="text-right flex-shrink-0">
                                        <div className="text-base font-bold text-stone-900 font-mono">
                                            {formatTime(stats.allTime)}
                                        </div>
                                        <div className="text-xs text-stone-400">
                                            本月 {formatTime(stats.thisMonth)}
                                        </div>
                                    </div>
                                </div>


                                {/* Expiry alerts remain available even without current-period goal cards. */}
                                <ScopeGoalAlert scopeId={scope.id} />

                                {/* Goals for this scope */}
                                {scopeGoals.length > 0 && (
                                    <>
                                        <div className="border-t border-stone-100 my-3" />
                                        
                                        <div className="space-y-2">
                                            {scopeGoals.map(goal => (
                                                <GoalCard
                                                    key={goal.id}
                                                    goal={goal}
                                                    logs={logs}
                                                    todos={todos}
                                                    categories={categories}
                                                    scopes={scopes}
                                                    todoCategories={todoCategories}
                                                    compact={true}
                                                />
                                            ))}
                                        </div>
                                    </>
                                )}
                                {v2Goals.length > 0 && <div className="mt-4 border-t border-stone-100 pt-3">
                                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-stone-400">新版目标</p>
                                    <div className="space-y-2">
                                        {v2Goals.map(({ goal, evaluation }) => <button key={goal.id} type="button" onClick={() => onOpenGoalV2?.(goal)} className="block w-full text-left">
                                            <div className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-stone-700">{goal.title}</span><span className="font-mono text-stone-500">{evaluation.progress.toFixed(0)}%</span></div>
                                            <div className="mt-1 h-1 bg-stone-100"><div className="h-full bg-stone-700" style={{ width: `${evaluation.progress}%` }} /></div>
                                        </button>)}
                                    </div>
                                </div>}
                            </div>
                        );
                    })
                )}

                {archivedScopes.length > 0 && (
                    <div className="mt-8 pt-5 border-t border-stone-200">
                        <button
                            type="button"
                            onClick={() => setShowArchivedScopes(prev => !prev)}
                            className="w-full flex items-center gap-2 mb-3 text-xs font-bold text-stone-400 uppercase tracking-widest text-left"
                        >
                            {showArchivedScopes ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <Archive size={14} />
                            <span>已归档</span>
                            <span className="ml-auto font-mono">{archivedScopes.length}</span>
                        </button>
                        {showArchivedScopes && <div className="space-y-2">
                            {archivedScopes.map(scope => (
                                <button
                                    key={scope.id}
                                    onClick={() => onScopeClick(scope.id)}
                                    className="w-full flex items-center gap-3 p-3 text-left bg-stone-50 border border-stone-200 rounded-xl opacity-70 hover:opacity-100 transition-opacity"
                                >
                                    <IconRenderer icon={scope.icon} uiIcon={scope.uiIcon} size={18} />
                                    <span className="font-medium text-stone-600">{scope.name}</span>
                                </button>
                            ))}
                        </div>}
                    </div>
                )}
            </div>
        </div>
    );
};

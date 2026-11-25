/**
 * @file ScopeView.tsx
 * @updated 2026-11-25: Drops the standalone page id when embedded so the scope grid aligns with the tag grid.
 * @updated 2026-11-24: Supports the scope-data group embedded in Tags without goal summaries.
 * @updated 2026-11-08: Presents desktop scopes in a responsive two-column index.
 * @updated 2026-08-06: Added archived domain index section.
 * @input Scope List, Log Statistics
 * @output Navigation to Scope Detail
 * @pos View (Main Tab)
 * @description The main landing page for the "Scopes" (Domains) feature. Displays a card list of all active scopes with summary statistics (Total Time, Monthly Time).
 * @updated 2026-08-09: Planned timeline blocks are excluded from scope overview statistics.
 * @updated 2026-09-26: Removes the extra transparent-title-bar background mask from the scope index.
 * @updated 2026-11-03: Match scope-detail goal progress by inheriting series rules and providing the full filter context to cards.
 * @updated 2026-11-24: Uses v2 goal containers as the only scope-index goal source.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import React, { useMemo, useState } from 'react';
import { Scope, Log, TodoCategory, Category, TodoItem, GoalV2, DailyReview, CheckTemplate } from '../types';
import { Settings2, Archive, ChevronDown, ChevronRight } from 'lucide-react';
import { IconRenderer } from '../components/IconRenderer';
import { getNormalizedScopeIds } from '../utils/scopeStatsUtils';
import { filterCountableLogs } from '../utils/statLogUtils';
import { ScopeGoalList } from '../components/ScopeGoalList';


interface ScopeViewProps {
    scopes: Scope[];
    logs: Log[];
    goalsV2?: GoalV2[];
    todos: TodoItem[];
    categories?: Category[];
    todoCategories?: TodoCategory[];
    onScopeClick: (scopeId: string) => void;
    onManageClick: () => void;
    dailyReviews?: DailyReview[];
    checkTemplates?: CheckTemplate[];
    onOpenGoalV2?: (goal: GoalV2) => void;
    embedded?: boolean;
}

export const ScopeView: React.FC<ScopeViewProps> = ({
    scopes,
    logs,
    goalsV2 = [],
    todos = [],
    categories = [],
    todoCategories = [],
    onScopeClick,
    onManageClick,
    dailyReviews = [],
    checkTemplates = [],
    onOpenGoalV2,
    embedded = false
}) => {
    const [showArchivedScopes, setShowArchivedScopes] = useState(false);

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

    return (
        <div 
            className={embedded ? 'relative' : 'relative isolate h-full bg-[#faf9f6] overflow-y-auto pb-24 no-scrollbar'}
            id={embedded ? undefined : 'scopes-content'}
        >
            {/* Scope Cards */}
            <div className={`desktop-index-grid ${embedded ? '' : 'p-6'} space-y-1`}>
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


                        return (
                            <div
                                key={scope.id}
                                className="px-3 py-3"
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
                                            <h3 className="text-base font-bold text-stone-800 truncate">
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


                                {!embedded && <ScopeGoalList goals={goalsV2} scopeId={scope.id} context={{ logs, todos, categories, scopes, todoCategories, dailyReviews, checkTemplates }} onOpenGoal={onOpenGoalV2} />}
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
                                    className="w-full flex items-center gap-3 px-3 py-2 text-left opacity-70 hover:opacity-100 transition-opacity"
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

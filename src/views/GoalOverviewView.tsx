/**
 * @file GoalOverviewView.tsx
 * @input Persisted v2 goals and shared log, todo and daily-check data
 * @output Independent goal overview with status and scope grouping
 * @pos View (Goal Workspace)
 * @description Presents v2 containers and weighted item summaries using the unified evaluator.
 * @updated 2026-11-23: Adds the first independent v2 goal overview surface.
 */
import React, { useMemo, useState } from 'react';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useData } from '../contexts/DataContext';
import { useReview } from '../contexts/ReviewContext';
import { evaluateGoal } from '../utils/goalEvaluation';

type FilterStatus = 'active' | 'completed' | 'paused' | 'archived';

const statusLabel: Record<FilterStatus, string> = {
  active: '进行中',
  completed: '已达成',
  paused: '已暂停',
  archived: '已归档'
};

const itemLabel = (kind: string): string => ({
  log_metric: '记录',
  todo_project: '待办',
  habit_rate: '日课',
  manual_milestone: '里程碑'
}[kind] || '推进项');

const formatValue = (item: { current: number; target?: number; kind: string }): string => {
  if (item.kind === 'log_metric' && item.target && item.target >= 3600) return `${(item.current / 3600).toFixed(1)} / ${(item.target / 3600).toFixed(1)}h`;
  return item.target === undefined ? `${item.current}` : `${item.current} / ${item.target}`;
};

export const GoalOverviewView: React.FC = () => {
  const { goalsV2, scopes, categories } = useCategoryScope();
  const { logs, todos, todoCategories } = useData();
  const { dailyReviews, checkTemplates } = useReview();
  const [status, setStatus] = useState<FilterStatus>('active');
  const [scopeId, setScopeId] = useState('all');
  const [groupByScope, setGroupByScope] = useState(true);
  const now = useMemo(() => new Date(), []);
  const context = useMemo(() => ({ logs, todos, categories, todoCategories, scopes, dailyReviews, checkTemplates }), [categories, checkTemplates, dailyReviews, logs, scopes, todoCategories, todos]);
  const rows = useMemo(() => goalsV2.map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, now) })), [context, goalsV2, now]);
  const filtered = rows.filter(({ goal, evaluation }) => evaluation.status === status && (scopeId === 'all' || goal.scopeId === scopeId));
  const groups = groupByScope
    ? scopes.map((scope) => ({ scope, rows: filtered.filter(({ goal }) => goal.scopeId === scope.id) })).filter((group) => group.rows.length)
    : [{ scope: undefined, rows: filtered }];

  return (
    <main className="h-full overflow-y-auto bg-stone-50 px-5 py-8 md:px-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Goal Workspace</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-stone-900">目标总览</h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <button type="button" onClick={() => setGroupByScope(true)} className={groupByScope ? 'font-semibold text-stone-900' : ''}>按领域分组</button>
            <span className="text-stone-300">/</span>
            <button type="button" onClick={() => setGroupByScope(false)} className={!groupByScope ? 'font-semibold text-stone-900' : ''}>全部展开</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 py-5">
          {(Object.keys(statusLabel) as FilterStatus[]).map((value) => (
            <button key={value} type="button" onClick={() => setStatus(value)} className={`px-3 py-1.5 text-xs transition-colors ${status === value ? 'bg-stone-900 text-white' : 'bg-white text-stone-500 hover:text-stone-900'}`}>
              {statusLabel[value]}
            </button>
          ))}
          <button type="button" onClick={() => setScopeId('all')} className={`ml-auto px-3 py-1.5 text-xs ${scopeId === 'all' ? 'bg-stone-200 text-stone-900' : 'bg-white text-stone-500'}`}>全部领域</button>
          {scopes.map((scope) => (
            <button key={scope.id} type="button" onClick={() => setScopeId(scope.id)} className={`px-3 py-1.5 text-xs ${scopeId === scope.id ? 'bg-stone-200 text-stone-900' : 'bg-white text-stone-500'}`}>{scope.name}</button>
          ))}
        </div>

        <div className="space-y-8">
          {groups.map(({ scope, rows: groupRows }) => (
            <section key={scope?.id || 'all'}>
              {scope && <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">{scope.name}</h2>}
              <div className="space-y-4">
                {groupRows.map(({ goal, evaluation }) => {
                  const remaining = Math.ceil((new Date(`${goal.endDate}T00:00:00`).getTime() - now.getTime()) / 86400000);
                  return (
                    <article key={goal.id} className="bg-white px-5 py-5 shadow-[0_1px_0_rgba(28,25,23,0.08)]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-semibold text-stone-900">{goal.title}</h3>
                          <p className="mt-1 text-xs text-stone-400">{goal.startDate} 至 {goal.endDate} · {remaining >= 0 ? `剩余 ${remaining} 天` : '已结束'}</p>
                        </div>
                        <span className="font-mono text-lg text-stone-900">{evaluation.progress.toFixed(1)}%</span>
                      </div>
                      <div className="mt-4 h-1.5 bg-stone-100"><div className="h-full bg-stone-800 transition-all" style={{ width: `${evaluation.progress}%` }} /></div>
                      <div className="mt-4 divide-y divide-stone-100">
                        {evaluation.items.map((item) => (
                          <div key={item.itemId} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                            <div className="flex min-w-0 items-center gap-2"><span className="text-[10px] uppercase tracking-wider text-stone-400">{itemLabel(item.kind)}</span><span className="truncate text-stone-700">{goal.items.find((candidate) => candidate.id === item.itemId)?.title}</span></div>
                            <span className="shrink-0 font-mono text-xs text-stone-500">{formatValue(item)} · {item.progress.toFixed(0)}%</span>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
          {filtered.length === 0 && <p className="py-16 text-center text-sm text-stone-400">暂无符合条件的目标</p>}
        </div>
      </div>
    </main>
  );
};

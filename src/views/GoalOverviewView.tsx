/**
 * @file GoalOverviewView.tsx
 * @input Persisted goals, scopes and source data
 * @output Scope-grouped goal list and full-page goal detail navigation
 * @pos View (Original Scope Entry)
 * @updated 2026-11-24: Uses one title, a flat grouped list and independent tabbed details.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { GoalAlertRecord, GoalItem, GoalV2 } from '../types';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useData } from '../contexts/DataContext';
import { useReview } from '../contexts/ReviewContext';
import { useNavigation } from '../contexts/NavigationContext';
import { evaluateGoal } from '../utils/goalEvaluation';
import { GoalV2Editor } from '../components/GoalV2Editor';
import { ConfirmModal } from '../components/ConfirmModal';
import { FeatureHint } from '../components/FeatureHint';
import { GOAL_CONTAINER_HINT } from '../constants/goalHints';
import { mergeGoalAlerts, readGoalAlerts, saveGoalAlerts } from '../utils/goalAlertStorage';
import { setTodoCompletion } from '../utils/todoOccurrenceUtils';
import { GoalDetailView } from './GoalDetailView';

const statusNames: Record<GoalV2['status'], string> = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' };
const outcomeNames = { completed: '已达成', failed: '未完全达成', abandoned: '主动放弃' };

export const GoalOverviewView: React.FC = () => {
  const { goalsV2, setGoalsV2, scopes, categories } = useCategoryScope();
  const { logs, todos, setTodos, todoCategories } = useData();
  const { dailyReviews, checkTemplates } = useReview();
  const { goalV2DetailId: selectedGoalId, setGoalV2DetailId: setSelectedGoalId } = useNavigation();
  const [editingGoal, setEditingGoal] = useState<GoalV2 | null | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<GoalV2 | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [alerts, setAlerts] = useState(() => readGoalAlerts(window.localStorage));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 60000); return () => window.clearInterval(timer); }, []);
  const context = useMemo(() => ({ logs, todos, categories, todoCategories, scopes, dailyReviews, checkTemplates }), [categories, checkTemplates, dailyReviews, logs, scopes, todoCategories, todos]);
  const rows = useMemo(() => goalsV2.filter((goal) => !goal.deletedAt).map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, now) })).sort((a, b) => a.goal.order - b.goal.order), [context, goalsV2, now]);
  useEffect(() => {
    const transitions = rows.filter(({ goal, evaluation }) => goal.status === 'active' && (evaluation.status === 'completed' || evaluation.status === 'failed'));
    if (!transitions.length) return;
    const timestamp = now.toISOString();
    setGoalsV2((previous) => previous.map((goal) => {
      const transition = transitions.find((entry) => entry.goal.id === goal.id);
      if (!transition || goal.status !== 'active') return goal;
      return transition.evaluation.status === 'completed' ? { ...goal, status: 'completed', completedAt: goal.completedAt || timestamp, updatedAt: timestamp } : { ...goal, status: 'failed', failedAt: goal.failedAt || timestamp, updatedAt: timestamp };
    }));
  }, [now, rows, setGoalsV2]);
  const candidates = useMemo(() => {
    const result: GoalAlertRecord[] = [];
    rows.forEach(({ goal, evaluation }) => {
      if (goal.status === 'archived' || goal.status === 'paused') return;
      if (evaluation.status === 'completed' || evaluation.status === 'failed') result.push({ goalId: goal.id, alertType: evaluation.status, triggerKey: `${evaluation.status}:${goal.endDate}` });
      else {
        const days = Math.ceil((new Date(`${goal.endDate}T23:59:59.999`).getTime() - now.getTime()) / 86400000);
        if (days >= 0 && days <= 7) result.push({ goalId: goal.id, alertType: 'expiring_soon', triggerKey: `end:${goal.endDate}` });
      }
      evaluation.items.forEach((item) => {
        if (item.kind === 'log_metric' && item.details.waterState === 'over_limit') result.push({ goalId: goal.id, alertType: 'limit_exceeded', triggerKey: `limit:${item.itemId}:${item.details.currentStageId || goal.endDate}` });
      });
    });
    return result;
  }, [now, rows]);
  const visibleAlerts = candidates.filter((candidate) => !alerts.some((record) => record.goalId === candidate.goalId && record.alertType === candidate.alertType && record.triggerKey === candidate.triggerKey && record.dismissedAt));
  useEffect(() => { const next = mergeGoalAlerts(alerts, candidates); if (next.length !== alerts.length) { setAlerts(next); saveGoalAlerts(next, window.localStorage); } }, [alerts, candidates]);
  const dismissAlert = (alert: GoalAlertRecord) => {
    const next = mergeGoalAlerts(alerts, [alert]).map((record) => record.goalId === alert.goalId && record.alertType === alert.alertType && record.triggerKey === alert.triggerKey ? { ...record, dismissedAt: new Date().toISOString() } : record);
    setAlerts(next); saveGoalAlerts(next, window.localStorage);
  };
  const selected = rows.find(({ goal }) => goal.id === selectedGoalId);
  const groups = [...new Set([...scopes.map((scope) => scope.id), ...rows.map(({ goal }) => goal.scopeId)])].map((id) => ({ id, name: scopes.find((scope) => scope.id === id)?.name || '未关联领域', rows: rows.filter(({ goal }) => goal.scopeId === id) })).filter((group) => group.rows.length);
  const saveGoal = (next: GoalV2) => { setGoalsV2((previous) => previous.some((goal) => goal.id === next.id) ? previous.map((goal) => goal.id === next.id ? next : goal) : [...previous, next]); setEditingGoal(undefined); };
  const adjustGoal = (goal: GoalV2, patch: Partial<GoalV2>, type: GoalV2['adjustments'][number]['type'], summary: string) => {
    const timestamp = new Date().toISOString();
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : { ...entry, ...patch, updatedAt: timestamp, adjustments: [...entry.adjustments, { id: crypto.randomUUID(), createdAt: timestamp, type, summary, beforeSnapshot: { status: entry.status, endDate: entry.endDate }, afterSnapshot: patch }] }));
  };
  const updateItem = (goal: GoalV2, itemId: string, transform: (item: GoalItem) => GoalItem, summary: string) => {
    const timestamp = new Date().toISOString();
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : { ...entry, updatedAt: timestamp, items: entry.items.map((item) => item.id === itemId ? transform(item) : item), adjustments: [...entry.adjustments, { id: crypto.randomUUID(), createdAt: timestamp, type: 'change_items', summary }] }));
  };
  const formatSummary = (goalItem: GoalItem | undefined, item: ReturnType<typeof evaluateGoal>['items'][number]) => {
    if (!goalItem) return '';
    const value = (number: number) => goalItem.kind === 'log_metric' && goalItem.metric.startsWith('duration_') ? `${(number / 3600).toFixed(1)}h` : `${Number(number.toFixed(1))}${goalItem.kind === 'log_metric' ? goalItem.attributeConfig?.unit || '' : goalItem.kind === 'manual_milestone' ? goalItem.unit || '' : ''}`;
    if (goalItem.kind === 'log_metric' && goalItem.metric === 'duration_limit') return `守约 ${item.progress.toFixed(1)}% · 水位 ${((item.details.waterLevel || 0) * 100).toFixed(0)}%`;
    if (goalItem.kind === 'habit_rate') return `${item.current}/${item.target} 次 · 保持 ${((item.details.keepRate || 0) * 100).toFixed(0)}%`;
    return item.target === undefined ? value(item.current) : `${value(item.current)} / ${value(item.target)}`;
  };
  return <>
    {selected ? <GoalDetailView key={selected.goal.id} goal={selected.goal} evaluation={selected.evaluation} scopeName={scopes.find((scope) => scope.id === selected.goal.scopeId)?.name || '未关联领域'} logs={logs} todos={todos} onBack={() => setSelectedGoalId(null)} onEdit={() => setEditingGoal(selected.goal)} onDelete={() => setPendingDelete(selected.goal)} onAdjust={(patch, type, summary) => adjustGoal(selected.goal, patch, type, summary)} onArchive={() => {
      const outcome = selected.evaluation.status === 'completed' || selected.evaluation.status === 'failed' ? selected.evaluation.status : 'abandoned';
      adjustGoal(selected.goal, { status: 'archived', archivedAt: new Date().toISOString(), outcomeBeforeArchive: outcome }, 'archive', `归档目标：${outcomeNames[outcome]}`);
    }} onUpdateItem={(id, transform, summary) => updateItem(selected.goal, id, transform, summary)} onToggleTodo={(id, completed) => { const date = new Date(); setTodos((previous) => previous.map((todo) => todo.id === id ? setTodoCompletion(todo, completed, undefined, date) : todo)); }} /> : <div id="goals-content" className="h-full overflow-y-auto px-5 pb-28 pt-5 md:px-10 md:pt-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-7 flex items-center justify-between border-b border-stone-200 pb-5"><div className="flex items-center gap-3"><h1 className="font-serif text-2xl font-semibold text-stone-700">Goals</h1><FeatureHint hintId="goal-overview" title="目标与推进项" message={GOAL_CONTAINER_HINT} /></div><button type="button" onClick={() => setEditingGoal(null)} aria-label="新建目标" className="p-2 text-stone-600 hover:text-stone-900"><Plus size={21} /></button></header>
        {visibleAlerts.length > 0 && <section aria-label="目标提醒" className="mb-7 divide-y divide-stone-200 border-b border-stone-200">{visibleAlerts.map((alert) => { const goal = rows.find(({ goal }) => goal.id === alert.goalId)?.goal; if (!goal) return null; return <div key={`${alert.goalId}:${alert.alertType}:${alert.triggerKey}`} className="flex items-start justify-between gap-4 py-3 text-xs leading-6 text-stone-500"><button type="button" onClick={() => setSelectedGoalId(goal.id)} className="text-left">◌ {goal.title} · {alert.alertType === 'expiring_soon' ? `${goal.endDate} 到期` : alert.alertType === 'limit_exceeded' ? '当前阶段超标扣分' : statusNames[alert.alertType]}</button><button type="button" onClick={() => dismissAlert(alert)} aria-label={`关闭${goal.title}提醒`} className="shrink-0 text-stone-400">×</button></div>; })}</section>}
        <div className="space-y-9">{groups.map((group) => <section key={group.id}><h2 className="mb-2 text-[11px] font-semibold tracking-widest text-stone-400">{group.name}</h2><div className="divide-y divide-stone-200">{group.rows.map(({ goal, evaluation }) => <article key={goal.id} className="py-5">
          <button type="button" onClick={() => setSelectedGoalId(goal.id)} className="flex w-full items-start justify-between gap-4 text-left"><div className="min-w-0"><h3 className="flex gap-2 text-base font-semibold leading-7 text-stone-700"><span className="font-normal text-stone-400" aria-hidden="true">◌</span>{goal.title}</h3><p className="ml-5 mt-1 text-[11px] text-stone-400">{goal.endDate} · {goal.status === 'archived' && goal.outcomeBeforeArchive ? outcomeNames[goal.outcomeBeforeArchive] : statusNames[evaluation.status]}</p></div><span className="pt-1 font-mono text-sm text-stone-500">{evaluation.progress.toFixed(1)}%</span></button>
          <div className="ml-5 mt-3 h-0.5 bg-stone-200"><div className="h-full bg-stone-500" style={{ width: `${evaluation.progress}%` }} /></div>
          <div className="ml-5 mt-3 space-y-2">{evaluation.items.slice(0, expanded.has(goal.id) || evaluation.items.length <= 4 ? evaluation.items.length : 3).map((result) => { const item = goal.items.find((candidate) => candidate.id === result.itemId); return <div key={result.itemId} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-stone-500"><span>{item?.title}</span><span className="font-mono text-[11px]">{formatSummary(item, result)}</span></div>; })}{evaluation.items.length > 4 && <button type="button" onClick={() => setExpanded((previous) => { const next = new Set(previous); if (next.has(goal.id)) next.delete(goal.id); else next.add(goal.id); return next; })} className="text-[11px] text-stone-400">{expanded.has(goal.id) ? '收起' : `展开其余 ${evaluation.items.length - 3} 项`}</button>}</div>
        </article>)}</div></section>)}</div>
        {!rows.length && <p className="py-20 text-center text-sm text-stone-400">暂无目标</p>}
      </div>
    </div>}
    {editingGoal !== undefined && <GoalV2Editor goal={editingGoal} scopes={scopes} categories={categories} todos={todos} todoCategories={todoCategories} checkTemplates={checkTemplates} logs={logs} onSave={saveGoal} onCancel={() => setEditingGoal(undefined)} />}
    <ConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)} onConfirm={() => { if (pendingDelete) { const timestamp = new Date().toISOString(); setGoalsV2((previous) => previous.map((goal) => goal.id === pendingDelete.id ? { ...goal, deletedAt: timestamp, updatedAt: timestamp } : goal)); if (selectedGoalId === pendingDelete.id) setSelectedGoalId(null); } setPendingDelete(null); }} title="删除目标？" description="删除目标不会删除关联的时间记录、父待办和日课原数据。" confirmText="删除目标" />
  </>;
};

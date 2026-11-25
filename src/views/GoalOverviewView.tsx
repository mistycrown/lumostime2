/**
 * @file GoalOverviewView.tsx
 * @input Persisted goals, scopes and source data
 * @output Scope-grouped goal list and full-page goal detail navigation
 * @pos View (Original Scope Entry)
 * @updated 2026-11-24: Places the usage hint beside the first goal, removes overview top spacer and add button, and always shows every progress item.
 */
import React, { useEffect, useMemo, useState } from 'react';
import type { GoalAlertRecord, GoalItem, GoalV2 } from '../types';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useData } from '../contexts/DataContext';
import { useReview } from '../contexts/ReviewContext';
import { useNavigation } from '../contexts/NavigationContext';
import { evaluateGoal } from '../utils/goalEvaluation';
import { getGoalProgressColor } from '../utils/goalProgressColor';
import { GoalV2Editor } from '../components/GoalV2Editor';
import { ConfirmModal } from '../components/ConfirmModal';
import { FeatureHint } from '../components/FeatureHint';
import { GOAL_CONTAINER_HINT, GOAL_GUIDE_TITLE } from '../constants/goalHints';
import { mergeGoalAlerts, readGoalAlerts, saveGoalAlerts } from '../utils/goalAlertStorage';
import { setTodoCompletion } from '../utils/todoOccurrenceUtils';
import { GoalDetailView } from './GoalDetailView';

const statusNames: Record<GoalV2['status'], string> = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' };
const outcomeNames = { completed: '已达成', failed: '未完全达成', abandoned: '主动放弃' };

export const GoalOverviewView: React.FC = () => {
  const { goalsV2, setGoalsV2, scopes, categories } = useCategoryScope();
  const { logs, todos, setTodos, todoCategories } = useData();
  const { dailyReviews, checkTemplates } = useReview();
  const { goalV2DetailId: selectedGoalId, setGoalV2DetailId: setSelectedGoalId, selectedScopeId } = useNavigation();
  const [editingGoal, setEditingGoal] = useState<GoalV2 | undefined>(undefined);
  const [draftGoal, setDraftGoal] = useState<GoalV2 | undefined>(undefined);
  const [editingItemId, setEditingItemId] = useState<string | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<GoalV2 | null>(null);
  const [alerts, setAlerts] = useState(() => readGoalAlerts(window.localStorage));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 60000); return () => window.clearInterval(timer); }, []);
  const context = useMemo(() => ({ logs, todos, categories, todoCategories, scopes, dailyReviews, checkTemplates }), [categories, checkTemplates, dailyReviews, logs, scopes, todoCategories, todos]);
  const rows = useMemo(() => [...goalsV2.filter((goal) => !goal.deletedAt), ...(draftGoal ? [draftGoal] : [])].map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, now) })).sort((a, b) => a.goal.order - b.goal.order), [context, draftGoal, goalsV2, now]);
  useEffect(() => {
    if (selectedScopeId && !selectedGoalId && !draftGoal) {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const timestamp = today.toISOString();
      const draft: GoalV2 = { id: crypto.randomUUID(), title: '', scopeId: selectedScopeId, startDate: date, endDate: date, status: 'active', items: [], order: Date.now(), createdAt: timestamp, updatedAt: timestamp, schemaVersion: 2 };
      setDraftGoal(draft);
      setSelectedGoalId(draft.id);
    }
  }, [draftGoal, selectedGoalId, selectedScopeId, setSelectedGoalId]);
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
  const firstGoalId = groups[0]?.rows[0]?.goal.id;
  const saveGoal = (next: GoalV2) => { setGoalsV2((previous) => previous.some((goal) => goal.id === next.id) ? previous.map((goal) => goal.id === next.id ? next : goal) : [...previous, next]); setDraftGoal(undefined); setEditingGoal(undefined); setEditingItemId(undefined); setSelectedGoalId(next.id); };
  const updateGoal = (goal: GoalV2, patch: Partial<GoalV2>) => {
    const timestamp = new Date().toISOString();
    if (draftGoal?.id === goal.id) {
      const updated = { ...draftGoal, ...patch, updatedAt: timestamp };
      if (updated.title.trim()) {
        setGoalsV2((previous) => previous.some((entry) => entry.id === updated.id) ? previous.map((entry) => entry.id === updated.id ? updated : entry) : [...previous, updated]);
        setDraftGoal(undefined);
      } else setDraftGoal(updated);
      return;
    }
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : { ...entry, ...patch, updatedAt: timestamp }));
  };
  const updateItem = (goal: GoalV2, itemId: string, transform: (item: GoalItem) => GoalItem) => {
    const timestamp = new Date().toISOString();
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : { ...entry, updatedAt: timestamp, items: entry.items.map((item) => item.id === itemId ? transform(item) : item) }));
  };
  const formatSummary = (goalItem: GoalItem | undefined, item: ReturnType<typeof evaluateGoal>['items'][number]) => {
    if (!goalItem) return '';
    const value = (number: number) => goalItem.kind === 'log_metric' && goalItem.metric.startsWith('duration_') ? `${(number / 3600).toFixed(1)}h` : `${Number(number.toFixed(1))}${goalItem.kind === 'log_metric' ? goalItem.attributeConfig?.unit || '' : ''}`;
    if (goalItem.kind === 'log_metric' && goalItem.metric === 'duration_limit') return `阶段进度 ${item.progress.toFixed(1)}% · 已用上限 ${((item.details.waterLevel || 0) * 100).toFixed(0)}%`;
    if (goalItem.kind === 'habit_rate') return `${item.current}/${item.target} 次 · 保持 ${((item.details.keepRate || 0) * 100).toFixed(0)}%`;
    return item.target === undefined ? value(item.current) : `${value(item.current)} / ${value(item.target)}`;
  };
  const getCurrentStage = (goalItem: GoalItem | undefined, item: ReturnType<typeof evaluateGoal>['items'][number]) => {
    if (!goalItem) return undefined;
    if (goalItem.kind === 'log_metric' && goalItem.metric === 'duration_limit') {
      if (!goalItem.checkpoints?.length) return undefined;
      const currentStage = (item.details.stages || []).find((stage) => stage.id === item.details.currentStageId);
      return currentStage ? { ...currentStage, progress: currentStage.score } : undefined;
    }
    const checkpoints = item.details.checkpoints || [];
    return checkpoints.find((checkpoint) => checkpoint.isCurrent)
      || checkpoints.find((checkpoint) => !checkpoint.behind && checkpoint.progress < 100)
      || checkpoints.at(-1);
  };
  const renderItemVisual = (goalItem: GoalItem | undefined, result: ReturnType<typeof evaluateGoal>['items'][number], color: string) => {
    if (!goalItem) return null;
    if (goalItem.kind === 'log_metric' && goalItem.metric === 'duration_limit') {
      const level = Math.max(0, (result.details.waterLevel || 0) * 100);
      return <div className="relative ml-5 mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={"当前阶段已用上限 " + level.toFixed(0) + "%"}>
        <div className="h-full rounded-full" style={{ width: Math.min(100, level) + '%', backgroundColor: level > 100 ? '#b45353' : level >= 80 ? '#c28a42' : color }} />
        <span className="absolute inset-y-0 left-[80%] w-px bg-stone-500/50" />
      </div>;
    }
    if (goalItem.kind === 'log_metric') {
      const buckets = result.details.buckets || [];
      const peak = Math.max(1, ...buckets.map((bucket) => bucket.value));
      return <div className="ml-5 mt-1.5 flex h-5 items-end gap-0.5" role="img" aria-label={goalItem.title + ' 周期记录分布'}>
        {buckets.map((bucket, index) => <span key={bucket.startDate + '-' + index} title={bucket.startDate + ' · ' + Number(bucket.value.toFixed(1))} className="min-w-0 flex-1 rounded-t-[2px]" style={{ height: (bucket.value ? Math.max(12, bucket.value / peak * 100) : 5) + '%', backgroundColor: color, opacity: bucket.value ? 0.35 + bucket.value / peak * 0.65 : 0.14 }} />)}
      </div>;
    }
    if (goalItem.kind === 'habit_rate') {
      const days = (result.details.calendar || []).slice(-14);
      return <div className="ml-5 mt-1.5 flex gap-1" role="img" aria-label={goalItem.title + ' 最近 ' + days.length + ' 天打卡'}>
        {days.map((day) => <span key={day.date} title={day.date + ' · ' + (day.completed ? '已完成' : day.expected ? '未完成' : '非计划日')} className="h-2 flex-1 rounded-[2px]" style={{ backgroundColor: day.completed ? color : day.expected ? '#e7e5e4' : 'transparent', border: day.expected ? undefined : '1px solid #e7e5e4' }} />)}
      </div>;
    }
    if (goalItem.kind === 'manual_milestone' && goalItem.inputType === 'stages') {
      const stages = goalItem.stages || [];
      return <div className="ml-5 mt-1.5 flex h-1.5 gap-1" role="img" aria-label={goalItem.title + ' 里程碑阶段'}>
        {stages.map((stage) => <span key={stage.id} title={stage.title + ' · ' + (stage.isCompleted ? '已完成' : '待完成')} className="rounded-full" style={{ flex: stage.weight, backgroundColor: stage.isCompleted ? color : '#e7e5e4' }} />)}
      </div>;
    }
    return <div className="ml-5 mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={goalItem.title + ' 完成 ' + result.progress.toFixed(0) + '%'}><div className="h-full rounded-full" style={{ width: Math.max(0, Math.min(100, result.progress)) + '%', backgroundColor: color }} /></div>;
  };
  return <>
    {selected ? <GoalDetailView key={selected.goal.id} goal={selected.goal} evaluation={selected.evaluation} scopeName={scopes.find((scope) => scope.id === selected.goal.scopeId)?.name || '未关联领域'} scopes={scopes} todos={todos} onEditItem={(itemId) => { setEditingItemId(itemId); setEditingGoal(selected.goal); }} onUpdateGoal={(patch) => updateGoal(selected.goal, patch)} onDelete={() => setPendingDelete(selected.goal)} onArchive={() => {
      const outcome = selected.evaluation.status === 'completed' || selected.evaluation.status === 'failed' ? selected.evaluation.status : 'abandoned';
      updateGoal(selected.goal, { status: 'archived', archivedAt: new Date().toISOString(), outcomeBeforeArchive: outcome });
    }} onUpdateItem={(id, transform) => updateItem(selected.goal, id, transform)} onToggleTodo={(id, completed) => { const date = new Date(); setTodos((previous) => previous.map((todo) => todo.id === id ? setTodoCompletion(todo, completed, undefined, date) : todo)); }} /> : <div id="goals-content" className="h-full overflow-y-auto px-5 pb-28 pt-2 md:px-10 md:pt-3">
      <div className="mx-auto max-w-4xl">
        {visibleAlerts.length > 0 && <section aria-label="目标提醒" className="mb-7 divide-y divide-stone-200 border-b border-stone-200">{visibleAlerts.map((alert) => { const goal = rows.find(({ goal }) => goal.id === alert.goalId)?.goal; if (!goal) return null; return <div key={`${alert.goalId}:${alert.alertType}:${alert.triggerKey}`} className="flex items-start justify-between gap-4 py-3 text-xs leading-6 text-stone-500"><button type="button" onClick={() => setSelectedGoalId(goal.id)} className="text-left">◌ {goal.title} · {alert.alertType === 'expiring_soon' ? `${goal.endDate} 到期` : alert.alertType === 'limit_exceeded' ? '本阶段已超出时长上限，目标进度会相应下调' : statusNames[alert.alertType]}</button><button type="button" onClick={() => dismissAlert(alert)} aria-label={`关闭${goal.title}提醒`} className="shrink-0 text-stone-400">×</button></div>; })}</section>}
        <div className="space-y-7">{groups.map((group) => <section key={group.id}><h2 className="mb-2 text-[11px] font-semibold tracking-widest text-stone-400">{group.name}</h2><div className="divide-y divide-stone-200">{group.rows.map(({ goal, evaluation }) => <article key={goal.id} className="py-4">
          <div className="flex items-start justify-between gap-4"><div className="flex min-w-0 items-start gap-1"><div className="min-w-0"><button type="button" onClick={() => setSelectedGoalId(goal.id)} className="flex items-center gap-1 text-left"><h3 className="flex gap-2 text-base font-semibold leading-7 text-stone-700"><span className="font-normal" style={{ color: getGoalProgressColor(goal) || '#57534e' }} aria-hidden="true">◌</span>{goal.title}</h3></button><p className="ml-5 mt-1 text-[11px] text-stone-400">{goal.endDate} · {goal.status === 'archived' && goal.outcomeBeforeArchive ? outcomeNames[goal.outcomeBeforeArchive] : statusNames[evaluation.status]}</p></div>{goal.id === firstGoalId && <FeatureHint hintId="goal-overview" title={GOAL_GUIDE_TITLE} message={GOAL_CONTAINER_HINT} className="mt-1 p-1" />}</div><button type="button" onClick={() => setSelectedGoalId(goal.id)} className="shrink-0 pt-1 font-mono text-sm text-stone-500">{evaluation.progress.toFixed(1)}%</button></div>
          <div className="ml-5 mt-3 h-1 overflow-hidden rounded-full bg-stone-200"><div className="h-full" style={{ width: `${evaluation.progress}%`, backgroundColor: getGoalProgressColor(goal) || '#57534e' }} /></div>
          <div className="ml-5 mt-3 space-y-3.5">{evaluation.items.map((result) => { const item = goal.items.find((candidate) => candidate.id === result.itemId); const stage = getCurrentStage(item, result); return <div key={result.itemId} className="space-y-1.5"><div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-stone-500"><span>{item?.title}</span><span className="font-mono text-[11px]">{formatSummary(item, result)}</span></div>{renderItemVisual(item, result, getGoalProgressColor(goal) || '#57534e')}{stage && <div className="flex items-center gap-2 text-[10px] text-stone-400"><span className="max-w-28 truncate">{stage.title}</span><div className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, stage.progress))}%`, backgroundColor: getGoalProgressColor(goal) || '#57534e' }} /></div><span className="w-8 text-right font-mono tabular-nums">{stage.progress.toFixed(0)}%</span></div>}</div>; })}</div>
        </article>)}</div></section>)}</div>
        {!rows.length && <p className="py-20 text-center text-sm text-stone-400">暂无目标</p>}
      </div>
    </div>}
    {editingGoal !== undefined && <GoalV2Editor goal={editingGoal} scopes={scopes} categories={categories} todos={todos} todoCategories={todoCategories} checkTemplates={checkTemplates} logs={logs} focusItemId={editingItemId} onSave={saveGoal} onCancel={() => { setEditingGoal(undefined); setEditingItemId(undefined); }} />}
    <ConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)} onConfirm={() => { if (pendingDelete) { const timestamp = new Date().toISOString(); setGoalsV2((previous) => previous.map((goal) => goal.id === pendingDelete.id ? { ...goal, deletedAt: timestamp, updatedAt: timestamp } : goal)); if (selectedGoalId === pendingDelete.id) setSelectedGoalId(null); } setPendingDelete(null); }} title="删除目标？" description="删除目标不会删除关联的时间记录、父待办和日课原数据。" confirmText="删除目标" />
  </>;
};

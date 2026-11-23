/**
 * @file GoalOverviewView.tsx
 * @input Persisted v2 goals and shared log, todo and daily-check data
 * @output Independent goal overview with status and scope grouping
 * @pos View (Goal Workspace)
 * @description Presents v2 containers and weighted item summaries using the unified evaluator.
 * @updated 2026-11-23: Adds weekly habit cadence display, persisted reminders and same-scope goal merging.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { GoalV2, GoalItem } from '../types';
import { useCategoryScope } from '../contexts/CategoryScopeContext';
import { useData } from '../contexts/DataContext';
import { useReview } from '../contexts/ReviewContext';
import { useNavigation } from '../contexts/NavigationContext';
import { evaluateGoal, GoalItemDetails } from '../utils/goalEvaluation';
import { GoalV2Editor } from '../components/GoalV2Editor';
import { ConfirmModal } from '../components/ConfirmModal';
import type { GoalAlertRecord } from '../types';
import { mergeGoalAlerts, readGoalAlerts, saveGoalAlerts } from '../utils/goalAlertStorage';
import { mergeGoalContainers } from '../utils/goalMerge';
import { setTodoCompletion } from '../utils/todoOccurrenceUtils';

type FilterStatus = 'active' | 'completed' | 'failed' | 'paused' | 'archived';

const statusLabel: Record<FilterStatus, string> = {
  active: '进行中',
  completed: '已达成',
  failed: '未完全达成',
  paused: '已暂停',
  archived: '已归档'
};

const itemLabel = (kind: string): string => ({
  log_metric: '记录',
  todo_project: '待办',
  habit_rate: '日课',
  manual_milestone: '里程碑'
}[kind] || '推进项');

const formatValue = (item: { current: number; target?: number; kind: string }, metric?: string): string => {
  if (item.kind === 'log_metric' && metric?.startsWith('duration_') && item.target && item.target >= 3600) return `${(item.current / 3600).toFixed(1)} / ${(item.target / 3600).toFixed(1)}h`;
  return item.target === undefined ? `${item.current}` : `${item.current} / ${item.target}`;
};

const getAlertCandidates = (rows: Array<{ goal: GoalV2; evaluation: ReturnType<typeof evaluateGoal> }>, now: Date): GoalAlertRecord[] => {
  const candidates: GoalAlertRecord[] = [];
  rows.forEach(({ goal, evaluation }) => {
    if (goal.status === 'archived' || goal.status === 'paused') return;
    if (evaluation.status === 'completed' || evaluation.status === 'failed') {
      candidates.push({ goalId: goal.id, alertType: evaluation.status, triggerKey: `${evaluation.status}:${goal.endDate}` });
    } else {
      const end = new Date(`${goal.endDate}T23:59:59.999`);
      const daysRemaining = Math.ceil((end.getTime() - now.getTime()) / 86400000);
      if (daysRemaining >= 0 && daysRemaining <= 7) {
        candidates.push({ goalId: goal.id, alertType: 'expiring_soon', triggerKey: `end:${goal.endDate}` });
      }
    }
    evaluation.items.forEach((item) => {
      const details = item.details as { waterState?: string; currentStageId?: string };
      if (item.kind === 'log_metric' && details.waterState === 'over_limit') {
        candidates.push({ goalId: goal.id, alertType: 'limit_exceeded', triggerKey: `limit:${item.itemId}:${details.currentStageId || goal.endDate}` });
      }
    });
  });
  return candidates;
};

export const GoalOverviewView: React.FC = () => {
  const { goalsV2, setGoalsV2, scopes, categories } = useCategoryScope();
  const { logs, todos, setTodos, todoCategories } = useData();
  const { dailyReviews, checkTemplates } = useReview();
  const { goalV2DetailId: selectedGoalId, setGoalV2DetailId: setSelectedGoalId } = useNavigation();
  const [status, setStatus] = useState<FilterStatus>('active');
  const [scopeId, setScopeId] = useState('all');
  const [groupByScope, setGroupByScope] = useState(true);
  const [editingGoal, setEditingGoal] = useState<GoalV2 | null | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<GoalV2 | null>(null);
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<string[]>([]);
  const [mergePrimaryId, setMergePrimaryId] = useState<string | null>(null);
  const [expandedSummaries, setExpandedSummaries] = useState<Set<string>>(() => new Set());
  const [milestoneNotes, setMilestoneNotes] = useState<Record<string, string>>({});
  const [alertRecords, setAlertRecords] = useState<GoalAlertRecord[]>(() => readGoalAlerts(window.localStorage));
  const now = useMemo(() => new Date(), []);
  const context = useMemo(() => ({ logs, todos, categories, todoCategories, scopes, dailyReviews, checkTemplates }), [categories, checkTemplates, dailyReviews, logs, scopes, todoCategories, todos]);
  const rows = useMemo(() => goalsV2.filter((goal) => !goal.deletedAt).map((goal) => ({ goal, evaluation: evaluateGoal(goal, context, now) })), [context, goalsV2, now]);
  useEffect(() => {
    const transitions = rows.filter(({ goal, evaluation }) => goal.status === 'active' && (evaluation.status === 'completed' || evaluation.status === 'failed'));
    if (!transitions.length) return;
    const timestamp = now.toISOString();
    setGoalsV2((previous) => previous.map((goal) => {
      const transition = transitions.find((entry) => entry.goal.id === goal.id);
      if (!transition || goal.status !== 'active') return goal;
      return transition.evaluation.status === 'completed'
        ? { ...goal, status: 'completed', completedAt: goal.completedAt || timestamp, updatedAt: timestamp }
        : { ...goal, status: 'failed', failedAt: goal.failedAt || timestamp, updatedAt: timestamp };
    }));
  }, [now, rows, setGoalsV2]);
  const alertCandidates = useMemo(() => getAlertCandidates(rows, now), [now, rows]);
  const visibleAlerts = alertCandidates.filter((candidate) => !alertRecords.some((record) => record.goalId === candidate.goalId && record.alertType === candidate.alertType && record.triggerKey === candidate.triggerKey && record.dismissedAt));

  useEffect(() => {
    const next = mergeGoalAlerts(alertRecords, alertCandidates);
    if (next.length !== alertRecords.length) {
      setAlertRecords(next);
      saveGoalAlerts(next, window.localStorage);
    }
  }, [alertCandidates, alertRecords]);

  const dismissAlert = (alert: GoalAlertRecord) => {
    const next = mergeGoalAlerts(alertRecords, [alert]).map((record) => record.goalId === alert.goalId && record.alertType === alert.alertType && record.triggerKey === alert.triggerKey
      ? { ...record, dismissedAt: new Date().toISOString() }
      : record);
    setAlertRecords(next);
    saveGoalAlerts(next, window.localStorage);
  };

  const mergeGoals = () => {
    const nowTimestamp = new Date().toISOString();
    const result = mergeGoalContainers(goalsV2, mergeSelection, mergePrimaryId || '', nowTimestamp);
    if (!result) return;
    setGoalsV2(result.goals);
    setMergeMode(false);
    setMergeSelection([]);
    setMergePrimaryId(null);
  };
  const filtered = rows.filter(({ goal, evaluation }) => evaluation.status === status && (scopeId === 'all' || goal.scopeId === scopeId));
  const groups = groupByScope
    ? scopes.map((scope) => ({ scope, rows: filtered.filter(({ goal }) => goal.scopeId === scope.id) })).filter((group) => group.rows.length)
    : [{ scope: undefined, rows: filtered }];
  const selected = rows.find(({ goal }) => goal.id === selectedGoalId);

  const saveGoal = (next: GoalV2) => {
    setGoalsV2((previous) => previous.some((goal) => goal.id === next.id)
      ? previous.map((goal) => goal.id === next.id ? next : goal)
      : [...previous, next]);
    setEditingGoal(undefined);
  };
  const adjustGoal = (goal: GoalV2, patch: Partial<GoalV2>, type: GoalV2['adjustments'][number]['type'], summary: string, reason?: string) => {
    const timestamp = new Date().toISOString();
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : {
      ...entry, ...patch, updatedAt: timestamp,
      adjustments: [...entry.adjustments, { id: crypto.randomUUID(), createdAt: timestamp, type, summary, reason, beforeSnapshot: { status: entry.status, endDate: entry.endDate }, afterSnapshot: patch }]
    }));
  };
  const updateGoalItem = (goal: GoalV2, itemId: string, transform: (item: GoalItem) => GoalItem, summary: string) => {
    const timestamp = new Date().toISOString();
    setGoalsV2((previous) => previous.map((entry) => entry.id !== goal.id ? entry : {
      ...entry, updatedAt: timestamp,
      items: entry.items.map((item) => item.id === itemId ? transform(item) : item),
      adjustments: [...entry.adjustments, { id: crypto.randomUUID(), createdAt: timestamp, type: 'change_items', summary }]
    }));
  };
  const archiveGoal = (goal: GoalV2, progressStatus: GoalV2['status']) => {
    const outcomeBeforeArchive = progressStatus === 'completed' || progressStatus === 'failed' ? progressStatus : 'abandoned';
    adjustGoal(goal, { status: 'archived', archivedAt: new Date().toISOString(), outcomeBeforeArchive }, 'archive', `归档目标，结局：${outcomeBeforeArchive}`);
    setSelectedGoalId(null);
  };
  const toggleLinkedTodo = (todoId: string, completed: boolean) => {
    const now = new Date();
    setTodos((previous) => previous.map((todo) => todo.id === todoId ? setTodoCompletion(todo, completed, undefined, now) : todo));
  };

  return (
    <main className="h-full overflow-y-auto bg-stone-50 px-5 py-8 md:px-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Goal Workspace</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-stone-900">目标总览</h1>
          </div>
          <div className="flex items-center gap-4 text-xs text-stone-500">
            <div className="flex items-center gap-2"><button type="button" onClick={() => setEditingGoal(null)} className="bg-stone-900 px-3 py-2 text-white">+ 新建目标</button><button type="button" onClick={() => { setMergeMode((current) => !current); setMergeSelection([]); setMergePrimaryId(null); }} className="border border-stone-200 bg-white px-3 py-2 text-stone-600">{mergeMode ? '取消合并' : '合并旧目标'}</button></div>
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
        {status === 'archived' && <div className="mb-5 flex flex-wrap gap-6 border-y border-stone-200 py-3 text-xs text-stone-500">
          <span>已达成 {rows.filter(({ goal }) => goal.status === 'archived' && goal.outcomeBeforeArchive === 'completed').length}</span>
          <span>未完全达成 {rows.filter(({ goal }) => goal.status === 'archived' && goal.outcomeBeforeArchive === 'failed').length}</span>
          <span>主动放弃 {rows.filter(({ goal }) => goal.status === 'archived' && goal.outcomeBeforeArchive === 'abandoned').length}</span>
        </div>}

        {visibleAlerts.length > 0 && <section aria-label="目标提醒" className="mb-6 divide-y divide-amber-200 border-y border-amber-200 bg-amber-50/70">
          {visibleAlerts.map((alert) => {
            const goal = goalsV2.find((item) => item.id === alert.goalId);
            if (!goal) return null;
            const message = alert.alertType === 'expiring_soon' ? `「${goal.title}」将在 ${goal.endDate} 到期`
              : alert.alertType === 'completed' ? `「${goal.title}」已达成`
                : alert.alertType === 'failed' ? `「${goal.title}」已到期，当前未完全达成`
                  : `「${goal.title}」的当前限制阶段已超标，正在扣分`;
            return <div key={`${alert.goalId}:${alert.alertType}:${alert.triggerKey}`} className="flex items-center justify-between gap-4 px-4 py-3 text-sm text-stone-700">
              <button type="button" onClick={() => setSelectedGoalId(goal.id)} className="text-left">{message}</button>
              <button type="button" onClick={() => dismissAlert(alert)} className="shrink-0 text-xs text-stone-500 hover:text-stone-900">关闭</button>
            </div>;
          })}
        </section>}

        <div className="space-y-8">
          {groups.map(({ scope, rows: groupRows }) => (
            <section key={scope?.id || 'all'}>
              {scope && <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">{scope.name}</h2>}
              <div className="space-y-4">
                {groupRows.map(({ goal, evaluation }) => {
                  const remaining = Math.ceil((new Date(`${goal.endDate}T00:00:00`).getTime() - now.getTime()) / 86400000);
                  return (
                    <article key={goal.id} className="bg-white px-5 py-5 shadow-[0_1px_0_rgba(28,25,23,0.08)]">
                      {mergeMode && <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-500"><label className="flex items-center gap-2"><input type="checkbox" checked={mergeSelection.includes(goal.id)} onChange={(event) => {
                        if (event.target.checked) {
                          setMergeSelection((current) => current.includes(goal.id) ? current : [...current, goal.id]);
                          if (!mergePrimaryId) setMergePrimaryId(goal.id);
                          return;
                        }
                        setMergeSelection((current) => current.filter((id) => id !== goal.id));
                        if (mergePrimaryId === goal.id) setMergePrimaryId(mergeSelection.find((id) => id !== goal.id) || null);
                      }} />选择合并</label>{mergeSelection.includes(goal.id) && <label className="flex items-center gap-2"><input type="radio" name="goal-merge-primary" checked={mergePrimaryId === goal.id} onChange={() => setMergePrimaryId(goal.id)} />保留为主目标</label>}</div>}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <button type="button" onClick={() => setSelectedGoalId(goal.id)} className="text-left">
                          <h3 className="text-lg font-semibold text-stone-900">{goal.title}</h3>
                          <p className="mt-1 text-xs text-stone-400">{goal.startDate} 至 {goal.endDate} · {remaining >= 0 ? `剩余 ${remaining} 天` : '已结束'}</p>
                        </button>
                        <div className="flex items-center gap-3"><button type="button" onClick={() => setEditingGoal(goal)} className="text-xs text-stone-500 hover:text-stone-900">编辑</button><button type="button" onClick={() => setPendingDelete(goal)} className="text-xs text-stone-400 hover:text-red-700">删除</button>
                        <span className="font-mono text-lg text-stone-900">{evaluation.progress.toFixed(1)}%</span>
                        </div>
                      </div>
                      <div className="mt-4 h-1.5 bg-stone-100"><div className="h-full bg-stone-800 transition-all" style={{ width: `${evaluation.progress}%` }} /></div>
                      <div className="mt-4 divide-y divide-stone-100">
                        {evaluation.items.slice(0, expandedSummaries.has(goal.id) || evaluation.items.length <= 4 ? evaluation.items.length : 3).map((item) => (
                          <div key={item.itemId} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                            <div className="flex min-w-0 items-center gap-2"><span className="text-[10px] uppercase tracking-wider text-stone-400">{itemLabel(item.kind)}</span><span className="truncate text-stone-700">{goal.items.find((candidate) => candidate.id === item.itemId)?.title}</span></div>
                            <span className="shrink-0 font-mono text-xs text-stone-500">{formatValue(item, goal.items.find((candidate) => candidate.id === item.itemId)?.kind === 'log_metric' ? goal.items.find((candidate) => candidate.id === item.itemId)?.metric : undefined)} · {item.progress.toFixed(0)}%</span>
                          </div>
                        ))}
                        {evaluation.items.length > 4 && <button type="button" onClick={() => setExpandedSummaries((current) => {
                          const next = new Set(current);
                          if (next.has(goal.id)) next.delete(goal.id); else next.add(goal.id);
                          return next;
                        })} className="py-2 text-xs text-stone-500">{expandedSummaries.has(goal.id) ? '收起' : `展开其余 ${evaluation.items.length - 3} 项`}</button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
          {filtered.length === 0 && <p className="py-16 text-center text-sm text-stone-400">暂无符合条件的目标</p>}
        </div>
        {mergeMode && <div className="sticky bottom-4 mt-6 flex items-center justify-between gap-3 bg-stone-900 px-4 py-3 text-sm text-white"><span>已选择 {mergeSelection.length} 个目标，仅可合并同一领域目标</span><button type="button" disabled={mergeSelection.length < 2 || new Set(goalsV2.filter((goal) => mergeSelection.includes(goal.id)).map((goal) => goal.scopeId)).size !== 1} onClick={mergeGoals} className="bg-white px-3 py-1.5 text-stone-900 disabled:opacity-40">合并推进项</button></div>}
      </div>
      {editingGoal !== undefined && <GoalV2Editor goal={editingGoal} scopes={scopes} categories={categories} todos={todos} todoCategories={todoCategories} checkTemplates={checkTemplates} logs={logs} onSave={saveGoal} onCancel={() => setEditingGoal(undefined)} />}
      {selected && <div className="fixed inset-0 z-[110] flex items-end justify-center bg-stone-950/40 md:items-center md:p-6" role="dialog" aria-modal="true" aria-label="目标详情">
        <section className="max-h-[92vh] w-full max-w-4xl overflow-y-auto bg-stone-50 px-5 pb-6 pt-5 md:px-8">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4">
            <div><button type="button" onClick={() => setSelectedGoalId(null)} className="mb-2 text-xs text-stone-500">← 返回总览</button><h2 className="font-serif text-2xl font-semibold text-stone-900">{selected.goal.title}</h2><p className="mt-1 text-xs text-stone-500">{scopes.find((scope) => scope.id === selected.goal.scopeId)?.name} · {selected.goal.startDate} 至 {selected.goal.endDate}</p>{selected.goal.motivation && <p className="mt-3 max-w-2xl text-sm text-stone-600">{selected.goal.motivation}</p>}</div>
            <div className="flex flex-wrap gap-2 text-xs"><button type="button" onClick={() => { setEditingGoal(selected.goal); setSelectedGoalId(null); }} className="border border-stone-200 bg-white px-3 py-2">编辑</button>{selected.evaluation.status === 'paused' ? <button type="button" onClick={() => adjustGoal(selected.goal, { status: 'active' }, 'resume', '恢复目标')} className="border border-stone-200 bg-white px-3 py-2">恢复</button> : <button type="button" onClick={() => adjustGoal(selected.goal, { status: 'paused' }, 'pause', '暂停目标')} className="border border-stone-200 bg-white px-3 py-2">暂停</button>}{selected.evaluation.status === 'active' && <button type="button" onClick={() => adjustGoal(selected.goal, { status: 'completed', completedAt: new Date().toISOString() }, 'complete', '手动提前结项')} className="border border-stone-200 bg-white px-3 py-2">标记达成</button>}{(selected.evaluation.status === 'completed' || selected.evaluation.status === 'failed') && <button type="button" onClick={() => adjustGoal(selected.goal, { status: 'active', completedAt: undefined, failedAt: undefined }, 'reopen', '重新开启目标')} className="border border-stone-200 bg-white px-3 py-2">重新开启</button>}<button type="button" onClick={() => { const date = new Date(`${selected.goal.endDate}T00:00:00`); date.setDate(date.getDate() + 7); adjustGoal(selected.goal, { endDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, status: 'active', failedAt: undefined }, 'extend_deadline', '截止日延后一周'); }} className="border border-stone-200 bg-white px-3 py-2">延期一周</button><button type="button" onClick={() => archiveGoal(selected.goal, selected.evaluation.status)} className="border border-stone-200 bg-white px-3 py-2">归档</button></div>
          </header>
          <div className="flex items-center gap-4 border-b border-stone-200 py-4"><div className="h-1.5 flex-1 bg-stone-200"><div className="h-full bg-stone-800" style={{ width: `${selected.evaluation.progress}%` }} /></div><strong className="font-mono text-sm">{selected.evaluation.progress.toFixed(1)}%</strong></div>
          <div className="divide-y divide-stone-200">{selected.evaluation.items.map((result) => {
            const item = selected.goal.items.find((candidate) => candidate.id === result.itemId)!;
            const details: GoalItemDetails = result.details;
            const linkedLogs = logs.filter((log) => details.matchedLogIds?.includes(log.id));
            const leafTodos = todos.filter((todo) => details.leafTodoIds?.includes(todo.id));
            return <article key={result.itemId} className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><span className="mr-2 text-[10px] uppercase tracking-wider text-stone-400">{itemLabel(result.kind)}</span><strong className="text-sm text-stone-800">{item.title}</strong></div><span className="font-mono text-xs text-stone-500">{result.progress.toFixed(1)}%</span></div>
              <p className="mt-2 text-xs text-stone-500">{formatValue(result, item.kind === 'log_metric' ? item.metric : undefined)} · 权重 {item.weight}</p>
              {result.kind === 'log_metric' && item.kind === 'log_metric' && <div className="mt-3 space-y-2">{details.overlappingCheckpoints && <p className="text-xs text-amber-700">分段日期存在重叠，建议调整</p>}{item.metric === 'duration_limit' && <p className="text-xs text-stone-500">当前阶段消耗水位 {((details.waterLevel || 0) * 100).toFixed(0)}%{details.waterState === 'over_limit' ? ' · 已超标，正在扣分' : details.waterState === 'warning' ? ' · 预警' : ''}</p>}{details.stages?.map((stage) => <p key={stage.id} className="flex justify-between border-l-2 border-stone-300 pl-3 text-xs text-stone-500"><span>{stage.title}{stage.id === details.currentStageId ? ' · 当前阶段' : ''}</span><span>{(stage.used / 3600).toFixed(1)}h / {(stage.targetValue / 3600).toFixed(1)}h · {stage.score.toFixed(1)}%</span></p>)}{details.checkpoints?.map((checkpoint) => <p key={checkpoint.id} className={`flex justify-between text-xs ${checkpoint.isCurrent ? 'font-medium text-stone-800' : checkpoint.behind ? 'text-amber-700' : 'text-stone-500'}`}><span>{checkpoint.title}{checkpoint.isCurrent ? ' · 当前阶段' : checkpoint.behind ? ' · 落后' : ''}</span><span>{checkpoint.current} / {checkpoint.targetValue} · {checkpoint.progress.toFixed(1)}%</span></p>)}{linkedLogs.map((log) => { const record = details.records?.find((entry) => entry.logId === log.id); const value = item.metric === 'attribute_sum' ? `${record?.attributeValue ?? 0}${item.attributeConfig?.unit || ''}` : item.metric === 'duration_weighted' ? `${((record?.weightedSeconds || 0) / 3600).toFixed(2)}h` : item.metric === 'record_count' ? '1 条' : item.metric === 'frequency_days' ? '活跃日' : `${((record?.overlapSeconds ?? log.duration) / 3600).toFixed(2)}h`; return <p key={log.id} className="flex justify-between text-xs text-stone-500"><span>{new Date(log.startTime).toLocaleString()} · {log.title || '记录'}</span><span>{value}{!log.focusScore && item.metric === 'duration_weighted' ? ' · 缺少专注度，计为 0' : record?.attributeValueState !== 'valid' && item.metric === 'attribute_sum' ? ' · 未填数值' : ''}</span></p>; })}</div>}
              {result.kind === 'todo_project' && item.kind === 'todo_project' && (!details.parentTodoFound && item.mode === 'bound_parent_todo' ? <p className="mt-3 text-xs text-amber-700">关联父待办已删除 · 可在编辑中重新绑定</p> : <div className="mt-3 space-y-1"><p className="mb-2 text-xs text-stone-500">已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时</p>{leafTodos.map((todo) => <label key={todo.id} className={`flex items-center gap-2 text-xs ${todo.isCompleted ? 'text-stone-400 line-through' : 'text-stone-600'}`}><input type="checkbox" checked={Boolean(todo.isCompleted)} onChange={(event) => toggleLinkedTodo(todo.id, event.target.checked)} />{todo.title}</label>)}{details.abandonedTodoIds?.map((id) => <p key={id} className="text-xs text-stone-300">排除已放弃任务 · {todos.find((todo) => todo.id === id)?.title || id}</p>)}</div>)}
              {result.kind === 'habit_rate' && item.kind === 'habit_rate' && <div className="mt-3"><p className="text-xs text-stone-500">周期 {result.current}/{result.target} 次 · {details.notStarted ? '未开始' : `截至今日保持率 ${((details.keepRate || 0) * 100).toFixed(0)}%`} · 应打卡 {details.expected} 次</p><div className="mt-2 flex flex-wrap gap-1">{details.calendar?.map((day) => <span key={day.date} title={`${day.date}${day.expected ? '' : ' · 非计划日'}`} className={`h-4 w-4 ${day.completed ? 'bg-stone-800' : day.expected ? 'bg-stone-200' : 'bg-stone-100'}`} />)}</div></div>}
              {result.kind === 'manual_milestone' && item.kind === 'manual_milestone' && item.inputType === 'boolean' && <label className="mt-3 flex items-center gap-2 text-xs text-stone-600"><input type="checkbox" checked={item.isCompleted === true} onChange={(event) => updateGoalItem(selected.goal, item.id, (current) => current.kind === 'manual_milestone' ? { ...current, isCompleted: event.target.checked, logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: new Date().toISOString(), value: event.target.checked }] } : current, '更新里程碑状态')} />已完成</label>}
              {result.kind === 'manual_milestone' && item.kind === 'manual_milestone' && item.inputType === 'numeric' && <div className="mt-3 grid max-w-xl gap-3 md:grid-cols-2"><label className="block text-xs text-stone-500">当前值<input key={`${item.id}-${selected.goal.updatedAt}`} type="number" defaultValue={item.currentValue ?? item.startValue ?? 0} onBlur={(event) => {
                const value = Number(event.target.value);
                if (value === (item.currentValue ?? item.startValue ?? 0) && !milestoneNotes[item.id]?.trim()) return;
                updateGoalItem(selected.goal, item.id, (current) => current.kind === 'manual_milestone' ? { ...current, currentValue: value, logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: new Date().toISOString(), value, note: milestoneNotes[item.id]?.trim() || undefined }] } : current, '更新里程碑数值');
                setMilestoneNotes((previous) => ({ ...previous, [item.id]: '' }));
              }} className="mt-1 w-full border-b border-stone-300 bg-transparent py-2 font-mono text-sm" /></label><label className="block text-xs text-stone-500">更新备注<input value={milestoneNotes[item.id] || ''} onChange={(event) => setMilestoneNotes((previous) => ({ ...previous, [item.id]: event.target.value }))} className="mt-1 w-full border-b border-stone-300 bg-transparent py-2 text-sm" /></label></div>}
              {result.kind === 'manual_milestone' && item.kind === 'manual_milestone' && item.inputType === 'stages' && item.stages?.map((stage) => <label key={stage.id} className="mt-2 flex items-center gap-2 text-xs text-stone-600"><input type="checkbox" checked={stage.isCompleted} onChange={(event) => updateGoalItem(selected.goal, item.id, (current) => current.kind === 'manual_milestone' ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id ? { ...entry, isCompleted: event.target.checked, completedAt: event.target.checked ? new Date().toISOString() : undefined } : entry) } : current, `更新阶段：${stage.title}`)} />{stage.title} <span className="text-stone-400">权重 {stage.weight}</span></label>)}
            </article>;
          })}</div>
          <section className="mt-5 border-t border-stone-200 pt-4"><h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">调整历史</h3>{selected.goal.adjustments.length ? <div className="mt-3 space-y-2">{[...selected.goal.adjustments].reverse().map((adjustment) => <p key={adjustment.id} className="text-xs text-stone-600"><time className="mr-3 text-stone-400">{new Date(adjustment.createdAt).toLocaleString()}</time>{adjustment.summary}{adjustment.reason && ` · ${adjustment.reason}`}</p>)}</div> : <p className="mt-3 text-xs text-stone-400">暂无调整记录</p>}</section>
        </section>
      </div>}
      <ConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)} onConfirm={() => {
        const target = pendingDelete;
        if (target) setGoalsV2((previous) => previous.map((goal) => goal.id === target.id ? { ...goal, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : goal));
        setPendingDelete(null);
      }} title="删除目标？" description="删除目标不会删除关联的时间记录、父待办和日课原数据。" confirmText="删除目标" />
    </main>
  );
};

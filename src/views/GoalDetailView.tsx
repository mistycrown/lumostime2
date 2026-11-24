/**
 * @file GoalDetailView.tsx
 * @input Goal container, unified evaluation, source data and shared update commands
 * @output Full-page goal detail with progress, evidence and history tabs
 * @pos View (Goal Detail)
 * @updated 2026-11-24: Replaces the modal goal detail with an editorial page.
 */
import React, { useState } from 'react';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import type { GoalItem, GoalV2, Log, TodoItem } from '../types';
import type { GoalEvaluation } from '../utils/goalEvaluation';
import { FeatureHint } from '../components/FeatureHint';
import { GOAL_CONTAINER_HINT, GOAL_ITEM_HINTS } from '../constants/goalHints';

interface Props {
  goal: GoalV2;
  evaluation: GoalEvaluation;
  scopeName: string;
  logs: Log[];
  todos: TodoItem[];
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAdjust: (patch: Partial<GoalV2>, type: GoalV2['adjustments'][number]['type'], summary: string) => void;
  onArchive: () => void;
  onUpdateItem: (itemId: string, transform: (item: GoalItem) => GoalItem, summary: string) => void;
  onToggleTodo: (todoId: string, completed: boolean) => void;
}
const tabs = ['推进项', '数据明细', '调整历史'] as const;
const kindNames: Record<GoalItem['kind'], string> = { log_metric: '记录统计', todo_project: '任务项目', habit_rate: '日课达成', manual_milestone: '手动里程碑' };

export const GoalDetailView: React.FC<Props> = ({ goal, evaluation, scopeName, logs, todos, onBack, onEdit, onDelete, onAdjust, onArchive, onUpdateItem, onToggleTodo }) => {
  const [tab, setTab] = useState<typeof tabs[number]>('推进项');
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const timestamp = () => new Date().toISOString();
  const unitValue = (item: GoalItem, value: number) => item.kind === 'log_metric' && item.metric.startsWith('duration_') ? `${(value / 3600).toFixed(1)}h` : `${Number(value.toFixed(2))}${item.kind === 'log_metric' ? item.attributeConfig?.unit || '' : item.kind === 'manual_milestone' ? item.unit || '' : ''}`;
  const setMilestone = (itemId: string, value: boolean) => onUpdateItem(itemId, (item) => item.kind === 'manual_milestone' ? { ...item, isCompleted: value, logs: [...(item.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value }] } : item, '更新里程碑状态');
  return <div id="goal-detail-content" className="h-full overflow-y-auto px-5 pb-28 pt-5 md:px-10 md:pt-8">
    <div className="mx-auto max-w-4xl">
      <div className="mb-7 flex items-center justify-between"><button type="button" onClick={onBack} aria-label="返回目标列表" className="flex items-center gap-2 text-xs text-stone-500"><ArrowLeft size={17} />Goals</button><div className="flex gap-4"><button type="button" onClick={onEdit} aria-label="编辑目标" className="p-1 text-stone-500"><Pencil size={17} /></button><button type="button" onClick={onDelete} aria-label="删除目标" className="p-1 text-stone-400"><Trash2 size={17} /></button></div></div>
      <header className="border-b border-stone-200 pb-6">
        <p className="mb-3 text-xs text-stone-400">{scopeName} · {goal.startDate} — {goal.endDate}</p>
        <h1 className="flex items-start gap-3 font-serif text-2xl font-semibold leading-snug text-stone-800 md:text-3xl"><span className="font-normal text-stone-400" aria-hidden="true">◌</span>{goal.title}</h1>
        {goal.motivation && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-stone-500">{goal.motivation}</p>}
        <div className="mt-5 flex items-center gap-4"><div className="h-1 flex-1 bg-stone-200"><div className="h-full bg-stone-600" style={{ width: `${evaluation.progress}%` }} /></div><strong className="font-mono text-sm text-stone-600">{evaluation.progress.toFixed(1)}%</strong><FeatureHint hintId="goal-container" title="目标与总进度" message={GOAL_CONTAINER_HINT} /></div>
      </header>
      <nav role="tablist" aria-label="目标详情分组" className="flex gap-7 border-b border-stone-200">{tabs.map((value) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`border-b-2 py-4 text-sm ${tab === value ? 'border-stone-700 text-stone-800' : 'border-transparent text-stone-400'}`}>{value}</button>)}</nav>
      {tab !== '调整历史' && <div role="tabpanel" className="divide-y divide-stone-200">{evaluation.items.map((result) => {
        const item = goal.items.find((entry) => entry.id === result.itemId);
        if (!item) return null;
        const details = result.details;
        return <article key={item.id} className="py-6">
          <div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="mb-1 text-[10px] tracking-widest text-stone-400">{kindNames[item.kind]}</p><h2 className="text-base font-semibold text-stone-700">{item.title}</h2></div><div className="flex items-center gap-3"><span className="font-mono text-xs text-stone-500">{result.progress.toFixed(1)}%</span><FeatureHint hintId={`goal-item-${item.kind}`} title={kindNames[item.kind]} message={GOAL_ITEM_HINTS[item.kind]} /></div></div>
          <p className="mt-2 text-xs text-stone-400">{unitValue(item, result.current)}{result.target !== undefined && ` / ${unitValue(item, result.target)}`} · 权重 {item.weight}</p>
          {tab === '推进项' && <>
            <div className="mb-4 mt-3 h-0.5 bg-stone-200"><div className="h-full bg-stone-500" style={{ width: `${result.progress}%` }} /></div>
            {item.kind === 'log_metric' && <div className="space-y-2 text-xs text-stone-500">{details.overlappingCheckpoints && <p className="text-amber-700">分段日期存在重叠，建议调整</p>}{item.metric === 'duration_limit' && <p>守约 {result.progress.toFixed(1)}% · 当前阶段消耗 {((details.waterLevel || 0) * 100).toFixed(0)}%{details.waterState === 'over_limit' ? ' · 已超标，正在扣分' : details.waterState === 'warning' ? ' · 接近上限' : ''}</p>}{details.checkpoints?.map((point) => <p key={point.id} className="flex flex-wrap justify-between gap-2"><span>{point.title}{point.isCurrent ? ' · 当前' : point.behind ? ' · 落后' : ''}</span><span>{unitValue(item, point.current)} / {unitValue(item, point.targetValue)}</span></p>)}{details.stages?.map((stage) => <p key={stage.id} className="flex flex-wrap justify-between gap-2"><span>{stage.title}{stage.id === details.currentStageId ? ' · 当前' : ''}</span><span>{unitValue(item, stage.used)} / {unitValue(item, stage.targetValue)} · {stage.score.toFixed(1)}%</span></p>)}</div>}
            {item.kind === 'todo_project' && <div className="space-y-2 text-sm text-stone-600">{item.mode === 'bound_parent_todo' && !details.parentTodoFound ? <button type="button" onClick={onEdit} className="text-xs text-amber-700">关联父待办已删除 · 重新绑定</button> : <><p className="text-xs text-stone-400">已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时</p>{todos.filter((todo) => details.leafTodoIds?.includes(todo.id)).map((todo) => <label key={todo.id} className="flex gap-3 py-1"><input type="checkbox" checked={Boolean(todo.isCompleted)} onChange={(event) => onToggleTodo(todo.id, event.target.checked)} /><span className={todo.isCompleted ? 'text-stone-400 line-through' : ''}>{todo.title}</span></label>)}</>}</div>}
            {item.kind === 'habit_rate' && <p className="text-xs text-stone-500">周期累计 {result.current}/{result.target} 次 · {details.notStarted ? '未开始' : `截至今日保持率 ${((details.keepRate || 0) * 100).toFixed(0)}%`}（目标 {item.targetRate * 100}%）</p>}
            {item.kind === 'manual_milestone' && item.inputType === 'boolean' && <label className="flex items-center gap-3 text-sm text-stone-600"><input type="checkbox" checked={item.isCompleted === true} onChange={(event) => setMilestone(item.id, event.target.checked)} />已完成</label>}
            {item.kind === 'manual_milestone' && item.inputType === 'stages' && <div className="space-y-3">{item.stages?.map((stage) => <label key={stage.id} className="flex items-start gap-3 text-sm text-stone-600"><input type="checkbox" checked={stage.isCompleted} onChange={(event) => { const completed = event.target.checked; onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id ? { ...entry, isCompleted: completed, completedAt: completed ? timestamp() : undefined } : entry), logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value: `${stage.title}：${completed ? '完成' : '取消完成'}` }] } : current, `更新阶段：${stage.title}`); }} /><span className="flex-1">{stage.title}<span className="ml-2 text-xs text-stone-400">权重 {stage.weight}{stage.dueDate && ` · ${stage.dueDate}`}</span>{stage.note && <span className="mt-1 block text-xs text-stone-400">{stage.note}</span>}</span></label>)}</div>}
            {item.kind === 'manual_milestone' && item.inputType === 'numeric' && <div className="flex flex-wrap items-end gap-4"><label className="text-xs text-stone-400">当前值{item.unit && `（${item.unit}）`}<input type="number" step="any" value={values[item.id] ?? item.currentValue ?? item.startValue ?? 0} onChange={(event) => setValues((previous) => ({ ...previous, [item.id]: event.target.value }))} className="mt-1 block w-28 border-b border-stone-300 bg-transparent py-2 text-sm text-stone-700" /></label><label className="min-w-36 flex-1 text-xs text-stone-400">备注<input value={notes[item.id] || ''} onChange={(event) => setNotes((previous) => ({ ...previous, [item.id]: event.target.value }))} className="mt-1 block w-full border-b border-stone-300 bg-transparent py-2 text-sm text-stone-700" /></label><button type="button" disabled={values[item.id] === '' || !Number.isFinite(Number(values[item.id] ?? item.currentValue))} onClick={() => { const value = Number(values[item.id] ?? item.currentValue ?? item.startValue ?? 0); if (!Number.isFinite(value)) return; onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, currentValue: value, logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value, note: notes[item.id] }] } : current, '更新里程碑数值'); setNotes((previous) => ({ ...previous, [item.id]: '' })); }} className="py-2 text-xs text-stone-600 disabled:opacity-40">更新数值</button></div>}
          </>}
          {tab === '数据明细' && <div className="mt-4 space-y-3 text-xs leading-6 text-stone-500">
            {item.kind === 'log_metric' && <>{details.stages?.map((stage) => <p key={stage.id}>{stage.title}：已用 {unitValue(item, stage.used)} / 上限 {unitValue(item, stage.targetValue)} · 守约得分 {stage.score.toFixed(1)}%</p>)}{logs.filter((log) => details.matchedLogIds?.includes(log.id)).map((log) => { const record = details.records?.find((entry) => entry.logId === log.id); return <div key={log.id} className="border-b border-stone-100 pb-2"><p>{new Date(log.startTime).toLocaleString()} · {log.title || log.note || '时间记录'}</p><p className="font-mono">{unitValue(item, item.metric === 'attribute_sum' ? record?.attributeValue || 0 : item.metric === 'duration_weighted' ? record?.weightedSeconds || 0 : item.metric === 'record_count' || item.metric === 'frequency_days' ? 1 : record?.overlapSeconds || 0)} · 专注度 {log.focusScore ?? '未填'}{item.metric === 'duration_weighted' && !log.focusScore ? ' · 缺少专注度，计为 0' : item.metric === 'attribute_sum' && record?.attributeValueState !== 'valid' ? ' · 未填数值，计为 0' : ''}</p></div>; })}{!details.matchedLogIds?.length && <p>当前统计区间暂无命中记录</p>}</>}
            {item.kind === 'todo_project' && <>{[...(details.leafTodoIds || []), ...(details.abandonedTodoIds || [])].map((id) => { const todo = todos.find((entry) => entry.id === id); return <p key={id}>{details.abandonedTodoIds?.includes(id) ? '已排除 · 已放弃' : todo?.isCompleted ? '已完成' : '未完成'} · {todo?.title || id}</p>; })}</>}
            {item.kind === 'habit_rate' && <><p>整个周期应打卡 {details.expected} 次，达到目标需 {result.target} 次。</p><div className="flex flex-wrap gap-1.5">{details.calendar?.map((day) => <span key={day.date} title={`${day.date} · ${day.completed ? '已打卡' : day.expected ? '待打卡' : '非计划日'}`} className={`flex h-7 w-7 items-center justify-center text-[10px] ${day.completed ? 'bg-stone-600 text-white' : day.expected ? 'bg-stone-200 text-stone-500' : 'text-stone-300'}`}>{day.date.slice(-2)}</span>)}</div></>}
            {item.kind === 'manual_milestone' && (item.logs?.length ? item.logs.map((log) => <p key={log.id}>{new Date(log.updatedAt).toLocaleString()} · {String(log.value)}{log.note && ` · ${log.note}`}</p>) : <p>暂无手动更新记录</p>)}
          </div>}
        </article>;
      })}</div>}
      {tab === '调整历史' && <section role="tabpanel" className="py-6">{goal.adjustments.length ? [...goal.adjustments].reverse().map((adjustment) => <div key={adjustment.id} className="border-b border-stone-200 py-4"><p className="text-[11px] text-stone-400">{new Date(adjustment.createdAt).toLocaleString()}</p><p className="mt-2 text-sm text-stone-600">{adjustment.summary}</p>{adjustment.reason && <p className="mt-2 text-xs text-stone-400">{adjustment.reason}</p>}</div>) : <p className="text-sm text-stone-400">暂无调整记录</p>}</section>}
      <footer className="mt-6 flex flex-wrap gap-x-6 gap-y-4 border-t border-stone-200 py-6 text-xs text-stone-500">
        {goal.status !== 'archived' && <><button type="button" onClick={() => onAdjust({ status: goal.status === 'paused' ? 'active' : 'paused' }, goal.status === 'paused' ? 'resume' : 'pause', goal.status === 'paused' ? '恢复目标' : '暂停目标')}>{goal.status === 'paused' ? '恢复' : '暂停'}</button>{goal.status === 'active' && <button type="button" onClick={() => onAdjust({ status: 'completed', completedAt: timestamp() }, 'complete', '手动提前结项')}>标记达成</button>}<button type="button" onClick={() => { const date = new Date(`${goal.endDate}T00:00:00`); date.setDate(date.getDate() + 7); onAdjust({ endDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, status: 'active', failedAt: undefined }, 'extend_deadline', '截止日延后一周'); }}>延期一周</button><button type="button" onClick={onArchive}>归档</button></>}
        {(goal.status === 'completed' || goal.status === 'failed' || goal.status === 'archived') && <button type="button" onClick={() => onAdjust({ status: 'active', completedAt: undefined, failedAt: undefined, archivedAt: undefined, outcomeBeforeArchive: undefined }, 'reopen', '重新开启目标')}>重新开启</button>}
      </footer>
    </div>
  </div>;
};

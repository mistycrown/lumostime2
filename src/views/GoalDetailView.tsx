/**
 * @file GoalDetailView.tsx
 * @input Goal container, unified evaluation and source data
 * @output Independent detail page with details, item evidence and progress contribution views
 * @pos View (Goal Detail)
 * @updated 2026-11-24: Matches the tag detail page structure and removes all goal history controls.
 */
import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { GoalItem, GoalV2, Log, TodoItem } from '../types';
import type { GoalEvaluation, GoalItemEvaluation } from '../utils/goalEvaluation';

interface Props {
  goal: GoalV2;
  evaluation: GoalEvaluation;
  scopeName: string;
  logs: Log[];
  todos: TodoItem[];
  onEdit: () => void;
  onEditItem: (itemId: string) => void;
  onDelete: () => void;
  onArchive: () => void;
  onUpdateItem: (itemId: string, transform: (item: GoalItem) => GoalItem) => void;
  onToggleTodo: (todoId: string, completed: boolean) => void;
}

type Tab = '细节' | '推进项' | '完成统计曲线';
const tabs: Tab[] = ['细节', '推进项', '完成统计曲线'];
const kindNames: Record<GoalItem['kind'], string> = {
  log_metric: '记录统计', todo_project: '任务项目', habit_rate: '日课达成', manual_milestone: '手动里程碑'
};

export const GoalDetailView: React.FC<Props> = ({ goal, evaluation, scopeName, logs, todos, onEdit, onEditItem, onDelete, onArchive, onUpdateItem, onToggleTodo }) => {
  const [tab, setTab] = useState<Tab>('细节');
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const timestamp = () => new Date().toISOString();
  const unitValue = (item: GoalItem, value: number) => item.kind === 'log_metric' && item.metric.startsWith('duration_')
    ? `${(value / 3600).toFixed(1)}h`
    : `${Number(value.toFixed(2))}${item.kind === 'log_metric' ? item.attributeConfig?.unit || '' : item.kind === 'manual_milestone' ? item.unit || '' : ''}`;
  const itemResults = goal.items.map((item) => ({ item, result: evaluation.items.find((entry) => entry.itemId === item.id) })).filter((entry) => entry.result);
  const totalWeight = itemResults.reduce((sum, entry) => sum + entry.item.weight, 0) || 1;

  const renderEvidence = (item: GoalItem, result: GoalItemEvaluation) => {
    const details = result.details;
    if (item.kind === 'log_metric') return <div className="mt-5 space-y-3 text-xs leading-6 text-stone-500">
      {details.overlappingCheckpoints && <p className="text-amber-700">分段日期存在重叠，建议调整。</p>}
      {item.metric === 'duration_limit' && <div className="border-l-2 border-stone-300 pl-3">当前阶段消耗 {unitValue(item, result.current)} / {unitValue(item, result.target || 0)}，守约 {result.progress.toFixed(1)}%；水位 {((details.waterLevel || 0) * 100).toFixed(0)}%{details.waterState === 'over_limit' ? '，已超标并扣分' : details.waterState === 'warning' ? '，接近上限' : ''}</div>}
      {details.checkpoints?.map((point) => <p key={point.id} className="flex justify-between gap-3"><span>{point.title}{point.isCurrent ? ' · 当前' : point.behind ? ' · 落后' : ''}</span><span>{unitValue(item, point.current)} / {unitValue(item, point.targetValue)}</span></p>)}
      {details.stages?.map((stage) => <p key={stage.id} className="flex justify-between gap-3"><span>{stage.title} · {stage.state === 'kept' ? '守住满分' : stage.state === 'over_limit' ? '超标扣分' : stage.state === 'not_started' ? '未开始' : '进行中'}</span><span>{unitValue(item, stage.used)} / {unitValue(item, stage.targetValue)} · {stage.score.toFixed(1)}%</span></p>)}
      {logs.filter((log) => details.matchedLogIds?.includes(log.id)).map((log) => {
        const record = details.records?.find((entry) => entry.logId === log.id);
        const value = item.metric === 'attribute_sum' ? record?.attributeValue || 0 : item.metric === 'duration_weighted' ? record?.weightedSeconds || 0 : item.metric === 'frequency_days' || item.metric === 'record_count' ? 1 : record?.overlapSeconds || 0;
        return <div key={log.id} className="border-t border-stone-100 pt-2"><p>{new Date(log.startTime).toLocaleString()} · {log.title || log.note || '时间记录'}</p><p className="font-mono">{unitValue(item, value)} · 专注度 {log.focusScore ?? '未填写'}{item.metric === 'duration_weighted' && !log.focusScore ? '，按 0 计入' : ''}{item.metric === 'attribute_sum' && record?.attributeValueState !== 'valid' ? '，未填数值，按 0 计入' : ''}</p></div>;
      })}
      {!details.matchedLogIds?.length && <p>当前统计区间暂无命中记录。</p>}
    </div>;
    if (item.kind === 'todo_project') return <div className="mt-5 space-y-2 text-sm text-stone-600">
      {item.mode === 'bound_parent_todo' && !details.parentTodoFound && <button type="button" onClick={() => onEditItem(item.id)} className="text-xs text-amber-700">关联父待办已删除 · 重新绑定</button>}
      {item.mode === 'bound_parent_todo' && details.parentTodoFound && <p className="text-xs text-stone-400">已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时</p>}
      {(details.leafTodoIds || []).map((id) => { const todo = todos.find((entry) => entry.id === id); return todo ? <label key={id} className="flex gap-3 py-1"><input type="checkbox" checked={Boolean(todo.isCompleted)} onChange={(event) => onToggleTodo(id, event.target.checked)} /><span className={todo.isCompleted ? 'text-stone-400 line-through' : ''}>{todo.title}</span></label> : null; })}
      {(details.abandonedTodoIds || []).map((id) => <p key={id} className="text-xs text-stone-400">已排除 · {todos.find((entry) => entry.id === id)?.title || id}</p>)}
    </div>;
    if (item.kind === 'habit_rate') return <div className="mt-5 space-y-3 text-xs text-stone-500"><p>周期累计 {result.current} / {result.target} 次 · 截至今日保持率 {details.notStarted ? '未开始' : `${((details.keepRate || 0) * 100).toFixed(0)}%`}（目标 {(item.targetRate * 100).toFixed(0)}%）</p><div className="flex flex-wrap gap-1">{details.calendar?.map((day) => <span key={day.date} title={`${day.date} · ${day.completed ? '已打卡' : day.expected ? '待打卡' : '非计划日'}`} className={`flex h-7 w-7 items-center justify-center text-[10px] ${day.completed ? 'bg-stone-600 text-white' : day.expected ? 'bg-stone-200 text-stone-500' : 'text-stone-300'}`}>{day.date.slice(-2)}</span>)}</div></div>;
    if (item.inputType === 'boolean') return <label className="mt-5 flex items-center gap-3 text-sm text-stone-600"><input type="checkbox" checked={item.isCompleted === true} onChange={(event) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, isCompleted: event.target.checked, logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value: event.target.checked }] } : current)} />已完成</label>;
    if (item.inputType === 'stages') return <div className="mt-5 space-y-3">{item.stages?.map((stage) => <label key={stage.id} className="flex items-start gap-3 text-sm text-stone-600"><input type="checkbox" checked={stage.isCompleted} onChange={(event) => { const completed = event.target.checked; onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id ? { ...entry, isCompleted: completed, completedAt: completed ? timestamp() : undefined } : entry), logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value: `${stage.title}: ${completed ? '完成' : '取消完成'}` }] } : current); }} /><span className="flex-1">{stage.title}<span className="ml-2 text-xs text-stone-400">权重 {stage.weight}{stage.dueDate && ` · ${stage.dueDate}`}</span>{stage.note && <span className="mt-1 block text-xs text-stone-400">{stage.note}</span>}</span></label>)}</div>;
    return <div className="mt-5 flex flex-wrap items-end gap-4"><label className="text-xs text-stone-400">当前值{item.unit && `（${item.unit}）`}<input type="number" step="any" value={values[item.id] ?? item.currentValue ?? item.startValue ?? 0} onChange={(event) => setValues((previous) => ({ ...previous, [item.id]: event.target.value }))} className="mt-1 block w-28 border-b border-stone-300 bg-transparent py-2 text-sm text-stone-700" /></label><label className="min-w-36 flex-1 text-xs text-stone-400">备注<input value={notes[item.id] || ''} onChange={(event) => setNotes((previous) => ({ ...previous, [item.id]: event.target.value }))} className="mt-1 block w-full border-b border-stone-300 bg-transparent py-2 text-sm text-stone-700" /></label><button type="button" onClick={() => { const value = Number(values[item.id] ?? item.currentValue ?? item.startValue ?? 0); if (!Number.isFinite(value)) return; onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, currentValue: value, logs: [...(current.logs || []), { id: crypto.randomUUID(), updatedAt: timestamp(), value, note: notes[item.id] }] } : current); setNotes((previous) => ({ ...previous, [item.id]: '' })); }} className="py-2 text-xs text-stone-600">更新数值</button></div>;
  };

  return <div id="goal-detail-content" className="desktop-reading-page h-full overflow-y-auto bg-[#faf9f6] px-7 pb-24 pt-4 no-scrollbar">
    <div className="mb-6 flex items-start justify-between gap-3"><div className="min-w-0"><h1 className="flex items-start gap-2 text-2xl font-bold text-stone-900"><span className="font-normal text-stone-300">◌</span>{goal.title}</h1><p className="ml-7 mt-1 flex flex-wrap gap-x-2 text-sm font-medium text-stone-400"><span>{scopeName}</span><span>{goal.startDate} – {goal.endDate}</span></p></div><div className="flex shrink-0 gap-3"><button type="button" onClick={onEdit} aria-label="编辑目标" className="p-1 text-stone-500"><Pencil size={17} /></button><button type="button" onClick={onDelete} aria-label="删除目标" className="p-1 text-stone-400"><Trash2 size={17} /></button></div></div>
    <div className="mb-8 flex gap-6 overflow-x-auto border-b border-stone-200 no-scrollbar" role="tablist" aria-label="目标详情分组">{tabs.map((value) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`whitespace-nowrap pb-3 text-sm font-serif transition-colors ${tab === value ? 'border-b-2 border-stone-900 font-bold text-stone-900' : 'text-stone-400 hover:text-stone-600'}`}>{value}</button>)}</div>
    {tab === '细节' && <section role="tabpanel" className="max-w-3xl divide-y divide-stone-200"><dl className="grid grid-cols-[minmax(6rem,9rem)_1fr] gap-y-5 py-5 text-sm"><dt className="text-stone-400">所属领域</dt><dd className="text-stone-700">{scopeName}</dd><dt className="text-stone-400">起止日期</dt><dd className="text-stone-700">{goal.startDate} – {goal.endDate}</dd><dt className="text-stone-400">状态</dt><dd className="text-stone-700">{{ active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' }[goal.status]}</dd><dt className="text-stone-400">总进度</dt><dd className="text-stone-700">{evaluation.progress.toFixed(1)}%</dd><dt className="text-stone-400">动机与成功标准</dt><dd className="whitespace-pre-wrap leading-7 text-stone-600">{goal.motivation || '未填写'}</dd></dl><div className="py-5"><div className="mb-2 flex justify-between text-xs text-stone-500"><span>整体完成度</span><span>{evaluation.progress.toFixed(1)}%</span></div><div className="h-1 bg-stone-200"><div className="h-full bg-stone-600" style={{ width: `${evaluation.progress}%` }} /></div></div><div className="flex gap-5 py-6 text-xs text-stone-500">{goal.status !== 'archived' && <button type="button" onClick={onArchive}>归档目标</button>}<button type="button" onClick={onDelete} className="text-stone-400">删除目标</button></div></section>}
    {tab === '推进项' && <section role="tabpanel" className="divide-y divide-stone-200">{itemResults.map(({ item, result }, index) => <article key={item.id} className="py-6"><div className="flex items-start justify-between gap-4"><div><p className="mb-1 text-[10px] tracking-widest text-stone-400">{String(index + 1).padStart(2, '0')} / {kindNames[item.kind]}</p><h2 className="text-base font-semibold text-stone-700">{item.title}</h2></div><span className="font-mono text-xs text-stone-500">{result!.progress.toFixed(1)}%</span></div><p className="mt-2 text-xs text-stone-400">{unitValue(item, result!.current)}{result!.target !== undefined && ` / ${unitValue(item, result!.target)}`} · 权重 {item.weight}</p><div className="mt-3 h-0.5 bg-stone-200"><div className="h-full bg-stone-500" style={{ width: `${Math.min(result!.progress, 100)}%` }} /></div>{renderEvidence(item, result!)}<button type="button" onClick={() => onEditItem(item.id)} className="mt-4 text-xs text-stone-400">编辑此推进项</button></article>)}</section>}
    {tab === '完成统计曲线' && <section role="tabpanel" className="max-w-4xl space-y-10"><div><h2 className="mb-5 text-sm font-semibold text-stone-700">推进项对总进度的贡献</h2><div className="space-y-5">{itemResults.map(({ item, result }) => { const contribution = Math.min(result!.progress, 100) * item.weight / totalWeight; return <div key={item.id}><div className="mb-1 flex justify-between gap-3 text-xs text-stone-500"><span>{item.title}</span><span>{contribution.toFixed(1)} / {evaluation.progress.toFixed(1)}%</span></div><div className="h-1 bg-stone-200"><div className="h-full bg-stone-600" style={{ width: `${Math.min(contribution, 100)}%` }} /></div></div>; })}</div></div><div><div className="mb-3 flex items-end justify-between"><h2 className="text-sm font-semibold text-stone-700">总体进度</h2><span className="font-mono text-sm text-stone-600">{evaluation.progress.toFixed(1)}%</span></div><svg role="img" aria-label="目标完成统计曲线" viewBox="0 0 600 180" className="block w-full overflow-visible"><line x1="24" y1="150" x2="580" y2="150" stroke="#d6d3d1" /><line x1="24" y1="20" x2="24" y2="150" stroke="#d6d3d1" /><line x1="24" y1="20" x2="580" y2="20" stroke="#e7e5e4" strokeDasharray="3 5" /><path d={`M24 150 L580 ${150 - evaluation.progress * 1.3}`} fill="none" stroke="#57534e" strokeWidth="2" /><circle cx="580" cy={150 - evaluation.progress * 1.3} r="5" fill="#57534e" /><text x="24" y="172" fontSize="10" fill="#a8a29e">{goal.startDate}</text><text x="580" y="172" textAnchor="end" fontSize="10" fill="#a8a29e">{goal.endDate}</text><text x="580" y={Math.max(14, 145 - evaluation.progress * 1.3)} textAnchor="end" fontSize="11" fill="#57534e">当前 {evaluation.progress.toFixed(1)}%</text></svg><p className="mt-3 text-xs text-stone-400">当前进度由推进项实时计算；历史进度快照尚未启用。</p></div></section>}
  </div>;
};

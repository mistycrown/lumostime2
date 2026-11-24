/**
 * @file GoalDetailView.tsx
 * @input Goal container, unified evaluation and source data
 * @output Independent goal detail with inline container editing and aggregated item visuals
 * @pos View (Goal Detail)
 * @updated 2026-11-24: Keeps goal edits in Details and summarizes source data instead of listing logs.
 */
import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { GoalItem, GoalV2, Scope, TodoItem } from '../types';
import type { GoalEvaluation, GoalItemEvaluation } from '../utils/goalEvaluation';
import { CustomSelect } from '../components/CustomSelect';
import { isGoalCalendarDate } from '../utils/goalValidation';

interface Props {
  goal: GoalV2;
  evaluation: GoalEvaluation;
  scopeName: string;
  scopes: Scope[];
  todos: TodoItem[];
  onEditItem: (itemId: string) => void;
  onUpdateGoal: (patch: Partial<GoalV2>) => void;
  onDelete: () => void;
  onArchive: () => void;
  onUpdateItem: (itemId: string, transform: (item: GoalItem) => GoalItem) => void;
  onToggleTodo: (todoId: string, completed: boolean) => void;
}

type Tab = '细节' | '推进项' | '完成统计曲线';
type GoalDetailDraft = Pick<GoalV2, 'title' | 'scopeId' | 'startDate' | 'endDate' | 'motivation'>;

const tabs: Tab[] = ['细节', '推进项', '完成统计曲线'];
const kindNames: Record<GoalItem['kind'], string> = {
  log_metric: '记录统计', todo_project: '任务项目', habit_rate: '日课达成', manual_milestone: '手动里程碑'
};
const fieldClass = 'w-full border-b border-stone-200 bg-transparent px-1 py-2 text-sm text-stone-800 outline-none transition-colors focus:border-stone-500';
const dateDigits = (value: string): string => value.replaceAll('-', '');
const calendarDate = (digits: string): string => `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
const round = (value: number): number => Number(value.toFixed(1));

const ProgressRing: React.FC<{ progress: number; label: string; size?: number }> = ({ progress, label, size = 58 }) => {
  const bounded = Math.max(0, Math.min(100, progress));
  const radius = 21;
  const circumference = radius * 2 * Math.PI;
  return <svg role="img" aria-label={`${label} ${bounded.toFixed(1)}%`} width={size} height={size} viewBox="0 0 48 48" className="shrink-0 -rotate-90">
    <circle cx="24" cy="24" r={radius} fill="none" stroke="#e7e5e4" strokeWidth="3" />
    <circle cx="24" cy="24" r={radius} fill="none" stroke="#57534e" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${circumference * bounded / 100} ${circumference}`} />
    <text x="24" y="25" textAnchor="middle" dominantBaseline="middle" transform="rotate(90 24 24)" className="fill-stone-700 font-mono text-[8px]">{Math.round(bounded)}%</text>
  </svg>;
};

const metricUnit = (item: Extract<GoalItem, { kind: 'log_metric' }>): string => (
  item.metric.startsWith('duration_') || item.metric === 'duration_limit' ? 'h'
    : item.metric === 'frequency_days' ? '天'
      : item.metric === 'record_count' ? '条'
        : item.attributeConfig?.unit || ''
);

const metricCurrent = (item: Extract<GoalItem, { kind: 'log_metric' }>, value: number): number => (
  item.metric.startsWith('duration_') || item.metric === 'duration_limit' ? value / 3600 : value
);

const MetricSummary: React.FC<{ item: Extract<GoalItem, { kind: 'log_metric' }>; result: GoalItemEvaluation }> = ({ item, result }) => {
  const buckets = result.details.buckets || [];
  const unit = metricUnit(item);
  const current = metricCurrent(item, result.current);
  const target = metricCurrent(item, result.target ?? item.targetValue);
  const maxValue = Math.max(1, ...buckets.map((bucket) => bucket.value));
  const matchedCount = result.details.matchedRecordCount || 0;
  const activeDays = result.details.activeDays || 0;

  return <div className="mt-5 border-y border-stone-100 py-4">
    <div className="flex items-center gap-4">
      <ProgressRing progress={result.progress} label={`${item.title}进度`} />
      <div className="min-w-0 flex-1">
        <p className="font-mono text-lg tabular-nums text-stone-800">{round(current)}{unit}<span className="text-sm text-stone-400"> / {round(target)}{unit}</span></p>
        <p className="mt-1 text-xs text-stone-400">汇总 {matchedCount} 条记录 · {activeDays} 个活跃日</p>
      </div>
    </div>
    {item.metric === 'duration_limit' ? <div className="mt-5 space-y-3" role="img" aria-label={`${item.title}各阶段消耗汇总`}>
      {(result.details.stages || []).map((stage) => <div key={stage.id} className="grid grid-cols-[minmax(3.5rem,auto)_1fr_auto] items-center gap-3">
        <span className="truncate text-[11px] text-stone-400">{stage.title}</span>
        <div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className={`h-full rounded-full ${stage.ratio > 1 ? 'bg-rose-500' : stage.ratio >= 0.8 ? 'bg-amber-500' : 'bg-stone-500'}`} style={{ width: `${Math.min(100, stage.ratio * 100)}%` }} /></div>
        <span className="font-mono text-[11px] text-stone-500">{round(stage.used / 3600)}/{round(stage.targetValue / 3600)}h</span>
      </div>)}
      <p className="text-xs text-stone-500">{result.details.waterState === 'over_limit' ? '当前阶段已超标，守约进度会扣分' : result.details.waterState === 'warning' ? '当前阶段已达到上限的 80%' : '当前阶段消耗正常'}</p>
    </div> : <div>
      <div role="img" aria-label={`${item.title}周期分段累计数据`} className="mt-5 grid h-16 items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
        {buckets.map((bucket, index) => <div key={`${bucket.startDate}-${index}`} title={`${bucket.startDate} · ${round(metricCurrent(item, bucket.value))}${unit}`} className="min-h-1 rounded-t-sm bg-stone-500/75" style={{ height: `${bucket.value > 0 ? Math.max(7, bucket.value / maxValue * 100) : 3}%` }} />)}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-stone-400"><span>{buckets[0]?.startDate}</span><span>{buckets.at(-1)?.startDate}</span></div>
    </div>}
    {item.metric === 'duration_weighted' && <p className="mt-3 text-[11px] text-stone-400">缺少专注度评分的记录按 0 计入有效时长。</p>}
    {item.metric === 'attribute_sum' && <p className="mt-3 text-[11px] text-stone-400">未填写或无效的属性值按 0 计入；图表按周期汇总。</p>}
    {result.details.missingAttributeValueCount ? <p className="mt-1 text-[11px] text-stone-400">{result.details.missingAttributeValueCount} 条记录缺少有效的数值属性。</p> : null}
    {result.details.checkpoints && result.details.checkpoints.length > 0 && <div className="mt-5 border-t border-stone-100 pt-4">
      <div className="flex items-center justify-between gap-3"><span className="text-xs text-stone-500">阶段完成节奏</span><span className="text-[11px] text-stone-400">{result.details.checkpoints.filter((checkpoint) => checkpoint.behind).length} 段落后</span></div>
      <div role="img" aria-label={`${item.title} ${result.details.checkpoints.length} 个阶段完成度`} className="mt-3 flex h-8 items-end gap-1.5">
        {result.details.checkpoints.map((checkpoint) => <div key={checkpoint.id} title={`${checkpoint.title} · ${round(checkpoint.progress)}%`} className={`min-w-1 flex-1 rounded-t-sm ${checkpoint.behind ? 'bg-amber-600/70' : 'bg-stone-500/70'}`} style={{ height: `${Math.max(8, Math.min(100, checkpoint.progress))}%` }} />)}
      </div>
    </div>}
  </div>;
};

const GoalDetailsEditor: React.FC<{
  draft: GoalDetailDraft;
  scopes: Scope[];
  error: string;
  onChange: (patch: Partial<GoalDetailDraft>) => void;
}> = ({ draft, scopes, error, onChange }) => {
  const startDigits = dateDigits(draft.startDate);
  const endDigits = dateDigits(draft.endDate);
  return <div className="divide-y divide-stone-200">
    <div className="grid gap-x-8 gap-y-5 py-5 sm:grid-cols-2">
      <label className="text-xs text-stone-500 sm:col-span-2">目标名称<input autoFocus value={draft.title} onChange={(event) => onChange({ title: event.target.value })} className={fieldClass} /></label>
      <div><label className="mb-1 block text-xs text-stone-500">所属领域</label><CustomSelect value={draft.scopeId} options={scopes.filter((scope) => !scope.isArchived).map((scope) => ({ value: scope.id, label: scope.name }))} onChange={(scopeId) => onChange({ scopeId })} ariaLabel="所属领域" /></div>
      <div className="hidden sm:block" />
      <label className="text-xs text-stone-500">开始日期<input inputMode="numeric" autoComplete="off" maxLength={8} placeholder="YYYYMMDD" value={startDigits} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); onChange({ startDate: digits }); }} className={fieldClass} /></label>
      <label className="text-xs text-stone-500">结束日期<input inputMode="numeric" autoComplete="off" maxLength={8} placeholder="YYYYMMDD" value={endDigits} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); onChange({ endDate: digits }); }} className={fieldClass} /></label>
      <label className="text-xs text-stone-500 sm:col-span-2">动机与成功标准<textarea rows={3} value={draft.motivation || ''} onChange={(event) => onChange({ motivation: event.target.value })} className={`${fieldClass} resize-y`} /></label>
    </div>
    {error && <p role="alert" className="py-3 text-sm text-rose-700">{error}</p>}
  </div>;
};

export const GoalDetailView: React.FC<Props> = ({ goal, evaluation, scopeName, scopes, todos, onEditItem, onUpdateGoal, onDelete, onArchive, onUpdateItem, onToggleTodo }) => {
  const [tab, setTab] = useState<Tab>('细节');
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [draft, setDraft] = useState<GoalDetailDraft>({ title: goal.title, scopeId: goal.scopeId, startDate: goal.startDate, endDate: goal.endDate, motivation: goal.motivation || '' });
  const [detailsError, setDetailsError] = useState('');
  const [expandedTodoItems, setExpandedTodoItems] = useState<Set<string>>(() => new Set());
  const [visibleItemCounts, setVisibleItemCounts] = useState<Record<string, number>>({});
  const timestamp = () => new Date().toISOString();
  const unitValue = (item: GoalItem, value: number) => item.kind === 'log_metric'
    ? `${round(metricCurrent(item, value))}${metricUnit(item)}`
    : `${round(value)}`;
  const itemResults = goal.items.map((item) => ({ item, result: evaluation.items.find((entry) => entry.itemId === item.id) })).filter((entry) => entry.result);
  const totalWeight = itemResults.reduce((sum, entry) => sum + entry.item.weight, 0) || 1;
  const contributionTotal = itemResults.reduce((sum, { item, result }) => sum + Math.min(100, result?.progress || 0) * item.weight / totalWeight, 0);

  const toggleTodoItemList = (itemId: string) => setExpandedTodoItems((previous) => {
    const next = new Set(previous);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    return next;
  });

  const saveDetails = () => {
    const startDigits = dateDigits(draft.startDate);
    const endDigits = dateDigits(draft.endDate);
    if (!draft.title.trim()) return setDetailsError('请填写目标名称');
    if (!scopes.some((scope) => scope.id === draft.scopeId && !scope.isArchived)) return setDetailsError('请选择有效的所属领域');
    if (startDigits.length !== 8 || endDigits.length !== 8 || !isGoalCalendarDate(calendarDate(startDigits)) || !isGoalCalendarDate(calendarDate(endDigits))) return setDetailsError('日期须为有效的 8 位 YYYYMMDD');
    const startDate = calendarDate(startDigits);
    const endDate = calendarDate(endDigits);
    if (endDate < startDate) return setDetailsError('结束日期不能早于开始日期');
    onUpdateGoal({ title: draft.title.trim(), scopeId: draft.scopeId, startDate, endDate, motivation: draft.motivation.trim() || undefined });
    setIsEditingDetails(false);
    setDetailsError('');
  };

  const beginDetailsEdit = () => {
    setDraft({ title: goal.title, scopeId: goal.scopeId, startDate: goal.startDate, endDate: goal.endDate, motivation: goal.motivation || '' });
    setDetailsError('');
    setIsEditingDetails(true);
    setTab('细节');
  };

  const cancelDetailsEdit = () => {
    setDraft({ title: goal.title, scopeId: goal.scopeId, startDate: goal.startDate, endDate: goal.endDate, motivation: goal.motivation || '' });
    setDetailsError('');
    setIsEditingDetails(false);
  };

  const renderTodoSummary = (item: Extract<GoalItem, { kind: 'todo_project' }>, result: GoalItemEvaluation) => {
    const details = result.details;
    const leafIds = details.leafTodoIds || [];
    const abandonedCount = details.abandonedTodoIds?.length || 0;
    const isExpanded = expandedTodoItems.has(item.id);
    const visibleCount = visibleItemCounts[item.id] || 12;
    const renderTodos = (ids: string[]) => ids.slice(0, visibleCount).map((id) => {
      const todo = todos.find((entry) => entry.id === id);
      return todo ? <label key={id} className="flex items-center gap-3 border-b border-stone-100 py-2 text-sm last:border-0">
        <input type="checkbox" checked={Boolean(todo.isCompleted)} onChange={(event) => onToggleTodo(id, event.target.checked)} />
        <span className={todo.isCompleted ? 'text-stone-400 line-through' : 'text-stone-600'}>{todo.title}</span>
      </label> : null;
    });
    if (item.mode === 'bound_parent_todo' && !details.parentTodoFound) return <div className="mt-5 border-y border-stone-100 py-4"><p className="text-sm text-amber-700">关联父待办已删除</p><button type="button" onClick={() => onEditItem(item.id)} className="mt-2 text-xs text-stone-500">重新绑定父待办</button></div>;

    return <div className="mt-5 border-y border-stone-100 py-4">
      <div className="flex items-center gap-4"><ProgressRing progress={result.progress} label={`${item.title}进度`} />
        <div className="min-w-0 flex-1"><p className="font-mono text-lg tabular-nums text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {result.target}</span></p>
          <div role="img" aria-label={`${result.current} 项已完成，${Math.max(0, (result.target || 0) - result.current)} 项待完成`} className="mt-2 flex h-2 overflow-hidden rounded-full bg-stone-100"><div className="bg-stone-600" style={{ width: `${Math.min(100, result.progress)}%` }} /><div className="bg-stone-300" style={{ width: `${Math.max(0, 100 - Math.min(100, result.progress))}%` }} /></div>
        </div>
      </div>
      {item.mode === 'bound_parent_todo' && <p className="mt-3 text-xs text-stone-400">项目已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时 · {abandonedCount} 项已排除</p>}
      {item.mode === 'bound_parent_todo' && leafIds.length + abandonedCount > 0 && <><button type="button" aria-expanded={isExpanded} onClick={() => toggleTodoItemList(item.id)} className="mt-3 text-xs text-stone-500">{isExpanded ? '收起任务清单' : `展开任务清单 · ${leafIds.length + abandonedCount} 项`}</button>{isExpanded && <div className="mt-2 max-h-60 overflow-y-auto pr-2">{renderTodos(leafIds)}{renderTodos(details.abandonedTodoIds || [])}{leafIds.length + abandonedCount > visibleCount && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: visibleCount + 12 }))} className="py-3 text-xs text-stone-500">再显示 12 项</button>}</div>}</>}
      {item.mode === 'filter_count' && result.details.checkpoints && result.details.checkpoints.length > 0 && <div role="img" aria-label={`${item.title}阶段完成度`} className="mt-4 flex h-8 items-end gap-1.5">{result.details.checkpoints.map((checkpoint) => <div key={checkpoint.id} title={`${checkpoint.title} · ${round(checkpoint.progress)}%`} className={`min-w-1 flex-1 rounded-t-sm ${checkpoint.behind ? 'bg-amber-600/70' : 'bg-stone-500/70'}`} style={{ height: `${Math.max(6, Math.min(100, checkpoint.progress))}%` }} />)}</div>}
    </div>;
  };

  const renderHabitSummary = (item: Extract<GoalItem, { kind: 'habit_rate' }>, result: GoalItemEvaluation) => {
    const details = result.details;
    const recentDays = (details.calendar || []).slice(-28);
    const weeks: Array<typeof recentDays> = [];
    for (let index = 0; index < recentDays.length; index += 7) weeks.push(recentDays.slice(index, index + 7));
    return <div className="mt-5 border-y border-stone-100 py-4">
      <div className="flex items-center gap-4"><ProgressRing progress={result.progress} label={`${item.title}周期累计进度`} /><div><p className="font-mono text-lg tabular-nums text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {result.target} 次</span></p><p className="mt-1 text-xs text-stone-400">截至今日保持率 {details.notStarted ? '未开始' : `${((details.keepRate || 0) * 100).toFixed(0)}%`} · 目标 {(item.targetRate * 100).toFixed(0)}%</p></div></div>
      <div className="mt-4 flex items-end gap-3" role="img" aria-label="日课近四周每周打卡保持率">{weeks.map((week, index) => { const expected = week.filter((day) => day.expected).length; const completed = week.filter((day) => day.expected && day.completed).length; const rate = expected ? completed / expected : 0; return <div key={index} className="flex flex-1 flex-col items-center gap-1"><div className="flex h-12 w-full items-end bg-stone-50"><div className="w-full bg-stone-500/75" style={{ height: `${Math.max(5, rate * 100)}%` }} title={`${completed}/${expected} 次`} /></div><span className="text-[10px] text-stone-400">周 {index + 1}</span></div>; })}</div>
      <div className="mt-4 grid grid-cols-7 gap-1.5" aria-label="最近 28 天打卡日历">{recentDays.map((day) => <span key={day.date} title={`${day.date} · ${day.completed ? '已打卡' : day.expected ? '待打卡' : '非计划日'}`} className={`aspect-square rounded-full ${day.completed ? 'bg-stone-700' : day.expected ? 'bg-stone-200' : 'bg-transparent'}`} />)}</div>
    </div>;
  };

  const renderMilestoneSummary = (item: Extract<GoalItem, { kind: 'manual_milestone' }>, result: GoalItemEvaluation) => {
    if (item.inputType === 'boolean') return <div className="mt-5 flex items-center gap-4 border-y border-stone-100 py-4"><ProgressRing progress={result.progress} label={`${item.title}进度`} /><label className="flex items-center gap-3 text-sm text-stone-600"><input type="checkbox" checked={item.isCompleted === true} onChange={(event) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, isCompleted: event.target.checked } : current)} />完成此成果</label></div>;
    const stages = item.stages || [];
    return <div className="mt-5 border-y border-stone-100 py-4"><div className="flex items-center gap-4"><ProgressRing progress={result.progress} label={`${item.title}阶段进度`} /><div><p className="font-mono text-lg text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {stages.length} 阶段</span></p><div role="img" aria-label={`${item.title}阶段权重进度`} className="mt-2 flex h-2 w-52 max-w-full gap-0.5 overflow-hidden rounded-full bg-stone-100">{stages.map((stage) => <span key={stage.id} title={`${stage.title} · 权重 ${stage.weight} · ${stage.isCompleted ? '已完成' : '待完成'}`} className={`h-full ${stage.isCompleted ? 'bg-stone-600' : 'bg-stone-200'}`} style={{ flex: stage.weight }} />)}</div></div></div>
      <div className="mt-4 divide-y divide-stone-100">{stages.slice(0, visibleItemCounts[item.id] || 12).map((stage) => <label key={stage.id} className="flex items-start gap-3 py-3 text-sm"><input className="mt-1" type="checkbox" checked={stage.isCompleted} onChange={(event) => { const completed = event.target.checked; onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id ? { ...entry, isCompleted: completed, completedAt: completed ? timestamp() : undefined } : entry) } : current); }} /><span className="min-w-0 flex-1 text-stone-600">{stage.title}<span className="ml-2 text-xs text-stone-400">权重 {stage.weight}{stage.dueDate && ` · ${stage.dueDate}`}</span>{stage.note && <span className="mt-1 block text-xs text-stone-400">{stage.note}</span>}</span><span className={`shrink-0 text-[10px] ${stage.isCompleted ? 'text-stone-500' : 'text-stone-300'}`}>{stage.isCompleted ? '已完成' : '待推进'}</span></label>)}{stages.length > (visibleItemCounts[item.id] || 12) && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: (previous[item.id] || 12) + 12 }))} className="py-3 text-xs text-stone-500">再显示 12 个阶段</button>}</div>
    </div>;
  };

  const renderEvidence = (item: GoalItem, result: GoalItemEvaluation) => {
    if (item.kind === 'log_metric') return <MetricSummary item={item} result={result} />;
    if (item.kind === 'todo_project') return renderTodoSummary(item, result);
    if (item.kind === 'habit_rate') return renderHabitSummary(item, result);
    return renderMilestoneSummary(item, result);
  };

  const contributionColors = ['bg-stone-700', 'bg-stone-500', 'bg-stone-400', 'bg-stone-300', 'bg-amber-600', 'bg-emerald-700', 'bg-sky-700', 'bg-rose-700'];

  return <div id="goal-detail-content" className="desktop-reading-page h-full overflow-y-auto bg-[#faf9f6] px-7 pb-12 pt-4 no-scrollbar">
    <div className="mb-6"><h1 className="flex items-start gap-2 text-2xl font-bold text-stone-900"><span className="font-normal text-stone-300">◌</span>{goal.title}</h1><p className="ml-7 mt-1 flex flex-wrap gap-x-2 text-sm font-medium text-stone-400"><span>{scopeName}</span><span>{goal.startDate} – {goal.endDate}</span></p></div>
    <div className="mb-8 flex gap-6 overflow-x-auto border-b border-stone-200 no-scrollbar" role="tablist" aria-label="目标详情分组">{tabs.map((value) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`whitespace-nowrap pb-3 text-sm font-serif transition-colors ${tab === value ? 'border-b-2 border-stone-900 font-bold text-stone-900' : 'text-stone-400 hover:text-stone-600'}`}>{value}</button>)}</div>

    {tab === '细节' && <section role="tabpanel" className="max-w-3xl">
      <div className="mb-7 flex items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">01 / Identity</p><h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">基本信息</h2></div>{!isEditingDetails && <button type="button" onClick={beginDetailsEdit} className="inline-flex items-center gap-2 px-2 py-2 text-xs text-stone-500 hover:text-stone-900"><Pencil size={14} />编辑</button>}</div>
      {isEditingDetails ? <>
        <GoalDetailsEditor draft={draft} scopes={scopes} error={detailsError} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
        <div className="flex justify-end gap-5 border-t border-stone-200 py-5 text-xs"><button type="button" onClick={cancelDetailsEdit} className="text-stone-500">取消</button><button type="button" onClick={saveDetails} className="font-semibold text-stone-900">保存细节</button></div>
      </> : <div className="divide-y divide-stone-200">
        <dl className="grid grid-cols-[minmax(6rem,9rem)_1fr] gap-y-5 py-5 text-sm"><dt className="text-stone-400">所属领域</dt><dd className="text-stone-700">{scopeName}</dd><dt className="text-stone-400">起止日期</dt><dd className="text-stone-700">{goal.startDate} – {goal.endDate}</dd><dt className="text-stone-400">状态</dt><dd className="text-stone-700">{{ active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' }[goal.status]}</dd><dt className="text-stone-400">动机与成功标准</dt><dd className="whitespace-pre-wrap leading-7 text-stone-600">{goal.motivation || '未填写'}</dd></dl>
        <div className="flex items-center gap-4 py-5"><ProgressRing progress={evaluation.progress} label="目标总进度" size={64} /><div className="min-w-0 flex-1"><div className="mb-2 flex justify-between text-xs text-stone-500"><span>总体完成度</span><span>{evaluation.progress.toFixed(1)}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-stone-200"><div className="h-full rounded-full bg-stone-600 transition-[width]" style={{ width: `${evaluation.progress}%` }} /></div></div></div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 py-6 text-xs text-stone-500">{goal.status !== 'archived' && <button type="button" onClick={onArchive}>归档目标</button>}<button type="button" onClick={onDelete} className="text-stone-400">删除目标</button></div>
      </div>}
    </section>}

    {tab === '推进项' && <section role="tabpanel" className="divide-y divide-stone-200">{itemResults.map(({ item, result }, index) => <article key={item.id} className="py-6">
      <div className="flex items-center gap-4"><ProgressRing progress={result!.progress} label={`${item.title}进度`} size={64} /><div className="min-w-0 flex-1"><p className="mb-1 text-[10px] tracking-widest text-stone-400">{String(index + 1).padStart(2, '0')} / {kindNames[item.kind]} · 权重 {item.weight}</p><h2 className="text-base font-semibold text-stone-800">{item.title}</h2><p className="mt-1 font-mono text-sm tabular-nums text-stone-500">{unitValue(item, result!.current)}{result!.target !== undefined && ` / ${unitValue(item, result!.target)}`}</p></div><button type="button" onClick={() => onEditItem(item.id)} aria-label={`编辑推进项：${item.title}`} className="shrink-0 p-2 text-stone-400 hover:text-stone-800"><Pencil size={15} /></button></div>
      {renderEvidence(item, result!)}
    </article>)}</section>}

    {tab === '完成统计曲线' && <section role="tabpanel" className="max-w-4xl space-y-10">
      <div><div className="mb-5 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">02 / Contribution</p><h2 className="mt-1 text-xl font-semibold text-stone-900">推进项对总进度的贡献</h2></div><span className="font-mono text-sm text-stone-500">{evaluation.progress.toFixed(1)}%</span></div>
        <div role="img" aria-label={`总体进度贡献分布，总进度 ${evaluation.progress.toFixed(1)}%`} className="flex h-4 overflow-hidden rounded-full bg-stone-100">{itemResults.map(({ item, result }, index) => { const contribution = Math.min(result!.progress, 100) * item.weight / totalWeight; return <span key={item.id} title={`${item.title} · 贡献 ${contribution.toFixed(1)}%`} className={`${contributionColors[index % contributionColors.length]} h-full`} style={{ width: `${contributionTotal ? contribution / contributionTotal * 100 : 0}%` }} />; })}</div>
        <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">{itemResults.map(({ item, result }, index) => { const contribution = Math.min(result!.progress, 100) * item.weight / totalWeight; return <div key={item.id} className="flex min-w-0 items-center gap-3"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${contributionColors[index % contributionColors.length]}`} /><div className="min-w-0 flex-1"><p className="truncate text-sm text-stone-700">{item.title}</p><div className="mt-1 h-1 overflow-hidden rounded-full bg-stone-100"><div className={`h-full ${contributionColors[index % contributionColors.length]}`} style={{ width: `${result!.progress}%` }} /></div></div><span className="font-mono text-xs tabular-nums text-stone-500">{contribution.toFixed(1)}%</span></div>; })}</div>
      </div>
      <div><div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">03 / Period summary</p><h2 className="mt-1 text-xl font-semibold text-stone-900">周期推进汇总</h2></div><span className="text-xs text-stone-400">{goal.startDate} – {goal.endDate}</span></div><p className="text-xs text-stone-400">按推进项已记录的数据汇总。系统没有保存的历史快照不会补画成历史进度。</p><div className="mt-5 grid gap-4 sm:grid-cols-2">{itemResults.map(({ item, result }) => <div key={item.id} className="flex min-w-0 items-center gap-3 border-t border-stone-200 py-3"><ProgressRing progress={result!.progress} label={`${item.title}周期进度`} size={48} /><div className="min-w-0"><p className="truncate text-xs text-stone-700">{item.title}</p><p className="mt-1 font-mono text-xs text-stone-400">{result!.progress.toFixed(1)}% · 权重 {item.weight}</p></div></div>)}</div></div>
    </section>}
  </div>;
};

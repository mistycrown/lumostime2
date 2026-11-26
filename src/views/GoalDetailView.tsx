/**
 * @file GoalDetailView.tsx
 * @input Goal container, unified evaluation and source data
 * @output Independent goal detail with always-editable container fields and aggregated item visuals
 * @pos View (Goal Detail)
 * @updated 2026-11-24: Adds blur-save goal fields, themed goal charts and aggregate progress layouts.
 * @updated 2026-11-25: Applies the appearance swatches to progress graphics.
 * @updated 2026-11-26: Aligns contribution charts to a shared scale, compacts habit heatmap cells, and reorganizes detail sections.
 */
import React, { useEffect, useState } from 'react';
import { Palette, Pencil } from 'lucide-react';
import type { ActivityStatisticPaletteId, GoalItem, GoalV2, Scope, TodoItem } from '../types';
import type { GoalEvaluation, GoalItemEvaluation } from '../utils/goalEvaluation';
import { CustomSelect } from '../components/CustomSelect';
import { ChartPaletteSelector } from '../components/ChartPaletteSelector';
import { GoalCheckbox } from '../components/GoalCheckbox';
import { COLOR_OPTIONS } from '../constants';
import { useCustomColors } from '../hooks/useCustomColors';
import { isStoredColorSelected } from '../utils/colorUtils';
import { useChartPaletteSequences } from '../hooks/useChartPaletteSequences';
import { useSponsorshipUnlocked } from '../hooks/useSponsorshipUnlocked';
import { getChartPalette } from '../utils/chartPalette';
import { isGoalCalendarDate } from '../utils/goalValidation';
import { getGoalProgressColor, getSelectedGoalProgressColor, softenGoalProgressColor } from '../utils/goalProgressColor';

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

type Tab = '细节' | '推进项' | '进度构成';
type GoalDetailDraft = Pick<GoalV2, 'title' | 'scopeId' | 'startDate' | 'endDate' | 'motivation'>;

const tabs: Tab[] = ['细节', '推进项', '进度构成'];
const kindNames: Record<GoalItem['kind'], string> = {
  log_metric: '记录统计', todo_project: '任务项目', habit_rate: '日课达成', manual_milestone: '手动里程碑'
};
const fieldClass = 'w-full border-b border-stone-200 bg-transparent px-1 py-2 text-sm text-stone-800 outline-none transition-colors focus:border-stone-500';
const dateDigits = (value: string): string => value.replaceAll('-', '');
const calendarDate = (digits: string): string => `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
const round = (value: number): number => Number(value.toFixed(1));
const completionDateLabel = (timestamp?: string): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return '完成于 ' + year + '-' + month + '-' + day;
};
const dateOrdinal = (value: string): number => {
  const [year, month, day] = value.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};
const localDateKey = (date: Date): string => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const metricUnit = (item: Extract<GoalItem, { kind: 'log_metric' }>): string => (
  item.metric.startsWith('duration_') || item.metric === 'duration_limit' ? 'h'
    : item.metric === 'frequency_days' ? '天'
      : item.metric === 'record_count' ? '条'
        : item.attributeConfig?.unit || ''
);

const metricCurrent = (item: Extract<GoalItem, { kind: 'log_metric' }>, value: number): number => (
  item.metric.startsWith('duration_') || item.metric === 'duration_limit' ? value / 3600 : value
);
const unitValue = (item: GoalItem, value: number): string => item.kind === 'log_metric'
  ? `${round(metricCurrent(item, value))}${metricUnit(item)}`
  : `${round(value)}`;

const checkpointTarget = (item: Extract<GoalItem, { kind: 'log_metric' }>, startDate: string, endDate: string, goal: GoalV2): number => {
  const itemStart = item.startDate || goal.startDate;
  const itemEnd = item.endDate || goal.endDate;
  const fullDays = Math.max(1, dateOrdinal(itemEnd) - dateOrdinal(itemStart) + 1);
  const stageDays = Math.max(1, dateOrdinal(endDate) - dateOrdinal(startDate) + 1);
  return item.targetValue * stageDays / fullDays;
};

const MetricSummary: React.FC<{ item: Extract<GoalItem, { kind: 'log_metric' }>; result: GoalItemEvaluation; colors: string[]; goal: GoalV2 }> = ({ item, result, colors, goal }) => {
  const buckets = result.details.buckets || [];
  const unit = metricUnit(item);
  const current = metricCurrent(item, result.current);
  const target = metricCurrent(item, result.target ?? item.targetValue);
  const maxValue = Math.max(1, ...buckets.map((bucket) => bucket.value));
  const matchedCount = result.details.matchedRecordCount || 0;
  return <div className="mt-5 border-y border-stone-100 py-4">
    <p className="text-xs text-stone-400">汇总 {matchedCount} 条记录{result.details.activeDays ? ` · ${result.details.activeDays} 个活跃日` : ''}</p>
    {item.metric === 'duration_limit' ? <div className="mt-5 space-y-3" role="img" aria-label={`${item.title}各阶段消耗汇总`}>
      {(result.details.stages || []).map((stage) => <div key={stage.id} className="space-y-1.5">
        <div className="flex items-center justify-between gap-3 text-[11px]"><span className="truncate text-stone-500">{stage.title}</span><span className="font-mono text-stone-600">{round(stage.used / 3600)} / {round(stage.targetValue / 3600)}h</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, stage.ratio * 100)}%`, backgroundColor: stage.ratio > 1 ? '#b45353' : stage.ratio >= 0.8 ? '#c28a42' : colors[0] }} /></div>
      </div>)}
      <p className="text-[11px] text-stone-400">{result.details.waterState === 'over_limit' ? '已超出本阶段时长上限，目标进度会相应降低' : result.details.waterState === 'warning' ? '已用时长接近本阶段上限' : '本阶段已用时长未达到上限的 80%'}</p>
    </div> : <div>
      {result.details.checkpoints?.length ? <div className="mt-5 space-y-3" role="img" aria-label={`${item.title}分阶段配额完成情况`}>
        {result.details.checkpoints.map((checkpoint, index) => { const stageTarget = checkpointTarget(item, checkpoint.startDate, checkpoint.endDate, goal); return <div key={checkpoint.id} className="space-y-1.5">
          <div className="flex justify-between gap-3 text-[11px]"><span className="truncate text-stone-500">{checkpoint.title} · {checkpoint.startDate} – {checkpoint.endDate}</span><span className="shrink-0 font-mono text-stone-500">{round(metricCurrent(item, checkpoint.current))} / {round(metricCurrent(item, stageTarget))}{unit}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, stageTarget > 0 ? checkpoint.current / stageTarget * 100 : 0)}%`, backgroundColor: colors[index % colors.length] }} /></div>
        </div>; })}
      </div> : <div>
        <div role="img" aria-label={`${item.title}周期分段累计数据`} className="mt-5 grid h-16 items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
          {buckets.map((bucket, index) => <div key={`${bucket.startDate}-${index}`} title={`${bucket.startDate} · ${round(metricCurrent(item, bucket.value))}${unit}`} className="min-h-1 rounded-t-sm" style={{ height: `${bucket.value > 0 ? Math.max(7, bucket.value / maxValue * 100) : 3}%`, backgroundColor: colors[index % colors.length] }} />)}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-stone-400"><span>{buckets[0]?.startDate}</span><span>{buckets.at(-1)?.startDate}</span></div>
      </div>}
    </div>}
    {item.metric === 'duration_weighted' && <p className="mt-3 text-[11px] text-stone-400">缺少专注度评分的记录按 0 计入有效时长。</p>}
    {item.metric === 'attribute_sum' && <p className="mt-3 text-[11px] text-stone-400">未填写或无效的属性值按 0 计入；图表按周期汇总。</p>}
    {result.details.missingAttributeValueCount ? <p className="mt-1 text-[11px] text-stone-400">{result.details.missingAttributeValueCount} 条记录缺少有效的数值属性。</p> : null}
  </div>;
};

const GoalDetailsEditor: React.FC<{
  draft: GoalDetailDraft;
  scopes: Scope[];
  error: string;
  onChange: (patch: Partial<GoalDetailDraft>) => void;
  onSelectChange: (patch: Partial<GoalDetailDraft>) => void;
  onBlur: () => void;
}> = ({ draft, scopes, error, onChange, onSelectChange, onBlur }) => {
  const startDigits = dateDigits(draft.startDate);
  const endDigits = dateDigits(draft.endDate);
  return <div className="divide-y divide-stone-200">
    <div className="grid gap-x-8 gap-y-5 py-5 sm:grid-cols-2">
      <label className="text-xs text-stone-500 sm:col-span-2">目标名称<input value={draft.title} onChange={(event) => onChange({ title: event.target.value })} onBlur={onBlur} className={fieldClass} /></label>
      <div><label className="mb-1 block text-xs text-stone-500">所属领域</label><CustomSelect value={draft.scopeId} options={scopes.filter((scope) => !scope.isArchived).map((scope) => ({ value: scope.id, label: scope.name }))} onChange={(scopeId) => onSelectChange({ scopeId })} ariaLabel="所属领域" /></div>
      <div className="hidden sm:block" />
      <label className="text-xs text-stone-500">开始日期<input inputMode="numeric" autoComplete="off" maxLength={8} placeholder="YYYYMMDD" value={startDigits} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); onChange({ startDate: digits }); }} onBlur={onBlur} className={fieldClass} /></label>
      <label className="text-xs text-stone-500">结束日期<input inputMode="numeric" autoComplete="off" maxLength={8} placeholder="YYYYMMDD" value={endDigits} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); onChange({ endDate: digits }); }} onBlur={onBlur} className={fieldClass} /></label>
      <label className="text-xs text-stone-500 sm:col-span-2">动机与成功标准<textarea rows={3} value={draft.motivation || ''} onChange={(event) => onChange({ motivation: event.target.value })} onBlur={onBlur} className={`${fieldClass} resize-y`} /></label>
    </div>
    {error && <p role="alert" className="py-3 text-sm text-rose-700">{error}</p>}
  </div>;
};

export const GoalDetailView: React.FC<Props> = ({ goal, evaluation, scopeName, scopes, todos, onEditItem, onUpdateGoal, onDelete, onArchive, onUpdateItem, onToggleTodo }) => {
  const [tab, setTab] = useState<Tab>('细节');
  const [draft, setDraft] = useState<GoalDetailDraft>({ title: goal.title, scopeId: goal.scopeId, startDate: dateDigits(goal.startDate), endDate: dateDigits(goal.endDate), motivation: goal.motivation || '' });
  const [detailsError, setDetailsError] = useState('');
  const [expandedTodoItems, setExpandedTodoItems] = useState<Set<string>>(() => new Set());
  const [visibleItemCounts, setVisibleItemCounts] = useState<Record<string, number>>({});
  useEffect(() => setDraft({ title: goal.title, scopeId: goal.scopeId, startDate: dateDigits(goal.startDate), endDate: dateDigits(goal.endDate), motivation: goal.motivation || '' }), [goal.endDate, goal.motivation, goal.scopeId, goal.startDate, goal.title]);
  const customColors = useCustomColors();
  const customSequences = useChartPaletteSequences();
  const isSponsorshipUnlocked = useSponsorshipUnlocked();
  const effectivePaletteId = isSponsorshipUnlocked ? (goal.statisticPalette || 'theme') : 'default';
  const chartPalette = getChartPalette(effectivePaletteId, customSequences);
  const timestamp = () => new Date().toISOString();
  const itemResults = goal.items.flatMap((item) => {
    const result = evaluation.items.find((entry) => entry.itemId === item.id);
    return result ? [{ item, result }] : [];
  });
  const totalWeight = itemResults.reduce((sum, { item }) => sum + Math.max(0, item.weight), 0) || 1;

  const toggleTodoItemList = (itemId: string) => setExpandedTodoItems((previous) => {
    const next = new Set(previous);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    return next;
  });

  const saveDetails = (candidate: GoalDetailDraft = draft) => {
    const startDigits = dateDigits(candidate.startDate);
    const endDigits = dateDigits(candidate.endDate);
    if (!candidate.title.trim()) return setDetailsError('请填写目标名称');
    if (!scopes.some((scope) => scope.id === candidate.scopeId && !scope.isArchived)) return setDetailsError('请选择有效的所属领域');
    if (startDigits.length !== 8 || endDigits.length !== 8 || !isGoalCalendarDate(calendarDate(startDigits)) || !isGoalCalendarDate(calendarDate(endDigits))) return setDetailsError('日期须为有效的 8 位 YYYYMMDD');
    const startDate = calendarDate(startDigits);
    const endDate = calendarDate(endDigits);
    if (endDate < startDate) return setDetailsError('结束日期不能早于开始日期');
    const normalizedDraft = { title: candidate.title.trim(), scopeId: candidate.scopeId, startDate, endDate, motivation: candidate.motivation.trim() || '' };
    onUpdateGoal({ ...normalizedDraft, motivation: normalizedDraft.motivation || undefined });
    setDraft(normalizedDraft);
    setDetailsError('');
  };

  const getItemColor = (index: number) => chartPalette.colors[index % chartPalette.colors.length] || chartPalette.accent;

  const renderTodoSummary = (item: Extract<GoalItem, { kind: 'todo_project' }>, result: GoalItemEvaluation, color: string) => {
    const details = result.details;
    const leafIds = details.leafTodoIds || [];
    const abandonedCount = details.abandonedTodoIds?.length || 0;
    const isExpanded = expandedTodoItems.has(item.id);
    const visibleCount = visibleItemCounts[item.id] || 12;
    const renderTodos = (ids: string[]) => ids.slice(0, visibleCount).map((id) => {
      const todo = todos.find((entry) => entry.id === id);
      return todo ? <div key={id} className="flex items-center gap-3 border-b border-stone-100 py-2 text-sm last:border-0">
        <GoalCheckbox color={color} checked={Boolean(todo.isCompleted)} onChange={(checked) => onToggleTodo(id, checked)} label={`完成待办：${todo.title}`} />
        <span className={todo.isCompleted ? 'text-stone-400 line-through' : 'text-stone-600'}>{todo.title}</span>
      </div> : null;
    });
    if (item.mode === 'bound_parent_todo' && !details.parentTodoFound) return <div className="mt-5 border-y border-stone-100 py-4"><p className="text-sm text-amber-700">关联父待办已删除</p><button type="button" onClick={() => onEditItem(item.id)} className="mt-2 text-xs text-stone-500">重新绑定父待办</button></div>;

    return <div className="mt-5 border-y border-stone-100 py-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1"><p className="font-mono text-lg tabular-nums text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {result.target}</span></p>
          <div role="img" aria-label={`${result.current} 项已完成，${Math.max(0, (result.target || 0) - result.current)} 项待完成`} className="mt-2 flex h-2 overflow-hidden rounded-full bg-stone-100"><div style={{ backgroundColor: color, width: `${Math.min(100, result.progress)}%` }} /><div className="bg-stone-300" style={{ width: `${Math.max(0, 100 - Math.min(100, result.progress))}%` }} /></div>
        </div>
      </div>
      {item.mode === 'bound_parent_todo' && <p className="mt-3 text-xs text-stone-400">项目已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时 · {abandonedCount} 项已排除</p>}
      {item.mode === 'bound_parent_todo' && leafIds.length + abandonedCount > 0 && <><button type="button" aria-expanded={isExpanded} onClick={() => toggleTodoItemList(item.id)} className="mt-3 text-xs text-stone-500">{isExpanded ? '收起任务清单' : `展开任务清单 · ${leafIds.length + abandonedCount} 项`}</button>{isExpanded && <div className="mt-2 max-h-60 overflow-y-auto pr-2">{renderTodos(leafIds)}{renderTodos(details.abandonedTodoIds || [])}{leafIds.length + abandonedCount > visibleCount && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: visibleCount + 12 }))} className="py-3 text-xs text-stone-500">再显示 12 项</button>}</div>}</>}
      {item.mode === 'filter_count' && result.details.checkpoints && result.details.checkpoints.length > 0 && <div role="img" aria-label={`${item.title}阶段完成度`} className="mt-4 flex h-8 items-end gap-1.5">{result.details.checkpoints.map((checkpoint) => <div key={checkpoint.id} title={`${checkpoint.title} · ${round(checkpoint.progress)}%`} className={`min-w-1 flex-1 rounded-t-sm ${checkpoint.behind ? 'bg-amber-600/70' : 'bg-stone-500/70'}`} style={{ height: `${Math.max(6, Math.min(100, checkpoint.progress))}%` }} />)}</div>}
    </div>;
  };

  const renderHabitSummary = (item: Extract<GoalItem, { kind: 'habit_rate' }>, result: GoalItemEvaluation, color: string) => {
    const details = result.details;
    const recentDays = (details.calendar || []).slice(-28);
    const weeks: Array<typeof recentDays> = [];
    if (recentDays.length) {
      const first = new Date(recentDays[0].date + 'T00:00:00');
      const last = new Date(recentDays[recentDays.length - 1].date + 'T00:00:00');
      const cursor = new Date(first.getFullYear(), first.getMonth(), first.getDate() - ((first.getDay() + 6) % 7));
      while (cursor <= last) {
        const weekStart = localDateKey(cursor);
        const weekEndDate = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 6);
        const weekEnd = localDateKey(weekEndDate);
        weeks.push(recentDays.filter((day) => day.date >= weekStart && day.date <= weekEnd));
        cursor.setDate(cursor.getDate() + 7);
      }
    }
    return <div className="mt-5 border-y border-stone-100 py-4">
      <div className="flex items-baseline justify-between gap-3"><p className="font-mono text-lg tabular-nums text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {result.target} 次</span></p><span className="text-xs text-stone-500">保持 {details.notStarted ? '未开始' : `${((details.keepRate || 0) * 100).toFixed(0)}%`} · 目标 {(item.targetRate * 100).toFixed(0)}%</span></div>
      <p className="mt-2 text-[11px] text-stone-400">每周约 {details.weeklyExpected || 0} 次 · 每月约 {details.monthlyExpected || 0} 次</p>
      <div className="mt-4 space-y-2" aria-label="日课每周打卡统计">{weeks.map((week, index) => { const expected = week.filter((day) => day.expected).length; const completed = week.filter((day) => day.expected && day.completed).length; const rate = expected ? completed / expected : 0; return <div key={week[0]?.date || index} className="grid grid-cols-[5rem_1fr_3.5rem] items-center gap-3 text-xs"><span className="text-stone-400">{week[0]?.date.slice(5)} 周</span><div className="h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ backgroundColor: color, width: `${rate * 100}%` }} /></div><span className="text-right font-mono tabular-nums text-stone-500">{completed}/{expected}</span></div>; })}</div>
      <div className="mt-4 grid w-fit max-w-full grid-cols-7 gap-1" role="img" aria-label={`最近 ${recentDays.length} 天的日课打卡情况`}>{recentDays.map((day) => <span key={day.date} title={`${day.date} · ${day.completed ? '已打卡' : day.expected ? '待打卡' : '非计划日'}`} style={{ backgroundColor: day.completed ? color : undefined }} className={`h-5 w-5 shrink-0 rounded-sm ${day.completed ? 'bg-stone-700' : day.expected ? 'bg-stone-200' : 'bg-transparent'}`} />)}</div>
    </div>;
  };

  const renderMilestoneSummary = (item: Extract<GoalItem, { kind: 'manual_milestone' }>, result: GoalItemEvaluation, color: string) => {
    if (item.inputType === 'boolean') return <div className="mt-5 flex items-center gap-3 border-y border-stone-100 py-4"><GoalCheckbox color={color} checked={item.isCompleted === true} onChange={(checked) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, isCompleted: checked, completedAt: checked ? timestamp() : undefined } : current)} label="完成此成果" /><span className="text-sm text-stone-600">完成此成果{item.isCompleted && item.completedAt && <span className="ml-2 text-xs text-stone-400">{completionDateLabel(item.completedAt)}</span>}</span></div>;
    const stages = item.stages || [];
    return <div className="mt-5 border-y border-stone-100 py-4"><div><p className="font-mono text-lg text-stone-800">{result.current}<span className="text-sm text-stone-400"> / {stages.length} 阶段</span></p><div role="img" aria-label={`${item.title}阶段权重进度`} className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-stone-100">{stages.map((stage) => <span key={stage.id} title={`${stage.title} · 权重 ${stage.weight} · ${stage.isCompleted ? '已完成' : '待完成'}`} className={`h-full ${stage.isCompleted ? 'bg-stone-600' : 'bg-stone-200'}`} style={{ flex: stage.weight, backgroundColor: stage.isCompleted ? color : undefined }} />)}</div></div>
      <div className="mt-4 divide-y divide-stone-100">{stages.slice(0, visibleItemCounts[item.id] || 12).map((stage) => <div key={stage.id} className="flex items-start gap-3 py-3 text-sm"><GoalCheckbox color={color} className="mt-0.5" checked={stage.isCompleted} onChange={(completed) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id ? { ...entry, isCompleted: completed, completedAt: completed ? timestamp() : undefined } : entry) } : current)} label={`完成阶段：${stage.title}`} /><span className="min-w-0 flex-1 text-stone-600">{stage.title}<span className="ml-2 text-xs text-stone-400">权重 {stage.weight}{stage.isCompleted && completionDateLabel(stage.completedAt) && ' · ' + completionDateLabel(stage.completedAt)}</span>{stage.note && <span className="mt-1 block text-xs text-stone-400">{stage.note}</span>}</span><span className={`shrink-0 text-[10px] ${stage.isCompleted ? 'text-stone-500' : 'text-stone-300'}`}>{stage.isCompleted ? '已完成' : '待推进'}</span></div>)}{stages.length > (visibleItemCounts[item.id] || 12) && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: (previous[item.id] || 12) + 12 }))} className="py-3 text-xs text-stone-500">再显示 12 个阶段</button>}</div>
    </div>;
  };

  const renderEvidence = (item: GoalItem, result: GoalItemEvaluation, color: string) => {
    if (item.kind === 'log_metric') return <MetricSummary item={item} result={result} colors={chartPalette.colors} goal={goal} />;
    if (item.kind === 'todo_project') return renderTodoSummary(item, result, color);
    if (item.kind === 'habit_rate') return renderHabitSummary(item, result, color);
    return renderMilestoneSummary(item, result, color);
  };

  const selectedProgressColor = getSelectedGoalProgressColor(goal);
  const selectProgressColor = (progressColor: string) => onUpdateGoal({ progressColor, backgroundColor: undefined });
  const progressColor = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
  const activeTabIndex = tabs.indexOf(tab);
  return <div id="goal-detail-content" className="goal-detail-page h-full w-full overflow-y-auto px-5 pb-12 pt-6 sm:px-8 sm:pt-8">
    <div className="mx-auto w-full max-w-5xl">
    <div className="mb-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,14rem)] sm:items-end sm:gap-8">
      <div className="min-w-0"><h1 className="break-words font-serif text-2xl font-bold leading-snug text-stone-900 sm:text-3xl">{goal.title || '新目标'}</h1><p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-stone-600"><span>{scopeName}</span><span className="tabular-nums">{goal.startDate} – {goal.endDate}</span></p></div>
      <div className="pb-0.5">
        <p className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-stone-600"><span>目标进度</span><strong className="font-mono text-lg font-medium leading-none tabular-nums text-stone-900">{evaluation.progress.toFixed(1)}%</strong></p>
        <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-sm bg-stone-200"><div className="h-full" style={{ width: evaluation.progress + '%', backgroundColor: progressColor }} /></div>
      </div>
    </div>
    <div className="mb-7 flex gap-2 border-b border-stone-200 sm:gap-5" role="tablist" aria-label="目标详情分组" onKeyDown={(event) => {
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : event.key === 'ArrowLeft' ? (activeTabIndex + tabs.length - 1) % tabs.length : event.key === 'ArrowRight' ? (activeTabIndex + 1) % tabs.length : -1;
      if (index < 0) return;
      event.preventDefault();
      setTab(tabs[index]);
      event.currentTarget.querySelectorAll('button')[index]?.focus();
    }}>
      {tabs.map((value, index) => <button key={value} type="button" id={'goal-detail-tab-' + index} role="tab" aria-controls="goal-detail-panel" aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} className={'min-h-11 whitespace-nowrap border-b-2 px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stone-500 ' + (tab === value ? 'border-stone-600 font-bold text-stone-900' : 'border-transparent text-stone-600 hover:text-stone-900')}>{value}</button>)}
    </div>
    <div role="tabpanel" id="goal-detail-panel" aria-labelledby={'goal-detail-tab-' + activeTabIndex}>

    {tab === '细节' && <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section className="min-w-0">
      <h2 className="border-b border-stone-200 pb-2.5 text-lg font-semibold text-stone-900">基本信息</h2>
      <GoalDetailsEditor draft={draft} scopes={scopes} error={detailsError} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} onSelectChange={(patch) => { const next = { ...draft, ...patch }; setDraft(next); saveDetails(next); }} onBlur={() => saveDetails()} />
      {!goal.items.length && <button type="button" onClick={() => onEditItem('')} className="mt-5 border-b border-stone-300 py-2 text-sm text-stone-700">+ 添加第一条推进项</button>}
    </section>

    <section className="min-w-0">
      <h2 className="mb-5 border-b border-stone-200 pb-2.5 text-lg font-semibold text-stone-900">外观</h2>
      <div className="border-b border-stone-200 pb-6"><p className="mb-3 text-sm font-semibold text-stone-600">目标进度颜色</p><div className="flex flex-wrap gap-2">
        {COLOR_OPTIONS.map((option) => { const selected = isStoredColorSelected(selectedProgressColor, option.hex); return <button key={option.id} type="button" onClick={() => selectProgressColor(option.hex)} title={option.label} aria-label={`选择${option.label}进度颜色`} aria-pressed={selected} className={`h-7 w-7 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 ${selected ? 'ring-1 ring-stone-400 ring-offset-1' : ''}`} style={{ backgroundColor: softenGoalProgressColor(option.hex) }} />; })}
        {customColors.map(({ id, color }) => <button key={id} type="button" onClick={() => selectProgressColor(color)} title={color} aria-label={`选择自定义进度颜色 ${color}`} aria-pressed={isStoredColorSelected(selectedProgressColor, color)} className={`h-7 w-7 rounded-full border border-stone-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 ${isStoredColorSelected(selectedProgressColor, color) ? 'ring-1 ring-stone-400 ring-offset-1' : ''}`} style={{ backgroundColor: softenGoalProgressColor(color) }} />)}
      </div></div>
      {isSponsorshipUnlocked && <div className="pt-6"><div className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-600"><Palette size={14} />图表色彩序列</div><ChartPaletteSelector compact value={effectivePaletteId} onChange={(value: ActivityStatisticPaletteId) => onUpdateGoal({ statisticPalette: value })} customSequences={customSequences} unlocked /></div>}
    </section>
    <div className="flex flex-wrap gap-x-7 border-t border-stone-200 pt-1 text-sm text-stone-600 lg:col-span-2">{goal.status !== 'archived' && <button type="button" onClick={onArchive} className="min-h-11 hover:underline">归档目标</button>}<button type="button" onClick={onDelete} className="min-h-11 hover:underline">删除目标</button></div>
    </div>}

    {tab === '推进项' && <section className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-2">
      {itemResults.map(({ item, result }, index) => <article key={item.id} className="min-w-0 border-b border-stone-200 pb-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><h2 className="break-words text-lg font-semibold text-stone-900">{item.title}</h2><p className="mt-1 text-xs text-stone-600">{kindNames[item.kind]} · 权重 {item.weight}</p></div>
          <button type="button" onClick={() => onEditItem(item.id)} aria-label={`编辑推进项：${item.title}`} title="编辑推进项" className="grid h-11 w-11 shrink-0 place-items-center rounded text-stone-600 hover:bg-stone-100 hover:text-stone-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"><Pencil size={16} /></button>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm tabular-nums text-stone-700">
          <span>{unitValue(item, result.current)}{result.target !== undefined && ' / ' + unitValue(item, result.target)}</span><strong className="font-mono font-medium text-stone-900">{result.progress.toFixed(1)}%</strong>
        </div>
        <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-sm bg-stone-200"><div className="h-full" style={{ width: result.progress + '%', backgroundColor: getItemColor(index) }} /></div>
        {renderEvidence(item, result, getItemColor(index))}
      </article>)}
      {!itemResults.length && <div className="py-12 text-center lg:col-span-2"><p className="text-sm text-stone-600">尚未添加推进项</p><button type="button" onClick={() => onEditItem('')} className="mt-2 min-h-11 text-sm text-stone-800 underline underline-offset-4">添加推进项</button></div>}
    </section>}

    {tab === '进度构成' && <section className="w-full space-y-8">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">权重分布</h2>
        {itemResults.length > 0 ? <>
        <p className="mt-1 text-xs text-stone-600">总权重为 100%。每段宽度表示权重，彩色部分表示已完成。</p>
        <div role="img" aria-label={'目标进度构成，' + itemResults.map(({ item, result }) => item.title + '，权重 ' + item.weight + '，完成 ' + result.progress.toFixed(1) + '%').join('。')} className="mt-4 flex h-6 overflow-hidden rounded-sm bg-stone-100">
          {itemResults.map(({ item, result }, index) => {
            const weight = Math.max(0, item.weight);
            if (weight === 0) return null;
            return <div key={item.id} title={item.title + ' · 完成 ' + result.progress.toFixed(1) + '%'} className="relative min-w-0 overflow-hidden bg-stone-200" style={{ flex: weight + ' 1 0%' }}>
              <div className="h-full" style={{ width: result.progress + '%', backgroundColor: getItemColor(index) }} />
              <span className="goal-segment-rule pointer-events-none absolute inset-y-0 right-0 w-px" />
            </div>;
          })}
        </div>
        </> : <p className="mt-4 text-sm text-stone-600">尚未添加推进项</p>}
      </div>
      {itemResults.length > 0 && <div>
        <h2 className="border-b border-stone-200 pb-2.5 text-lg font-semibold text-stone-900">各项贡献</h2>
        <div className="divide-y divide-stone-200">
        {itemResults.map(({ item, result }, index) => {
          const weight = Math.max(0, item.weight);
          const allocated = weight / totalWeight * 100;
          const contribution = result.progress * weight / totalWeight;
          return <article key={item.id} className="grid items-center gap-3 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_8rem] sm:gap-5">
            <div className="min-w-0"><h3 className="flex items-baseline gap-2 text-sm font-semibold text-stone-900"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: getItemColor(index) }} /><span className="min-w-0 break-words">{item.title}</span></h3><p className="mt-1 text-xs tabular-nums text-stone-600">完成 {result.progress.toFixed(1)}% · 权重 {weight}</p></div>
            <div className="relative h-3 overflow-hidden rounded-sm bg-stone-100" aria-hidden="true">
              <div className="absolute inset-y-0 left-0 bg-stone-200" style={{ width: allocated + '%' }} />
              <div className="absolute inset-y-0 left-0" style={{ width: contribution + '%', backgroundColor: getItemColor(index) }} />
              {[25, 50, 75].map((tick) => <span key={tick} className="goal-segment-rule absolute inset-y-0 w-px" style={{ left: tick + '%' }} />)}
            </div>
            <p className="text-xs tabular-nums text-stone-600 sm:text-right"><strong className="font-mono text-sm font-medium text-stone-900">{contribution.toFixed(2)}</strong> / {allocated.toFixed(2)} 个百分点</p>
          </article>;
        })}
        </div>
      </div>}
    </section>}

    </div>
    </div>
  </div>;
};

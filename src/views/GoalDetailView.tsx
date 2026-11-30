/**
 * @file GoalDetailView.tsx
 * @updated 2026-11-30: Shows dates and counted completions for filtered todo stages.
 * @updated 2026-11-30: Lays out metric stages in two columns on wide screens.
 * @updated 2026-11-30: Keeps the add action available on populated progress-item lists.
 * @updated 2026-11-30: Validates independent item dates against the modified goal period.
 * @input Goal container, unified evaluation and source data
 * @output Independent goal detail with always-editable container fields and aggregated item visuals
 * @pos View (Goal Detail)
 * @updated 2026-11-24: Adds blur-save goal fields, themed goal charts and aggregate progress layouts.
 * @updated 2026-11-25: Applies the appearance swatches to progress graphics.
 * @updated 2026-11-26: Aligns contribution charts, uses the shared goal mark and numbered detail headings, and removes hover-only behavior.
 * @updated 2026-11-27: Replaces daily-habit heatmaps with a selectable phase chart.
 * @updated 2026-11-27: Labels time-limit balances directly and makes compact milestone rows fully tappable.
 * @updated 2026-11-27: Shows the same allocated checkpoint targets used by goal evaluation.
 * @updated 2026-11-27: Replaces duplicate todo progress bars with counted todo evidence for filter-based items.
 * @updated 2026-11-27: Uses one progress summary per item and compact milestone controls.
 * @updated 2026-11-27: Opens existing goals on items and puts a progress ring beside each item heading.
 * @updated 2026-11-27: Removes retired notes from milestone rows.
 * @updated 2026-11-27: Opens bound task lists by default.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { resolveGoalItemDates } from '../utils/goalMetricCheckpoints';
import { ChevronLeft, ChevronRight, Palette, Pencil, Plus } from 'lucide-react';
import type { ActivityStatisticPaletteId, GoalItem, GoalV2, Scope, TodoItem } from '../types';
import type { GoalEvaluation, GoalItemEvaluation } from '../utils/goalEvaluation';
import { CustomSelect } from '../components/CustomSelect';
import { ChartPaletteSelector } from '../components/ChartPaletteSelector';
import { GoalCheckbox } from '../components/GoalCheckbox';
import { GoalHabitPhaseChart } from '../components/GoalHabitPhaseChart';
import { formatGoalHours, GoalLimitUsage, goalLimitBalance } from '../components/GoalLimitUsage';
import { PrivacyText } from '../components/PrivacyText';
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
  onAddItem: () => void;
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
  log_metric: '记录统计', todo_project: '任务项目', habit_rate: '日课达成', manual_milestone: '里程碑'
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

const ItemProgressRing: React.FC<{ progress: number; color: string }> = ({ progress, color }) => {
  const label = progress.toFixed(1) + '%';
  return <div role="img" aria-label={'推进项进度 ' + label} className="relative grid h-12 w-12 shrink-0 place-items-center">
    <svg aria-hidden="true" viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="2.5">
      <circle cx="24" cy="24" r="22" className="stroke-stone-200 dark:stroke-stone-600" />
      {progress > 0 && <circle cx="24" cy="24" r="22" pathLength="100" stroke={color} strokeLinecap="round" strokeDasharray={progress + ' 100'} />}
    </svg>
    <span aria-hidden="true" className="font-mono text-[10px] font-medium tabular-nums text-stone-800">{label}</span>
  </div>;
};


const COUNTED_TODOS_PER_PAGE = 10;
const countedTodoNavClass = 'grid h-11 w-11 place-items-center rounded text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500 disabled:opacity-40';

const CountedTodoList: React.FC<{ todoIds?: string[]; todos: TodoItem[] }> = ({ todoIds, todos }) => {
  const [page, setPage] = useState(1);
  const countedTodos = useMemo(() => {
    const byId = new Map(todos.map((todo) => [todo.id, todo]));
    return (todoIds || []).flatMap((id) => {
      const todo = byId.get(id);
      if (!todo) return [];
      const timestamp = Date.parse(todo.completedAt || '');
      return [{ todo, completedTime: Number.isFinite(timestamp) ? timestamp : -Infinity }];
    }).sort((first, second) => second.completedTime - first.completedTime);
  }, [todoIds, todos]);
  const pageCount = Math.max(1, Math.ceil(countedTodos.length / COUNTED_TODOS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * COUNTED_TODOS_PER_PAGE;
  useEffect(() => setPage((current) => Math.min(current, pageCount)), [pageCount]);

  if (!countedTodos.length) return <p className="mt-5 border-t border-stone-200 pt-3 text-xs text-stone-600">暂无计入统计的待办</p>;

  return <section aria-label="计入统计的待办" className="mt-5 border-t border-stone-200 pt-3">
    <h3 className="text-sm font-semibold text-stone-800">计入统计的待办</h3>
    <ul className="mt-1 list-none">
      {countedTodos.slice(pageStart, pageStart + COUNTED_TODOS_PER_PAGE).map(({ todo, completedTime }) => <li key={todo.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-stone-200 py-2 last:border-b-0">
        <span className="min-w-0 flex-1 basis-36 [overflow-wrap:anywhere] text-sm text-stone-800"><PrivacyText>{todo.title}</PrivacyText></span>
        {Number.isFinite(completedTime) && <time dateTime={todo.completedAt} className="shrink-0 whitespace-nowrap text-xs tabular-nums text-stone-600">{completionDateLabel(todo.completedAt)}</time>}
      </li>)}
    </ul>
    {pageCount > 1 && <nav aria-label="计入统计的待办分页" className="flex items-center justify-between border-t border-stone-200 text-xs tabular-nums text-stone-600">
      <button type="button" className={countedTodoNavClass} aria-label="上一页" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button>
      <span aria-live="polite">{currentPage} / {pageCount}</span>
      <button type="button" className={countedTodoNavClass} aria-label="下一页" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button>
    </nav>}
  </section>;
};

const MetricSummary: React.FC<{ item: Extract<GoalItem, { kind: 'log_metric' }>; result: GoalItemEvaluation; colors: string[] }> = ({ item, result, colors }) => {
  const buckets = result.details.buckets || [];
  const unit = metricUnit(item);
  const maxValue = Math.max(1, ...buckets.map((bucket) => bucket.value));
  const matchedCount = result.details.matchedRecordCount || 0;
  return <div className="mt-5 border-y border-stone-100 py-4">
    <p className="text-xs text-stone-400">汇总 {matchedCount} 条记录{result.details.activeDays ? ` · ${result.details.activeDays} 个活跃日` : ''}</p>
    {item.metric === 'duration_limit' ? <ul className={'mt-3 grid gap-x-10 ' + ((result.details.stages?.length ?? 0) > 1 ? 'lg:grid-cols-2' : '')} aria-label={item.checkpoints?.length ? '各阶段时长使用量' : '时长使用量'}>
      {(result.details.stages || []).map((stage) => <li key={stage.id} className="space-y-1.5 border-b border-stone-200 py-2 last:border-b-0">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0 break-words font-medium text-stone-800">{item.checkpoints?.length ? stage.title : '时长使用量'}{item.checkpoints?.length && stage.id === result.details.currentStageId ? <span className="ml-2 text-xs font-normal text-stone-600">当前</span> : null}</span>
          <span className={'shrink-0 text-xs tabular-nums ' + (stage.used > stage.targetValue ? 'font-semibold text-stone-900' : 'text-stone-600')}>{goalLimitBalance(stage.used, stage.targetValue)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="min-w-12 flex-1"><GoalLimitUsage used={stage.used} limit={stage.targetValue} color={colors[0]} /></div>
          <p className="shrink-0 text-xs tabular-nums text-stone-600">已用 {formatGoalHours(stage.used)}<span className="mx-1" aria-hidden="true">·</span>上限 {formatGoalHours(stage.targetValue)}</p>
        </div>
      </li>)}
    </ul> : <div>
      {result.details.checkpoints?.length ? <div className={'mt-5 grid gap-x-10 gap-y-3 ' + (result.details.checkpoints.length > 1 ? 'lg:grid-cols-2' : '')} role="img" aria-label={`${item.title}分阶段配额完成情况`}>
        {result.details.checkpoints.map((checkpoint, index) => { const stageTarget = checkpoint.targetValue; return <div key={checkpoint.id} className="min-w-0 space-y-1.5">
          <div className="flex justify-between gap-3 text-[11px]"><span className="min-w-0 break-words text-stone-500">{checkpoint.title} · {checkpoint.startDate} – {checkpoint.endDate}</span><span className="shrink-0 font-mono text-stone-500">{round(metricCurrent(item, checkpoint.current))} / {round(metricCurrent(item, stageTarget))}{unit}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, stageTarget > 0 ? checkpoint.current / stageTarget * 100 : 0)}%`, backgroundColor: colors[index % colors.length] }} /></div>
        </div>; })}
      </div> : <div>
        <div role="img" aria-label={`${item.title}周期分段累计数据`} className="mt-5 grid h-16 items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
          {buckets.map((bucket, index) => <div key={`${bucket.startDate}-${index}`} className="min-h-1 rounded-t-sm" style={{ height: `${bucket.value > 0 ? Math.max(7, bucket.value / maxValue * 100) : 3}%`, backgroundColor: colors[index % colors.length] }} />)}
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

export const GoalDetailView: React.FC<Props> = ({ goal, evaluation, scopeName, scopes, todos, onEditItem, onAddItem, onUpdateGoal, onDelete, onArchive, onUpdateItem, onToggleTodo }) => {
  const [tab, setTab] = useState<Tab>(() => goal.title.trim() ? '推进项' : '细节');
  const [draft, setDraft] = useState<GoalDetailDraft>({ title: goal.title, scopeId: goal.scopeId, startDate: dateDigits(goal.startDate), endDate: dateDigits(goal.endDate), motivation: goal.motivation || '' });
  const [detailsError, setDetailsError] = useState('');
  const [collapsedTodoItems, setCollapsedTodoItems] = useState<Set<string>>(() => new Set());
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

  const toggleTodoItemList = (itemId: string) => setCollapsedTodoItems((previous) => {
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
    const conflictingItem = goal.items.find((item) => {
      if (item.kind === 'manual_milestone') return false;
      const range = resolveGoalItemDates({ startDate, endDate }, item);
      return range.startDate > range.endDate;
    });
    if (conflictingItem) return setDetailsError('「' + conflictingItem.title + '」的独立统计日期与新目标区间冲突');
    const normalizedDraft = { title: candidate.title.trim(), scopeId: candidate.scopeId, startDate, endDate, motivation: candidate.motivation.trim() || '' };
    onUpdateGoal({ ...normalizedDraft, motivation: normalizedDraft.motivation || undefined });
    setDraft(normalizedDraft);
    setDetailsError('');
  };

  const getItemColor = (index: number) => chartPalette.colors[index % chartPalette.colors.length] || chartPalette.accent;

  const renderTodoSummary = (item: Extract<GoalItem, { kind: 'todo_project' }>, result: GoalItemEvaluation, color: string) => {
    const details = result.details;
    if (item.mode === 'filter_count') return <>
      <CountedTodoList todoIds={details.leafTodoIds} todos={todos} />
      {Boolean(details.checkpoints?.length) && <ul aria-label={item.title + '阶段完成度'} className={'mt-4 grid gap-x-10 gap-y-3 ' + ((details.checkpoints?.length ?? 0) > 1 ? 'lg:grid-cols-2' : '')}>
        {details.checkpoints?.map((checkpoint) => <li key={checkpoint.id} className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-stone-600">
            <span>{checkpoint.title} · {checkpoint.startDate} – {checkpoint.endDate}</span>
            <span className="tabular-nums">{checkpoint.current} / {checkpoint.targetValue} 项</span>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-stone-100"><div className={'h-full rounded-full ' + (checkpoint.behind ? 'bg-amber-600/70' : '')} style={{ width: checkpoint.progress + '%', backgroundColor: checkpoint.behind ? undefined : color }} /></div>
        </li>)}
      </ul>}
    </>;
    const leafIds = details.leafTodoIds || [];
    const abandonedCount = details.abandonedTodoIds?.length || 0;
    const isExpanded = !collapsedTodoItems.has(item.id);
    const visibleCount = visibleItemCounts[item.id] || 12;
    const renderTodos = (ids: string[]) => ids.slice(0, visibleCount).map((id) => {
      const todo = todos.find((entry) => entry.id === id);
      return todo ? <div key={id} className="flex items-center gap-3 border-b border-stone-100 py-2 text-sm last:border-0">
        <GoalCheckbox color={color} checked={Boolean(todo.isCompleted)} onChange={(checked) => onToggleTodo(id, checked)} label={`完成待办：${todo.title}`} />
        <span className={todo.isCompleted ? 'text-stone-400 line-through' : 'text-stone-600'}>{todo.title}</span>
      </div> : null;
    });
    if (!details.parentTodoFound) return <div className="mt-5 border-y border-stone-100 py-4"><p className="text-sm text-amber-700">关联父待办已删除</p><button type="button" onClick={() => onEditItem(item.id)} className="mt-2 text-xs text-stone-500">重新绑定父待办</button></div>;

    return <div className="mt-5 border-y border-stone-100 py-4">
      <p className="text-xs text-stone-600">项目已投入 {((details.investedSeconds || 0) / 3600).toFixed(1)} 小时 · {abandonedCount} 项已排除</p>
      {leafIds.length + abandonedCount > 0 && <><button type="button" aria-expanded={isExpanded} onClick={() => toggleTodoItemList(item.id)} className="mt-3 text-xs text-stone-500">{isExpanded ? '收起任务清单' : `展开任务清单 · ${leafIds.length + abandonedCount} 项`}</button>{isExpanded && <div className="mt-2 max-h-60 overflow-y-auto pr-2">{renderTodos(leafIds)}{renderTodos(details.abandonedTodoIds || [])}{leafIds.length + abandonedCount > visibleCount && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: visibleCount + 12 }))} className="py-3 text-xs text-stone-500">再显示 12 项</button>}</div>}</>}
    </div>;
  };



  const renderMilestoneSummary = (item: Extract<GoalItem, { kind: 'manual_milestone' }>, color: string) => {
    const rowClass = 'min-h-8 w-full gap-2.5 py-1 text-left text-sm text-stone-800';
    if (item.inputType === 'boolean') {
      const completedOn = item.isCompleted ? completionDateLabel(item.completedAt) : '';
      return <div className="mt-1">
        <GoalCheckbox color={color} checked={item.isCompleted === true} label="完成此里程碑" className={rowClass}
          onChange={(checked) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone' ? { ...current, isCompleted: checked, completedAt: checked ? timestamp() : undefined } : current)}>
          <span className="min-w-0 flex-1">完成此里程碑</span>
          {completedOn && <span className="shrink-0 text-right text-xs tabular-nums text-stone-600">{completedOn}</span>}
        </GoalCheckbox>
      </div>;
    }
    const stages = item.stages || [];
    if (!stages.length) return null;
    return <div className="mt-2">
      <ul aria-label="里程碑阶段">
        {stages.slice(0, visibleItemCounts[item.id] || 12).map((stage) => {
          const completedOn = stage.isCompleted ? completionDateLabel(stage.completedAt) : '';
          return <li key={stage.id} className="border-b border-stone-100 last:border-b-0"><GoalCheckbox color={color} checked={stage.isCompleted}
            label={'完成阶段：' + stage.title}
            onChange={(completed) => onUpdateItem(item.id, (current) => current.kind === 'manual_milestone'
              ? { ...current, stages: current.stages?.map((entry) => entry.id === stage.id
                ? { ...entry, isCompleted: completed, completedAt: completed ? timestamp() : undefined }
                : entry) }
              : current)}
            className={rowClass}
          >
            <span className="min-w-0 flex-1 break-words">{stage.title}<span className="ml-2 text-xs text-stone-600">权重 {stage.weight}</span></span>
            {completedOn && <span className="max-w-[40%] shrink-0 text-right text-xs tabular-nums text-stone-600">{completedOn}</span>}
          </GoalCheckbox></li>;
        })}
      </ul>
      {stages.length > (visibleItemCounts[item.id] || 12) && <button type="button" onClick={() => setVisibleItemCounts((previous) => ({ ...previous, [item.id]: (previous[item.id] || 12) + 12 }))} className="min-h-11 text-xs text-stone-600">再显示 12 个阶段</button>}
    </div>;
  };

  const renderEvidence = (item: GoalItem, result: GoalItemEvaluation, color: string) => {
    if (item.kind === 'log_metric') return <MetricSummary item={item} result={result} colors={item.metric === 'duration_limit' ? [color] : chartPalette.colors} />;
    if (item.kind === 'todo_project') return renderTodoSummary(item, result, color);
    if (item.kind === 'habit_rate') return <GoalHabitPhaseChart item={item} result={result} color={color} />;
    return renderMilestoneSummary(item, color);
  };

  const selectedProgressColor = getSelectedGoalProgressColor(goal);
  const selectProgressColor = (progressColor: string) => onUpdateGoal({ progressColor, backgroundColor: undefined });
  const progressColor = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
  const activeTabIndex = tabs.indexOf(tab);
  return <div id="goal-detail-content" className="goal-detail-page h-full w-full overflow-y-auto px-5 pb-12 pt-6 sm:px-8 sm:pt-8">
    <div className="mx-auto w-full max-w-5xl">
    <div className="mb-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,14rem)] sm:items-end sm:gap-8">
      <div className="min-w-0"><h1 className="break-words font-serif text-2xl font-bold leading-snug text-stone-900 sm:text-3xl"><span aria-hidden="true" className="mr-1.5 font-normal">◌</span>{goal.title || '新目标'}</h1><p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-stone-600"><span>{scopeName}</span><span className="tabular-nums">{goal.startDate} – {goal.endDate}</span></p></div>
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
      {tabs.map((value, index) => <button key={value} type="button" id={'goal-detail-tab-' + index} role="tab" aria-controls="goal-detail-panel" aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} className={'min-h-11 whitespace-nowrap border-b-2 px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stone-500 ' + (tab === value ? 'border-stone-600 font-bold text-stone-900' : 'border-transparent text-stone-600')}>{value}</button>)}
    </div>
    <div role="tabpanel" id="goal-detail-panel" aria-labelledby={'goal-detail-tab-' + activeTabIndex}>

    {tab === '细节' && <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section className="min-w-0">
      <div className="mb-4"><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">01 / Identity</p><h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">基本信息</h2></div>
      <GoalDetailsEditor draft={draft} scopes={scopes} error={detailsError} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} onSelectChange={(patch) => { const next = { ...draft, ...patch }; setDraft(next); saveDetails(next); }} onBlur={() => saveDetails()} />
      {!goal.items.length && <button type="button" onClick={onAddItem} className="mt-5 border-b border-stone-300 py-2 text-sm text-stone-700">+ 添加第一条推进项</button>}
    </section>

    <section className="min-w-0">
      <div className="mb-6"><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">02 / Appearance</p><h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">外观</h2></div>
      <div className="border-b border-stone-200 pb-6"><p className="mb-3 text-sm font-semibold text-stone-600">目标进度颜色</p><div className="flex flex-wrap gap-2">
        {COLOR_OPTIONS.map((option) => { const selected = isStoredColorSelected(selectedProgressColor, option.hex); return <button key={option.id} type="button" onClick={() => selectProgressColor(option.hex)} aria-label={`选择${option.label}进度颜色`} aria-pressed={selected} className={`h-7 w-7 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 ${selected ? 'ring-1 ring-stone-400 ring-offset-1' : ''}`} style={{ backgroundColor: softenGoalProgressColor(option.hex) }} />; })}
        {customColors.map(({ id, color }) => <button key={id} type="button" onClick={() => selectProgressColor(color)} aria-label={`选择自定义进度颜色 ${color}`} aria-pressed={isStoredColorSelected(selectedProgressColor, color)} className={`h-7 w-7 rounded-full border border-stone-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 ${isStoredColorSelected(selectedProgressColor, color) ? 'ring-1 ring-stone-400 ring-offset-1' : ''}`} style={{ backgroundColor: softenGoalProgressColor(color) }} />)}
      </div></div>
      {isSponsorshipUnlocked && <div className="pt-6"><div className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-600"><Palette size={14} />图表色彩序列</div><ChartPaletteSelector compact value={effectivePaletteId} onChange={(value: ActivityStatisticPaletteId) => onUpdateGoal({ statisticPalette: value })} customSequences={customSequences} unlocked /></div>}
    </section>
    <div className="flex flex-wrap gap-x-7 border-t border-stone-200 pt-1 text-sm text-stone-600 lg:col-span-2">{goal.status !== 'archived' && <button type="button" onClick={onArchive} className="min-h-11">归档目标</button>}<button type="button" onClick={onDelete} className="min-h-11">删除目标</button></div>
    </div>}

    {tab === '推进项' && <section className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-2">
      <div className="flex justify-end lg:col-span-2">
        <button type="button" onClick={onAddItem} className="flex min-h-11 items-center gap-1.5 text-sm text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">
          <Plus aria-hidden="true" size={16} />添加推进项
        </button>
      </div>
      {itemResults.map(({ item, result }, index) => {
        const isDurationLimit = item.kind === 'log_metric' && item.metric === 'duration_limit';
        const isSingleMilestone = item.kind === 'manual_milestone' && item.inputType === 'boolean';
        const stageCount = isDurationLimit ? result.details.stages?.length : result.details.checkpoints?.length;
        const spansColumns = item.kind === 'habit_rate' || ((item.kind === 'log_metric' || (item.kind === 'todo_project' && item.mode === 'filter_count')) && (stageCount ?? 0) > 1);
        const color = getItemColor(index);
        return <article key={item.id} className={'min-w-0 border-b border-stone-200 pb-5 ' + (spansColumns ? 'lg:col-span-2' : '')}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2 className="min-w-0 break-words text-lg font-semibold text-stone-900">{item.title}</h2>
                <button type="button" onClick={() => onEditItem(item.id)} aria-label={`编辑推进项：${item.title}`} className="grid h-8 w-8 shrink-0 place-items-center rounded text-stone-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"><Pencil aria-hidden="true" size={14} /></button>
              </div>
              <p className="text-xs text-stone-600">{kindNames[item.kind]} · 权重 {item.weight}</p>
              {!isDurationLimit && !isSingleMilestone && <p className="mt-2 text-sm tabular-nums text-stone-700">
                {unitValue(item, result.current)}{result.target !== undefined && ' / ' + unitValue(item, result.target)}{item.kind === 'manual_milestone' && ' 阶段'}
              </p>}
            </div>
            <ItemProgressRing progress={result.progress} color={color} />
          </div>
          {renderEvidence(item, result, color)}
        </article>;
      })}
      {!itemResults.length && <p className="py-12 text-center text-sm text-stone-600 lg:col-span-2">尚未添加推进项</p>}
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
            return <div key={item.id} className="relative min-w-0 overflow-hidden bg-stone-200" style={{ flex: weight + ' 1 0%' }}>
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
          return <article key={item.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 py-3">
            <div className="min-w-0"><h3 className="flex items-baseline gap-2 text-sm font-semibold text-stone-900"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: getItemColor(index) }} /><span className="min-w-0 break-words">{item.title}</span></h3><p className="mt-1 text-xs tabular-nums text-stone-600">完成 {result.progress.toFixed(1)}% · 权重 {weight}</p></div>
            <p className="ml-auto shrink-0 text-xs tabular-nums text-stone-600"><strong className="font-mono text-sm font-medium text-stone-900">{contribution.toFixed(2)}</strong> / {allocated.toFixed(2)} 个百分点</p>
          </article>;
        })}
        </div>
      </div>}
    </section>}

    </div>
    </div>
  </div>;
};

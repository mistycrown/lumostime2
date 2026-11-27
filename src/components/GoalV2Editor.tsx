/**
 * @file GoalV2Editor.tsx
 * @updated 2026-11-25: Records milestone completion dates on check-off; milestone stages no longer have planned dates.
 * @updated 2026-11-26: Adds explicit labels and a compact, readable layout for individual progress-item editing.
 * @input A v2 goal draft and the available scope, activity, todo, and habit data
 * @output Validated v2 goal container with one or more weighted progress items
 * @pos Component (Goal Editor)
 * @description Edits the three-layer goal model using digit-only local dates.
 * @updated 2026-11-23: Adds matching-log previews and decimal-hour duration input.
 * @updated 2026-11-23: Adds period presets, todo search/filter previews and checkpoint generation.
 * @updated 2026-11-27: Edits daily-habit reporting intervals and custom phases.
 * @updated 2026-11-27: Displays duration checkpoint quotas in hours.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { GoalItem, GoalV2, GoalMetric, Scope, Category, TodoItem, TodoCategory, CheckTemplate, Log, HabitRateGoalItem } from '../types';
import { CustomSelect } from './CustomSelect';
import { GoalCheckbox } from './GoalCheckbox';
import { formatGoalHours } from './GoalLimitUsage';
import { parseFilterExpression, matchesFilter } from '../utils/filterUtils';
import { filterCountableLogs } from '../utils/statLogUtils';
import { validateGoalV2 } from '../utils/goalValidation';
import { buildHabitPhases } from '../utils/goalHabitPhases';

interface GoalV2EditorProps {
  goal: GoalV2 | null;
  scopes: Scope[];
  categories: Category[];
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  checkTemplates: CheckTemplate[];
  logs: Log[];
  focusItemId?: string;
  onSave: (goal: GoalV2) => void;
  onCancel: () => void;
}

const dateDigits = (date: string): string => date.replaceAll('-', '');
const validDate = (digits: string): boolean => {
  if (!/^\d{8}$/.test(digits)) return false;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};
const asDate = (digits: string): string => `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
const dateToDigits = (date: Date): string => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
const dateOrdinal = (value: string): number => {
  const [year, month, day] = value.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};
const inclusiveDays = (startDate: string, endDate: string): number => Math.max(1, dateOrdinal(endDate) - dateOrdinal(startDate) + 1);
const checkpointTarget = (item: Extract<GoalItem, { kind: 'log_metric' }>, startDate: string, endDate: string, goalStart: string, goalEnd: string): number => {
  if (!validDate(dateDigits(startDate)) || !validDate(dateDigits(endDate)) || endDate < startDate) return item.targetValue;
  return item.targetValue * inclusiveDays(startDate, endDate) / inclusiveDays(goalStart, goalEnd);
};
const newId = (): string => crypto.randomUUID();
const metricOptions: Array<{ value: GoalMetric; label: string }> = [
  { value: 'duration_raw', label: '投入时长' },
  { value: 'duration_weighted', label: '有效时长' },
  { value: 'frequency_days', label: '活跃天数' },
  { value: 'record_count', label: '记录条数' },
  { value: 'attribute_sum', label: '数值属性求和' },
  { value: 'duration_limit', label: '时长上限' }
];
const metricTargetLabels: Record<GoalMetric, string> = {
  duration_raw: '目标时长（小时）',
  duration_weighted: '有效时长目标（小时）',
  frequency_days: '活跃天数目标',
  record_count: '记录条数目标',
  attribute_sum: '属性值目标',
  duration_limit: '时长上限（小时）'
};

const makeItem = (kind: GoalItem['kind'], order: number): GoalItem => {
  const base = { id: newId(), title: '', weight: 1, order };
  if (kind === 'log_metric') return { ...base, kind, metric: 'duration_raw', targetValue: 3600 };
  if (kind === 'todo_project') return { ...base, kind, mode: 'bound_parent_todo' };
  if (kind === 'habit_rate') return { ...base, kind, habitId: '', targetRate: 0.8 };
  return { ...base, kind, inputType: 'boolean', isCompleted: false };
};

const fieldClass = 'w-full border-b border-stone-200 bg-transparent px-1 py-2 text-sm text-stone-800 outline-none focus:border-stone-500';
export const GoalV2Editor: React.FC<GoalV2EditorProps> = ({ goal, scopes, categories, todos, todoCategories, checkTemplates, logs, focusItemId, onSave, onCancel }) => {
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [title, setTitle] = useState(goal?.title || '');
  const [scopeId, setScopeId] = useState(goal?.scopeId || scopes.find((scope) => !scope.isArchived)?.id || '');
  const [startDigits, setStartDigits] = useState(dateDigits(goal?.startDate || todayString));
  const [endDigits, setEndDigits] = useState(dateDigits(goal?.endDate || todayString));
  const [motivation, setMotivation] = useState(goal?.motivation || '');
  const [items, setItems] = useState<GoalItem[]>(goal?.items || []);
  const [checkpointDateDrafts, setCheckpointDateDrafts] = useState<Record<string, { start?: string; end?: string }>>({});
  const [habitPhaseDateDrafts, setHabitPhaseDateDrafts] = useState<Record<string, { start?: string; end?: string }>>({});
  const [itemDateDrafts, setItemDateDrafts] = useState<Record<string, { start?: string; end?: string }>>({});
  const [todoQuery, setTodoQuery] = useState('');
  const [todoCategoryId, setTodoCategoryId] = useState('all');
  const [error, setError] = useState('');
  const visibleItems = focusItemId ? items.filter((item) => item.id === focusItemId) : items;
  const editingItem = visibleItems[0];
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);
  const habits = useMemo(() => checkTemplates.flatMap((template) => template.enabled && template.isDaily
    ? template.items.filter((item) => item.enabled !== false).map((item) => ({ value: item.id, label: `${template.title} · ${item.content}` }))
    : []), [checkTemplates]);
  const rootTodos = todos.filter((todo) => !todo.parentTodoId && !todo.abandonedAt);
  const filteredRootTodos = rootTodos.filter((todo) => (todoCategoryId === 'all' || todo.categoryId === todoCategoryId) && todo.title.toLocaleLowerCase().includes(todoQuery.trim().toLocaleLowerCase()));
  const todoTree = (rootId: string): TodoItem[] => {
    const visited = new Set([rootId]);
    const descendants = (parentId: string): TodoItem[] => todos.filter((todo) => todo.parentTodoId === parentId && !visited.has(todo.id)).flatMap((todo) => { visited.add(todo.id); return [todo, ...descendants(todo.id)]; });
    const children = descendants(rootId);
    const childIds = new Set(children.filter((todo) => children.some((candidate) => candidate.parentTodoId === todo.id)).map((todo) => todo.id));
    const leaves = children.filter((todo) => !childIds.has(todo.id) && !todo.abandonedAt);
    return leaves.length ? leaves : [rootTodos.find((todo) => todo.id === rootId)].filter((todo): todo is TodoItem => Boolean(todo));
  };
  const activityOptions = categories.flatMap((category) => category.activities.map((activity) => ({ value: activity.id, label: `${category.name} · ${activity.name}` })));
  const previewLogs = useMemo(() => filterCountableLogs(logs).filter((log) => {
    if (!scopeId || !log.scopeIds?.includes(scopeId) || !validDate(startDigits) || !validDate(endDigits) || endDigits < startDigits) return false;
    return true;
  }), [endDigits, logs, scopeId, startDigits]);

  const getMetricPreview = (item: Extract<GoalItem, { kind: 'log_metric' }>) => {
    const draft = itemDateDrafts[item.id];
    const startDate = draft?.start !== undefined ? (draft.start ? asDate(draft.start) : asDate(startDigits)) : item.startDate || asDate(startDigits);
    const endDate = draft?.end !== undefined ? (draft.end ? asDate(draft.end) : asDate(endDigits)) : item.endDate || asDate(endDigits);
    if (!validDate(dateDigits(startDate)) || !validDate(dateDigits(endDate)) || endDate < startDate) return { hits: 0 };
    const start = new Date(`${startDate}T00:00:00`).getTime();
    const end = new Date(`${endDate}T00:00:00`).getTime() + 86400000;
    const condition = item.filterExpression?.trim() ? parseFilterExpression(item.filterExpression) : null;
    const hits = previewLogs.filter((log) => {
      if (item.metric === 'record_count' || item.metric === 'attribute_sum') {
        if (log.startTime < start || log.startTime >= end) return false;
      } else if (log.endTime <= start || log.startTime >= end) return false;
      if (condition && !matchesFilter(log, condition, { categories, scopes, todos, todoCategories })) return false;
      return item.metric !== 'attribute_sum' || (item.attributeConfig && log.activityId === item.attributeConfig.activityId);
    });
    return { hits: hits.length };
  };

  const updateItem = (id: string, patch: Record<string, unknown>) => setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } as GoalItem : item));
  const updateHabitPhase = (itemId: string, phaseId: string, patch: Record<string, string>) => setItems((previous) => previous.map((item) => item.id === itemId && item.kind === 'habit_rate'
    ? { ...item, phases: item.phases?.map((phase) => phase.id === phaseId ? { ...phase, ...patch } : phase) }
    : item));
  const addHabitPhase = (item: HabitRateGoalItem) => {
    const startDate = item.startDate || (validDate(startDigits) ? asDate(startDigits) : '');
    const endDate = item.endDate || (validDate(endDigits) ? asDate(endDigits) : '');
    const phases = item.phases || [{ id: newId(), title: '阶段 1', startDate, endDate }];
    const splittable = phases.map((phase) => ({ phase, days: inclusiveDays(phase.startDate, phase.endDate) })).filter(({ days }) => days > 1).sort((left, right) => right.days - left.days)[0];
    if (!splittable) return setError('阶段至少需要两天才能继续拆分');
    const start = new Date(splittable.phase.startDate + 'T00:00:00');
    const split = new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.floor(splittable.days / 2) - 1);
    const nextStart = new Date(split.getFullYear(), split.getMonth(), split.getDate() + 1);
    const left = { ...splittable.phase, title: splittable.phase.title + ' A', endDate: asDate(dateToDigits(split)) };
    const right = { id: newId(), title: splittable.phase.title + ' B', startDate: asDate(dateToDigits(nextStart)), endDate: splittable.phase.endDate };
    updateItem(item.id, { phaseMode: 'custom', phases: phases.flatMap((phase) => phase.id === splittable.phase.id ? [left, right] : [phase]) });
  };
  const updateStage = (itemId: string, stageId: string, patch: Record<string, unknown>) => setItems((previous) => previous.map((item) => item.id === itemId && item.kind === 'manual_milestone' && item.inputType === 'stages'
    ? { ...item, stages: item.stages?.map((stage) => stage.id === stageId ? { ...stage, ...patch } : stage) }
    : item));

  const generateCheckpoints = (item: Extract<GoalItem, { kind: 'log_metric' }>, period: 'week' | 'month') => {
    const startValue = item.startDate || (validDate(startDigits) ? asDate(startDigits) : '');
    const endValue = item.endDate || (validDate(endDigits) ? asDate(endDigits) : '');
    if (!validDate(dateDigits(startValue)) || !validDate(dateDigits(endValue)) || startValue > endValue) return setError('请先设置有效的统计区间');
    const endExclusive = new Date(`${endValue}T00:00:00`);
    endExclusive.setDate(endExclusive.getDate() + 1);
    const cursor = new Date(`${startValue}T00:00:00`);
    const segments: Array<{ startDate: string; endDate: string }> = [];
    while (cursor < endExclusive) {
      const segmentStart = new Date(cursor);
      const segmentEnd = new Date(cursor);
      if (period === 'week') {
        segmentEnd.setDate(segmentEnd.getDate() + (6 - ((segmentEnd.getDay() + 6) % 7)));
      } else segmentEnd.setMonth(segmentEnd.getMonth() + 1, 0);
      if (segmentEnd >= endExclusive) segmentEnd.setTime(endExclusive.getTime() - 86400000);
      segments.push({ startDate: asDate(dateToDigits(segmentStart)), endDate: asDate(dateToDigits(segmentEnd)) });
      cursor.setTime(segmentEnd.getTime());
      cursor.setDate(cursor.getDate() + 1);
    }
    updateItem(item.id, { checkpoints: segments.map((segment, index) => ({ id: newId(), title: period === 'week' ? `第 ${index + 1} 周` : `${Number(segment.startDate.slice(5, 7))} 月`, ...segment, targetValue: checkpointTarget(item, segment.startDate, segment.endDate, startValue, endValue) })) });
  };

  const save = () => {
    if (!title.trim()) return setError('请填写目标名称');
    if (!scopeId) return setError('请选择所属领域');
    if (!validDate(startDigits) || !validDate(endDigits)) return setError('日期须为有效的 YYYYMMDD');
    const startDate = asDate(startDigits);
    const endDate = asDate(endDigits);
    if (endDate < startDate) return setError('结束日期不能早于开始日期');
    if (!items.length) return setError('至少添加一条推进项');
    const invalidItemDate = items.some((item) => Object.values(itemDateDrafts[item.id] || {}).some((digits) => digits !== undefined && digits !== '' && !validDate(digits)));
    const invalidCheckpointDate = items.some((item) => (item.kind === 'log_metric' || item.kind === 'todo_project') && item.checkpoints?.some((point) => Object.values(checkpointDateDrafts[point.id] || {}).some((digits) => digits !== undefined && !validDate(digits))));
    const invalidHabitPhaseDate = items.some((item) => item.kind === 'habit_rate' && item.phases?.some((phase) => Object.values(habitPhaseDateDrafts[phase.id] || {}).some((digits) => digits !== undefined && !validDate(digits))));
    if (invalidItemDate || invalidCheckpointDate || invalidHabitPhaseDate) return setError('请填写有效的 8 位日期');
    const now = new Date().toISOString();
    const next: GoalV2 = {
      ...(goal || { id: newId(), status: 'active' as const, createdAt: now, order: Date.now(), schemaVersion: 2 as const }),
      title: title.trim(), scopeId, startDate, endDate, motivation: motivation.trim() || undefined,
      items: items.map((item, index) => {
        if (item.kind === 'manual_milestone') return { ...item, order: index };
        const draft = itemDateDrafts[item.id];
        const itemStartDate = itemDateDrafts[item.id]?.start !== undefined
          ? itemDateDrafts[item.id]?.start ? asDate(itemDateDrafts[item.id].start!) : startDate
          : item.startDate || startDate;
        const itemEndDate = itemDateDrafts[item.id]?.end !== undefined
          ? itemDateDrafts[item.id]?.end ? asDate(itemDateDrafts[item.id].end!) : endDate
          : item.endDate || endDate;
        const withAutomaticCheckpointTargets = item.kind === 'log_metric' && item.checkpoints?.length
          ? { ...item, checkpoints: item.checkpoints.map((checkpoint) => ({ ...checkpoint, targetValue: checkpointTarget(item, checkpoint.startDate, checkpoint.endDate, itemStartDate, itemEndDate) })) }
          : item;
        return { ...withAutomaticCheckpointTargets, order: index,
          startDate: draft?.start !== undefined ? (draft.start ? asDate(draft.start) : undefined) : item.startDate,
          endDate: draft?.end !== undefined ? (draft.end ? asDate(draft.end) : undefined) : item.endDate };
      }), updatedAt: now, schemaVersion: 2
    };
    const validationError = validateGoalV2(next);
    if (validationError) return setError(validationError);
    onSave(next);
  };

  const setPreset = (period: 'week' | 'month' | 'quarter' | 'year') => {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let end: Date;
    if (period === 'week') {
      const offset = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - offset);
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    } else if (period === 'month') end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    else if (period === 'quarter') {
      const quarterMonth = Math.floor(start.getMonth() / 3) * 3;
      start.setMonth(quarterMonth, 1);
      end = new Date(start.getFullYear(), quarterMonth + 3, 0);
    } else {
      start.setMonth(0, 1);
      end = new Date(start.getFullYear(), 11, 31);
    }
    setStartDigits(dateToDigits(start));
    setEndDigits(dateToDigits(end));
  };

  return (
    <div className="record-detail-modal-backdrop fixed inset-0 z-[220] flex animate-fadeIn items-end justify-center bg-stone-900/40 pb-[env(safe-area-inset-bottom)] md:items-center md:pb-0" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div className="record-detail-modal relative flex h-[85vh] w-full animate-slideUp flex-col overflow-hidden rounded-t-[2rem] bg-[#faf9f6] shadow-2xl md:h-auto md:max-h-[85vh] md:max-w-2xl md:rounded-3xl" role="dialog" aria-modal="true" aria-label={focusItemId ? `编辑推进项：${editingItem?.title || ''}` : goal ? '编辑目标' : '新建目标'} onMouseDown={(event) => event.stopPropagation()}>
        <header className="record-detail-modal-header flex shrink-0 items-center justify-between border-b border-stone-100 bg-white/50 p-5 md:p-6">
          <button type="button" onClick={onCancel} className="-ml-2 rounded-full p-2 text-stone-500 transition-colors hover:bg-stone-100" aria-label="关闭"><X size={22} /></button>
          <div className="flex min-w-0 flex-col items-center text-center"><h2 className="truncate font-serif text-lg font-semibold text-stone-900">{focusItemId ? '编辑推进项' : goal ? '编辑目标' : '新建目标'}</h2>{focusItemId && <span className="mt-0.5 max-w-48 truncate text-[11px] text-stone-400">{editingItem?.title}</span>}</div>
          <button type="button" onClick={save} className="-mr-2 rounded-full p-2 text-stone-700 transition-colors hover:bg-stone-100" aria-label={focusItemId ? '保存推进项' : '保存目标'}><Check size={21} strokeWidth={2.4} /></button>
        </header>
        {!focusItemId && <section className="grid gap-4 border-b border-stone-200 py-5 md:grid-cols-2">
          <label className="text-xs text-stone-500">目标名称<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} /></label>
          <div><label className="mb-1 block text-xs text-stone-500">所属领域</label><CustomSelect value={scopeId} options={scopes.filter((scope) => !scope.isArchived).map((scope) => ({ value: scope.id, label: scope.name }))} onChange={setScopeId} ariaLabel="所属领域" /></div>
          <label className="text-xs text-stone-500">开始日期<input inputMode="numeric" maxLength={8} placeholder="YYYYMMDD" value={startDigits} onChange={(event) => setStartDigits(event.target.value.replace(/\D/g, '').slice(0, 8))} className={fieldClass} /></label>
          <label className="text-xs text-stone-500">结束日期<input inputMode="numeric" maxLength={8} placeholder="YYYYMMDD" value={endDigits} onChange={(event) => setEndDigits(event.target.value.replace(/\D/g, '').slice(0, 8))} className={fieldClass} /></label>
          <div className="flex flex-wrap gap-2 md:col-span-2">{([{ key: 'week', label: '本周' }, { key: 'month', label: '本月' }, { key: 'quarter', label: '本季度' }, { key: 'year', label: '本年' }] as const).map((preset) => <button key={preset.key} type="button" onClick={() => setPreset(preset.key)} className="border-b border-stone-300 px-1 py-1 text-xs text-stone-500 hover:text-stone-900">{preset.label}</button>)}</div>
          <label className="text-xs text-stone-500 md:col-span-2">动机与成功标准<textarea value={motivation} onChange={(event) => setMotivation(event.target.value)} rows={2} className={`${fieldClass} resize-y`} /></label>
        </section>}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 no-scrollbar">
        <section className="py-2">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">推进项 <span className="font-normal text-stone-400">{focusItemId ? 1 : items.length}</span></h3>{!focusItemId && <div className="flex flex-wrap gap-2">{(['log_metric', 'todo_project', 'habit_rate', 'manual_milestone'] as const).map((kind) => <button key={kind} type="button" onClick={() => setItems((previous) => [...previous, makeItem(kind, previous.length)])} className="border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-600 hover:text-stone-900">+ {kind === 'log_metric' ? '记录统计' : kind === 'todo_project' ? '任务项目' : kind === 'habit_rate' ? '日课达成' : '手动里程碑'}</button>)}</div>}</div>
          <div className="mt-4 divide-y divide-stone-200">
            {visibleItems.map((item) => <article key={item.id} className="py-4">
              <div className="mb-4 flex items-center gap-2 text-sm font-medium text-stone-700"><span>{item.kind === 'log_metric' ? '记录统计' : item.kind === 'todo_project' ? '任务项目' : item.kind === 'habit_rate' ? '日课达成' : '手动里程碑'}</span></div>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
                <label className="text-xs text-stone-600">推进项名称<input value={item.title} onChange={(event) => updateItem(item.id, { title: event.target.value })} className={fieldClass} /></label>
                <label className="text-xs text-stone-600">权重<input type="number" min="0.01" step="0.1" value={item.weight} onChange={(event) => updateItem(item.id, { weight: Number(event.target.value) })} className={fieldClass} /><span className="mt-1 block text-xs text-stone-500">决定该项对目标总进度的影响。</span></label>
                {!focusItemId && <button type="button" onClick={() => setItems((previous) => previous.filter((candidate) => candidate.id !== item.id))} className="min-h-11 text-left text-xs text-stone-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">移除此推进项</button>}
              </div>
              {item.kind !== 'manual_milestone' && <details className="mt-4 border-t border-stone-200 pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm text-stone-700">单独统计区间（可选）</summary><p className="mb-2 text-xs text-stone-600">留空时使用目标周期。</p><div className="grid grid-cols-2 gap-3">{(['start', 'end'] as const).map((edge) => <label key={edge} className="text-xs text-stone-600">{edge === 'start' ? '开始日期' : '结束日期'}<input inputMode="numeric" maxLength={8} placeholder="YYYYMMDD" value={itemDateDrafts[item.id]?.[edge] ?? dateDigits((edge === 'start' ? item.startDate : item.endDate) || '')} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setItemDateDrafts((previous) => ({ ...previous, [item.id]: { ...previous[item.id], [edge]: digits } })); }} className={fieldClass} /></label>)}</div></details>}
              {item.kind === 'log_metric' && <div className="mt-3 grid gap-3 md:grid-cols-2">
                <CustomSelect value={item.metric} options={metricOptions} onChange={(value) => updateItem(item.id, { metric: value as GoalMetric })} ariaLabel="统计指标" label="统计指标" />
                <label className="text-xs text-stone-600">{metricTargetLabels[item.metric]}<input type="number" min="0.01" step="any" value={item.metric.includes('duration') ? item.targetValue / 3600 : item.targetValue} onChange={(event) => updateItem(item.id, { targetValue: Number(event.target.value) * (item.metric.includes('duration') ? 3600 : 1) })} className={fieldClass} />{item.metric === 'attribute_sum' && <span className="mt-1 block text-xs text-stone-500">计量单位：{item.attributeConfig?.unit || '选择数值属性后显示'}</span>}</label>
                {item.metric === 'attribute_sum' && <><CustomSelect value={item.attributeConfig?.activityId || ''} options={activityOptions} onChange={(activityId) => {
                  const activity = categories.flatMap((category) => category.activities).find((entry) => entry.id === activityId);
                  const attribute = activity?.attributes?.find((entry) => entry.valueType === 'number' || entry.type === 'number');
                  updateItem(item.id, { attributeConfig: attribute ? { activityId, attributeId: attribute.id, unit: attribute.unit || '' } : undefined });
                }} ariaLabel="活动标签" label="活动标签" placeholder="选择活动标签" />
                <CustomSelect value={item.attributeConfig?.attributeId || ''} options={categories.flatMap((category) => category.activities).find((activity) => activity.id === item.attributeConfig?.activityId)?.attributes?.filter((attribute) => attribute.valueType === 'number' || attribute.type === 'number').map((attribute) => ({ value: attribute.id, label: `${attribute.name}${attribute.unit ? `（${attribute.unit}）` : ''}` })) || []} onChange={(attributeId) => {
                  const attribute = categories.flatMap((category) => category.activities).flatMap((activity) => activity.attributes || []).find((entry) => entry.id === attributeId);
                  updateItem(item.id, { attributeConfig: item.attributeConfig ? { ...item.attributeConfig, attributeId, unit: attribute?.unit || '' } : undefined });
                }} ariaLabel="数值属性" label="数值属性" placeholder="选择数值属性" />
                </>}
                <label className="text-xs text-stone-600 md:col-span-2">筛选表达式<input value={item.filterExpression || ''} onChange={(event) => updateItem(item.id, { filterExpression: event.target.value })} placeholder="#标签 %领域 @待办" className={fieldClass} /><span className="mt-1 block text-xs text-stone-500">筛选符合标签、领域或待办条件的记录</span></label>
                <p className="text-xs text-stone-600 md:col-span-2">当前统计区间匹配 <span className="font-medium tabular-nums text-stone-800">{getMetricPreview(item).hits}</span> 条记录</p>
                <section className="md:col-span-2 border-t border-stone-200 pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-stone-800">分段配额</h4>
                      <p className="mt-1 max-w-md text-xs leading-5 text-stone-600">按每段日期占整个统计区间的比例，自动分配目标值。</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => generateCheckpoints(item, 'week')} className="min-h-11 px-2 text-xs text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">按周生成</button>
                      <button type="button" onClick={() => generateCheckpoints(item, 'month')} className="min-h-11 px-2 text-xs text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">按月生成</button>
                      <button type="button" onClick={() => updateItem(item.id, { checkpoints: [...(item.checkpoints || []), { id: newId(), title: '阶段 ' + ((item.checkpoints || []).length + 1), startDate: startDigits.length === 8 ? asDate(startDigits) : '', endDate: endDigits.length === 8 ? asDate(endDigits) : '', targetValue: checkpointTarget(item, startDigits.length === 8 ? asDate(startDigits) : '', endDigits.length === 8 ? asDate(endDigits) : '', startDigits.length === 8 ? asDate(startDigits) : '', endDigits.length === 8 ? asDate(endDigits) : '') }] })} className="min-h-11 px-2 text-xs text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500">添加阶段</button>
                    </div>
                  </div>
                  {item.checkpoints?.map((checkpoint, index) => {
                    const stageStart = checkpointDateDrafts[checkpoint.id]?.start ? asDate(checkpointDateDrafts[checkpoint.id].start!) : checkpoint.startDate;
                    const stageEnd = checkpointDateDrafts[checkpoint.id]?.end ? asDate(checkpointDateDrafts[checkpoint.id].end!) : checkpoint.endDate;
                    const autoTarget = checkpointTarget(item, stageStart, stageEnd, item.startDate || (startDigits.length === 8 ? asDate(startDigits) : ''), item.endDate || (endDigits.length === 8 ? asDate(endDigits) : ''));
                    const unit = item.metric === 'frequency_days' ? '天' : item.metric === 'record_count' ? '条' : item.attributeConfig?.unit;
                    const quotaLabel = item.metric.includes('duration')
                      ? formatGoalHours(autoTarget)
                      : autoTarget.toFixed(1) + (unit ? ' ' + unit : '');
                    return <div key={checkpoint.id} className="mt-4 border-t border-stone-200 pt-4">
                      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
                        <h5 className="text-sm font-medium text-stone-800">阶段 {index + 1}</h5>
                        <button type="button" aria-label={'删除阶段：' + (checkpoint.title || '未命名')} onClick={() => updateItem(item.id, { checkpoints: item.checkpoints?.filter((entry) => entry.id !== checkpoint.id) })} className="grid h-11 w-11 shrink-0 place-items-center text-stone-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"><X size={16} /></button>
                      </div>
                      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                        <label className="text-xs text-stone-600 sm:col-span-2">阶段名称<input value={checkpoint.title} onChange={(event) => updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, title: event.target.value } : entry) })} className={fieldClass} placeholder="例如：第 1 周" /></label>
                        <label className="text-xs text-stone-600">开始日期<input inputMode="numeric" maxLength={8} value={checkpointDateDrafts[checkpoint.id]?.start ?? dateDigits(checkpoint.startDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setCheckpointDateDrafts((previous) => ({ ...previous, [checkpoint.id]: { ...previous[checkpoint.id], start: digits } })); if (validDate(digits)) updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, startDate: asDate(digits) } : entry) }); }} className={fieldClass} placeholder="YYYYMMDD" /></label>
                        <label className="text-xs text-stone-600">结束日期<input inputMode="numeric" maxLength={8} value={checkpointDateDrafts[checkpoint.id]?.end ?? dateDigits(checkpoint.endDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setCheckpointDateDrafts((previous) => ({ ...previous, [checkpoint.id]: { ...previous[checkpoint.id], end: digits } })); if (validDate(digits)) updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, endDate: asDate(digits) } : entry) }); }} className={fieldClass} placeholder="YYYYMMDD" /></label>
                      </div>
                      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-stone-600" aria-label={'自动计算的本阶段配额：' + quotaLabel}>
                        <span>自动配额</span><strong className="font-mono text-sm font-medium tabular-nums text-stone-800">{quotaLabel}</strong>
                      </div>
                    </div>;
                  })}
                </section>
              </div>}
              {item.kind === 'todo_project' && <div className="mt-3 space-y-3"><div className="grid gap-3 md:grid-cols-2"><CustomSelect value={item.mode} options={[{ value: 'bound_parent_todo', label: '绑定父待办' }, { value: 'filter_count', label: '筛选已完成待办数' }]} onChange={(mode) => updateItem(item.id, mode === 'bound_parent_todo' ? { mode: 'bound_parent_todo', parentTodoId: undefined } : { mode: 'filter_count', targetValue: item.targetValue || 1 })} ariaLabel="任务项目模式" />{item.mode === 'bound_parent_todo' ? <><input value={todoQuery} onChange={(event) => setTodoQuery(event.target.value)} placeholder="搜索父待办" className={fieldClass} /><CustomSelect value={todoCategoryId} options={[{ value: 'all', label: '全部分类' }, ...todoCategories.map((category) => ({ value: category.id, label: category.name }))]} onChange={setTodoCategoryId} ariaLabel="待办分类" /><CustomSelect value={item.parentTodoId || ''} options={filteredRootTodos.map((todo) => ({ value: todo.id, label: `${todo.title} · ${todoCategories.find((category) => category.id === todo.categoryId)?.name || '未分类'}` }))} onChange={(parentTodoId) => updateItem(item.id, { parentTodoId })} ariaLabel="绑定父待办" placeholder="选择父待办" /></> : <label className="text-[11px] text-stone-400">目标完成数<input type="number" min="1" value={item.targetValue || ''} onChange={(event) => updateItem(item.id, { targetValue: Number(event.target.value) })} className={fieldClass} /></label>}</div>{item.mode === 'bound_parent_todo' && item.parentTodoId && <p className="text-xs text-stone-500">当前叶任务 {(() => { const leaves = todoTree(item.parentTodoId); return `${leaves.filter((todo) => todo.isCompleted).length} / ${leaves.length}`; })()}</p>}</div>}
              {item.kind === 'todo_project' && item.mode === 'filter_count' && <label className="mt-3 block text-[11px] text-stone-400">筛选表达式<input value={item.filterExpression || ''} onChange={(event) => updateItem(item.id, { filterExpression: event.target.value })} className={fieldClass} /></label>}
              {item.kind === 'habit_rate' && <div className="mt-3 space-y-5">
                <div className="grid gap-3 md:grid-cols-2"><CustomSelect value={item.habitId} options={habits} onChange={(habitId) => updateItem(item.id, { habitId })} ariaLabel="绑定日课" placeholder="选择日课" /><label className="text-[11px] text-stone-500">目标保持率（%）<input type="number" min="1" max="100" value={Math.round(item.targetRate * 100)} onChange={(event) => updateItem(item.id, { targetRate: Number(event.target.value) / 100 })} className={fieldClass} /></label></div>
                <section aria-label="日课统计阶段" className="border-t border-stone-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="text-sm font-medium text-stone-700">分阶段统计</h4><p className="mt-1 text-xs text-stone-500">每阶段显示计划次数、实际完成和达成率。</p></div><CustomSelect value={item.phaseMode || 'auto'} options={[{ value: 'auto', label: '自动分段' }, { value: 'week', label: '按周' }, { value: 'month', label: '按月' }, { value: 'quarter', label: '按季度' }, { value: 'year', label: '按年' }, { value: 'custom', label: '自定义阶段' }]} onChange={(phaseMode) => {
                    const start = item.startDate || (validDate(startDigits) ? asDate(startDigits) : '');
                    const end = item.endDate || (validDate(endDigits) ? asDate(endDigits) : '');
                    if (!validDate(dateDigits(start)) || !validDate(dateDigits(end)) || end < start) return setError('请先设置有效的统计区间');
                    if (phaseMode === 'auto') return updateItem(item.id, { phaseMode, phases: undefined });
                    if (phaseMode === 'custom') return updateItem(item.id, { phaseMode, phases: buildHabitPhases({ startDate: start, endDate: end, phaseMode: item.phaseMode }).map((phase) => ({ ...phase, id: newId() })) });
                    if (phaseMode === 'week' || phaseMode === 'month' || phaseMode === 'quarter' || phaseMode === 'year') return updateItem(item.id, { phaseMode, phases: undefined });
                  }} ariaLabel="日课阶段方式" /></div>
                  {(item.phases || []).map((phase, index) => <div key={phase.id} className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-b border-stone-100 pb-2">
                    {item.phaseMode === 'custom' ? <label className="col-span-2 text-xs text-stone-500">第 {index + 1} 阶段<input value={phase.title} onChange={(event) => updateHabitPhase(item.id, phase.id, { title: event.target.value })} className={fieldClass} placeholder="阶段名称" /></label> : <p className="col-span-2 text-xs text-stone-500">{phase.title}</p>}
                    {item.phaseMode === 'custom' ? <><label className="text-xs text-stone-500">开始日期<input inputMode="numeric" autoComplete="off" maxLength={8} value={habitPhaseDateDrafts[phase.id]?.start ?? dateDigits(phase.startDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setHabitPhaseDateDrafts((previous) => ({ ...previous, [phase.id]: { ...previous[phase.id], start: digits } })); if (validDate(digits)) updateHabitPhase(item.id, phase.id, { startDate: asDate(digits) }); }} className={fieldClass} placeholder="YYYYMMDD" /></label><label className="text-xs text-stone-500">结束日期<input inputMode="numeric" autoComplete="off" maxLength={8} value={habitPhaseDateDrafts[phase.id]?.end ?? dateDigits(phase.endDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setHabitPhaseDateDrafts((previous) => ({ ...previous, [phase.id]: { ...previous[phase.id], end: digits } })); if (validDate(digits)) updateHabitPhase(item.id, phase.id, { endDate: asDate(digits) }); }} className={fieldClass} placeholder="YYYYMMDD" /></label></> : <p className="col-span-2 font-mono text-[11px] tabular-nums text-stone-500">{phase.startDate} — {phase.endDate}</p>}
                  </div>)}
                  {item.phaseMode === 'custom' && <button type="button" onClick={() => addHabitPhase(item)} className="mt-3 min-h-11 text-sm text-stone-600">+ 拆分最长阶段</button>}
                </section>
              </div>}
              {item.kind === 'manual_milestone' && <div className="mt-3 space-y-3"><CustomSelect value={item.inputType} options={[{ value: 'boolean', label: '单次勾选' }, { value: 'stages', label: '多阶段勾选' }]} onChange={(inputType) => updateItem(item.id, inputType === 'boolean' ? { inputType: 'boolean', isCompleted: false, completedAt: undefined } : { inputType: 'stages', isCompleted: undefined, completedAt: undefined, stages: [{ id: newId(), title: '', isCompleted: false, weight: 1 }] })} ariaLabel="里程碑形态" />{item.inputType === 'stages' && <div className="space-y-2">{item.stages?.map((stage) => <div key={stage.id} className="grid grid-cols-[auto_minmax(0,1fr)_80px_auto] items-center gap-2"><GoalCheckbox checked={stage.isCompleted} onChange={(completed) => updateStage(item.id, stage.id, { isCompleted: completed, completedAt: completed ? new Date().toISOString() : undefined })} label={`完成${stage.title || '阶段'}`} /><input value={stage.title} onChange={(event) => updateStage(item.id, stage.id, { title: event.target.value })} placeholder="阶段名称" className={fieldClass} /><input type="number" min="0.01" step="any" aria-label="阶段权重" value={stage.weight} onChange={(event) => updateStage(item.id, stage.id, { weight: Number(event.target.value) })} className={fieldClass} /><button type="button" aria-label="删除阶段" onClick={() => updateItem(item.id, { stages: item.stages?.filter((entry) => entry.id !== stage.id) })} className="text-stone-400">×</button></div>)}<button type="button" onClick={() => updateItem(item.id, { stages: [...(item.stages || []), { id: newId(), title: '', isCompleted: false, weight: 1 }] })} className="text-xs text-stone-500">+ 添加阶段</button></div>}</div>}
            </article>)}
            {!items.length && <p className="py-8 text-center text-sm text-stone-400">选择一种推进项开始配置</p>}
          </div>
        </section>
        {error && <p role="alert" className="mb-3 mt-4 text-sm text-red-700">{error}</p>}
        </div>
      </div>
    </div>
  );
};

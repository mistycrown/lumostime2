/**
 * @file GoalV2Editor.tsx
 * @updated 2026-11-24: Exposes independent item windows and numeric milestone units with strict draft validation.
 * @input A v2 goal draft and the available scope, activity, todo, and habit data
 * @output Validated v2 goal container with one or more weighted progress items
 * @pos Component (Goal Editor)
 * @description Edits the three-layer goal model using digit-only local dates.
 * @updated 2026-11-23: Adds matching-log previews and decimal-hour/minute duration input.
 * @updated 2026-11-23: Adds period presets, todo search/filter previews, checkpoint generation and adjustment reasons.
 */
import React, { useMemo, useState } from 'react';
import { GoalItem, GoalV2, GoalMetric, Scope, Category, TodoItem, TodoCategory, CheckTemplate, Log } from '../types';
import { CustomSelect } from './CustomSelect';
import { parseFilterExpression, matchesFilter } from '../utils/filterUtils';
import { filterCountableLogs } from '../utils/statLogUtils';
import { validateGoalV2 } from '../utils/goalValidation';
import { FeatureHint } from './FeatureHint';
import { GOAL_CONTAINER_HINT, GOAL_ITEM_HINTS } from '../constants/goalHints';

interface GoalV2EditorProps {
  goal: GoalV2 | null;
  scopes: Scope[];
  categories: Category[];
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  checkTemplates: CheckTemplate[];
  logs: Log[];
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
const newId = (): string => crypto.randomUUID();
const metricOptions: Array<{ value: GoalMetric; label: string }> = [
  { value: 'duration_raw', label: '投入时长' },
  { value: 'duration_weighted', label: '有效时长' },
  { value: 'frequency_days', label: '活跃天数' },
  { value: 'record_count', label: '记录条数' },
  { value: 'attribute_sum', label: '数值属性求和' },
  { value: 'duration_limit', label: '时长上限' }
];

const makeItem = (kind: GoalItem['kind'], order: number): GoalItem => {
  const base = { id: newId(), title: '', weight: 1, order };
  if (kind === 'log_metric') return { ...base, kind, metric: 'duration_raw', targetValue: 3600 };
  if (kind === 'todo_project') return { ...base, kind, mode: 'bound_parent_todo' };
  if (kind === 'habit_rate') return { ...base, kind, habitId: '', targetRate: 0.8 };
  return { ...base, kind, inputType: 'boolean', isCompleted: false };
};

const targetSignature = (item: GoalItem): string => {
  switch (item.kind) {
    case 'log_metric': return JSON.stringify([item.metric, item.targetValue, item.attributeConfig]);
    case 'todo_project': return JSON.stringify([item.mode, item.targetValue]);
    case 'habit_rate': return JSON.stringify(item.targetRate);
    case 'manual_milestone': return item.inputType === 'numeric' ? JSON.stringify([item.startValue, item.targetValue]) : item.inputType;
    default: { const exhaustive: never = item; return exhaustive; }
  }
};

const fieldClass = 'w-full border-b border-stone-200 bg-transparent px-1 py-2 text-sm text-stone-800 outline-none focus:border-stone-500';
export const GoalV2Editor: React.FC<GoalV2EditorProps> = ({ goal, scopes, categories, todos, todoCategories, checkTemplates, logs, onSave, onCancel }) => {
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [title, setTitle] = useState(goal?.title || '');
  const [scopeId, setScopeId] = useState(goal?.scopeId || scopes.find((scope) => !scope.isArchived)?.id || '');
  const [startDigits, setStartDigits] = useState(dateDigits(goal?.startDate || todayString));
  const [endDigits, setEndDigits] = useState(dateDigits(goal?.endDate || todayString));
  const [motivation, setMotivation] = useState(goal?.motivation || '');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [items, setItems] = useState<GoalItem[]>(goal?.items || []);
  const [durationInputModes, setDurationInputModes] = useState<Record<string, 'hours' | 'minutes'>>({});
  const [checkpointDateDrafts, setCheckpointDateDrafts] = useState<Record<string, { start?: string; end?: string }>>({});
  const [itemDateDrafts, setItemDateDrafts] = useState<Record<string, { start?: string; end?: string }>>({});
  const [stageDateDrafts, setStageDateDrafts] = useState<Record<string, string>>({});
  const [todoQuery, setTodoQuery] = useState('');
  const [todoCategoryId, setTodoCategoryId] = useState('all');
  const [error, setError] = useState('');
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
    if (!validDate(dateDigits(startDate)) || !validDate(dateDigits(endDate)) || endDate < startDate) return { hits: 0, samples: [] as Log[] };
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
    return { hits: hits.length, samples: [...hits].sort((a, b) => b.startTime - a.startTime).slice(0, 3) };
  };

  const updateItem = (id: string, patch: Record<string, unknown>) => setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } as GoalItem : item));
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
    updateItem(item.id, { checkpoints: segments.map((segment, index) => ({ id: newId(), title: period === 'week' ? `第 ${index + 1} 周` : `${Number(segment.startDate.slice(5, 7))} 月`, ...segment, targetValue: item.targetValue / segments.length })) });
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
    const invalidStageDate = items.some((item) => item.kind === 'manual_milestone' && item.stages?.some((stage) => { const digits = stageDateDrafts[stage.id]; return digits !== undefined && digits !== '' && !validDate(digits); }));
    if (invalidItemDate || invalidCheckpointDate || invalidStageDate) return setError('请填写有效的 8 位日期');
    const now = new Date().toISOString();
    const next: GoalV2 = {
      ...(goal || { id: newId(), status: 'active' as const, createdAt: now, adjustments: [], order: Date.now(), schemaVersion: 2 as const }),
      title: title.trim(), scopeId, startDate, endDate, motivation: motivation.trim() || undefined,
      items: items.map((item, index) => {
        if (item.kind === 'manual_milestone') return { ...item, order: index };
        const draft = itemDateDrafts[item.id];
        return { ...item, order: index,
          startDate: draft?.start !== undefined ? (draft.start ? asDate(draft.start) : undefined) : item.startDate,
          endDate: draft?.end !== undefined ? (draft.end ? asDate(draft.end) : undefined) : item.endDate };
      }), updatedAt: now, schemaVersion: 2
    };
    if (goal) {
      const datesChanged = goal.startDate !== startDate || goal.endDate !== endDate;
      const itemsChanged = JSON.stringify(goal.items) !== JSON.stringify(next.items);
      const targetChanged = goal.title !== next.title || goal.motivation !== next.motivation || items.some((item) => {
        const previous = goal.items.find((candidate) => candidate.id === item.id);
        return previous !== undefined && targetSignature(previous) !== targetSignature(item);
      });
      if (datesChanged || itemsChanged || targetChanged) {
        const type = goal.status === 'paused' ? 'change_items' : datesChanged && endDate > goal.endDate ? 'extend_deadline' : targetChanged ? 'change_target' : 'change_items';
        const summary = datesChanged ? `周期由 ${goal.startDate} 至 ${goal.endDate} 调整为 ${startDate} 至 ${endDate}` : targetChanged ? '调整目标成功标准或目标值' : '更新推进项配置';
        next.adjustments = [...goal.adjustments, { id: newId(), createdAt: now, type, summary, reason: adjustmentReason.trim() || undefined, beforeSnapshot: { title: goal.title, motivation: goal.motivation, startDate: goal.startDate, endDate: goal.endDate, items: goal.items }, afterSnapshot: { title: next.title, motivation: next.motivation, startDate, endDate, items: next.items } }];
      }
    }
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
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-stone-950/40 md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={goal ? '编辑目标' : '新建目标'}>
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto bg-stone-50 px-5 pb-6 pt-5 md:px-8">
        <header className="flex items-center justify-between border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3"><h2 className="font-serif text-2xl font-semibold text-stone-900">{goal ? '编辑目标' : '新建目标'}</h2><FeatureHint hintId="goal-editor" title="目标字段" message={GOAL_CONTAINER_HINT} /></div>
          <button type="button" onClick={onCancel} className="px-2 py-1 text-sm text-stone-500" aria-label="关闭">关闭</button>
        </header>
        <section className="grid gap-4 border-b border-stone-200 py-5 md:grid-cols-2">
          <label className="text-xs text-stone-500">目标名称<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} /></label>
          <div><label className="mb-1 block text-xs text-stone-500">所属领域</label><CustomSelect value={scopeId} options={scopes.filter((scope) => !scope.isArchived).map((scope) => ({ value: scope.id, label: scope.name }))} onChange={setScopeId} ariaLabel="所属领域" /></div>
          <label className="text-xs text-stone-500">开始日期<input inputMode="numeric" maxLength={8} placeholder="YYYYMMDD" value={startDigits} onChange={(event) => setStartDigits(event.target.value.replace(/\D/g, '').slice(0, 8))} className={fieldClass} /></label>
          <label className="text-xs text-stone-500">结束日期<input inputMode="numeric" maxLength={8} placeholder="YYYYMMDD" value={endDigits} onChange={(event) => setEndDigits(event.target.value.replace(/\D/g, '').slice(0, 8))} className={fieldClass} /></label>
          <div className="flex flex-wrap gap-2 md:col-span-2">{([{ key: 'week', label: '本周' }, { key: 'month', label: '本月' }, { key: 'quarter', label: '本季度' }, { key: 'year', label: '本年' }] as const).map((preset) => <button key={preset.key} type="button" onClick={() => setPreset(preset.key)} className="border-b border-stone-300 px-1 py-1 text-xs text-stone-500 hover:text-stone-900">{preset.label}</button>)}</div>
          <label className="text-xs text-stone-500 md:col-span-2">动机与成功标准<textarea value={motivation} onChange={(event) => setMotivation(event.target.value)} rows={2} className={`${fieldClass} resize-y`} /></label>
          {goal && <label className="text-xs text-stone-500 md:col-span-2">本次调整原因<input value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} className={fieldClass} /></label>}
        </section>
        <section className="py-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-stone-800">推进项 <span className="font-normal text-stone-400">{items.length}</span></h3><div className="flex flex-wrap gap-2">{(['log_metric', 'todo_project', 'habit_rate', 'manual_milestone'] as const).map((kind) => <button key={kind} type="button" onClick={() => setItems((previous) => [...previous, makeItem(kind, previous.length)])} className="border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-600 hover:text-stone-900">+ {kind === 'log_metric' ? '记录统计' : kind === 'todo_project' ? '任务项目' : kind === 'habit_rate' ? '日课达成' : '手动里程碑'}</button>)}</div></div>
          <div className="mt-4 divide-y divide-stone-200">
            {items.map((item) => <article key={item.id} className="py-4">
              <div className="mb-2 flex items-center gap-2 text-[11px] text-stone-400"><span>{item.kind === 'log_metric' ? '记录统计' : item.kind === 'todo_project' ? '任务项目' : item.kind === 'habit_rate' ? '日课达成' : '手动里程碑'}</span><FeatureHint hintId={`goal-editor-${item.kind}`} title="推进项字段" message={GOAL_ITEM_HINTS[item.kind]} /></div>
              <div className="grid gap-3 md:grid-cols-[1fr_110px_auto]">
                <input aria-label="推进项名称" placeholder="推进项名称" value={item.title} onChange={(event) => updateItem(item.id, { title: event.target.value })} className={fieldClass} />
                <label className="text-[11px] text-stone-400">权重<input type="number" min="0.01" step="0.1" value={item.weight} onChange={(event) => updateItem(item.id, { weight: Number(event.target.value) })} className={fieldClass} /></label>
                <button type="button" onClick={() => setItems((previous) => previous.filter((candidate) => candidate.id !== item.id))} className="text-xs text-stone-400 hover:text-red-700">移除</button>
              </div>
              {item.kind !== 'manual_milestone' && <details className="mt-3"><summary className="cursor-pointer text-xs text-stone-500">独立统计区间（可选）</summary><div className="mt-2 grid grid-cols-2 gap-3">{(['start', 'end'] as const).map((edge) => <label key={edge} className="text-[11px] text-stone-400">{edge === 'start' ? '开始日期' : '结束日期'}<input inputMode="numeric" maxLength={8} placeholder="留空继承目标周期" value={itemDateDrafts[item.id]?.[edge] ?? dateDigits((edge === 'start' ? item.startDate : item.endDate) || '')} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setItemDateDrafts((previous) => ({ ...previous, [item.id]: { ...previous[item.id], [edge]: digits } })); }} className={fieldClass} /></label>)}</div></details>}
              {item.kind === 'log_metric' && <div className="mt-3 grid gap-3 md:grid-cols-2">
                <CustomSelect value={item.metric} options={metricOptions} onChange={(value) => updateItem(item.id, { metric: value as GoalMetric })} ariaLabel="记录指标" />
                <label className="text-[11px] text-stone-400">{item.metric.includes('duration') ? '目标时长' : '目标值'}{item.metric.includes('duration') && <span className="ml-2 inline-flex border border-stone-200"><button type="button" onClick={() => setDurationInputModes((previous) => ({ ...previous, [item.id]: 'hours' }))} className={`px-2 py-1 ${durationInputModes[item.id] !== 'minutes' ? 'bg-stone-800 text-white' : 'text-stone-500'}`}>小时</button><button type="button" onClick={() => setDurationInputModes((previous) => ({ ...previous, [item.id]: 'minutes' }))} className={`px-2 py-1 ${durationInputModes[item.id] === 'minutes' ? 'bg-stone-800 text-white' : 'text-stone-500'}`}>分钟</button></span>}<input type="number" min="0.01" step="any" value={item.metric.includes('duration') ? item.targetValue / (durationInputModes[item.id] === 'minutes' ? 60 : 3600) : item.targetValue} onChange={(event) => updateItem(item.id, { targetValue: Number(event.target.value) * (item.metric.includes('duration') ? durationInputModes[item.id] === 'minutes' ? 60 : 3600 : 1) })} className={fieldClass} /></label>
                {item.metric === 'attribute_sum' && <><CustomSelect value={item.attributeConfig?.activityId || ''} options={activityOptions} onChange={(activityId) => {
                  const activity = categories.flatMap((category) => category.activities).find((entry) => entry.id === activityId);
                  const attribute = activity?.attributes?.find((entry) => entry.valueType === 'number' || entry.type === 'number');
                  updateItem(item.id, { attributeConfig: attribute ? { activityId, attributeId: attribute.id, unit: attribute.unit || '' } : undefined });
                }} ariaLabel="数值标签" placeholder="选择活动标签" />
                <CustomSelect value={item.attributeConfig?.attributeId || ''} options={categories.flatMap((category) => category.activities).find((activity) => activity.id === item.attributeConfig?.activityId)?.attributes?.filter((attribute) => attribute.valueType === 'number' || attribute.type === 'number').map((attribute) => ({ value: attribute.id, label: `${attribute.name}${attribute.unit ? `（${attribute.unit}）` : ''}` })) || []} onChange={(attributeId) => {
                  const attribute = categories.flatMap((category) => category.activities).flatMap((activity) => activity.attributes || []).find((entry) => entry.id === attributeId);
                  updateItem(item.id, { attributeConfig: item.attributeConfig ? { ...item.attributeConfig, attributeId, unit: attribute?.unit || '' } : undefined });
                }} ariaLabel="数值属性" placeholder="选择数值属性" />
                </>}
                <label className="text-[11px] text-stone-400 md:col-span-2">筛选表达式<input value={item.filterExpression || ''} onChange={(event) => updateItem(item.id, { filterExpression: event.target.value })} placeholder="#标签 %领域 @待办" className={fieldClass} /></label>
                <div className="md:col-span-2 border-l-2 border-stone-200 pl-3 text-xs text-stone-500">
                  {(() => { const preview = getMetricPreview(item); return <><p>当前周期命中 {preview.hits} 条记录</p>{preview.samples.map((log) => <p key={log.id} className="mt-1 text-[11px] text-stone-400">{new Date(log.startTime).toLocaleDateString()} · {log.title || categories.flatMap((category) => category.activities).find((activity) => activity.id === log.activityId)?.name || '记录'}</p>)}</>; })()}
                </div>
                <div className="md:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-stone-400">分段检查点</span><div className="flex gap-3"><button type="button" onClick={() => generateCheckpoints(item, 'week')} className="text-xs text-stone-500">按周生成</button><button type="button" onClick={() => generateCheckpoints(item, 'month')} className="text-xs text-stone-500">按月生成</button><button type="button" onClick={() => updateItem(item.id, { checkpoints: [...(item.checkpoints || []), { id: newId(), title: `阶段 ${(item.checkpoints || []).length + 1}`, startDate: startDigits.length === 8 ? asDate(startDigits) : '', endDate: endDigits.length === 8 ? asDate(endDigits) : '', targetValue: item.targetValue }] })} className="text-xs text-stone-500">+ 添加阶段</button></div></div>{item.checkpoints?.map((checkpoint) => <div key={checkpoint.id} className="mt-2 grid gap-2 md:grid-cols-[1fr_100px_100px_100px_auto]"><input value={checkpoint.title} onChange={(event) => updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, title: event.target.value } : entry) })} className={fieldClass} placeholder="阶段名称" /><input inputMode="numeric" maxLength={8} value={checkpointDateDrafts[checkpoint.id]?.start ?? dateDigits(checkpoint.startDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setCheckpointDateDrafts((previous) => ({ ...previous, [checkpoint.id]: { ...previous[checkpoint.id], start: digits } })); if (validDate(digits)) updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, startDate: asDate(digits) } : entry) }); }} className={fieldClass} placeholder="开始 YYYYMMDD" /><input inputMode="numeric" maxLength={8} value={checkpointDateDrafts[checkpoint.id]?.end ?? dateDigits(checkpoint.endDate)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setCheckpointDateDrafts((previous) => ({ ...previous, [checkpoint.id]: { ...previous[checkpoint.id], end: digits } })); if (validDate(digits)) updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, endDate: asDate(digits) } : entry) }); }} className={fieldClass} placeholder="结束 YYYYMMDD" /><input type="number" min="0.01" step="any" value={checkpoint.targetValue} onChange={(event) => updateItem(item.id, { checkpoints: item.checkpoints?.map((entry) => entry.id === checkpoint.id ? { ...entry, targetValue: Number(event.target.value) } : entry) })} className={fieldClass} /><button type="button" aria-label="删除阶段" onClick={() => updateItem(item.id, { checkpoints: item.checkpoints?.filter((entry) => entry.id !== checkpoint.id) })} className="text-stone-400">×</button></div>)}</div>
              </div>}
              {item.kind === 'todo_project' && <div className="mt-3 space-y-3"><div className="grid gap-3 md:grid-cols-2"><CustomSelect value={item.mode} options={[{ value: 'bound_parent_todo', label: '绑定父待办' }, { value: 'filter_count', label: '筛选已完成待办数' }]} onChange={(mode) => updateItem(item.id, mode === 'bound_parent_todo' ? { mode: 'bound_parent_todo', parentTodoId: undefined } : { mode: 'filter_count', targetValue: item.targetValue || 1 })} ariaLabel="任务项目模式" />{item.mode === 'bound_parent_todo' ? <><input value={todoQuery} onChange={(event) => setTodoQuery(event.target.value)} placeholder="搜索父待办" className={fieldClass} /><CustomSelect value={todoCategoryId} options={[{ value: 'all', label: '全部分类' }, ...todoCategories.map((category) => ({ value: category.id, label: category.name }))]} onChange={setTodoCategoryId} ariaLabel="待办分类" /><CustomSelect value={item.parentTodoId || ''} options={filteredRootTodos.map((todo) => ({ value: todo.id, label: `${todo.title} · ${todoCategories.find((category) => category.id === todo.categoryId)?.name || '未分类'}` }))} onChange={(parentTodoId) => updateItem(item.id, { parentTodoId })} ariaLabel="绑定父待办" placeholder="选择父待办" /></> : <label className="text-[11px] text-stone-400">目标完成数<input type="number" min="1" value={item.targetValue || ''} onChange={(event) => updateItem(item.id, { targetValue: Number(event.target.value) })} className={fieldClass} /></label>}</div>{item.mode === 'bound_parent_todo' && item.parentTodoId && <p className="text-xs text-stone-500">当前叶任务 {(() => { const leaves = todoTree(item.parentTodoId); return `${leaves.filter((todo) => todo.isCompleted).length} / ${leaves.length}`; })()}</p>}</div>}
              {item.kind === 'todo_project' && item.mode === 'filter_count' && <label className="mt-3 block text-[11px] text-stone-400">筛选表达式<input value={item.filterExpression || ''} onChange={(event) => updateItem(item.id, { filterExpression: event.target.value })} className={fieldClass} /></label>}
              {item.kind === 'manual_milestone' && item.inputType === 'numeric' && <label className="mt-3 block text-[11px] text-stone-400">单位<input value={item.unit || ''} onChange={(event) => updateItem(item.id, { unit: event.target.value })} className={fieldClass} /></label>}
              {item.kind === 'habit_rate' && <div className="mt-3 grid gap-3 md:grid-cols-2"><CustomSelect value={item.habitId} options={habits} onChange={(habitId) => updateItem(item.id, { habitId })} ariaLabel="绑定日课" placeholder="选择日课" /><label className="text-[11px] text-stone-400">目标保持率（%）<input type="number" min="1" max="100" value={Math.round(item.targetRate * 100)} onChange={(event) => updateItem(item.id, { targetRate: Number(event.target.value) / 100 })} className={fieldClass} /></label></div>}
              {item.kind === 'manual_milestone' && <div className="mt-3 space-y-3"><CustomSelect value={item.inputType} options={[{ value: 'boolean', label: '单次勾选' }, { value: 'numeric', label: '数值推进' }, { value: 'stages', label: '多阶段勾选' }]} onChange={(inputType) => updateItem(item.id, inputType === 'boolean' ? { inputType: 'boolean', isCompleted: false } : inputType === 'numeric' ? { inputType: 'numeric', startValue: 0, currentValue: 0, targetValue: 1 } : { inputType: 'stages', stages: [{ id: newId(), title: '', isCompleted: false, weight: 1 }] })} ariaLabel="里程碑形态" />{item.inputType === 'numeric' && <div className="grid grid-cols-3 gap-3">{(['startValue', 'currentValue', 'targetValue'] as const).map((key) => <label key={key} className="text-[11px] text-stone-400">{{ startValue: '起始值', currentValue: '当前值', targetValue: '目标值' }[key]}<input type="number" step="any" value={item[key] ?? 0} onChange={(event) => updateItem(item.id, { [key]: Number(event.target.value) })} className={fieldClass} /></label>)}</div>}{item.inputType === 'stages' && <div className="space-y-2">{item.stages?.map((stage) => <div key={stage.id} className="grid grid-cols-[auto_1fr_110px_80px_auto] items-center gap-2"><input type="checkbox" checked={stage.isCompleted} onChange={(event) => updateStage(item.id, stage.id, { isCompleted: event.target.checked, completedAt: event.target.checked ? new Date().toISOString() : undefined })} aria-label={`完成${stage.title || '阶段'}`} /><input value={stage.title} onChange={(event) => updateStage(item.id, stage.id, { title: event.target.value })} placeholder="阶段名称" className={fieldClass} /><input inputMode="numeric" maxLength={8} placeholder="预期 YYYYMMDD" value={stageDateDrafts[stage.id] ?? dateDigits(stage.dueDate || '')} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); setStageDateDrafts((previous) => ({ ...previous, [stage.id]: digits })); updateStage(item.id, stage.id, { dueDate: validDate(digits) ? asDate(digits) : undefined }); }} className={fieldClass} /><input type="number" min="0.01" step="any" aria-label="阶段权重" value={stage.weight} onChange={(event) => updateStage(item.id, stage.id, { weight: Number(event.target.value) })} className={fieldClass} /><button type="button" aria-label="删除阶段" onClick={() => updateItem(item.id, { stages: item.stages?.filter((entry) => entry.id !== stage.id) })} className="text-stone-400">×</button></div>)}<button type="button" onClick={() => updateItem(item.id, { stages: [...(item.stages || []), { id: newId(), title: '', isCompleted: false, weight: 1 }] })} className="text-xs text-stone-500">+ 添加阶段</button></div>}</div>}
            </article>)}
            {!items.length && <p className="py-8 text-center text-sm text-stone-400">选择一种推进项开始配置</p>}
          </div>
        </section>
        {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
        <footer className="flex justify-end gap-2 border-t border-stone-200 pt-4"><button type="button" onClick={onCancel} className="px-4 py-2 text-sm text-stone-500">取消</button><button type="button" onClick={save} className="bg-stone-900 px-4 py-2 text-sm text-white">保存目标</button></footer>
      </div>
    </div>
  );
};

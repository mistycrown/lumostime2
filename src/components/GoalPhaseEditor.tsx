/**
 * @file GoalPhaseEditor.tsx
 * @updated 2026-11-30: Adds an action to clear all dated stages.
 * @input Editable dated stages and optional statistic labels
 * @output Shared phase editor for record metrics and habits
 * @updated 2026-11-27: Aligns the section heading with the phase actions.
 * @updated 2026-11-27: Places quota controls above the editable date rows.
 */
import React from 'react';
import { X } from 'lucide-react';
import type { GoalMetricCheckpoint } from '../types';

type Phase = Pick<GoalMetricCheckpoint, 'id' | 'title' | 'startDate' | 'endDate'>;
type DateDrafts = Record<string, { startDate?: string; endDate?: string }>;

interface Props {
  heading: string;
  description?: string;
  allocationControl?: React.ReactNode;
  phases?: Phase[];
  dateDrafts: DateDrafts;
  onGenerate: (period: 'week' | 'month') => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onRename: (id: string, title: string) => void;
  onDateChange: (id: string, field: 'startDate' | 'endDate', digits: string) => void;
  renderStats?: (id: string) => React.ReactNode;
}

const actionClass = 'min-h-11 px-2 text-xs text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500';
const fieldClass = 'w-full border-b border-stone-200 bg-transparent px-1 py-2 text-sm text-stone-800 outline-none focus:border-stone-500';

export function GoalPhaseEditor({ heading, description, allocationControl, phases, dateDrafts, onGenerate, onAdd, onRemove, onClear, onRename, onDateChange, renderStats }: Props) {
  return <section aria-label={heading} className="border-t border-stone-200 pt-4 md:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <h4 className="text-sm font-semibold text-stone-800">{heading}</h4>
      <div className="ml-auto flex flex-wrap justify-end gap-x-2">
        <button type="button" onClick={() => onGenerate('week')} className={actionClass}>按周生成</button>
        <button type="button" onClick={() => onGenerate('month')} className={actionClass}>按月生成</button>
        <button type="button" onClick={onAdd} className={actionClass}>添加阶段</button>
        {Boolean(phases?.length) && <button type="button" onClick={onClear} className={actionClass}>删除全部阶段</button>}
      </div>
    </div>
    {description && <p className="max-w-md text-xs leading-5 text-stone-600">{description}</p>}
    {allocationControl}
    {phases?.map((phase, index) => <div key={phase.id} className="mt-4 border-t border-stone-200 pt-4">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
        <h5 className="text-sm font-medium text-stone-800">阶段 {index + 1}</h5>
        <button type="button" aria-label={'删除阶段：' + (phase.title || '未命名')} onClick={() => onRemove(phase.id)} className="grid h-11 w-11 shrink-0 place-items-center text-stone-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-500"><X size={16} /></button>
      </div>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <label className="text-xs text-stone-600 sm:col-span-2">阶段名称<input value={phase.title} onChange={(event) => onRename(phase.id, event.target.value)} className={fieldClass} placeholder="例如：第 1 周" /></label>
        {(['startDate', 'endDate'] as const).map((field) => <label key={field} className="text-xs text-stone-600">
          {field === 'startDate' ? '开始日期' : '结束日期'}
          <input inputMode="numeric" autoComplete="off" maxLength={8} value={dateDrafts[phase.id]?.[field] ?? phase[field].replaceAll('-', '')}
            onChange={(event) => onDateChange(phase.id, field, event.target.value.replace(/\D/g, '').slice(0, 8))} className={fieldClass} placeholder="YYYYMMDD" />
        </label>)}
      </div>
      {renderStats?.(phase.id)}
    </div>)}
  </section>;
}

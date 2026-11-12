/**
 * @file TimelineMultiDayPanels.tsx
 * @updated 2026-11-12: Tightens review folios and check rows to match the compact default bands.
 * @input Dated schedule entries, review availability, daily checks and date-aware actions
 * @output Balanced agenda columns with anchored review folios and directly actionable daily-check rows
 * @pos Component (Timeline)
 * @updated 2026-11-12: Separates the task list, fixed review block and daily checks without nesting cards.
 */
import React from 'react';
import { BookOpen, Check, Flag, Repeat2, Sparkles } from 'lucide-react';
import { Category, CheckItem, TodoItem } from '../types';
import { canCompleteTodoOccurrence } from '../utils/todoOccurrenceUtils';
import { getCheckItemCountState } from '../utils/dailyCheckUtils';
import { TodoDateEntry } from '../utils/todoScheduleUtils';
import { toCssColor } from '../utils/colorUtils';
import type { TimelineReviewKind } from '../utils/timelineMultiDayLayout';

interface AgendaColumnProps {
  dateKey: string;
  entries: TodoDateEntry[];
  todos: TodoItem[];
  categories: Category[];
  reviews: Record<TimelineReviewKind, boolean>;
  onOpenReview: (kind: TimelineReviewKind) => void;
  onSelectTodo?: (todo: TodoItem, dateKey?: string) => void;
  onToggleTodoCompletion?: (todo: TodoItem, dateKey?: string) => void;
}

export const TimelineMultiDayAgendaColumn: React.FC<AgendaColumnProps> = ({ dateKey, entries, todos, categories, reviews, onOpenReview, onSelectTodo, onToggleTodoCompletion }) => (
  <div data-overview-todos={dateKey} className="flex h-full min-h-0 min-w-0 flex-col border-l border-stone-200/70 dark:border-stone-700/80">
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2 py-2 [scrollbar-width:none] md:px-3">
      {entries.length === 0 && <span className="block py-2 text-center text-xs text-stone-300 dark:text-stone-600">—</span>}
      {entries.map(({ todo, badges }) => {
        const completed = todo.isCompleted || badges.completed;
        const locked = Boolean(todo.recurrenceRule && !canCompleteTodoOccurrence(todo, dateKey));
        const parent = todo.parentTodoId ? todos.find((item) => item.id === todo.parentTodoId) : undefined;
        const color = categories.find((category) => category.id === todo.linkedCategoryId)?.themeColor || '#78716c';
        return <div key={todo.id} className="group mb-1 flex min-w-0 items-start gap-0.5 rounded-sm py-0.5 pr-1" style={{ backgroundColor: toCssColor(color, 'background', 0.055) }}>
          <button type="button" disabled={locked || !onToggleTodoCompletion} aria-label={`${completed ? '标记为未完成' : '标记为已完成'}：${todo.title}`}
            onClick={() => onToggleTodoCompletion?.(todo, dateKey)} className="flex h-7 w-6 shrink-0 items-center justify-center text-stone-400 outline-none focus-visible:ring-1 focus-visible:ring-stone-400 disabled:cursor-default">
            {locked ? <Repeat2 size={12} /> : <span className="flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border border-current" style={completed ? { color } : undefined}>{completed && <Check size={10} />}</span>}
          </button>
          <button type="button" onClick={() => onSelectTodo?.(todo, dateKey)} title={`${todo.title}${parent ? ` @${parent.title}` : ''}`}
            className={`min-w-0 flex-1 py-1 text-left text-xs leading-[1.45] outline-none focus-visible:ring-1 focus-visible:ring-stone-400 ${completed ? 'text-stone-400 line-through' : 'text-stone-700 dark:text-stone-200'}`}>
            <span className="line-clamp-2 break-words">{todo.title}{parent && <span className="text-stone-400">{` @${parent.title}`}</span>}</span>
          </button>
          {badges.deadline && <Flag size={10} className="mt-2 shrink-0 text-stone-400" aria-label="截止" />}
        </div>;
      })}
    </div>
    <div data-overview-review={dateKey} className="mx-2 mb-1.5 shrink-0 border-t border-[#9aa7ae]/40 bg-[#e8edf0]/65 px-2 pb-0.5 pt-1 text-[#627581] dark:border-stone-600 dark:bg-stone-800/70 dark:text-stone-400 md:mx-3">
      <div className="flex items-center gap-1.5 text-[9px] leading-3 tracking-[0.15em]"><BookOpen size={9} strokeWidth={1.5} />回顾</div>
      <div className="grid grid-cols-3 divide-x divide-[#9aa7ae]/25">
        {(['daily', 'weekly', 'monthly'] as const).map((kind, index) => <button key={kind} type="button" data-review-kind={kind}
          aria-label={`${dateKey} ${['日回顾', '周回顾', '月回顾'][index]}`} onClick={() => onOpenReview(kind)}
          className="relative flex min-h-6 items-center justify-center gap-1 text-[11px] outline-none transition-colors hover:bg-white/50 focus-visible:ring-1 focus-visible:ring-stone-400 dark:hover:bg-stone-700">
          {['日', '周', '月'][index]}{reviews[kind] && <span className="h-1 w-1 rounded-full bg-current" />}
        </button>)}
      </div>
    </div>
  </div>
);

export const TimelineMultiDayChecksColumn: React.FC<{ dateKey: string; items: CheckItem[]; onCheck: (item: CheckItem, dateKey: string) => void }> = ({ dateKey, items, onCheck }) => (
  <div data-overview-checks={dateKey} className="min-h-0 min-w-0 overflow-y-auto overscroll-y-contain border-l border-stone-200/70 px-2 py-1.5 [scrollbar-width:none] dark:border-stone-700/80 md:px-3">
    {items.length === 0 && <span className="block py-2 text-center text-xs text-stone-300 dark:text-stone-600">—</span>}
    {items.map((item) => {
      const { current, target, isCompleted } = getCheckItemCountState(item);
      const auto = item.type === 'auto';
      return <button key={item.id} type="button" aria-label={`${dateKey} ${item.content}`} aria-pressed={isCompleted} disabled={auto}
        onClick={() => onCheck(item, dateKey)} className="flex min-h-7 w-full items-start gap-1.5 rounded-sm py-1 text-left outline-none transition-colors hover:bg-stone-100/70 focus-visible:ring-1 focus-visible:ring-stone-400 disabled:cursor-default dark:hover:bg-stone-800/70">
        <span className={`mt-px flex h-3.5 w-3.5 shrink-0 items-center justify-center border text-[9px] ${auto ? 'rounded-sm' : 'rounded-full'} ${isCompleted ? 'border-[#789184] text-[#678171]' : 'border-stone-300 text-stone-400 dark:border-stone-600'}`}>
          {item.manualMode === 'count' ? current : isCompleted ? <Check size={10} /> : auto ? <Sparkles size={8} /> : null}
        </span>
        <span className={`min-w-0 flex-1 break-words text-[11px] leading-4 ${isCompleted ? 'text-stone-400' : 'text-stone-600 dark:text-stone-300'}`}>{item.content}</span>
        {item.manualMode === 'count' && <span className="mt-px text-[9px] text-stone-400">/{target}</span>}
      </button>;
    })}
  </div>
);

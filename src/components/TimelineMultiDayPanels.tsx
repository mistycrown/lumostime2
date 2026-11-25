/**
 * @file TimelineMultiDayPanels.tsx
 * @updated 2026-11-25: Uses the agenda row's occurrence date for completed styling.
 * @updated 2026-11-23: Hides the vertical scrollbar in agenda columns across WebView engines.
 * @updated 2026-11-20: Uses current completion for agenda titles and dated completion for occurrence controls.
 * @updated 2026-11-20: Masks task names in accessible completion labels.
 * @updated 2026-11-15: Preserves independent recurring occurrence identities across schedule actions.
 * @updated 2026-11-12: Suppresses native edge stretching in independently scrollable agenda columns.
 * @updated 2026-11-12: Keeps agenda content readable while disabling todos, completion and reviews when locked.
 * @input Date-specific todos, applicable review kinds and creation/open callbacks
 * @output Compact single-line agenda rows with checkbox or solid/dashed book markers
 * @pos Component (Timeline)
 * @updated 2026-11-12: Adds compact draggable task titles for creating planned time blocks.
 */
import React from 'react';
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import { BookOpen, Check, Flag, Repeat2 } from 'lucide-react';
import { Category, TodoItem } from '../types';
import { canCompleteTodoOccurrence } from '../utils/todoOccurrenceUtils';
import { formatTodoOccurrenceTitle, getTodayDateKey, isTodoCompletedOnDate, TodoDateEntry } from '../utils/todoScheduleUtils';
import type { TimelineReviewKind } from '../utils/timelineMultiDayLayout';
import { TimelineDraggableTodo, TimelineTodoDragActions } from './TimelineDraggableTodo';

interface AgendaColumnProps extends TimelineTodoDragActions {
  dateKey: string;
  entries: TodoDateEntry[];
  todos: TodoItem[];
  categories: Category[];
  reviewKinds: TimelineReviewKind[];
  reviews: Record<TimelineReviewKind, boolean>;
  onOpenReview: (kind: TimelineReviewKind) => void;
  onSelectTodo?: (todo: TodoItem, dateKey?: string) => void;
  onToggleTodoCompletion?: (todo: TodoItem, dateKey?: string) => void;
  readOnly?: boolean;
}

const REVIEW_LABELS = { daily: '日回顾', weekly: '周回顾', monthly: '月回顾' };

export const TimelineMultiDayAgendaColumn: React.FC<AgendaColumnProps> = ({ dateKey, entries, todos, categories, reviewKinds, reviews, onOpenReview, onSelectTodo, onToggleTodoCompletion, readOnly = false, ...dragActions }) => {
  const { protectText } = usePrivacyText();
  const todayDateKey = getTodayDateKey();
  return (
  <div data-overview-todos={dateKey} className="h-full min-h-0 min-w-0 overflow-y-auto overscroll-y-none border-l border-stone-200/70 px-1.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-stone-700/80 md:px-2">
    {entries.map(({ todo, badges, occurrenceDateKey }) => {
      const actionDateKey = occurrenceDateKey || dateKey;
      const completed = todo.isCompleted || badges.completed;
      const isCompletedOnActionDate = isTodoCompletedOnDate(todo, actionDateKey);
      const locked = Boolean(todo.recurrenceRule && !canCompleteTodoOccurrence(todo, actionDateKey));
      const parent = todo.parentTodoId ? todos.find((item) => item.id === todo.parentTodoId) : undefined;
      const title = `${formatTodoOccurrenceTitle(todo, occurrenceDateKey)}${parent ? ` @${parent.title}` : ''}`;
      const color = categories.find((category) => category.id === todo.linkedCategoryId)?.themeColor || '#78716c';
      return <div key={`${todo.id}-${actionDateKey}`} data-overview-todo-row className="flex h-5 min-w-0 items-center gap-1">
        <button type="button" disabled={readOnly || locked || !onToggleTodoCompletion} aria-label={`${completed ? '标记为未完成' : '标记为已完成'}：${protectText(todo.title)}`}
          onClick={() => onToggleTodoCompletion?.(todo, actionDateKey)} className="flex h-5 w-4 shrink-0 items-center justify-center text-stone-400 outline-none focus-visible:ring-1 focus-visible:ring-stone-400 disabled:cursor-default">
          {locked ? <Repeat2 size={10} /> : <span className="flex h-[11px] w-[11px] items-center justify-center rounded-[3px] border border-current" style={completed ? { color } : undefined}>{completed && <Check size={8} />}</span>}
        </button>
        <TimelineDraggableTodo {...dragActions} readOnly={readOnly} todo={todo} kind={todo.recurrenceRule ? null : 'scheduled'} title={title} agenda disabled={completed} onSelect={() => onSelectTodo?.(todo, actionDateKey)}
          className={`min-w-0 flex-1 truncate text-left text-[10px] leading-5 outline-none focus-visible:ring-1 focus-visible:ring-stone-400 ${isCompletedOnActionDate ? 'text-stone-400 line-through' : 'text-stone-700 dark:text-stone-200'}`} />
        {badges.deadline && <Flag size={9} className="shrink-0 text-stone-400" aria-label="截止" />}
      </div>;
    })}
    <div data-overview-review={dateKey}>
      {reviewKinds.map((kind) => {
        const exists = reviews[kind];
        const label = `${exists ? '' : '新建'}${REVIEW_LABELS[kind]}`;
        return <button key={kind} type="button" disabled={readOnly} data-review-kind={kind} data-review-exists={exists} title={label}
          aria-label={`${dateKey} ${label}`} onClick={() => onOpenReview(kind)}
          className="flex h-5 w-full min-w-0 items-center gap-1 text-left text-[10px] leading-5 text-[#627581] outline-none hover:text-stone-800 focus-visible:ring-1 focus-visible:ring-stone-400 dark:text-stone-400 dark:hover:text-stone-200">
          <span className="flex w-4 shrink-0 items-center justify-center"><BookOpen size={11} strokeWidth={1.5} strokeDasharray={exists ? undefined : '2 2'} fill={exists ? 'currentColor' : 'none'} fillOpacity={exists ? 0.18 : undefined} className={exists ? '' : 'opacity-50'} /></span>
          <span className="min-w-0 truncate">{label}</span>
        </button>;
      })}
    </div>
  </div>
  );
};

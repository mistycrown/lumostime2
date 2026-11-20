/**
 * @file TimelineMultiDayScheduleRail.tsx
 * @updated 2026-11-20: Masks private display text without changing stored task or check data.
 * @updated 2026-11-12: Prevents the planning rail from stretching at native scroll boundaries.
 * @updated 2026-11-12: Disables task activation, dragging and width changes while retaining browsing controls when locked.
 * @updated 2026-11-12: Uses Todo-category color guides and a compact collapsed-rail reopen button.
 * @updated 2026-11-12: Aligns month rail width/transparency, 28px tabs and 26px rows with long-press resizing.
 * @input Open todos, month-view grouping metadata and pointer drop actions
 * @output Desktop planning rail sharing month-view schedule categories and hierarchy
 * @pos Component (Timeline)
 * @updated 2026-11-12: Adds grouped draggable maybe/arrange/due tasks with a collapsible rail.
 */
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import React, { useMemo, useState } from 'react';
import { ChevronDown, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { TodoCategoryMarker } from './TodoCategoryMarker';
import { TodoCategory, TodoItem } from '../types';
import { buildDesktopMonthSidebarSections, DesktopMonthSidebarTab } from '../utils/desktopMonthWidgetSidebarUtils';
import { TimelineDraggableTodo, TimelineTodoDragActions } from './TimelineDraggableTodo';
import type { useTodoScheduleRail } from '../hooks/useTodoScheduleRail';
import { TodoScheduleRailDivider } from './TodoScheduleRailDivider';

export const TimelineMultiDayScheduleRail: React.FC<TimelineTodoDragActions & {
  todos: TodoItem[]; todoCategories: TodoCategory[]; onSelectTodo?: (todo: TodoItem) => void; rail: ReturnType<typeof useTodoScheduleRail>; readOnly?: boolean;
}> = ({ todos, todoCategories, onSelectTodo, rail, readOnly = false, ...actions }) => {
  const { protectText } = usePrivacyText();
  const [tab, setTab] = useState<DesktopMonthSidebarTab>('scheduled');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('lumostime_multi_day_rail_collapsed') === 'true');
  const [parents, setParents] = useState(new Set<string>());
  const sections = useMemo(() => buildDesktopMonthSidebarSections(todos.filter((todo) => !todo.abandonedAt), todoCategories, tab), [todos, todoCategories, tab]);
  const toggle = () => { setCollapsed(!collapsed); localStorage.setItem('lumostime_multi_day_rail_collapsed', String(!collapsed)); };
  if (collapsed) return <aside data-overview-schedule-rail="collapsed" data-schedule-rail-collapsed className="w-[34px] shrink-0 border-l border-stone-200/70 dark:border-stone-700"><button type="button" aria-label="展开排期栏" title="展开排期栏" onClick={toggle} className="flex h-7 w-7 items-center justify-center rounded text-stone-500 focus-visible:outline-stone-400"><PanelRightOpen size={14} /></button></aside>;
  return <aside data-overview-schedule-rail data-schedule-rail style={{ width: rail.width }} className="relative flex shrink-0 flex-col border-l border-stone-200/70 dark:border-stone-700">
    <TodoScheduleRailDivider {...rail} disabled={readOnly} />
    <div className="desktop-month-sidebar-tabs flex shrink-0 gap-1 border-b border-stone-200/70 dark:border-stone-700" role="group" aria-label="排期类型">{([{ value: 'maybe', label: 'maybe' }, { value: 'scheduled', label: 'arrange' }, { value: 'deadline', label: 'due' }] as const).map(({ value, label }) => <button type="button" key={value} data-overview-schedule-tab={value} className="flex-1 rounded text-xs text-stone-500 outline-none aria-pressed:bg-stone-200/50 aria-pressed:text-stone-800 focus-visible:ring-1 focus-visible:ring-stone-400 dark:aria-pressed:bg-stone-700 dark:aria-pressed:text-stone-100" aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>)}<button type="button" aria-label="收起排期栏" onClick={toggle} className="!flex-none !w-7 text-stone-400"><PanelRightClose size={14} /></button></div>
    <div className="desktop-month-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-none p-3">
      {sections.map((section) => <section key={section.categoryId} className="desktop-month-task-group mb-4"><h3 className="mb-2 text-[11px] text-stone-400">{protectText(section.title, 'group')}</h3>
        {section.rows.filter((row) => row.level !== 1 || !row.todo.parentTodoId || !parents.has(row.todo.parentTodoId)).map((row) => {
          const hasChildren = section.rows.some((child) => child.level === 1 && child.todo.parentTodoId === row.todo.id);
          return <div key={row.todo.id} className="desktop-month-sidebar-row mb-1.5 flex min-h-9 items-center gap-1.5 rounded border border-stone-200/70 px-2 py-1.5 text-stone-600 data-[child=true]:ml-4 dark:border-stone-700 dark:text-stone-300" data-child={row.level === 1}><TodoCategoryMarker categoryId={row.todo.categoryId} color={todoCategories.find((category) => category.id === row.todo.categoryId)?.color} />
            <TimelineDraggableTodo {...actions} readOnly={readOnly} todo={row.todo} kind={tab} title={row.displayTitle} className="desktop-month-sidebar-task min-w-0 flex-1 truncate text-left text-xs outline-none focus-visible:ring-1 focus-visible:ring-stone-400" onSelect={() => onSelectTodo?.(row.todo)} />
            {row.trailingDateText && <time className="shrink-0 text-[10px] text-stone-400">{row.trailingDateText}</time>}
            {hasChildren && <button type="button" aria-label={`展开或收起${protectText(row.todo.title)}的子任务`} aria-expanded={!parents.has(row.todo.id)} onClick={() => setParents((previous) => { const next = new Set(previous); next.has(row.todo.id) ? next.delete(row.todo.id) : next.add(row.todo.id); return next; })}><ChevronDown size={13} className={parents.has(row.todo.id) ? '-rotate-90' : ''} /></button>}
          </div>;
        })}
      </section>)}
      {!sections.length && <p className="desktop-month-empty">无待排期事项</p>}
    </div>
  </aside>;
};

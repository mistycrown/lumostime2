/**
 * @file DesktopTodoMonthView.tsx
 * @input Live month-view data, shared settings, date navigation and scheduling callbacks
 * @output Continuous month calendar with desktop planning/day-detail sidebars
 * @pos Component (Todo scheduling)
 * @updated 2026-11-09: Reuses DesktopMonthCalendar and its sidebar models in the main application.
 * @updated 2026-11-09: Reuses the rolling app calendar for shared filters, colors, month jumps and smooth scrolling.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ChevronDown, GripVertical, PanelRightClose, PanelRightOpen, Plus, X } from 'lucide-react';
import { TodoMonthView, type TodoMonthViewProps } from './TodoMonthView';
import { buildDesktopMonthSidebarSections, DesktopMonthSidebarTab } from '../utils/desktopMonthWidgetSidebarUtils';
import { parseDateKey, TodoDateEntry } from '../utils/todoScheduleUtils';
import { TODO_SCHEDULE_BADGES } from '../utils/todoScheduleLabels';
import { TodoDatePickerModal } from './TodoDatePickerModal';

const tabs: { value: DesktopMonthSidebarTab; label: string }[] = [
  { value: 'maybe', label: 'maybe' }, { value: 'scheduled', label: 'arrange' }, { value: 'deadline', label: 'due' }
];

export const DesktopTodoMonthView: React.FC<TodoMonthViewProps> = props => {
  const { todos, todoCategories, referenceDate, entryJumpSignal, onMoveScheduleEntry, onOpenTodo, onOpenDay, isScheduleLocked = false } = props;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('todoDesktopMonthSidebarCollapsed') === 'true');
  const [activeTab, setActiveTab] = useState<DesktopMonthSidebarTab>('scheduled');
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(() => new Set());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingType, setDraggingType] = useState<DesktopMonthSidebarTab | null>(null);
  const [dayEntries, setDayEntries] = useState<TodoDateEntry[]>([]);
  const [pickerMonth, setPickerMonth] = useState<Date | null>(null);
  const [monthJumpDate, setMonthJumpDate] = useState<Date>();
  const referenceTime = referenceDate.getTime();
  useEffect(() => {
    setSelectedDay(null);
  }, [referenceTime, entryJumpSignal]);
  useEffect(() => { localStorage.setItem('todoDesktopMonthSidebarCollapsed', String(sidebarCollapsed)); }, [sidebarCollapsed]);
  useEffect(() => { if (isScheduleLocked) { setDraggingId(null); setDraggingType(null); } }, [isScheduleLocked]);
  const sections = useMemo(() => buildDesktopMonthSidebarSections(todos, todoCategories, activeTab), [todos, todoCategories, activeTab]);
  const showDay = (dateKey: string | null) => { setSelectedDay(dateKey); if (dateKey) setSidebarCollapsed(false); };
  const stopDrag = () => { setDraggingId(null); setDraggingType(null); };
  const externalDraggingEntry = useMemo<TodoDateEntry | null>(() => {
    const todo = todos.find(item => item.id === draggingId);
    if (!todo || !draggingType) return null;
    return { todo, primaryKind: draggingType, badges: {
      scheduled: draggingType === 'scheduled', deadline: draggingType === 'deadline', maybe: draggingType === 'maybe',
      recurring: false, completed: false, planned: false, inProgress: false
    } };
  }, [todos, draggingId, draggingType]);
  const moveEntry = (entry: TodoDateEntry, target: string) => {
    if (isScheduleLocked) return;
    // Match widget semantics: only the dragged planning type changes, even when dates coincide.
    onMoveScheduleEntry?.({ ...entry, badges: { ...entry.badges,
      scheduled: entry.primaryKind === 'scheduled', deadline: entry.primaryKind === 'deadline', maybe: entry.primaryKind === 'maybe'
    } }, target);
    stopDrag();
  };

  return (
    <section className="desktop-month-workspace" aria-label="桌面月历排期">
      <div className="desktop-month-body">
        <div className="desktop-month-grid">
          <TodoMonthView {...props} onMoveScheduleEntry={moveEntry} externalDraggingEntry={externalDraggingEntry}
            onOpenDatePicker={month => setPickerMonth(month || referenceDate)} monthJumpDate={monthJumpDate}
            selectedDateKey={selectedDay} onSelectDay={showDay} onSelectedDayEntriesChange={setDayEntries}
            viewMenuNode={
              <button type="button" className="desktop-month-sidebar-toggle" aria-label={sidebarCollapsed ? '展开排期侧栏' : '收起排期侧栏'} title={sidebarCollapsed ? '展开排期侧栏' : '收起排期侧栏'} aria-expanded={!sidebarCollapsed} onClick={() => { stopDrag(); setSidebarCollapsed(value => !value); }}>
                {sidebarCollapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
              </button>
            } />
        </div>
        {!sidebarCollapsed && (
          <aside className="desktop-month-sidebar" aria-label={selectedDay ? '当日排期详情' : '待排期任务'}>
            {selectedDay ? (
              <>
                <div className="desktop-month-day-heading"><h3>{format(parseDateKey(selectedDay)!, 'M月d日')}<span>{dayEntries.length} 项</span></h3><button type="button" aria-label="返回待排期列表" onClick={() => setSelectedDay(null)}><X size={16} /></button></div>
                <div className="desktop-month-sidebar-scroll">
                  {dayEntries.length ? dayEntries.map(entry => (
                    <button type="button" key={`${entry.todo.id}-${entry.primaryKind}`} className="desktop-month-day-entry" onClick={() => onOpenTodo?.(entry.todo, selectedDay)}>
                      <span>{entry.todo.title}</span><small>{TODO_SCHEDULE_BADGES.filter(badge => entry.badges[badge.key]).map(badge => badge.label).join(' / ')}</small>
                    </button>
                  )) : <p className="desktop-month-empty">当天暂无排期</p>}
                </div>
                <button type="button" className="desktop-month-add-day" onClick={() => onOpenDay?.(selectedDay)}><Plus size={15} />添加排期</button>
              </>
            ) : (
              <>
                <div className="desktop-month-sidebar-tabs" role="group" aria-label="排期类型">
                  {tabs.map(tab => <button type="button" key={tab.value} aria-pressed={activeTab === tab.value} onClick={() => { stopDrag(); setActiveTab(tab.value); }}>{tab.label}</button>)}
                </div>
                <div className="desktop-month-sidebar-scroll">
                  {sections.length ? sections.map(section => (
                    <section key={section.categoryId} className="desktop-month-task-group"><h3>{section.title}</h3>
                      {section.rows.filter(row => row.level !== 1 || !row.todo.parentTodoId || !collapsedParents.has(row.todo.parentTodoId)).map(row => {
                        const hasChildren = section.rows.some(child => child.level === 1 && child.todo.parentTodoId === row.todo.id);
                        return (
                          <div key={row.todo.id} className="desktop-month-sidebar-row" data-child={row.level === 1} data-todo-id={row.todo.id}
                            draggable={!isScheduleLocked} onDragStart={event => {
                              if (isScheduleLocked) { event.preventDefault(); return; }
                              event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', row.todo.id);
                              setDraggingId(row.todo.id); setDraggingType(activeTab);
                            }} onDragEnd={stopDrag}>
                            <GripVertical size={12} aria-hidden="true" />
                            <button type="button" className="desktop-month-sidebar-task" onClick={() => onOpenTodo?.(row.todo)} title={row.displayTitle}>{row.displayTitle}</button>
                            {row.trailingDateText && <time>{row.trailingDateText}</time>}
                            {hasChildren && <button type="button" aria-label={`展开或收起${row.todo.title}的子任务`} aria-expanded={!collapsedParents.has(row.todo.id)} onClick={() => setCollapsedParents(previous => { const next = new Set(previous); next.has(row.todo.id) ? next.delete(row.todo.id) : next.add(row.todo.id); return next; })}><ChevronDown size={13} className={collapsedParents.has(row.todo.id) ? '-rotate-90' : ''} /></button>}
                          </div>
                        );
                      })}
                    </section>
                  )) : <p className="desktop-month-empty">无待排期事项</p>}
                </div>
              </>
            )}
          </aside>
        )}
      </div>
      <TodoDatePickerModal isOpen={pickerMonth !== null} mode="month" title="跳到某个月"
        value={format(pickerMonth || referenceDate, 'yyyy-MM')} onSelect={value => {
          const date = parseDateKey(`${value}-01`);
          if (date) { setMonthJumpDate(date); setSelectedDay(null); }
        }} onClose={() => setPickerMonth(null)} />
    </section>
  );
};

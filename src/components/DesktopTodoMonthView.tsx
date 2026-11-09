/**
 * @file DesktopTodoMonthView.tsx
 * @input Live todos/logs, existing scheduling callbacks and schedule-lock state
 * @output Embedded desktop-widget calendar with planning/day-detail sidebars
 * @pos Component (Todo scheduling)
 * @updated 2026-11-09: Reuses DesktopMonthCalendar and its sidebar models in the main application.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { addDays, addWeeks, format, startOfWeek } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, GripVertical, LockKeyhole, PanelRightClose, PanelRightOpen, Plus, UnlockKeyhole, X } from 'lucide-react';
import type { TodoMonthViewProps } from './TodoMonthView';
import { DesktopMonthCalendar } from '../views/desktop/DesktopMonthCalendar';
import { buildDesktopMonthSidebarSections, DesktopMonthSidebarTab } from '../utils/desktopMonthWidgetSidebarUtils';
import { buildTodoDateEntryMap, parseDateKey, TodoDateEntry } from '../utils/todoScheduleUtils';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useSettings } from '../contexts/SettingsContext';
import { CustomSelect } from './CustomSelect';
import { TODO_SCHEDULE_BADGES } from '../utils/todoScheduleLabels';

type Props = Pick<TodoMonthViewProps, 'todos' | 'todoCategories' | 'logs' | 'referenceDate' | 'entryJumpSignal' | 'onMoveScheduleEntry' | 'onOpenDay' | 'onOpenTodo' | 'isScheduleLocked' | 'onToggleScheduleLock'>;
const tabs: { value: DesktopMonthSidebarTab; label: string }[] = [
  { value: 'maybe', label: '待定' }, { value: 'scheduled', label: '排期' }, { value: 'deadline', label: '截止' }
];

export const DesktopTodoMonthView: React.FC<Props> = ({ todos, todoCategories, logs, referenceDate, entryJumpSignal,
  onMoveScheduleEntry, onOpenTodo, onOpenDay, isScheduleLocked = false, onToggleScheduleLock }) => {
  const { themeMode } = useSettings();
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const isDark = themeMode === 'dark' || (themeMode === 'system' && prefersDark);
  const [pageStartDate, setPageStartDate] = useState(() => startOfWeek(referenceDate, { weekStartsOn: 1 }));
  const [weeks, setWeeks] = useState<2 | 3 | 4>(() => {
    const saved = Number(localStorage.getItem('todoDesktopMonthWeeksPerPage'));
    return saved === 2 || saved === 3 ? saved : 4;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('todoDesktopMonthSidebarCollapsed') === 'true');
  const [activeTab, setActiveTab] = useState<DesktopMonthSidebarTab>('scheduled');
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(() => new Set());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingType, setDraggingType] = useState<DesktopMonthSidebarTab | null>(null);
  const [markerMode, setMarkerMode] = useState<'schedule' | 'category'>(() => localStorage.getItem('todoMonthViewMarkerColorMode') === 'category' ? 'category' : 'schedule');
  const referenceTime = referenceDate.getTime();
  useEffect(() => {
    setPageStartDate(startOfWeek(new Date(referenceTime), { weekStartsOn: 1 }));
    setSelectedDay(null);
  }, [referenceTime, entryJumpSignal]);
  useEffect(() => { localStorage.setItem('todoDesktopMonthWeeksPerPage', String(weeks)); }, [weeks]);
  useEffect(() => { localStorage.setItem('todoDesktopMonthSidebarCollapsed', String(sidebarCollapsed)); }, [sidebarCollapsed]);
  useEffect(() => { if (isScheduleLocked) { setDraggingId(null); setDraggingType(null); } }, [isScheduleLocked]);
  const sections = useMemo(() => buildDesktopMonthSidebarSections(todos, todoCategories, activeTab), [todos, todoCategories, activeTab]);
  const dayEntries = useMemo(() => selectedDay ? buildTodoDateEntryMap(todos, logs, [selectedDay])[selectedDay] || [] : [], [todos, logs, selectedDay]);
  const pageEndDate = addDays(pageStartDate, weeks * 7 - 1);
  const pageLabel = format(pageStartDate, 'yyyy.M.d') + ' — ' + format(pageEndDate, 'M.d');
  const showDay = (dateKey: string) => { setSelectedDay(dateKey); setSidebarCollapsed(false); };
  const stopDrag = () => { setDraggingId(null); setDraggingType(null); };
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
      <header className="desktop-month-toolbar">
        <div className="desktop-month-page-navigation">
          <button type="button" aria-label="上一页排期" onClick={() => setPageStartDate(date => addWeeks(date, -weeks))}><ChevronLeft size={17} /></button>
          <h2>{pageLabel}</h2>
          <button type="button" aria-label="下一页排期" onClick={() => setPageStartDate(date => addWeeks(date, weeks))}><ChevronRight size={17} /></button>
          <button type="button" onClick={() => { setPageStartDate(startOfWeek(new Date(), { weekStartsOn: 1 })); setSelectedDay(null); }}>今天</button>
        </div>
        <div className="desktop-month-tools">
          <CustomSelect ariaLabel="月历显示周数" value={String(weeks)} onChange={value => setWeeks(Number(value) as 2 | 3 | 4)} options={[{ value: '2', label: '两周' }, { value: '3', label: '三周' }, { value: '4', label: '四周' }]} />
          <CustomSelect ariaLabel="月历着色方式" value={markerMode} onChange={value => { const mode = value === 'category' ? 'category' : 'schedule'; setMarkerMode(mode); localStorage.setItem('todoMonthViewMarkerColorMode', mode); }} options={[{ value: 'schedule', label: '按排期' }, { value: 'category', label: '按分类' }]} />
          <button type="button" aria-label={isScheduleLocked ? '解锁排期拖动' : '锁定排期拖动'} title={isScheduleLocked ? '解锁排期拖动' : '锁定排期拖动'} aria-pressed={isScheduleLocked} onClick={onToggleScheduleLock}>{isScheduleLocked ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}</button>
          <button type="button" aria-label={sidebarCollapsed ? '展开排期侧栏' : '收起排期侧栏'} title={sidebarCollapsed ? '展开排期侧栏' : '收起排期侧栏'} aria-expanded={!sidebarCollapsed} onClick={() => { stopDrag(); setSidebarCollapsed(value => !value); }}>{sidebarCollapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}</button>
        </div>
      </header>
      <div className="desktop-month-body">
        <div className="desktop-month-grid">
          <DesktopMonthCalendar todos={todos} logs={logs} pageStartDate={pageStartDate} weeksPerPage={weeks}
            onMoveScheduleEntry={moveEntry} onOpenTodo={(todo, _anchor, occurrence) => onOpenTodo?.(todo, occurrence)}
            isScheduleLocked={isScheduleLocked} externalDraggingTodoId={draggingId} externalDraggingType={draggingType}
            isDark={isDark} markerColorMode={markerMode} todoCategories={todoCategories}
            selectedDateKey={selectedDay} onSelectDay={showDay} onOpenDay={onOpenDay}
            onWheelPageChange={direction => setPageStartDate(date => addWeeks(date, direction === 'next' ? 1 : -1))} />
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
    </section>
  );
};

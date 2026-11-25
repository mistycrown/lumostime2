/**
 * @file DesktopTodoMonthView.tsx
 * @updated 2026-11-25: Groups selected-day entries by category with the same compact rows as the planning sidebar.
 * @updated 2026-11-25: Uses the selected entry's occurrence date for completed styling.
 * @updated 2026-11-20: Strikes through completed task titles in the selected-day sidebar.
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-11-15: Preserves independent recurring occurrence identities across schedule actions.
 * @updated 2026-11-12: Places collapse controls inside both sidebar states and uses category-colored task guides.
 * @updated 2026-11-12: Shares persistent rail widths and captured long-press resizing with multi-day scheduling.
 * @updated 2026-11-12: Uses the shared full-width planner toolbar and original Todo date picker.
 * @updated 2026-11-10: Lets the wide-screen schedule rail span the toolbar and calendar rows.
 * @input Live month-view data, shared settings, date navigation and scheduling callbacks
 * @output Week-paged desktop calendar with planning/day-detail sidebars
 * @pos Component (Todo scheduling)
 * @updated 2026-11-09: Restores one-week wheel paging and desktop color/filter display controls.
 */
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import { PrivacyText } from './PrivacyText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTodoScheduleRail } from '../hooks/useTodoScheduleRail';
import { TodoScheduleRailDivider } from './TodoScheduleRailDivider';
import { addWeeks, format, startOfWeek, subWeeks } from 'date-fns';
import { ChevronDown, PanelRightClose, PanelRightOpen, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { TodoCategoryMarker } from './TodoCategoryMarker';
import { DesktopMonthCalendar } from '../views/desktop/DesktopMonthCalendar';
import { buildDesktopMonthSidebarSections, DesktopMonthSidebarTab } from '../utils/desktopMonthWidgetSidebarUtils';
import { formatTodoOccurrenceTitle, getTodayDateKey, isTodoScheduleEntryCompleted, parseDateKey, TodoDateEntry } from '../utils/todoScheduleUtils';
import { TODO_SCHEDULE_BADGES } from '../utils/todoScheduleLabels';
import { TodoScheduleToolbar, TodoScheduleLockButton, TODO_SCHEDULE_TOOL_CLASS } from './TodoScheduleToolbar';
import { TodoMonthViewProps } from './TodoMonthView';
import { TodoScheduleTypeColorSettings as TodoScheduleTypeColorSettingsPanel } from './TodoScheduleTypeColorSettings';
import { CustomSelect } from './CustomSelect';
import { matchesTodoFilterExpression } from '../utils/filterUtils';
import { getTodoMonthFilterExpression, normalizeTodoMonthFilterMode, normalizeTodoMonthFilterPresets, TodoMonthFilterMode, TodoMonthFilterPreset } from '../utils/todoMonthFilterUtils';
import { todoScheduleColorService, TODO_SCHEDULE_TYPE_COLOR_SETTINGS_UPDATED_EVENT, type TodoScheduleTypeColorSettings } from '../services/todoScheduleColorService';

const tabs: { value: DesktopMonthSidebarTab; label: string }[] = [
  { value: 'maybe', label: 'maybe' }, { value: 'scheduled', label: 'arrange' }, { value: 'deadline', label: 'due' }
];
const FILTER_MODE_KEY = 'todoMonthViewFilterMode';
const HIDDEN_FILTER_KEY = 'todoMonthViewHiddenFilterExpression';
const DISPLAY_PRESETS_KEY = 'todoMonthViewDisplayFilterPresets';
const ACTIVE_PRESET_KEY = 'todoMonthViewActiveDisplayFilterPreset';
const COLOR_MODE_KEY = 'todoMonthViewMarkerColorMode';

export const DesktopTodoMonthView: React.FC<TodoMonthViewProps> = props => {
  const { protectText } = usePrivacyText();
  const workspaceRef = useRef<HTMLElement>(null);
  const rail = useTodoScheduleRail(workspaceRef);
  const { todos, logs, todoCategories, activityCategories, scopes, referenceDate, entryJumpSignal, onMoveScheduleEntry, onOpenTodo, onOpenDay, isScheduleLocked = false } = props;
  const todayDateKey = getTodayDateKey();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('todoDesktopMonthSidebarCollapsed') === 'true');
  const [activeTab, setActiveTab] = useState<DesktopMonthSidebarTab>('scheduled');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingType, setDraggingType] = useState<DesktopMonthSidebarTab | null>(null);
  const [dayEntries, setDayEntries] = useState<TodoDateEntry[]>([]);
  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  const [pageStartDate, setPageStartDate] = useState(() => startOfWeek(referenceDate, { weekStartsOn: 1 }));
  const [markerColorMode, setMarkerColorMode] = useState<'schedule' | 'category'>(() => localStorage.getItem(COLOR_MODE_KEY) === 'category' ? 'category' : 'schedule');
  const [colorSettings, setColorSettings] = useState<TodoScheduleTypeColorSettings>(() => todoScheduleColorService.getSettings());
  const [filterMode, setFilterMode] = useState<TodoMonthFilterMode>(() => {
    const savedMode = localStorage.getItem(FILTER_MODE_KEY);
    return savedMode === null ? (localStorage.getItem(HIDDEN_FILTER_KEY)?.trim() ? 'hidden' : 'none') : normalizeTodoMonthFilterMode(savedMode);
  });
  const [hiddenFilterExpression, setHiddenFilterExpression] = useState(() => localStorage.getItem(HIDDEN_FILTER_KEY) || '');
  const [displayFilterPresets, setDisplayFilterPresets] = useState<TodoMonthFilterPreset[]>(() => {
    try { return normalizeTodoMonthFilterPresets(JSON.parse(localStorage.getItem(DISPLAY_PRESETS_KEY) || '[]')); }
    catch { return []; }
  });
  const [activeDisplayFilterPresetId, setActiveDisplayFilterPresetId] = useState(() => localStorage.getItem(ACTIVE_PRESET_KEY) || '');
  const [isPresetEditorOpen, setIsPresetEditorOpen] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetDraft, setPresetDraft] = useState({ name: '', filterExpression: '' });
  const [hideTraceTypes, setHideTraceTypes] = useState(() => localStorage.getItem('todoMonthViewHideTraceTypes') === 'true');
  const [rowsPerPage, setRowsPerPage] = useState<2 | 3 | 4>(() => {
    const saved = Number(localStorage.getItem('todoMonthViewRowsPerScreen'));
    return saved === 2 || saved === 3 ? saved : 4;
  });
  const [collapsedParentsState, setCollapsedParentsState] = useState<Set<string>>(() => new Set());
  const referenceTime = referenceDate.getTime();

  useEffect(() => { setSelectedDay(null); }, [referenceTime, entryJumpSignal]);
  useEffect(() => { localStorage.setItem('todoDesktopMonthSidebarCollapsed', String(sidebarCollapsed)); }, [sidebarCollapsed]);
  useEffect(() => { if (isScheduleLocked) { setDraggingId(null); setDraggingType(null); } }, [isScheduleLocked]);
  useEffect(() => { setPageStartDate(startOfWeek(referenceDate, { weekStartsOn: 1 })); }, [referenceTime]);
  useEffect(() => {
    const handleColorSettings = (event: Event) => {
      const detail = (event as CustomEvent<TodoScheduleTypeColorSettings>).detail;
      setColorSettings(detail || todoScheduleColorService.getSettings());
    };
    window.addEventListener(TODO_SCHEDULE_TYPE_COLOR_SETTINGS_UPDATED_EVENT, handleColorSettings as EventListener);
    return () => window.removeEventListener(TODO_SCHEDULE_TYPE_COLOR_SETTINGS_UPDATED_EVENT, handleColorSettings as EventListener);
  }, []);

  const filterExpression = getTodoMonthFilterExpression({ mode: filterMode, hiddenFilterExpression, presets: displayFilterPresets, activePresetId: activeDisplayFilterPresetId });
  const filteredTodos = useMemo(() => {
    if (!filterExpression) return todos;
    return todos.filter(todo => {
      const matches = matchesTodoFilterExpression(todo, filterExpression, { categories: activityCategories, scopes, todoCategories });
      return filterMode === 'visible' ? matches : !matches;
    });
  }, [activityCategories, filterExpression, filterMode, scopes, todoCategories, todos]);
  const sections = useMemo(() => buildDesktopMonthSidebarSections(todos, todoCategories, activeTab), [todos, todoCategories, activeTab]);
  const daySections = useMemo(() => {
    const categoryLookup = new Map(todoCategories.map((category) => [category.id, category]));
    const categoryOrder = new Map(todoCategories.map((category, index) => [category.id, index]));
    const groups = new Map<string, TodoDateEntry[]>();
    dayEntries.forEach(entry => {
      const key = entry.todo.categoryId || '__uncategorized__';
      groups.set(key, [...(groups.get(key) || []), entry]);
    });
    return Array.from(groups.entries())
      .sort(([leftId], [rightId]) => (categoryOrder.get(leftId) ?? Number.MAX_SAFE_INTEGER) - (categoryOrder.get(rightId) ?? Number.MAX_SAFE_INTEGER))
      .map(([categoryId, entries]) => ({ categoryId, title: categoryLookup.get(categoryId)?.name || '未分组', entries }));
  }, [dayEntries, todoCategories]);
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
    onMoveScheduleEntry?.({ ...entry, badges: { ...entry.badges,
      scheduled: entry.primaryKind === 'scheduled', deadline: entry.primaryKind === 'deadline', maybe: entry.primaryKind === 'maybe'
    } }, target);
    stopDrag();
  };
  const pageEndDate = new Date(pageStartDate.getTime() + (rowsPerPage * 7 - 1) * 86400000);
  const pageLabel = format(pageStartDate, 'yyyy.M') === format(pageEndDate, 'yyyy.M')
    ? format(pageStartDate, 'yyyy.M') : `${format(pageStartDate, 'yyyy.M')} - ${format(pageEndDate, 'yyyy.M')}`;
  const currentPageStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const setColorMode = (mode: 'schedule' | 'category') => {
    setMarkerColorMode(mode);
    localStorage.setItem(COLOR_MODE_KEY, mode);
  };
  const setFilterModeAndPersist = (mode: TodoMonthFilterMode) => {
    setFilterMode(mode);
    localStorage.setItem(FILTER_MODE_KEY, mode);
  };
  const setHiddenFilterAndPersist = (value: string) => {
    setHiddenFilterExpression(value);
    localStorage.setItem(HIDDEN_FILTER_KEY, value);
  };
  const setActivePresetAndPersist = (id: string) => {
    setActiveDisplayFilterPresetId(id);
    localStorage.setItem(ACTIVE_PRESET_KEY, id);
  };
  const persistPresets = (nextPresets: TodoMonthFilterPreset[]) => {
    setDisplayFilterPresets(nextPresets);
    localStorage.setItem(DISPLAY_PRESETS_KEY, JSON.stringify(nextPresets));
  };
  const openPresetEditor = (preset?: TodoMonthFilterPreset) => {
    setEditingPresetId(preset?.id || null);
    setPresetDraft({ name: preset?.name || '', filterExpression: preset?.filterExpression || '' });
    setIsPresetEditorOpen(true);
  };
  const savePreset = () => {
    const name = presetDraft.name.trim();
    const expression = presetDraft.filterExpression.trim();
    if (!name || !expression) return;
    const nextPresets = editingPresetId
      ? displayFilterPresets.map(preset => preset.id === editingPresetId ? { ...preset, name, filterExpression: expression } : preset)
      : [...displayFilterPresets, { id: `month-filter-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, filterExpression: expression }];
    persistPresets(nextPresets);
    if (!editingPresetId) setActivePresetAndPersist(nextPresets[nextPresets.length - 1].id);
    setIsPresetEditorOpen(false);
  };
  const deletePreset = () => {
    if (!activeDisplayFilterPresetId) return;
    const nextPresets = displayFilterPresets.filter(preset => preset.id !== activeDisplayFilterPresetId);
    persistPresets(nextPresets);
    setActivePresetAndPersist(nextPresets[0]?.id || '');
  };
  const setHideTraceAndPersist = (value: boolean) => {
    setHideTraceTypes(value);
    localStorage.setItem('todoMonthViewHideTraceTypes', String(value));
  };

  return (
    <section ref={workspaceRef} style={{ '--todo-schedule-rail-width': `${rail.width}px` } as React.CSSProperties} className="desktop-month-workspace" data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'} aria-label="桌面月历排期">
      <TodoScheduleToolbar className="desktop-month-toolbar" label={pageLabel} viewMenuNode={props.viewMenuNode}
        navigation={{ currentDate: pageStartDate, onDateChange: (date) => setPageStartDate(startOfWeek(date, { weekStartsOn: 1 })),
          onPrevious: () => setPageStartDate(value => subWeeks(value, rowsPerPage)), onNext: () => setPageStartDate(value => addWeeks(value, rowsPerPage)),
          onToday: () => setPageStartDate(currentPageStart), previousLabel: '上一页', nextLabel: '下一页' }}
        actions={<div className="desktop-month-tools">
          <TodoScheduleLockButton locked={isScheduleLocked} onToggle={props.onToggleScheduleLock} />
          <button type="button" className={TODO_SCHEDULE_TOOL_CLASS} aria-label="显示设置" aria-expanded={showDisplaySettings} onClick={() => setShowDisplaySettings(value => !value)}><SlidersHorizontal size={15} /></button>
          {showDisplaySettings && <div className="desktop-month-display-settings">
            <div className="desktop-month-setting-row" role="group" aria-label="条目颜色">
              <button type="button" aria-pressed={markerColorMode === 'schedule'} onClick={() => setColorMode('schedule')}>按排期着色</button>
              <button type="button" aria-pressed={markerColorMode === 'category'} onClick={() => setColorMode('category')}>按分类着色</button>
            </div>
            {markerColorMode === 'schedule' && <TodoScheduleTypeColorSettingsPanel settings={colorSettings} onChange={next => { setColorSettings(next); todoScheduleColorService.saveSettings(next); }} />}
            <div className="desktop-month-setting-row" role="group" aria-label="月历筛选">
              {(['none', 'hidden', 'visible'] as const).map(mode => <button type="button" key={mode} aria-pressed={filterMode === mode} onClick={() => setFilterModeAndPersist(mode)}>{({ none: '不筛选', hidden: '隐藏筛选', visible: '显示筛选' })[mode]}</button>)}
            </div>
            {filterMode === 'hidden' && <textarea value={hiddenFilterExpression} onChange={event => setHiddenFilterAndPersist(event.target.value)} rows={2} placeholder="@写作 #阅读 %健康" aria-label="隐藏筛选式" />}
            {filterMode === 'visible' && <>
              <div className="desktop-month-filter-preset-row">
                <CustomSelect value={activeDisplayFilterPresetId} onChange={setActivePresetAndPersist} options={displayFilterPresets.map(preset => ({ value: preset.id, label: preset.name }))} placeholder="选择显示预设" className="min-w-0 flex-1" renderDropdownInPortal />
                <button type="button" aria-label="新建显示预设" title="新建显示预设" onClick={() => openPresetEditor()}><Plus size={15} /></button>
                {displayFilterPresets.some(preset => preset.id === activeDisplayFilterPresetId) && <>
                  <button type="button" aria-label="编辑显示预设" title="编辑显示预设" onClick={() => openPresetEditor(displayFilterPresets.find(preset => preset.id === activeDisplayFilterPresetId))}><Pencil size={14} /></button>
                  <button type="button" aria-label="删除显示预设" title="删除显示预设" onClick={deletePreset}><Trash2 size={14} /></button>
                </>}
              </div>
              {isPresetEditorOpen && <div className="desktop-month-filter-preset-editor">
                <input value={presetDraft.name} onChange={event => setPresetDraft(value => ({ ...value, name: event.target.value }))} placeholder="预设名称" aria-label="预设名称" />
                <textarea value={presetDraft.filterExpression} onChange={event => setPresetDraft(value => ({ ...value, filterExpression: event.target.value }))} rows={2} placeholder="@写作 #阅读 %健康" aria-label="显示筛选式" />
                <div><button type="button" onClick={() => setIsPresetEditorOpen(false)}>取消</button><button type="button" disabled={!presetDraft.name.trim() || !presetDraft.filterExpression.trim()} onClick={savePreset}>保存</button></div>
              </div>}
            </>}
            <label className="desktop-month-setting-switch"><input type="checkbox" checked={hideTraceTypes} onChange={event => setHideTraceAndPersist(event.target.checked)} />隐藏 Trace 类型</label>
            <div className="desktop-month-setting-row" role="group" aria-label="每页周数">
              {([2, 3, 4] as const).map(rows => <button type="button" key={rows} aria-pressed={rowsPerPage === rows} onClick={() => { setRowsPerPage(rows); localStorage.setItem('todoMonthViewRowsPerScreen', String(rows)); }}>{rows}周</button>)}
            </div>
          </div>}
        </div>} />
      <div className="desktop-month-body">
        <div className="desktop-month-grid">
          <DesktopMonthCalendar todos={filteredTodos} logs={logs} pageStartDate={pageStartDate} weeksPerPage={rowsPerPage}
            onMoveScheduleEntry={moveEntry} externalDraggingTodoId={draggingId} externalDraggingType={draggingType}
            onOpenTodo={(todo, _anchor, occurrenceDateKey) => onOpenTodo?.(todo, occurrenceDateKey)}
            isScheduleLocked={isScheduleLocked} markerColorMode={markerColorMode} todoCategories={todoCategories} hideTraceTypes={hideTraceTypes}
            selectedDateKey={selectedDay} onSelectDay={showDay} onOpenDay={onOpenDay}
            onSelectedDayEntriesChange={setDayEntries}
            onWheelPageChange={direction => setPageStartDate(value => direction === 'next' ? addWeeks(value, 1) : subWeeks(value, 1))} />
        </div>
        {!sidebarCollapsed && <aside data-schedule-rail className="desktop-month-sidebar" aria-label={selectedDay ? '当日排期详情' : '待排期任务'}>
          <TodoScheduleRailDivider {...rail} />
          {selectedDay ? <>
            <div className="desktop-month-day-heading"><h3>{format(parseDateKey(selectedDay)!, 'M月d日')}<span>{dayEntries.length} 项</span></h3><div className="desktop-month-day-actions"><button type="button" aria-label="返回待排期列表" title="返回待排期列表" onClick={() => setSelectedDay(null)}><X size={16} /></button><button type="button" aria-label="收起排期栏" title="收起排期栏" onClick={() => { stopDrag(); setSidebarCollapsed(true); }}><PanelRightClose size={14} /></button></div></div>
            <div className="desktop-month-sidebar-scroll">
              {daySections.length ? daySections.map(section => <section key={section.categoryId} className="desktop-month-task-group">
                <h3><PrivacyText kind="group">{section.title}</PrivacyText></h3>
                {section.entries.map((entry) => (
                  <button type="button" key={`${entry.todo.id}-${entry.occurrenceDateKey || ''}-${entry.primaryKind}`} className="desktop-month-day-entry"
                    onClick={() => onOpenTodo?.(entry.todo, entry.occurrenceDateKey || selectedDay || undefined)}>
                    <TodoCategoryMarker categoryId={entry.todo.categoryId} color={todoCategories.find((category) => category.id === entry.todo.categoryId)?.color} />
                    <span className={`desktop-month-day-entry-title ${isTodoScheduleEntryCompleted(entry, selectedDay || todayDateKey) ? 'line-through' : ''}`}>
                      <PrivacyText>{formatTodoOccurrenceTitle(entry.todo, entry.occurrenceDateKey)}</PrivacyText>
                    </span>
                    <small>{TODO_SCHEDULE_BADGES.filter(badge => entry.badges[badge.key]).map(badge => badge.label).join(' / ')}</small>
                  </button>
                ))}
              </section>) : <p className="desktop-month-empty">当天暂无排期</p>}
            </div>
            <button type="button" className="desktop-month-add-day" onClick={() => onOpenDay?.(selectedDay)}><Plus size={15} />添加排期</button>
          </> : <>
            <div className="desktop-month-sidebar-tabs" role="group" aria-label="排期类型">{tabs.map(tab => <button type="button" key={tab.value} aria-pressed={activeTab === tab.value} onClick={() => { stopDrag(); setActiveTab(tab.value); }}>{tab.label}</button>)}<button type="button" className="!flex-none !w-7 text-stone-400" aria-label="收起排期栏" title="收起排期栏" onClick={() => { stopDrag(); setSidebarCollapsed(true); }}><PanelRightClose size={14} /></button></div>
            <div className="desktop-month-sidebar-scroll">
              {sections.length ? sections.map(section => <section key={section.categoryId} className="desktop-month-task-group"><h3><PrivacyText kind="group">{section.title}</PrivacyText></h3>
                {section.rows.filter(row => row.level !== 1 || !row.todo.parentTodoId || !collapsedParentsState.has(row.todo.parentTodoId)).map(row => {
                  const hasChildren = section.rows.some(child => child.level === 1 && child.todo.parentTodoId === row.todo.id);
                  return <div key={row.todo.id} className="desktop-month-sidebar-row" data-todo-id={row.todo.id} data-child={row.level === 1} draggable={!isScheduleLocked} onDragStart={event => {
                    if (isScheduleLocked) { event.preventDefault(); return; }
                    event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', row.todo.id);
                    setDraggingId(row.todo.id); setDraggingType(activeTab);
                  }} onDragEnd={stopDrag}>
                    <TodoCategoryMarker categoryId={row.todo.categoryId} color={todoCategories.find((category) => category.id === row.todo.categoryId)?.color} /><button type="button" className="desktop-month-sidebar-task" onClick={() => onOpenTodo?.(row.todo)} title={protectText(row.displayTitle, 'todo')}><PrivacyText>{row.displayTitle}</PrivacyText></button>
                    {row.trailingDateText && <time>{row.trailingDateText}</time>}
                    {hasChildren && <button type="button" aria-label={`展开或收起${protectText(row.todo.title)}的子任务`} aria-expanded={!collapsedParentsState.has(row.todo.id)} onClick={() => setCollapsedParentsState(previous => { const next = new Set(previous); next.has(row.todo.id) ? next.delete(row.todo.id) : next.add(row.todo.id); return next; })}><ChevronDown size={13} className={collapsedParentsState.has(row.todo.id) ? '-rotate-90' : ''} /></button>}
                  </div>;
                })}
              </section>) : <p className="desktop-month-empty">无待排期事项</p>}
            </div>
          </>}
        </aside>}
        {sidebarCollapsed && <aside data-schedule-rail-collapsed className="desktop-month-collapsed-rail border-l border-stone-200/70 dark:border-stone-700"><button type="button" className={TODO_SCHEDULE_TOOL_CLASS} aria-label="展开排期栏" title="展开排期栏" onClick={() => setSidebarCollapsed(false)}><PanelRightOpen size={14} /></button></aside>}
      </div>

    </section>
  );
};

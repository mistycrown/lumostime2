/**
 * @file TodoScheduleAssignModal.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @input selected date, todo pool, todo/activity categories, assignment type, callbacks
 * @output Lightweight modal for assigning or quickly creating todos for a specific week-view day
 * @pos Component (Modal)
 * @description Lets users assign unfinished todos to a selected day as either Arrange or Due, or create a linked todo, without leaving the week schedule view.
 * @updated 2026-05-14: Treats today the same as future dates for quick `Maybe` assignment, so only past dates hide the `Maybe` tab while today and later keep the four-tab picker.
 * @updated 2026-05-14: Hid assign-type tab icons only for future-date four-tab mode so `Maybe / Arrange / Due / New` render as pure text while past-date three-tab mode keeps icons.
 * @updated 2026-05-13: Hid the reserved `未来` category from quick schedule assignment and quick-create options so its backlog stays out of day-number arrange popups.
 * @updated 2026-05-12: Added instant title search above the assignable todo list and keep matched subtasks attached to their parent rows.
 * @updated 2026-04-25: Rendered assignable subtasks in a parent-child hierarchy so schedule pickers show child tasks nested beneath their parent rows instead of as flat standalone cards.
 * @updated 2026-04-25: Hid unfinished subtasks from the schedule assignment picker whenever their parent todo is completed, using the full todo source so completed parents can still suppress orphan child rows.
 * @updated 2026-04-20 18:21: Fixed the schedule assign modal to a stable three-quarter viewport height and kept the inner content scrollable.
 * @updated 2026-04-20: Sorted assignable todos so items without a current date appear first and dated items follow in chronological order.
 *
 * Once I am updated, be sure to update my header comment and the folder's md.
 */
import { PrivacyText } from './PrivacyText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, CalendarDays, ChevronDown, ChevronRight, Flag, Search } from 'lucide-react';
import { Category, TodoCategory, TodoItem } from '../types';
import { IconRenderer } from './IconRenderer';
import { parseDateKey } from '../utils/todoScheduleUtils';
import {
  buildTodoScheduleAssignRows,
  getInitialExpandedScheduleAssignParentIds,
  getVisibleScheduleAssignTodos
} from '../utils/todoScheduleAssignUtils';
import { CustomSelect } from './CustomSelect';
import { TagAssociation } from './TagAssociation';
import { getSchedulableTodoCategories } from '../utils/todoQuickCategoryUtils';

interface TodoScheduleAssignModalProps {
  isOpen: boolean;
  dateKey: string;
  dateLabel: string;
  assignType: 'maybe' | 'scheduled' | 'deadline';
  onAssignTypeChange: (type: 'maybe' | 'scheduled' | 'deadline') => void;
  todos: TodoItem[];
  allTodos?: TodoItem[];
  todoCategories: TodoCategory[];
  activityCategories: Category[];
  onAssign: (todo: TodoItem) => void;
  onCreate: (todo: Partial<TodoItem>) => void;
  onClose: () => void;
}

const ASSIGN_TYPE_OPTIONS = [
  { value: 'maybe' as const, label: 'Maybe', Icon: CalendarDays },
  { value: 'scheduled' as const, label: 'Arrange', Icon: CalendarDays },
  { value: 'deadline' as const, label: 'Due', Icon: Flag }
];

const formatStatusDate = (value?: string): string | null => {
  if (!value) return null;
  const parsed = parseDateKey(value);
  if (!parsed) return value;
  return `${parsed.getMonth() + 1}/${parsed.getDate()}`;
};

export const isTodayOrFutureScheduleAssignDate = (
  dateKey: string,
  referenceDate: Date = new Date()
): boolean => {
  const date = parseDateKey(dateKey);
  if (!date) {
    return false;
  }

  const todayDate = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  return date.getTime() >= todayDate.getTime();
};

export const TodoScheduleAssignModal: React.FC<TodoScheduleAssignModalProps> = ({
  isOpen,
  dateKey,
  dateLabel,
  assignType,
  onAssignTypeChange,
  todos,
  allTodos,
  todoCategories,
  activityCategories,
  onAssign,
  onCreate,
  onClose
}) => {
  const schedulableTodoCategories = useMemo(() => getSchedulableTodoCategories(todoCategories), [todoCategories]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'maybe' | 'scheduled' | 'deadline' | 'new'>(assignType);
  const [expandedParentIds, setExpandedParentIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newTodoCategoryId, setNewTodoCategoryId] = useState<string>(schedulableTodoCategories[0]?.id || '');
  const [newLinkedCategoryId, setNewLinkedCategoryId] = useState<string>(activityCategories[0]?.id || '');
  const [newLinkedActivityId, setNewLinkedActivityId] = useState<string>('');
  const isTodayOrFutureDate = useMemo(() => isTodayOrFutureScheduleAssignDate(dateKey), [dateKey]);

  useEffect(() => {
    if (isOpen) {
      setSelectedCategoryId('all');
      setActiveTab(assignType);
      setExpandedParentIds([]);
      setSearchQuery('');
      setNewTitle('');
      setNewTodoCategoryId(schedulableTodoCategories[0]?.id || '');
      setNewLinkedCategoryId(activityCategories[0]?.id || '');
      setNewLinkedActivityId('');
    }
  }, [isOpen, assignType, dateLabel, schedulableTodoCategories, activityCategories]);

  useEffect(() => {
    if (!isTodayOrFutureDate && activeTab === 'maybe') {
      setActiveTab(assignType === 'maybe' ? 'scheduled' : assignType);
    }
  }, [activeTab, assignType, isTodayOrFutureDate]);

  const visibleAssignTypeOptions = useMemo(
    () => (isTodayOrFutureDate ? ASSIGN_TYPE_OPTIONS : ASSIGN_TYPE_OPTIONS.filter((item) => item.value !== 'maybe')),
    [isTodayOrFutureDate]
  );
  const shouldHideTabIcons = isTodayOrFutureDate;

  useEffect(() => {
    if (activeTab !== 'new') {
      onAssignTypeChange(activeTab);
    }
  }, [activeTab, onAssignTypeChange]);

  const filteredTodos = useMemo(() => (
    getVisibleScheduleAssignTodos(
      todos,
      allTodos || todos,
      selectedCategoryId,
      activeTab,
      assignType,
      searchQuery
    )
  ), [activeTab, allTodos, assignType, searchQuery, selectedCategoryId, todos]);

  useEffect(() => {
    if (activeTab === 'new') {
      return;
    }

    const initialExpandedIds = getInitialExpandedScheduleAssignParentIds(filteredTodos, allTodos || todos);
    setExpandedParentIds((previousIds) => {
      const previousSet = new Set(previousIds);
      const visibleSet = new Set(initialExpandedIds);
      const nextIds = previousIds.filter((id) => visibleSet.has(id));

      initialExpandedIds.forEach((id) => {
        if (!previousSet.has(id)) {
          nextIds.push(id);
        }
      });

      return nextIds.length === previousIds.length && nextIds.every((id, index) => id === previousIds[index])
        ? previousIds
        : nextIds;
    });
  }, [activeTab, allTodos, filteredTodos, todos]);

  const scheduleRows = useMemo(() => (
    buildTodoScheduleAssignRows(
      filteredTodos,
      allTodos || todos,
      expandedParentIds,
      activeTab,
      assignType
    )
  ), [activeTab, allTodos, assignType, expandedParentIds, filteredTodos, todos]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-end justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-12 backdrop-blur-sm md:items-center md:pb-4"
      onClick={onClose}
    >
      <div
        className="flex h-[75vh] max-h-[75vh] w-full max-w-[28rem] flex-col overflow-hidden rounded-[2rem] border border-stone-200 bg-[#faf9f6] shadow-[0_26px_70px_rgba(15,23,42,0.14)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="border-b border-stone-200 px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Schedule</div>
              <div className="mt-1 text-lg font-medium text-stone-800">{dateLabel}</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-stone-400 transition-colors hover:bg-white hover:text-stone-600"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>

          <div
            className="mt-4 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${visibleAssignTypeOptions.length + 1}, minmax(0, 1fr))` }}
          >
            {[...visibleAssignTypeOptions, { value: 'new' as const, label: 'New', Icon: CalendarDays }].map(({ value, label, Icon }) => {
              const isSelected = activeTab === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setActiveTab(value)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
                    isSelected
                      ? 'text-white'
                      : 'bg-white/70 text-stone-500 border-stone-200 hover:border-stone-300'
                  }`}
                  style={isSelected ? {
                    backgroundColor: 'var(--accent-color)',
                    borderColor: 'var(--accent-color)'
                  } : undefined}
                >
                  {!shouldHideTabIcons && <Icon size={14} />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {activeTab !== 'new' && (
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    selectedCategoryId === 'all'
                      ? 'text-white'
                      : 'bg-white/70 text-stone-500 border-stone-200 hover:border-stone-300'
                  }`}
                  style={selectedCategoryId === 'all' ? {
                    backgroundColor: 'var(--accent-color)',
                    borderColor: 'var(--accent-color)'
                  } : undefined}
                >
                  全部
                </button>
                {schedulableTodoCategories.map((category) => {
                  const isSelected = selectedCategoryId === category.id;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(category.id)}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                        isSelected
                          ? 'text-white'
                          : 'bg-white/70 text-stone-500 border-stone-200 hover:border-stone-300'
                      }`}
                      style={isSelected ? {
                        backgroundColor: 'var(--accent-color)',
                        borderColor: 'var(--accent-color)'
                      } : undefined}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'new' ? (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs uppercase tracking-[0.16em] text-stone-400">任务名称</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="输入任务名称..."
                  className="w-full rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-sm text-stone-700 outline-none transition-colors focus:border-stone-300"
                />
              </div>

              <CustomSelect
                label="待办分类"
                value={newTodoCategoryId}
                options={schedulableTodoCategories.map((category) => ({
                  value: category.id,
                  label: category.name
                }))}
                onChange={setNewTodoCategoryId}
                placeholder="选择分类"
              />

              {activityCategories.length > 0 && (
                <div className="rounded-2xl border border-stone-200 bg-white/60 px-4 py-4">
                  <div className="mb-3 text-xs uppercase tracking-[0.16em] text-stone-400">关联标签</div>
                  <TagAssociation
                    categories={activityCategories}
                    selectedCategoryId={newLinkedCategoryId}
                    selectedActivityId={newLinkedActivityId}
                    onCategorySelect={setNewLinkedCategoryId}
                    onActivitySelect={setNewLinkedActivityId}
                  />
                </div>
              )}

              <button
                type="button"
                disabled={!newTitle.trim() || !newTodoCategoryId}
                onClick={() => {
                  onCreate({
                    title: newTitle.trim(),
                    categoryId: newTodoCategoryId,
                    linkedCategoryId: newLinkedCategoryId || undefined,
                    linkedActivityId: newLinkedActivityId || undefined
                  });
                  setNewTitle('');
                  setNewLinkedActivityId('');
                }}
                className={`w-full rounded-2xl px-4 py-3 text-sm font-medium transition-colors ${
                  newTitle.trim() && newTodoCategoryId
                    ? 'text-white'
                    : 'cursor-not-allowed bg-stone-200 text-stone-400'
                }`}
                style={newTitle.trim() && newTodoCategoryId ? {
                  backgroundColor: 'var(--accent-color)'
                } : undefined}
              >
                快速新建任务
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white/85 px-3 py-2 transition-colors focus-within:border-stone-300">
                <button
                  type="button"
                  onClick={() => searchInputRef.current?.focus()}
                  aria-label="搜索任务"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-stone-50 text-stone-400 transition-colors hover:border-stone-300 hover:text-stone-500"
                >
                  <Search size={13} />
                </button>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="搜索任务"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-stone-700 outline-none placeholder:text-stone-400"
                />
              </label>

              {scheduleRows.length > 0 ? (
                <div className="space-y-2">
                  {scheduleRows.map((row) => {
                const { todo } = row;
                const category = todoCategories.find((item) => item.id === todo.categoryId);
                const maybeAlreadyAdded = Boolean(todo.maybeDates?.includes(dateKey));
                const currentStatus = activeTab === 'scheduled'
                  ? formatStatusDate(todo.scheduledDate)
                  : activeTab === 'deadline'
                    ? formatStatusDate(todo.deadlineDate)
                    : maybeAlreadyAdded ? formatStatusDate(dateKey) : null;
                const statusLabel = activeTab === 'scheduled'
                  ? (currentStatus ? `Arrange: ${currentStatus}` : 'Arrange: none')
                  : activeTab === 'deadline'
                    ? (currentStatus ? `Due: ${currentStatus}` : 'Due: none')
                    : (currentStatus ? `Maybe: ${currentStatus}` : 'Maybe: none');
                const isRowDisabled = activeTab === 'maybe' && maybeAlreadyAdded;

                return (
                  <div
                    key={todo.id}
                    className={`group flex flex-col ${row.level === 1 ? 'pl-5' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      {row.level === 1 && (
                        <div className="h-full w-3 flex-shrink-0 border-l border-stone-200/90" />
                      )}
                      <button
                        type="button"
                        onClick={() => onAssign(todo)}
                        disabled={isRowDisabled}
                        className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                          isRowDisabled
                            ? 'cursor-not-allowed border-stone-200 bg-stone-100/70 opacity-60'
                            : 'border-stone-200 bg-white/80 hover:border-stone-300 hover:bg-white'
                        }`}
                      >
                        <span className="shrink-0 text-stone-400">
                          <IconRenderer
                            icon={category?.icon || '📋'}
                            uiIcon={category?.uiIcon}
                            className="text-sm"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <div className="truncate text-sm font-medium text-stone-700"><PrivacyText>{todo.title}</PrivacyText></div>
                            {row.level === 0 && row.hasChildren && (
                              <span className="shrink-0 rounded-full border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-medium text-stone-400">
                                {row.childCount}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-stone-400">
                            <span className="truncate">{category?.name || 'Todo'}</span>
                            <span className="shrink-0 text-stone-300">·</span>
                            <span className="truncate">{statusLabel}</span>
                          </div>
                        </div>
                      </button>

                      {row.hasChildren && (
                        <button
                          type="button"
                          aria-label={row.isExpanded ? 'Collapse subtasks' : 'Expand subtasks'}
                          onClick={() => {
                            setExpandedParentIds((previousIds) => (
                              previousIds.includes(todo.id)
                                ? previousIds.filter((id) => id !== todo.id)
                                : [...previousIds, todo.id]
                            ));
                          }}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-white hover:text-stone-500"
                        >
                          {row.isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
                </div>
              ) : (
                <div className="py-10 text-center text-sm italic text-stone-400">
                  {searchQuery.trim() ? '没有匹配的任务。' : '当前分类下没有可选任务。'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

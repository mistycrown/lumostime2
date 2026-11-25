/**
 * @file TodoQuickActionsModal.tsx
 * @updated 2026-11-25: Adds a start-timer header shortcut and a persistent, recurrence-aware completion toggle.
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-11-16: Shows the next pending target and executes skip, calendar reschedule and completion directly.
 * @updated 2026-11-15: Hides skip/reschedule for completed occurrences and uses numeric single-occurrence rescheduling.
 * @updated 2026-11-04: Adds an independent-main-task shortcut for subtasks.
 * @updated 2026-11-03: Opens a same-sheet subtask preview/composer and retains unsaved titles on return.
 * @updated 2026-10-29: Edits reusable execution labels beside Pin without leaving quick actions.
 * @updated 2026-10-27: Keeps selected arrange/deadline dates open for linked plan blocks and independent reminders.
 * @updated 2026-10-18: Uses icon/date abandonment metadata and places abandon/restore beside delete.
 * @updated 2026-10-18: Portals all quick-action states to the body so isolated todo pages cannot place them below navigation.
 * @updated 2026-10-18: Adds independent reminder bells to arranged/deadline card headers and reuses the numeric time editor.
 * @updated 2026-10-16: Offers dated single completion, undo and a date picker for undated recurring actions.
 * @input Quick-action visibility, todo item, action callbacks
 * @output Shared todo quick-actions sheet UI for list rows and week-view badges
 * @pos Component
 * @updated 2026-10-11: Opens the shared single-date picker from arrange/due headers, including for quick todos.
 * @updated 2026-10-04: Captures the quick-actions sheet height when opening the fixed-height main-task picker.
 * @updated 2026-10-04: Adds a main-task association shortcut beside duplicate with category and search selection.
 * @description A reusable bottom sheet that exposes lightweight todo planning and completion actions without opening the full todo detail editor first.
 * @updated 2026-08-27: Clamp non-editing quick-actions titles to two lines so long task names do not push the action list down the sheet.
 * @updated 2026-08-25: Made quick note editing a multi-line field; Enter saves while Shift+Enter adds a line break.
 * @updated 2026-08-24: Replaced inline title editing with the same standalone modal used for quick note editing to avoid mobile keyboard positioning conflicts.
 * @updated 2026-07-30: Added extra mobile bottom padding to keep the delete action above the fixed bottom navigation area.
 * @updated 2026-06-15: Added a mobile-only compact title-edit mode that hides the lower quick-action body while typing so the editor can sit close to the soft keyboard.
 * @updated 2026-06-14: Added a `创建副本` quick action that reuses the same duplicate-modal flow as the row swipe gesture.
 * @updated 2026-06-14: Softened the mobile keyboard offset with a bottom breathing margin and added a title-row confirm action that replaces the global header actions while editing.
 * @updated 2026-06-14: Added visualViewport-based mobile keyboard avoidance and scrollable sheet bounds so inline title editing stays visible above the soft keyboard.
 * @updated 2026-06-13: Added inline todo title editing inside the sheet header with auto-save on blur, styled with a print-inspired bottom border and no focus ring to prevent visual shifts.
 * @updated 2026-08-24: Added inline note editing from the shared quick-actions sheet, with Enter/blur save and cancel support.
 * @updated 2026-10-07: Shows the todo note below the quick-actions title with single-line truncation.
 * @updated 2026-05-14: Reworked the `Maybe` quick-action row into one shared outer pill that contains the main `Maybe` picker plus inline `今 / 明 / +7` shortcuts, and renamed the arrange/due `下周` shortcuts to `+7`.
 * @updated 2026-05-14: Expanded the `Maybe` summary text under the title to show every future candidate date in order instead of collapsing multiple dates into a `+n` count.
 * @updated 2026-05-14: Moved the recurring skip icon into each skip action button so the shortcut row matches the shared quick-action button structure.
 * @updated 2026-05-14: Added recurring `Skip 当前轮次 / Skip到` quick actions on one shared row, so recurring todos can skip the next occurrence directly or skip that next run while choosing one future `Maybe Date` destination.
 * @updated 2026-05-14: Added a `Maybe` quick action that opens the shared multi-date picker with the current task's `maybeDates`, so list-row quick actions can edit tentative future dates for any task type, including recurring todos.
 * @updated 2026-05-13: Changed quick `升级为项目` to reuse the centered category picker so quick reminders must choose a target standard category before upgrading.
 * @updated 2026-05-13: Matched the centered move-category picker width to the parent quick-actions sheet so the nested dialog feels aligned instead of detached.
 * @updated 2026-05-13: Added a centered `移动分类` picker for non-subtask todos so category changes can stay inside the shared quick-actions flow.
 * @updated 2026-05-13: Added a compact recurrence-rule summary under the title so recurring todos still expose their repeat cadence after arrange/due metadata is hidden.
 * @updated 2026-05-13: Hide arrange/due quick actions for recurring todos so date-mutually-exclusive tasks no longer expose conflicting schedule shortcuts.
 * @updated 2026-05-13: Hide the detail-editor shortcut for quick reminder todos so small-task interactions stay lightweight and inline-first.
 * @updated 2026-05-05: Ignores the same just-opened touch click for action buttons too, so tapping a bottom todo row no longer flashes the sheet and instantly fires a quick action underneath the finger.
 * @updated 2026-05-05: Moved backdrop dismissal onto the backdrop click itself so outside taps close the current sheet without click-through opening the todo row underneath, while the existing open-time close guard still blocks same-tap flash-closes.
 * @updated 2026-05-05: Split normal backdrop dismissal from forced hardware-back dismissal so row taps can still open the sheet without the same click instantly closing it.
 * @updated 2026-05-04: Registered with the shared Android back-handler stack and consumed backdrop clicks so the sheet closes before app exit or underlying todo taps can fire.
 * @updated 2026-04-27: Added an inline two-step delete action so the shared todo quick-actions sheet can remove tasks without opening the full detail editor.
 * @updated 2026-04-21: Added pin/unpin quick action support plus pinned-state metadata for today-schedule prioritization.
 * @updated 2026-04-21: Switched backdrop dismissal to pointer-down handling so opening clicks no longer immediately close the shared sheet on desktop.
 * @updated 2026-04-20: Extracted from TodoView so todo-list taps and week badges can share one quick-actions sheet implementation.
 */
import { usePrivacyText } from '../contexts/PrivacyTextContext';
import { PrivacyText, PrivacyTextarea, PrivacyInput } from './PrivacyText';
import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, Ban, CalendarCheck, CalendarClock, CalendarDays, Circle, CircleCheckBig, Copy, FilePenLine, Flag, Link, ListPlus, PanelRightOpen, Pin, Repeat2, RotateCcw, SkipForward, Tag, Timer, Trash2, Unlink, X } from 'lucide-react';
import { Log, TodoCategory, TodoItem, TodoReminderField, TodoReminderSetting } from '../types';
import { formatDateKey, formatTodoRecurrenceSummary, getNextPendingTodoOccurrence, normalizeMaybeDates, parseDateKey, TodoOccurrenceTarget } from '../utils/todoScheduleUtils';
import { registerHardwareBackHandler } from '../utils/hardwareBackHandlerStack';
import { canQuickActionAddSubtask, getQuickActionTodoNote, isTodoQuickActionInteractionGuardActive } from '../hooks/useTodoQuickActions';
import { getDirectChildCount } from '../utils/todoHierarchyUtils';
import { TodoSubtaskQuickPanel } from './TodoSubtaskQuickPanel';
import { isQuickTodo } from '../utils/todoKindUtils';
import { IconRenderer } from './IconRenderer';
import { TodoDatePickerModal } from './TodoDatePickerModal';
import { TodoReminderButton } from './TodoReminderButton';
import { TodoReminderModal } from './TodoReminderModal';
import { TodoDateQuickActionsModal } from './TodoDateQuickActionsModal';
import { normalizeTodoReminders } from '../utils/todoReminderUtils';
import { TodoParentPickerModal } from './TodoParentPickerModal';
import { canTodoLinkToParent } from '../utils/todoParentLinkUtils';
import { TodoExecutionTagPicker } from './TodoExecutionTagPicker';

type CategoryPickerMode = 'move' | 'upgrade' | null;

interface TodoQuickActionsModalProps {
  isOpen: boolean;
  todo: TodoItem | null;
  todoCategories: TodoCategory[];
  todos?: TodoItem[];
  onLinkParent?: (parentTodoId: string) => void;
  onUnlinkParent?: () => void;
  onMoveDate: (type: 'scheduled' | 'deadline', mode: 'today' | 'tomorrow' | 'nextWeek') => void;
  onSelectDate: (type: 'scheduled' | 'deadline', dateKey: string, keepOpen?: boolean) => void;
  onSavePlan?: (log: Log) => void;
  onClearDate: (type: 'scheduled' | 'deadline') => void;
  onOpenDetail: () => void;
  onStartTimer?: (todo: TodoItem) => void;
  onComplete: (dateKey?: string) => void;
  occurrenceDateKey?: string;
  onUndoComplete: () => void;
  onToggleAbandon?: () => void;
  onTogglePin: () => void;
  onDuplicate?: () => void;
  onEditMaybeDates: (values: string[]) => void;
  onSkipNextRecurrence: (expectedOccurrenceDateKey?: string) => void;
  onRescheduleOccurrence: (dateKey: string, expectedOccurrenceDateKey?: string) => void;
  onMoveCategory: (categoryId: string) => void;
  onUpgradeToProject?: (categoryId: string) => void;
  onDelete: () => void;
  onClose: () => void;
  onForceClose?: () => void;
  openedAt?: number;
  showUpgradeToProject?: boolean;
  onUpdateTitle?: (title: string) => void;
  onUpdateNote?: (note: string) => void;
  onUpdateReminder?: (field: TodoReminderField, setting?: TodoReminderSetting) => void;
  onSaveTodo?: (todo: TodoItem) => void;
}

const TodoQuickActionsModalContent: React.FC<TodoQuickActionsModalProps> = ({
  isOpen,
  todo,
  todoCategories,
  todos = [],
  onLinkParent,
  onUnlinkParent,
  onMoveDate,
  onSelectDate,
  onSavePlan,
  onClearDate,
  onOpenDetail,
  onStartTimer,
  onComplete,
  occurrenceDateKey,
  onUndoComplete,
  onToggleAbandon,
  onTogglePin,
  onDuplicate,
  onEditMaybeDates,
  onSkipNextRecurrence,
  onRescheduleOccurrence,
  onMoveCategory,
  onUpgradeToProject,
  onDelete,
  onClose,
  onForceClose,
  openedAt = 0,
  showUpgradeToProject = false,
  onUpdateTitle,
  onUpdateNote,
  onUpdateReminder,
  onSaveTodo
}) => {
  const { protectText } = usePrivacyText();
  const [isDeleteConfirming, setIsDeleteConfirming] = useState(false);
  const [isSubtaskPanelOpen, setIsSubtaskPanelOpen] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const subtaskTriggerRef = useRef<HTMLButtonElement>(null);
  const wasSubtaskPanelOpen = useRef(false);
  const [isExecutionTagPickerOpen, setIsExecutionTagPickerOpen] = useState(false);
  const [isParentPickerOpen, setIsParentPickerOpen] = useState(false);
  const [parentPickerHeight, setParentPickerHeight] = useState(0);
  const [categoryPickerMode, setCategoryPickerMode] = useState<CategoryPickerMode>(null);
  const [isMaybePickerOpen, setIsMaybePickerOpen] = useState(false);
  const [datePickerType, setDatePickerType] = useState<'scheduled' | 'deadline' | null>(null);
  const [reminderField, setReminderField] = useState<TodoReminderField | null>(null);
  const [quickDateActions, setQuickDateActions] = useState<{ field: TodoReminderField; date: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<TodoOccurrenceTarget | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState('');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [editedNote, setEditedNote] = useState('');
  const isTitleCancelRef = useRef(false);
  const isNoteCancelRef = useRef(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const quickActionsSheetRef = useRef<HTMLDivElement | null>(null);
  const liveTodo = todos.find((item) => item.id === todo?.id) || null;
  const currentTodo = liveTodo || todo;
  const nextOccurrence = currentTodo ? getNextPendingTodoOccurrence(currentTodo) : null;
  const canAddSubtask = Boolean(onSaveTodo && canQuickActionAddSubtask(liveTodo));

  useEffect(() => {
    if (wasSubtaskPanelOpen.current && !isSubtaskPanelOpen) subtaskTriggerRef.current?.focus({ preventScroll: true });
    wasSubtaskPanelOpen.current = isSubtaskPanelOpen;
  }, [isSubtaskPanelOpen]);

  useEffect(() => {
    if (!canAddSubtask) setIsSubtaskPanelOpen(false);
  }, [canAddSubtask]);

  useEffect(() => {
    setIsSubtaskPanelOpen(false);
    setSubtaskTitle('');
  }, [isOpen, todo?.id]);

  useEffect(() => {
    setIsDeleteConfirming(false);
    setIsExecutionTagPickerOpen(false);
    setIsParentPickerOpen(false);
    setCategoryPickerMode(null);
    setIsMaybePickerOpen(false);
    setDatePickerType(null);
    setReminderField(null);
    setQuickDateActions(null);
    setRescheduleTarget(null);
    setIsEditingTitle(false);
    setEditedTitle(todo?.title || '');
    setIsEditingNote(false);
    setEditedNote(getQuickActionTodoNote(todo));
    isTitleCancelRef.current = false;
    isNoteCancelRef.current = false;
  }, [isOpen, todo?.id, todo?.note, todo?.title]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    return registerHardwareBackHandler(() => {
      // The reminder editor owns its own nested calendar/back stack, including after parent rerenders.
      if (reminderField || quickDateActions || isExecutionTagPickerOpen || (isSubtaskPanelOpen && canAddSubtask)) return false;
      if (isParentPickerOpen) {
        setIsParentPickerOpen(false);
        return true;
      }
      if (isMaybePickerOpen) {
        setIsMaybePickerOpen(false);
        return true;
      }

      if (datePickerType) {
        setDatePickerType(null);
        return true;
      }

      if (rescheduleTarget) {
        setRescheduleTarget(null);
        return true;
      }

      if (categoryPickerMode) {
        setCategoryPickerMode(null);
        return true;
      }

      if (isDeleteConfirming) {
        setIsDeleteConfirming(false);
        return true;
      }

      if (isEditingTitle) {
        isTitleCancelRef.current = true;
        setEditedTitle(todo?.title || '');
        if (onForceClose) {
          onForceClose();
        } else {
          onClose();
        }
        return true;
      }

      if (isEditingNote) {
        isNoteCancelRef.current = true;
        setEditedNote(getQuickActionTodoNote(todo));
        if (onForceClose) {
          onForceClose();
        } else {
          onClose();
        }
        return true;
      }

      if (onForceClose) {
        onForceClose();
      } else {
        onClose();
      }
      return true;
    });
  }, [categoryPickerMode, datePickerType, reminderField, quickDateActions, isExecutionTagPickerOpen, isSubtaskPanelOpen, canAddSubtask, isDeleteConfirming, isEditingNote, isEditingTitle, isMaybePickerOpen, isParentPickerOpen, isOpen, rescheduleTarget, onClose, onForceClose, todo?.note, todo?.title]);

  if (!isOpen || !todo) return null;

  if (isSubtaskPanelOpen && canAddSubtask && liveTodo && onSaveTodo) {
    return <TodoSubtaskQuickPanel todo={liveTodo} todos={todos} title={subtaskTitle}
      onTitleChange={setSubtaskTitle} onSaveTodo={onSaveTodo} onBack={() => setIsSubtaskPanelOpen(false)} />;
  }

  const handleTitleSave = () => {
    setIsEditingTitle(false);
    if (isTitleCancelRef.current) {
      isTitleCancelRef.current = false;
      return;
    }

    const trimmedTitle = editedTitle.trim();
    if (trimmedTitle && trimmedTitle !== todo.title) {
      onUpdateTitle?.(trimmedTitle);
    } else {
      setEditedTitle(todo.title);
    }

    if (onForceClose) {
      onForceClose();
    } else {
      onClose();
    }
  };

  const handleCancelTitleEdit = () => {
    isTitleCancelRef.current = true;
    setEditedTitle(todo.title);
    titleInputRef.current?.blur();
    setIsEditingTitle(false);
    if (onForceClose) {
      onForceClose();
    } else {
      onClose();
    }
  };

  const handleNoteSave = () => {
    setIsEditingNote(false);
    if (isNoteCancelRef.current) {
      isNoteCancelRef.current = false;
      return;
    }

    const trimmedNote = editedNote.trim();
    if (trimmedNote !== getQuickActionTodoNote(todo)) {
      onUpdateNote?.(trimmedNote);
    } else {
      setEditedNote(getQuickActionTodoNote(todo));
    }

    if (onForceClose) {
      onForceClose();
    } else {
      onClose();
    }
  };

  const handleCancelNoteEdit = () => {
    isNoteCancelRef.current = true;
    setEditedNote(getQuickActionTodoNote(todo));
    noteInputRef.current?.blur();
    setIsEditingNote(false);
    if (onForceClose) {
      onForceClose();
    } else {
      onClose();
    }
  };

  if (isEditingNote) {
    return (
      <div
        className="fixed inset-0 z-[140] flex items-center justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-12 backdrop-blur-sm"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="w-full max-w-[26rem] rounded-[1.75rem] border border-stone-200 bg-[#faf9f6] p-4 shadow-[0_22px_60px_rgba(15,23,42,0.18)]">
          <div className="mb-3 px-1">
            <div className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Quick Edit</div>
            <div className="mt-1 text-base font-medium text-stone-800">修改备注</div>
          </div>

          <PrivacyTextarea
            ref={noteInputRef}
            value={editedNote}
            onChange={(event) => setEditedNote(event.target.value)}
            onBlur={handleNoteSave}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                noteInputRef.current?.blur();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                handleCancelNoteEdit();
              }
            }}
            autoFocus
            placeholder="添加备注"
            rows={4}
            className="w-full resize-y rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm leading-6 text-stone-800 outline-none transition-colors placeholder:text-stone-400 focus:border-stone-400"
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleCancelNoteEdit}
              className="rounded-2xl border border-stone-200 px-4 py-3 text-sm text-stone-500 transition-colors hover:border-stone-300 hover:bg-white"
            >
              取消
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleNoteSave}
              className="rounded-2xl border border-stone-300 bg-stone-800 px-4 py-3 text-sm text-white transition-colors hover:bg-stone-700"
            >
              确定
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isEditingTitle) {
    return (
      <div
        className="fixed inset-0 z-[140] flex items-center justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-12 backdrop-blur-sm"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="w-full max-w-[26rem] rounded-[1.75rem] border border-stone-200 bg-[#faf9f6] p-4 shadow-[0_22px_60px_rgba(15,23,42,0.18)]">
          <div className="mb-3 px-1">
            <div className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Quick Edit</div>
            <div className="mt-1 text-base font-medium text-stone-800">修改标题</div>
          </div>

          <PrivacyInput privacyKind="todo"
            ref={titleInputRef}
            type="text"
            value={editedTitle}
            onChange={(event) => setEditedTitle(event.target.value)}
            onBlur={handleTitleSave}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                titleInputRef.current?.blur();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                handleCancelTitleEdit();
              }
            }}
            autoFocus
            placeholder="输入标题"
            className="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-800 outline-none transition-colors placeholder:text-stone-400 focus:border-stone-400"
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleCancelTitleEdit}
              className="rounded-2xl border border-stone-200 px-4 py-3 text-sm text-stone-500 transition-colors hover:border-stone-300 hover:bg-white"
            >
              取消
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleTitleSave}
              className="rounded-2xl border border-stone-300 bg-stone-800 px-4 py-3 text-sm text-white transition-colors hover:bg-stone-700"
            >
              确定
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showDetailShortcut = !isQuickTodo(todo);
  const isRecurringTodo = Boolean(todo.recurrenceRule);
  const isOccurrenceCompleted = Boolean(occurrenceDateKey && todo.occurrenceCompletions?.[occurrenceDateKey]);
  const isCompletionActive = todo.isCompleted || isOccurrenceCompleted;
  const canToggleCompletion = !isRecurringTodo || isCompletionActive || Boolean(nextOccurrence);
  const isSeriesCompleted = isRecurringTodo && todo.isCompleted;
  const completionToggleLabel = !canToggleCompletion
    ? '没有待完成的轮次'
    : isSeriesCompleted
      ? '恢复循环'
      : isRecurringTodo
        ? isCompletionActive ? '撤销本次完成' : '完成本次'
        : isCompletionActive ? '标记未完成' : '标记完成';
  const CompletionToggleIcon = isSeriesCompleted
    ? Repeat2
    : isRecurringTodo
      ? (isCompletionActive ? CalendarCheck : CalendarClock)
      : (isCompletionActive ? CircleCheckBig : Circle);
  const canStartTimer = Boolean(onStartTimer) && !isQuickTodo(todo) && !todo.isCompleted && !todo.abandonedAt;
  const headerActionCount = (showDetailShortcut ? 1 : 0) + (canStartTimer ? 1 : 0) + (todo.abandonedAt ? 0 : 1);
  const headerRightPaddingClass = headerActionCount >= 3
    ? 'pr-36'
    : headerActionCount === 2 ? 'pr-24' : headerActionCount === 1 ? 'pr-16' : 'pr-5';
  const canMoveCategory = !todo.parentTodoId && todoCategories.length > 1;
  const canLinkParent = Boolean(onLinkParent && canTodoLinkToParent(todo, todos));
  const canUpgradeToProject = Boolean(showUpgradeToProject && onUpgradeToProject && isQuickTodo(todo) && todoCategories.length > 0);
  const formatQuickActionDate = (dateKey?: string) => {
    if (!dateKey) return null;
    const date = parseDateKey(dateKey);
    if (!date) return dateKey;
    return `${date.getMonth() + 1}/${date.getDate()}`;
  };

  const formatQuickActionDateTime = (dateValue?: string) => {
    if (!dateValue) return null;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return dateValue;
    return `${date.getMonth() + 1}/${date.getDate()} ${date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })}`;
  };

  const scheduledQuickActionValue = formatQuickActionDate(todo.scheduledDate);
  const deadlineQuickActionValue = formatQuickActionDate(todo.deadlineDate);
  const reminders = normalizeTodoReminders(todo);
  const maybeQuickActionValue = (() => {
    const normalizedMaybeDates = normalizeMaybeDates(todo.maybeDates);
    if (!normalizedMaybeDates || normalizedMaybeDates.length === 0) {
      return null;
    }

    return normalizedMaybeDates
      .map((dateKey) => formatQuickActionDate(dateKey) || dateKey)
      .join(', ');
  })();
  const recurrenceSummary = formatTodoRecurrenceSummary(todo.recurrenceRule);

  const quickActionDateRows = [
    { key: 'pin', label: 'Pin', value: todo.pin ? 'On' : null },
    { key: 'recurrence', label: '', value: recurrenceSummary },
    { key: 'occurrence', label: '最近未完成', value: isRecurringTodo ? nextOccurrence?.scheduledDateKey || '暂无' : null },
    { key: 'scheduled', label: '安排', value: formatQuickActionDate(todo.scheduledDate) },
    { key: 'deadline', label: '截止', value: formatQuickActionDate(todo.deadlineDate) },
    { key: 'maybe', label: 'Maybe', value: maybeQuickActionValue },
    { key: 'completed', label: '完成', value: todo.isCompleted ? formatQuickActionDateTime(todo.completedAt) : null },
    { key: 'abandoned', label: '', value: formatQuickActionDateTime(todo.abandonedAt) }
  ].filter((item): item is { key: string; label: string; value: string } => Boolean(item.value));
  const visibleQuickActionDateRows = isRecurringTodo
    ? quickActionDateRows.filter((item) => item.key !== 'scheduled' && item.key !== 'deadline')
    : quickActionDateRows;

  const handleBackdropPointerDown: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (event.target !== event.currentTarget) {
      return;
    }

    event.stopPropagation();
  };

  const handleBackdropClick: React.MouseEventHandler<HTMLDivElement> = (event) => {
    if (event.target !== event.currentTarget) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (categoryPickerMode) {
      setCategoryPickerMode(null);
      return;
    }

    if (isMaybePickerOpen) {
      setIsMaybePickerOpen(false);
      return;
    }

    if (datePickerType) {
      setDatePickerType(null);
      return;
    }

    if (rescheduleTarget) {
      setRescheduleTarget(null);
      return;
    }

    onClose();
  };

  const withActionGuard = <T extends HTMLElement>(
    action: () => void
  ): React.MouseEventHandler<T> => (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (event.detail !== 0 && isTodoQuickActionInteractionGuardActive(openedAt)) {
      return;
    }

    action();
  };

  const categoryPickerTitle = categoryPickerMode === 'upgrade' ? '升级到哪个分类？' : '移动到哪个分类？';
  const categoryPickerLabel = categoryPickerMode === 'upgrade' ? 'Upgrade Project' : 'Move Category';
  const handleQuickMaybeDate = (dayOffset: number) => {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + dayOffset);

    onEditMaybeDates([
      ...(todo.maybeDates || []),
      formatDateKey(targetDate)
    ]);
  };
  return (
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-[rgba(15,23,42,0.12)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-12 backdrop-blur-sm md:items-center md:pb-4"
      onPointerDown={handleBackdropPointerDown}
      onClick={handleBackdropClick}
    >
      <div
        ref={quickActionsSheetRef}
        className="w-full max-w-[26rem] overflow-y-auto overscroll-contain rounded-[2rem] border border-stone-200 bg-[#faf9f6] shadow-[0_26px_70px_rgba(15,23,42,0.14)]"
        style={{ maxHeight: 'calc(100vh - var(--app-safe-area-top) - env(safe-area-inset-bottom) - 4rem)' }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`relative border-b border-stone-200 px-5 py-4 ${headerRightPaddingClass}`}>
          <div className="text-[11px] uppercase tracking-[0.22em] text-stone-400">Quick Actions</div>
          <div
            className="-mx-1 mt-1 line-clamp-2 cursor-pointer rounded px-1 text-lg font-medium text-stone-800 transition-colors hover:bg-stone-100/60"
            onClick={withActionGuard(() => {
              setEditedTitle(todo.title);
              isTitleCancelRef.current = false;
              setIsEditingTitle(true);
            })}
          >
            <PrivacyText>{todo.title}</PrivacyText>
          </div>
          {todo.note?.trim() && (
            <div className="mt-1 min-w-0 truncate text-sm text-stone-500" title={protectText(todo.note, 'note')}>
              <PrivacyText kind="note">{todo.note}</PrivacyText>
            </div>
          )}
          {visibleQuickActionDateRows.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-400">
              {visibleQuickActionDateRows.map((item) => (
                <span key={`${item.key}-${item.value}`} className="inline-flex min-w-0 items-center gap-1.5" aria-label={item.key === 'abandoned' ? `放弃日期 ${item.value}` : undefined}>
                  {item.key === 'abandoned' && <Ban size={11} className="shrink-0" />}
                  {item.label && <span className="shrink-0 uppercase tracking-[0.18em] text-stone-400">{item.label}</span>}
                  <span className="text-stone-500">{item.value}</span>
                </span>
              ))}
            </div>
          )}
          <div className="absolute right-5 top-4 flex items-center gap-2">
            {showDetailShortcut && (
              <button
              type="button"
              onClick={withActionGuard(onOpenDetail)}
              className="rounded-full p-2 text-stone-400 transition-colors hover:bg-white hover:text-stone-600"
              title="打开详情"
            >
              <PanelRightOpen size={16} />
              </button>
            )}
            {canStartTimer && (
              <button
                type="button"
                onClick={withActionGuard(() => {
                  const target = currentTodo || todo;
                  if (onForceClose) {
                    onForceClose();
                  } else {
                    onClose();
                  }
                  onStartTimer?.(target);
                })}
                className="rounded-full p-2 text-stone-400 transition-colors hover:bg-white hover:text-stone-600"
                title="开始计时"
                aria-label="开始计时"
              >
                <Timer size={16} />
              </button>
            )}
            {!todo.abandonedAt && (
              <button
                type="button"
                onClick={withActionGuard(() => {
                  if (isCompletionActive) {
                    onUndoComplete();
                  } else {
                    onComplete();
                  }
                })}
                disabled={!canToggleCompletion}
                aria-pressed={isCompletionActive}
                title={completionToggleLabel}
                aria-label={completionToggleLabel}
                className={`rounded-full p-2 transition-colors ${
                  !canToggleCompletion
                    ? 'cursor-default text-stone-300'
                    : isCompletionActive
                      ? 'text-emerald-600 hover:bg-white hover:text-emerald-700'
                      : 'text-stone-400 hover:bg-white hover:text-stone-700'
                }`}
              >
                <CompletionToggleIcon size={18} />
              </button>
            )}
          </div>
        </div>

          <div className="px-4 py-4 pb-12 md:pb-4">
          <div className="space-y-2">
            <div className={isRecurringTodo ? 'hidden' : 'grid grid-cols-2 gap-2'}>
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white/80">
                <div className="flex items-center border-b border-stone-100">
                <button
                  type="button"
                  onClick={withActionGuard(() => setDatePickerType('scheduled'))}
                  className="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-stone-400 transition-colors hover:bg-white hover:text-stone-600"
                >
                  <CalendarDays size={12} className="text-stone-400" />
                  <span>安排到</span>
                </button>
                {onUpdateReminder && <TodoReminderButton iconOnly date={isRecurringTodo ? undefined : todo.scheduledDate}
                  field="scheduledDate" setting={reminders?.scheduledDate} completed={todo.isCompleted || Boolean(todo.abandonedAt)}
                  onClick={withActionGuard(() => setReminderField('scheduledDate'))} />}
                </div>
                <div className="grid grid-cols-[0.8fr_0.8fr_1.1fr]">
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('scheduled', 'today'))}
                    className="flex items-center justify-center whitespace-nowrap px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    <span>今</span>
                  </button>
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('scheduled', 'tomorrow'))}
                    className="flex items-center justify-center whitespace-nowrap border-l border-stone-100 px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    <span>明</span>
                  </button>
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('scheduled', 'nextWeek'))}
                    className="flex items-center justify-center whitespace-nowrap border-l border-stone-100 px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    <span>+7</span>
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white/80">
                <div className="flex items-center border-b border-stone-100">
                <button
                  type="button"
                  onClick={withActionGuard(() => setDatePickerType('deadline'))}
                  className="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-stone-400 transition-colors hover:bg-white hover:text-stone-600"
                >
                  <Flag size={12} className="text-stone-400" />
                  <span>截止到</span>
                </button>
                {onUpdateReminder && <TodoReminderButton iconOnly date={isRecurringTodo ? undefined : todo.deadlineDate}
                  field="deadlineDate" setting={reminders?.deadlineDate} completed={todo.isCompleted || Boolean(todo.abandonedAt)}
                  onClick={withActionGuard(() => setReminderField('deadlineDate'))} />}
                </div>
                <div className="grid grid-cols-[0.8fr_0.8fr_1.1fr]">
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('deadline', 'today'))}
                    className="flex items-center justify-center whitespace-nowrap px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    今
                  </button>
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('deadline', 'tomorrow'))}
                    className="flex items-center justify-center whitespace-nowrap border-l border-stone-100 px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    明
                  </button>
                  <button
                    type="button"
                    onClick={withActionGuard(() => onMoveDate('deadline', 'nextWeek'))}
                    className="flex items-center justify-center whitespace-nowrap border-l border-stone-100 px-4 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    +7
                  </button>
                </div>
              </div>
            </div>

            <div className={isRecurringTodo ? 'hidden' : 'grid grid-cols-2 gap-2'}>
              <button
                type="button"
                onClick={withActionGuard(() => onClearDate('scheduled'))}
                className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
              >
                <X size={16} className="text-stone-400" />
                <span>清除安排日期</span>
              </button>

              <button
                type="button"
                onClick={withActionGuard(() => onClearDate('deadline'))}
                className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
              >
                <X size={16} className="text-stone-400" />
                <span>清除截止日期</span>
              </button>
            </div>

            {isRecurringTodo && !todo.isCompleted && nextOccurrence && !todo.abandonedAt && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={withActionGuard(() => onSkipNextRecurrence(nextOccurrence.occurrenceDateKey))}
                  className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                >
                  <SkipForward size={15} className="text-stone-400" />
                  <span>跳过本次</span>
                </button>
                <button
                  type="button"
                  onClick={withActionGuard(() => setRescheduleTarget(nextOccurrence))}
                  className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                >
                  <SkipForward size={15} className="text-stone-400" />
                  <span>改期本次</span>
                </button>
              </div>
            )}

            <div className="flex items-center rounded-2xl border border-stone-200 bg-white/80 pr-2">
              <button
                type="button"
                onClick={withActionGuard(() => setIsMaybePickerOpen(true))}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-l-2xl px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:bg-white"
              >
                <CalendarDays size={15} className="text-stone-400" />
                <span>Maybe</span>
              </button>
              <div className="flex items-center pl-1">
                  <button
                    type="button"
                    onClick={withActionGuard(() => handleQuickMaybeDate(0))}
                    className="flex items-center justify-center whitespace-nowrap px-3 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    今
                  </button>
                  <span className="h-4 w-px bg-stone-200" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={withActionGuard(() => handleQuickMaybeDate(1))}
                    className="flex items-center justify-center whitespace-nowrap px-3 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    明
                  </button>
                  <span className="h-4 w-px bg-stone-200" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={withActionGuard(() => handleQuickMaybeDate(7))}
                    className="flex items-center justify-center whitespace-nowrap px-3 py-3 text-center text-sm text-stone-700 transition-colors hover:bg-white"
                  >
                    +7
                  </button>
              </div>
            </div>

            <div className={onSaveTodo ? 'grid grid-cols-2 gap-2' : ''}>
              <button
                type="button"
                onClick={withActionGuard(onTogglePin)}
                className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
              >
                <Pin size={13} className={`${todo.pin ? 'text-stone-600' : 'text-stone-400'} rotate-[28deg]`} />
                <span>{todo.pin ? '取消 Pin' : 'Pin'}</span>
              </button>
              {onSaveTodo && <TodoExecutionTagPicker
                key={todo.id}
                executionTags={(todos.find((item) => item.id === todo.id) || todo).executionTags}
                todos={todos}
                currentTodoId={todo.id}
                onSaveTodo={onSaveTodo}
                onOpenChange={setIsExecutionTagPickerOpen}
                onChange={(executionTags) => {
                  const current = todos.find((item) => item.id === todo.id) || todo;
                  onSaveTodo({ ...current, executionTags: executionTags.length ? executionTags : undefined });
                }}
                renderTrigger={(open, isPickerOpen, selectedTags) => <button
                  type="button"
                  aria-label="执行标签"
                  aria-haspopup="dialog"
                  aria-expanded={isPickerOpen}
                  onClick={withActionGuard(open)}
                  className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white">
                  <Tag size={13} className="shrink-0 text-stone-400" />
                  <span>执行标签</span>
                  {selectedTags.length > 0 && <span className="ml-auto text-xs text-stone-400">{selectedTags.length}</span>}
                </button>}
              />}
            </div>

            {canAddSubtask && (
              <button ref={subtaskTriggerRef} type="button" aria-haspopup="dialog"
                onClick={withActionGuard(() => setIsSubtaskPanelOpen(true))}
                className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">
                <ListPlus size={16} className="shrink-0 text-stone-400" />
                <span>添加子任务</span>
                {getDirectChildCount(todos, todo.id) > 0 && <span className="ml-auto text-xs tabular-nums text-stone-400">{getDirectChildCount(todos, todo.id)}</span>}
              </button>
            )}

            {(onDuplicate || canLinkParent) && (
              <div className={onDuplicate && canLinkParent ? 'grid grid-cols-2 gap-2' : ''}>
                {onDuplicate && (
                  <button
                    type="button"
                    onClick={withActionGuard(onDuplicate)}
                    className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    <Copy size={15} className="shrink-0 text-stone-400" />
                    <span>创建副本</span>
                  </button>
                )}
                {canLinkParent && (
                  <button
                    type="button"
                    onClick={withActionGuard(() => {
                      if (!quickActionsSheetRef.current) return;
                      setParentPickerHeight(quickActionsSheetRef.current.getBoundingClientRect().height);
                      setIsParentPickerOpen(true);
                    })}
                    className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    <Link size={15} className="shrink-0 text-stone-400" />
                    <span>关联到主任务</span>
                  </button>
                )}
              </div>
            )}

            {todo.parentTodoId && onUnlinkParent && (
              <button
                type="button"
                onClick={withActionGuard(onUnlinkParent)}
                className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"
              >
                <Unlink size={15} className="shrink-0 text-stone-400" />
                <span>独立为主任务</span>
              </button>
            )}

            {(canMoveCategory || onUpdateNote) && (
              <div className="grid grid-cols-2 gap-2">
                {canMoveCategory && (
                  <button
                    type="button"
                    onClick={withActionGuard(() => setCategoryPickerMode('move'))}
                    className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    <ArrowRightLeft size={15} className="text-stone-400" />
                    <span>移动分类</span>
                  </button>
                )}

                {onUpdateNote && (
                  <button
                    type="button"
                    onClick={withActionGuard(() => {
                      setEditedNote(getQuickActionTodoNote(todo));
                      isNoteCancelRef.current = false;
                      setIsEditingNote(true);
                    })}
                    className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    <FilePenLine size={15} className="text-stone-400" />
                    <span>修改备注</span>
                  </button>
                )}
              </div>
            )}

            {canUpgradeToProject && (
              <button
                type="button"
                onClick={withActionGuard(() => setCategoryPickerMode('upgrade'))}
                className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
              >
                <PanelRightOpen size={15} className="text-stone-400" />
                <span>升级为项目</span>
              </button>
            )}

            <div className={onToggleAbandon ? 'grid grid-cols-2 gap-2' : ''}>
              {onToggleAbandon && (
                <button
                  type="button"
                  onClick={withActionGuard(onToggleAbandon)}
                  className="flex w-full items-center gap-2 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left text-sm text-stone-600 transition-colors hover:border-stone-300 hover:bg-white"
                >
                  {todo.abandonedAt ? <RotateCcw size={16} /> : <Ban size={16} />}
                  <span>{todo.abandonedAt ? '恢复待办' : '放弃任务'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={withActionGuard(() => {
                  if (isDeleteConfirming) {
                    onDelete();
                    return;
                  }

                  setIsDeleteConfirming(true);
                })}
                className={`flex w-full items-center gap-2 rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${
                  isDeleteConfirming
                    ? 'border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100'
                    : 'border-stone-200 bg-white/80 text-stone-700 hover:border-red-200 hover:bg-red-50 hover:text-red-600'
                }`}
              >
                <Trash2 size={16} className={isDeleteConfirming ? 'text-red-500' : 'text-stone-400'} />
                <span>{isDeleteConfirming ? '确认删除？' : '删除任务'}</span>
              </button>
            </div>
          </div>
          </div>
      </div>

      {isParentPickerOpen && onLinkParent && (
        <TodoParentPickerModal
          todo={todo}
          todos={todos}
          todoCategories={todoCategories}
          sheetHeight={parentPickerHeight}
          onSelect={onLinkParent}
          onClose={() => setIsParentPickerOpen(false)}
        />
      )}

      {reminderField && onUpdateReminder && !todo.isCompleted && !todo.abandonedAt && !isRecurringTodo && todo[reminderField] && (
        <TodoReminderModal key={`${todo.id}-${reminderField}`} field={reminderField} date={todo[reminderField]!}
          value={reminders?.[reminderField]} onSave={(setting) => onUpdateReminder(reminderField, setting)}
          onClose={() => setReminderField(null)} />
      )}
      <TodoDatePickerModal
        isOpen={datePickerType !== null}
        title={datePickerType === 'scheduled' ? '选择安排日期' : '选择截止日期'}
        value={datePickerType === 'scheduled' ? todo.scheduledDate : todo.deadlineDate}
        onSelect={(dateKey) => {
          if (!datePickerType) return;
          const canAddActions = !todo.isCompleted && !todo.abandonedAt && Boolean(todo.title.trim()) && Boolean(onSavePlan || onUpdateReminder);
          onSelectDate(datePickerType, dateKey, canAddActions);
          if (canAddActions) setQuickDateActions({ field: datePickerType === 'scheduled' ? 'scheduledDate' : 'deadlineDate', date: dateKey });
        }}
        onClear={() => {
          if (datePickerType) onClearDate(datePickerType);
        }}
        onClose={() => setDatePickerType(null)}
      />
      {quickDateActions && (
        <TodoDateQuickActionsModal key={`${todo.id}-${quickDateActions.field}-${quickDateActions.date}`}
          todo={todo} date={quickDateActions.date} field={quickDateActions.field}
          reminder={reminders?.[quickDateActions.field]} onSavePlan={onSavePlan}
          onSaveReminder={onUpdateReminder ? (setting) => onUpdateReminder(quickDateActions.field, setting) : undefined}
          onClose={() => setQuickDateActions(null)} />
      )}

      <TodoDatePickerModal
        isOpen={isMaybePickerOpen}
        title="选择 Maybe Date"
        values={todo.maybeDates}
        mode="multi-date"
        onSelect={() => {}}
        onSelectMultiple={onEditMaybeDates}
        onClear={() => onEditMaybeDates([])}
        onClose={() => setIsMaybePickerOpen(false)}
      />

      <TodoDatePickerModal isOpen={Boolean(rescheduleTarget)} title={rescheduleTarget ? `将 ${rescheduleTarget.scheduledDateKey} 这一次改期到` : '改期本次'}
        mode="date" minDate="today-or-future" initialMonthValue={rescheduleTarget?.scheduledDateKey}
        isDateSelectable={(dateKey) => dateKey !== rescheduleTarget?.scheduledDateKey && dateKey !== rescheduleTarget?.occurrenceDateKey}
        onSelect={(dateKey) => {
          if (rescheduleTarget) onRescheduleOccurrence(dateKey, rescheduleTarget.occurrenceDateKey);
          setRescheduleTarget(null);
        }} onClose={() => setRescheduleTarget(null)} />

      {categoryPickerMode && (
        <div
          className="absolute inset-0 z-[131] flex items-center justify-center bg-[rgba(15,23,42,0.08)] px-4"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="w-full max-w-[26rem] rounded-[1.75rem] border border-stone-200 bg-[#faf9f6] p-4 shadow-[0_22px_60px_rgba(15,23,42,0.18)]">
            <div className="mb-3 px-1">
              <div className="text-[11px] uppercase tracking-[0.22em] text-stone-400">{categoryPickerLabel}</div>
              <div className="mt-1 text-base font-medium text-stone-800">{categoryPickerTitle}</div>
            </div>

            <div className="space-y-2">
              {todoCategories.map((category) => {
                const isCurrentCategory = category.id === todo.categoryId;
                const isDisabled = categoryPickerMode === 'move' ? isCurrentCategory : false;

                return (
                  <button
                    key={category.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={withActionGuard(() => {
                      if (categoryPickerMode === 'upgrade' && onUpgradeToProject) {
                        onUpgradeToProject(category.id);
                        return;
                      }

                      onMoveCategory(category.id);
                    })}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                      isDisabled
                        ? 'cursor-default border-stone-200 bg-stone-100/80 text-stone-400'
                        : 'border-stone-200 bg-white/85 text-stone-700 hover:border-stone-300 hover:bg-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <IconRenderer icon={category.icon} uiIcon={category.uiIcon} className="text-sm text-stone-500" />
                      <span className="truncate text-sm"><PrivacyText kind="group">{category.name}</PrivacyText></span>
                    </span>
                    <span className="shrink-0 text-[11px] uppercase tracking-[0.18em] text-stone-400">
                      {isCurrentCategory ? '当前' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={withActionGuard(() => setCategoryPickerMode(null))}
              className="mt-3 w-full rounded-2xl border border-stone-200 px-4 py-3 text-sm text-stone-500 transition-colors hover:border-stone-300 hover:bg-white"
            >
              取消
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export const TodoQuickActionsModal: React.FC<TodoQuickActionsModalProps> = (props) => {
  const content = <TodoQuickActionsModalContent {...props} />;
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
};

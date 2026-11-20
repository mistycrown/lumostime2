/**
 * @file TodoDetailModal.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-11-16: Unifies selected detail controls on the active theme accent color.
 * @updated 2026-11-15: Preserves weekly skip dates, historical exceptions and single-occurrence moves during autosave.
 * @updated 2026-11-09: Preserves and displays dual icons created by the activity setup assistant.
 * @updated 2026-11-04: Detaches subtasks in place while preserving live inherited fields through autosave.
 * @updated 2026-10-29: Wires reusable execution labels and usage-aware global label management.
 * @updated 2026-10-29: Adds lightweight execution-tag editing for todo energy, scene, time, and custom context.
 * @updated 2026-10-27: Shares date-scoped quick plan/reminder actions with the list sheet.
 * @updated 2026-10-18: Uses concise abandon/restore controls and icon/date abandonment markers for subtasks.
 * @updated 2026-10-17: Adds independent reminder controls beside arranged and deadline dates.
 * @updated 2026-10-16: Preserves occurrence history on autosave and labels series completion explicitly.
 * @input props: TodoItem, logs, categories
 * @output Modal Interaction (Edit Todo, View History)
 * @pos Component (Modal)
 * @updated 2026-10-14: Documents Plan as the seventh automatically derived schedule type.
 * @description Displays detailed information for a specific Todo item, including its progress, planning fields, associated history logs, and focus stats.
 * @updated 2026-08-02: Reused the adaptive association option grid for the todo category picker without changing its original text size.
 * @updated 2026-08-09: Planned timeline blocks are excluded from todo detail statistics while remaining visible in history.
 * @updated 2026-07-30: Added Repeat auto-Plan settings for fixed timeline blocks with finite future occurrence generation.
 * @updated 2026-07-30: Completed todos now expose an editable completion-date field that reuses the planning date picker while preserving the stored local completion time.
 * @updated 2026-07-06: Raised the overlay detail layer above collection and schedule popovers so collection-launched todo timeline entries remain visible.
 * @updated 2026-09-15: Added contextual guidance for the six todo schedule types and date rules beside the schedule section title.
 * @updated 2026-09-18: Replaced todo detail association and schedule card shells with divider-led editorial sections.
 * @updated 2026-09-18: Matched association and schedule section headings to the numbered basic-information hierarchy.
 * @updated 2026-09-15: Added contextual guidance for todo cover image ratio and timeline gallery rendering.
 * @updated 2026-05-19: Replaced the hidden monthly fallback checkbox with a pure button toggle that blocks default mouse-down focus switching, fixing the desktop white-screen triggered by tapping `31 号无则月末`.
 * @updated 2026-05-18: Defaulted timeline metadata render options so detail-page log chips still render safely when callers omit the auxiliary collection-name payload.
 * @updated 2026-05-18: Changed task title editing to update only on blur (or Enter) to prevent live-updating and redundant auto-saves during typing.
 * @updated 2026-05-14: Restricted recurrence `Skip Date` selection to dates that actually belong to the active recurrence rule and fixed damaged UTF-8 picker labels.
 * @updated 2026-05-14: Removed the extra nested recurrence card chrome so recurring-rule fields render directly inside the outer planning card without a second dashed frame.
 * @updated 2026-05-14: Added multi-select `Maybe Date` editing plus recurrence `Skip Date` editing under time planning, reusing the shared date picker in future-only and today-or-future multi-date modes and persisting both candidate and skipped dates alongside arrange/due/recurrence fields.
 * @updated 2026-05-13: Monthly recurrence editing now accepts space-separated multiple days, and the optional `31 号无则月末` toggle only appears when the parsed day list includes 31.
 * @updated 2026-05-13: Added a lightweight quick-reminder detail mode plus one-way quick-to-project upgrades so non-project todos no longer expose project-only fields through shared edit entry points.
 * @updated 2026-05-12: Made subtask detail pages resolve inherited category, linked activity, and scope data from the live parent todo, and infer missing activity-category links from the activity id so stale child metadata no longer renders as unlinked.
 * @updated 2026-05-12: Fixed detail-page auto-save loops by comparing against the latest live todo record instead of a stale open-time snapshot.
 * @updated 2026-05-12: Replaced the nested child-todo row button structure with an accessible clickable container so subtask rows no longer render invalid button-in-button markup.
 * @updated 2026-05-12: Added an inline detail-level `Collection` selector so todos can join themed collections without opening a separate modal.
 * @updated 2026-04-22: Parent todo timeline tabs now aggregate direct child-task logs for shared history and duration stats while keeping manual progress recalculation scoped to the current todo's own logs.
 * @updated 2026-04-22: Parent todo timelines now show an `@subtask` badge on entries contributed by direct child tasks.
 * @updated 2026-04-22: Styled the inherited parent-task link with a dashed underline so clickable parent navigation reads like a link.
 * @updated 2026-04-22: Renamed inherited scope copy to inherited domain wording inside subtask detail pages for clearer terminology.
 * @updated 2026-04-22: Fixed parent-task navigation from subtask detail pages so opening a parent todo no longer crashes the detail view.
 * @updated 2026-04-25: Raised the overlay detail layer above the shared AI chat window and switched it to a fixed viewport mount so todo details no longer render behind the AI dialog.
 * @updated 2026-04-21: Hid the subtask tab whenever a todo has a recurrence rule so recurring todos can no longer add child tasks.
 * @updated 2026-04-21: Rendered subtask inherited fields as plain strings inside the basic-info card and hid non-editable recurrence UI on child todo pages.
 * @updated 2026-04-21: Moved parent-link context into the detail tab footer and hid subtask hierarchy chips/tabs on child todo pages.
 * @updated 2026-04-21: Added inline subtask composing in the parent detail page for continuous child creation without navigation.
 * @updated 2026-04-21: Added one-level subtask display, parent navigation, and inherited-field restrictions for child todos.
 * @updated 2026-04-21: Added a detail-level pin toggle so todos can be promoted to the top of today's schedule tab.
 * @updated 2026-04-20: Added schedule date, deadline date, and lightweight recurrence-rule editing for the first todo week-view release.
 *
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { PrivacyText, PrivacyInput, PrivacyTextarea } from './PrivacyText';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { TodoItem, TodoCategory, Log, Category, Scope, TodoProgressTrackingMode, TodoRecurrenceFrequency, TodoRecurrenceRule, TodoRecurringPlanConfig, TodoReminderField, TodoReminders, TodoExecutionTag } from '../types';
import { ScopeAssociation } from './ScopeAssociation';
import { TagAssociation } from './TagAssociation';
import { AssociationOptionGrid } from './AssociationOptionGrid';
import { Ban, Trash2, Check, CheckCircle2, TrendingUp, ChevronLeft, ChevronRight, Circle, Image as ImageIcon, Pin, RotateCcw, CalendarDays, Flag, Repeat2, Plus, Unlink, X } from 'lucide-react';
import { DetailTimelineCard } from './DetailTimelineCard';
import { FeatureHint } from './FeatureHint';
import { TimelineImage } from './TimelineImage';
import { imageService } from '../services/imageService';
import { IconRenderer } from './IconRenderer';
import { useToast } from '../contexts/ToastContext';
import { formatDateKey, formatMonthlyDayInput, getTodayDateKey, matchesRecurrenceRule, normalizeMaybeDates, normalizeMonthlyDayInput, parseDateKey, parseMonthlyDayInput } from '../utils/todoScheduleUtils';
import { TodoDatePickerModal } from './TodoDatePickerModal';
import { TodoReminderButton } from './TodoReminderButton';
import { TodoReminderModal } from './TodoReminderModal';
import { TodoDateQuickActionsModal } from './TodoDateQuickActionsModal';
import { normalizeTodoReminders } from '../utils/todoReminderUtils';
import { DataCollectionSelector } from './DataCollectionSelector';
import {
  getCompletedDirectChildCount,
  getDirectChildCount,
  getDirectChildTodos,
  getNextChildOrder,
  isSubtask as isSubtaskTodo
} from '../utils/todoHierarchyUtils';
import { canTodoUseSubtaskProgress, getTodoProgressSnapshot, getTodoProgressTrackingMode } from '../utils/todoProgressUtils';
import { getTodoKind, isQuickTodo } from '../utils/todoKindUtils';
import { getRealTodoCategories, QUICK_TODO_CATEGORY_ID } from '../utils/todoQuickCategoryUtils';
import {
  DEFAULT_RECURRING_PLAN_END_MINUTES,
  DEFAULT_RECURRING_PLAN_HORIZON_COUNT,
  DEFAULT_RECURRING_PLAN_START_MINUTES,
  MAX_RECURRING_PLAN_HORIZON_COUNT,
  formatClockMinutes,
  normalizeRecurringPlanHorizonCount,
  normalizeTodoRecurringPlanConfig,
  parseClockMinutes
} from '../utils/todoRecurringPlanUtils';
import { filterCountableLogs } from '../utils/statLogUtils';
import { setTodoCompletion } from '../utils/todoOccurrenceUtils';
import { normalizeTodoExecutionTags } from '../utils/todoExecutionTags';
import { TodoExecutionTagPicker } from './TodoExecutionTagPicker';
import { buildTodoParentUnlink } from '../utils/todoParentLinkUtils';

interface TodoDetailModalProps {
  initialTodo?: TodoItem | null;
  initialDraft?: Partial<TodoItem> | null;
  currentCategory: TodoCategory;
  displayMode?: 'overlay' | 'page';
  onClose: () => void;
  onSave: (todo: TodoItem) => void;
  onDelete?: (id: string) => void;
  onOpenTodo?: (todo: TodoItem) => void;
  onAddSubtask?: (parentTodo: TodoItem) => void;
  logs: Log[];
  onLogUpdate?: (log: Log) => void;
  onEditLog?: (log: Log) => void;
  todoCategories: TodoCategory[];
  categories: Category[];
  scopes: Scope[];
  todos?: TodoItem[];
}

type Tab = '细节' | '子任务' | '时间线';
type RecurrenceFrequencyMode = TodoRecurrenceFrequency | 'none';
type DatePickerField = 'scheduledDate' | 'deadlineDate' | 'completedDate' | 'abandonedDate' | 'maybeDates' | 'skipDates' | 'recurrenceStartDate' | 'recurrenceEndDate' | null;

const WEEKDAY_OPTIONS: Array<{ label: string; value: number }> = [
  { label: '一', value: 1 },
  { label: '二', value: 2 },
  { label: '三', value: 3 },
  { label: '四', value: 4 },
  { label: '五', value: 5 },
  { label: '六', value: 6 },
  { label: '日', value: 0 }
];

const formatDateFieldValue = (value?: string): string => {
  if (!value) return '年 / 月 / 日';
  const parsed = parseDateKey(value);
  if (!parsed) return value;
  const month = `${parsed.getMonth() + 1}`.padStart(2, '0');
  const day = `${parsed.getDate()}`.padStart(2, '0');
  return `${parsed.getFullYear()}.${month}.${day}`;
};

export const replaceCompletedAtDate = (completedAt: string | undefined, dateKey: string): string => {
  const selectedDate = parseDateKey(dateKey);
  const originalDate = completedAt ? new Date(completedAt) : new Date();

  if (!selectedDate || Number.isNaN(originalDate.getTime())) {
    return completedAt || new Date().toISOString();
  }

  originalDate.setFullYear(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate()
  );
  return originalDate.toISOString();
};

const normalizeOptionalText = (value?: string): string => value || '';

const normalizeOptionalScopeIds = (value?: string[]): string[] => (
  value && value.length > 0 ? [...value].sort() : []
);

const normalizeMaybeDateListForComparison = (value?: string[]): string => JSON.stringify(normalizeMaybeDates(value) || []);

const normalizeSkipDates = (value?: string[]): string[] => {
  if (!Array.isArray(value) || value.length === 0) {
    return [];
  }

  return Array.from(new Set(
    value
      .map((dateKey) => dateKey.trim())
      .filter((dateKey) => Boolean(parseDateKey(dateKey)))
  )).sort((left, right) => left.localeCompare(right));
};

const normalizeRecurrenceRuleForComparison = (value?: TodoRecurrenceRule): string => JSON.stringify(value ?? null);
const normalizeRecurringPlanForComparison = (value?: TodoRecurringPlanConfig): string => JSON.stringify(
  normalizeTodoRecurringPlanConfig(value) ?? null
);

const ACCENT_SELECTION_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--accent-color)',
  borderColor: 'var(--accent-color)'
};

const MonthEndFallbackToggle: React.FC<{
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}> = React.memo(({
  checked,
  onCheckedChange
}) => {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        onCheckedChange(!checked);
      }}
      className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-left text-xs font-medium text-stone-600 transition-colors hover:border-stone-300"
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-[0.35rem] border transition-colors ${
          checked
            ? 'text-white'
            : 'border-stone-300 bg-white text-transparent'
        }`}
        style={checked ? ACCENT_SELECTION_STYLE : undefined}
      >
        <Check size={10} strokeWidth={3} />
      </span>
      <span>若当月没有 31 号，则自动定位到最后一天</span>
    </button>
  );
});

MonthEndFallbackToggle.displayName = 'MonthEndFallbackToggle';

export const resolvePersistedTodoForDetail = (
  todoId: string,
  todos: TodoItem[],
  initialTodo?: TodoItem | null
): TodoItem | null => (
  todos.find((todo) => todo.id === todoId) || initialTodo || null
);

const resolveLinkedActivityCategory = (
  categories: Category[],
  linkedCategoryId?: string,
  linkedActivityId?: string
): Category | null => {
  if (!linkedActivityId) {
    return null;
  }

  if (linkedCategoryId) {
    const explicitCategory = categories.find((category) => category.id === linkedCategoryId);
    if (explicitCategory?.activities.some((activity) => activity.id === linkedActivityId)) {
      return explicitCategory;
    }
  }

  return categories.find((category) => category.activities.some((activity) => activity.id === linkedActivityId)) || null;
};

export const TodoDetailModal: React.FC<TodoDetailModalProps> = ({
  initialTodo,
  initialDraft,
  currentCategory,
  displayMode = 'overlay',
  onClose,
  onSave,
  onDelete,
  onOpenTodo,
  onAddSubtask,
  logs,
  onLogUpdate,
  onEditLog,
  todoCategories,
  categories,
  scopes,
  todos = []
}) => {
  const realTodoCategories = useMemo(() => getRealTodoCategories(todoCategories), [todoCategories]);
  const { addToast } = useToast();
  const [isEntering, setIsEntering] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>(initialTodo ? '时间线' : '细节');

  const initialCategoryId = initialTodo?.categoryId || initialDraft?.categoryId || currentCategory.id;
  const initialTitle = initialTodo?.title || initialDraft?.title || '';
  const initialNote = initialTodo?.note || initialDraft?.note || '';
  const initialAbandonedAt = initialTodo?.abandonedAt || initialDraft?.abandonedAt || '';
  const initialIsCompleted = !initialAbandonedAt && (initialTodo?.isCompleted || initialDraft?.isCompleted || false);
  const initialCompletedAt = initialTodo?.completedAt
    || initialDraft?.completedAt
    || (initialIsCompleted ? new Date().toISOString() : '');
  const initialLinkedCategoryId = initialTodo?.linkedCategoryId || initialDraft?.linkedCategoryId || '';
  const initialLinkedActivityId = initialTodo?.linkedActivityId || initialDraft?.linkedActivityId || '';
  const initialDefaultScopeIds = initialTodo?.defaultScopeIds || initialDraft?.defaultScopeIds;
  const initialExecutionTags = normalizeTodoExecutionTags(initialTodo?.executionTags || initialDraft?.executionTags);
  const initialTotalAmount = initialTodo?.totalAmount || initialDraft?.totalAmount || 100;
  const initialUnitAmount = initialTodo?.unitAmount || initialDraft?.unitAmount || 1;
  const initialCompletedUnits = initialTodo?.completedUnits || initialDraft?.completedUnits || 0;
  const initialHeatmapMin = initialTodo?.heatmapMin ?? initialDraft?.heatmapMin;
  const initialHeatmapMax = initialTodo?.heatmapMax ?? initialDraft?.heatmapMax;
  const initialCoverImage = initialTodo?.coverImage || initialDraft?.coverImage;
  const initialPin = initialTodo?.pin || initialDraft?.pin || false;
  const initialScheduledDate = initialTodo?.scheduledDate || initialDraft?.scheduledDate || '';
  const initialDeadlineDate = initialTodo?.deadlineDate || initialDraft?.deadlineDate || '';
  const initialMaybeDates = normalizeMaybeDates(initialTodo?.maybeDates || initialDraft?.maybeDates) || [];
  const initialRecurrenceRule = initialTodo?.recurrenceRule || initialDraft?.recurrenceRule;
  const initialRecurringPlan = normalizeTodoRecurringPlanConfig(initialTodo?.recurringPlan || initialDraft?.recurringPlan);
  const initialSkipDates = normalizeSkipDates(initialRecurrenceRule?.skipDates);
  const initialParentTodoId = initialTodo?.parentTodoId || initialDraft?.parentTodoId;
  const initialChildOrder = initialTodo?.childOrder ?? initialDraft?.childOrder;
  const initialTodoKind = getTodoKind(initialTodo || initialDraft);

  // Stable ID for the session
  const [todoId] = useState(initialTodo?.id || crypto.randomUUID());

  // Ref for Task Name input
  const taskNameInputRef = useRef<HTMLInputElement>(null);
  const inlineSubtaskTitleInputRef = useRef<HTMLInputElement>(null);

  // --- Detail State ---
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId);
  const [todoKind, setTodoKind] = useState(initialTodoKind);
  const [title, setTitle] = useState(initialTitle);
  const [inputTitle, setInputTitle] = useState(initialTitle);

  const [note, setNote] = useState(initialNote);
  const [isCompleted, setIsCompleted] = useState(initialIsCompleted);
  const [completedAt, setCompletedAt] = useState(initialCompletedAt);
  const [abandonedAt, setAbandonedAt] = useState(initialAbandonedAt);

  // Link to Record Activity
  const [linkedCategoryId, setLinkedCategoryId] = useState<string>(initialLinkedCategoryId);
  const [linkedActivityId, setLinkedActivityId] = useState<string>(initialLinkedActivityId);
  const [defaultScopeIds, setDefaultScopeIds] = useState<string[] | undefined>(initialDefaultScopeIds);
  const [executionTags, setExecutionTags] = useState<TodoExecutionTag[]>(initialExecutionTags);

  // Progress State
  const [progressTrackingMode, setProgressTrackingMode] = useState<TodoProgressTrackingMode>(() => (
    getTodoProgressTrackingMode({
      id: initialTodo?.id || '',
      parentTodoId: initialParentTodoId,
      isProgress: initialTodo?.isProgress ?? initialDraft?.isProgress,
      progressTrackingMode: initialTodo?.progressTrackingMode ?? initialDraft?.progressTrackingMode
    }, todos)
  ));
  const [totalAmount, setTotalAmount] = useState(initialTotalAmount);
  const [unitAmount, setUnitAmount] = useState(initialUnitAmount);
  const [completedUnits, setCompletedUnits] = useState(initialCompletedUnits);

  // Heatmap State
  const [heatmapMin, setHeatmapMin] = useState<number | undefined>(initialHeatmapMin);
  const [heatmapMax, setHeatmapMax] = useState<number | undefined>(initialHeatmapMax);

  // Cover Image State
  const [coverImage, setCoverImage] = useState<string | undefined>(initialCoverImage);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [pin, setPin] = useState(initialPin);
  const [parentTodoId, setParentTodoId] = useState<string | undefined>(initialParentTodoId);
  const [childOrder, setChildOrder] = useState<number | undefined>(initialChildOrder);

  // Schedule State
  const [scheduledDate, setScheduledDate] = useState(initialScheduledDate);
  const [deadlineDate, setDeadlineDate] = useState(initialDeadlineDate);
  const [reminders, setReminders] = useState<TodoReminders | undefined>(() => normalizeTodoReminders({
    scheduledDate: initialScheduledDate, deadlineDate: initialDeadlineDate,
    recurrenceRule: initialRecurrenceRule, reminders: initialTodo?.reminders || initialDraft?.reminders
  }));
  const [reminderField, setReminderField] = useState<TodoReminderField | null>(null);
  const [maybeDates, setMaybeDates] = useState<string[]>(initialMaybeDates);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequencyMode>(
    initialParentTodoId ? 'none' : (initialRecurrenceRule?.frequency || 'none')
  );
  const [recurrenceStartDate, setRecurrenceStartDate] = useState(
    initialRecurrenceRule?.startDate || initialScheduledDate || getTodayDateKey()
  );
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(initialRecurrenceRule?.endDate || '');
  const [recurrenceIntervalInput, setRecurrenceIntervalInput] = useState(String(initialRecurrenceRule?.interval || 1));
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>(initialRecurrenceRule?.weekdays || []);
  const [recurrenceMonthDaysInput, setRecurrenceMonthDaysInput] = useState(
    formatMonthlyDayInput(
      initialRecurrenceRule?.monthDays,
      parseDateKey(initialRecurrenceRule?.startDate)?.getDate() || new Date().getDate()
    )
  );
  const [skipDates, setSkipDates] = useState<string[]>(initialSkipDates);
  const [recurrenceFallbackToMonthEnd, setRecurrenceFallbackToMonthEnd] = useState(
    initialRecurrenceRule?.fallbackToMonthEnd === true
  );
  const [recurringPlanEnabled, setRecurringPlanEnabled] = useState(initialRecurringPlan?.enabled === true);
  const [recurringPlanStartTime, setRecurringPlanStartTime] = useState(formatClockMinutes(
    initialRecurringPlan?.startMinutes ?? DEFAULT_RECURRING_PLAN_START_MINUTES
  ));
  const [recurringPlanEndTime, setRecurringPlanEndTime] = useState(formatClockMinutes(
    initialRecurringPlan?.endMinutes ?? DEFAULT_RECURRING_PLAN_END_MINUTES
  ));
  const [recurringPlanHorizonInput, setRecurringPlanHorizonInput] = useState(String(
    initialRecurringPlan?.horizonCount ?? DEFAULT_RECURRING_PLAN_HORIZON_COUNT
  ));
  const [activeDatePicker, setActiveDatePicker] = useState<DatePickerField>(null);
  const [quickDateActions, setQuickDateActions] = useState<{ field: TodoReminderField; date: string } | null>(null);
  const parsedRecurrenceMonthDays = useMemo(
    () => parseMonthlyDayInput(recurrenceMonthDaysInput),
    [recurrenceMonthDaysInput]
  );
  const parsedRecurrenceInterval = useMemo(() => {
    const normalized = recurrenceIntervalInput.trim();
    if (!normalized) {
      return null;
    }

    const parsed = Number(normalized);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return null;
    }

    return parsed;
  }, [recurrenceIntervalInput]);

  // Timeline / Calendar State
  const [displayDate, setDisplayDate] = useState(new Date());
  const isQuickReminder = todoKind === 'quick';
  const isSubtask = isSubtaskTodo({ parentTodoId });
  const parentTodo = useMemo(
    () => (parentTodoId ? todos.find((todo) => todo.id === parentTodoId) || null : null),
    [parentTodoId, todos]
  );
  const childTodos = useMemo(
    () => getDirectChildTodos(todos, todoId),
    [todoId, todos]
  );
  const childTodoCount = useMemo(
    () => getDirectChildCount(todos, todoId),
    [todoId, todos]
  );
  const completedChildTodoCount = useMemo(
    () => getCompletedDirectChildCount(todos, todoId),
    [todoId, todos]
  );
  const [isInlineSubtaskComposerOpen, setIsInlineSubtaskComposerOpen] = useState(false);
  const [inlineSubtaskTitle, setInlineSubtaskTitle] = useState('');
  const canUseSubtaskProgress = useMemo(
    () => canTodoUseSubtaskProgress({ id: todoId, parentTodoId }, todos),
    [parentTodoId, todoId, todos]
  );
  const resolvedProgressTrackingMode = progressTrackingMode === 'subtasks' && !canUseSubtaskProgress
    ? 'none'
    : progressTrackingMode;
  const isProgress = resolvedProgressTrackingMode !== 'none';
  const isManualProgress = resolvedProgressTrackingMode === 'manual';
  const isSubtaskAutoProgress = resolvedProgressTrackingMode === 'subtasks';
  const progressSnapshot = useMemo(
    () => getTodoProgressSnapshot({
      id: todoId,
      parentTodoId,
      isProgress,
      progressTrackingMode: resolvedProgressTrackingMode,
      totalAmount,
      unitAmount,
      completedUnits
    }, todos),
    [completedUnits, isProgress, parentTodoId, resolvedProgressTrackingMode, todoId, todos, totalAmount, unitAmount]
  );
  const hasActiveRecurrence = !isSubtask && !isQuickReminder && recurrenceFrequency !== 'none' && Boolean(recurrenceStartDate);
  const showSubtaskTab = Boolean(initialTodo) && !isSubtask && !hasActiveRecurrence && !isQuickReminder;
  const tabItems: Tab[] = showSubtaskTab
    ? ['\u7EC6\u8282', '\u5B50\u4EFB\u52A1', '\u65F6\u95F4\u7EBF']
    : ['\u7EC6\u8282', '\u65F6\u95F4\u7EBF'];
  const persistedTodo = useMemo(
    () => resolvePersistedTodoForDetail(todoId, todos, initialTodo),
    [initialTodo, todoId, todos]
  );
  const persistedProgressTrackingMode = useMemo(
    () => getTodoProgressTrackingMode(persistedTodo, todos),
    [persistedTodo, todos]
  );
  const resolvedCategoryId = isSubtask
    ? normalizeOptionalText(parentTodo?.categoryId) || selectedCategoryId
    : selectedCategoryId;
  const resolvedLinkedCategoryId = isSubtask
    ? normalizeOptionalText(parentTodo?.linkedCategoryId)
    : linkedCategoryId;
  const resolvedLinkedActivityId = isSubtask
    ? normalizeOptionalText(parentTodo?.linkedActivityId)
    : linkedActivityId;
  const resolvedDefaultScopeIds = useMemo(
    () => (
      isSubtask
        ? (parentTodo?.defaultScopeIds && parentTodo.defaultScopeIds.length > 0 ? [...parentTodo.defaultScopeIds] : undefined)
        : defaultScopeIds
    ),
    [defaultScopeIds, isSubtask, parentTodo]
  );
  const resolvedLinkedActivityCategory = useMemo(
    () => resolveLinkedActivityCategory(categories, resolvedLinkedCategoryId, resolvedLinkedActivityId),
    [categories, resolvedLinkedActivityId, resolvedLinkedCategoryId]
  );
  const effectiveLinkedCategoryId = resolvedLinkedActivityCategory?.id || resolvedLinkedCategoryId;
  const resolvedLinkedActivity = useMemo(
    () => (
      resolvedLinkedActivityId
        ? resolvedLinkedActivityCategory?.activities.find((activity) => activity.id === resolvedLinkedActivityId) || null
        : null
    ),
    [resolvedLinkedActivityCategory, resolvedLinkedActivityId]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsEntering(false);
    }, 320);

    return () => window.clearTimeout(timer);
  }, []);

  // Auto-focus Task Name input when creating a new task
  useEffect(() => {
    if (!initialTodo && activeTab === '细节' && taskNameInputRef.current) {
      // 延迟聚焦以确保动画完成
      const timer = setTimeout(() => {
        taskNameInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [initialTodo, activeTab]);

  useEffect(() => {
    if (activeTab !== '子任务' || !isInlineSubtaskComposerOpen) {
      return;
    }

    const timer = window.setTimeout(() => {
      inlineSubtaskTitleInputRef.current?.focus();
    }, 60);

    return () => window.clearTimeout(timer);
  }, [activeTab, isInlineSubtaskComposerOpen]);

  useEffect(() => {
    if (showSubtaskTab) {
      return;
    }

    if (activeTab === '子任务') {
      setActiveTab('细节');
    }

    if (isInlineSubtaskComposerOpen) {
      setIsInlineSubtaskComposerOpen(false);
      setInlineSubtaskTitle('');
    }
  }, [activeTab, isInlineSubtaskComposerOpen, showSubtaskTab]);

  useEffect(() => {
    if (progressTrackingMode === 'subtasks' && !canUseSubtaskProgress) {
      setProgressTrackingMode('none');
    }
  }, [canUseSubtaskProgress, progressTrackingMode]);

  const recurrenceRule = useMemo<TodoRecurrenceRule | undefined>(() => {
    if (isSubtask || isQuickReminder) return undefined;
    if (recurrenceFrequency === 'none' || !recurrenceStartDate) return undefined;

    if (parsedRecurrenceInterval === null) {
      return undefined;
    }

    const normalizedInterval = parsedRecurrenceInterval;
    const baseRule: TodoRecurrenceRule = {
      frequency: recurrenceFrequency,
      startDate: recurrenceStartDate,
      endDate: recurrenceEndDate || undefined,
      interval: normalizedInterval,
      ...(skipDates.length > 0 ? { skipDates } : {})
    };

    if (recurrenceFrequency === 'weekly') {
      const fallbackWeekday = parseDateKey(recurrenceStartDate)?.getDay() ?? new Date().getDay();
      return {
        ...baseRule,
        weekdays: (recurrenceWeekdays.length ? recurrenceWeekdays : [fallbackWeekday]).slice().sort((a, b) => a - b)
      };
    }

    if (recurrenceFrequency === 'monthly') {
      if (parsedRecurrenceMonthDays.length === 0) {
        return undefined;
      }

      return {
        ...baseRule,
        monthDays: parsedRecurrenceMonthDays,
        ...(parsedRecurrenceMonthDays.includes(31) && recurrenceFallbackToMonthEnd ? { fallbackToMonthEnd: true } : {})
      };
    }

    return baseRule;
  }, [
    isQuickReminder,
    parsedRecurrenceMonthDays,
    recurrenceEndDate,
    recurrenceFrequency,
    recurrenceFallbackToMonthEnd,
    parsedRecurrenceInterval,
    skipDates,
    recurrenceStartDate,
    recurrenceWeekdays
  ]);

  const recurringPlanConfig = useMemo<TodoRecurringPlanConfig | undefined>(() => {
    if (isSubtask || isQuickReminder || !recurrenceRule) {
      return undefined;
    }

    const startMinutes = parseClockMinutes(recurringPlanStartTime);
    const endMinutes = parseClockMinutes(recurringPlanEndTime);
    const hasValidTimeRange = startMinutes !== null && endMinutes !== null && endMinutes > startMinutes;

    return normalizeTodoRecurringPlanConfig({
      enabled: recurringPlanEnabled && hasValidTimeRange,
      startMinutes: startMinutes ?? DEFAULT_RECURRING_PLAN_START_MINUTES,
      endMinutes: endMinutes ?? DEFAULT_RECURRING_PLAN_END_MINUTES,
      horizonCount: normalizeRecurringPlanHorizonCount(recurringPlanHorizonInput)
    });
  }, [
    isQuickReminder,
    isSubtask,
    recurrenceRule,
    recurringPlanEnabled,
    recurringPlanEndTime,
    recurringPlanHorizonInput,
    recurringPlanStartTime
  ]);

  const isRecurringPlanTimeInvalid = recurringPlanEnabled
    && recurrenceFrequency !== 'none'
    && recurringPlanConfig?.enabled !== true;

  const effectiveReminders = useMemo(() => normalizeTodoReminders({
    scheduledDate, deadlineDate, recurrenceRule, reminders
  }), [scheduledDate, deadlineDate, recurrenceRule, reminders]);

  useEffect(() => {
    // Clearing a date or enabling recurrence must not leave a hidden reminder to resurrect later.
    setReminders((previous) => {
      const next = normalizeTodoReminders({ scheduledDate, deadlineDate, recurrenceRule, reminders: previous });
      return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
    });
  }, [scheduledDate, deadlineDate, recurrenceRule]);

  const handleRecurrenceFrequencyChange = (nextFrequency: RecurrenceFrequencyMode) => {
    if (isSubtask) {
      return;
    }

    setRecurrenceFrequency(nextFrequency);

    if (nextFrequency === 'none') {
      setSkipDates([]);
      setRecurringPlanEnabled(false);
    }

    if (nextFrequency !== 'none') {
      if (scheduledDate) {
        setScheduledDate('');
      }
      if (deadlineDate) {
        setDeadlineDate('');
      }
    }

    if (!recurrenceStartDate) {
      setRecurrenceStartDate(getTodayDateKey());
    }

    if (nextFrequency === 'weekly' && recurrenceWeekdays.length === 0) {
      const fallbackWeekday = parseDateKey(recurrenceStartDate)?.getDay() ?? new Date().getDay();
      setRecurrenceWeekdays([fallbackWeekday]);
    }

    if (nextFrequency === 'monthly' && !recurrenceMonthDaysInput.trim()) {
      setRecurrenceMonthDaysInput(String(parseDateKey(recurrenceStartDate)?.getDate() || new Date().getDate()));
    }
  };

  const toggleRecurrenceWeekday = (weekday: number) => {
    setRecurrenceWeekdays((prev) => {
      const next = prev.includes(weekday)
        ? prev.filter((value) => value !== weekday)
        : [...prev, weekday];
      return next.sort((a, b) => a - b);
    });
  };

  const clearRecurrence = () => {
    setRecurrenceFrequency('none');
    setRecurrenceEndDate('');
    setRecurrenceIntervalInput('1');
    setRecurrenceWeekdays([]);
    setRecurrenceMonthDaysInput(String(parseDateKey(recurrenceStartDate)?.getDate() || new Date().getDate()));
    setSkipDates([]);
    setRecurringPlanEnabled(false);
  };

  const datePickerTitle = activeDatePicker === 'scheduledDate'
    ? '选择分配日期'
    : activeDatePicker === 'deadlineDate'
      ? '选择截止日期'
      : activeDatePicker === 'abandonedDate'
        ? '选择放弃日期'
      : activeDatePicker === 'completedDate'
        ? '选择完成日期'
      : activeDatePicker === 'recurrenceStartDate'
        ? '选择循环开始日期'
        : activeDatePicker === 'recurrenceEndDate'
          ? '选择循环结束日期'
          : '';

  const datePickerValue = activeDatePicker === 'scheduledDate'
    ? scheduledDate
    : activeDatePicker === 'deadlineDate'
      ? deadlineDate
      : activeDatePicker === 'abandonedDate'
        ? formatDateKey(new Date(abandonedAt || new Date().toISOString()))
      : activeDatePicker === 'completedDate'
        ? formatDateKey(new Date(completedAt || new Date().toISOString()))
      : activeDatePicker === 'recurrenceStartDate'
        ? recurrenceStartDate
        : activeDatePicker === 'recurrenceEndDate'
          ? recurrenceEndDate
          : '';

  const handleDatePickerSelect = (value: string) => {
    switch (activeDatePicker) {
      case 'scheduledDate':
        setScheduledDate(value);
        if (persistedTodo && !isCompleted && !abandonedAt && title.trim()) {
          setQuickDateActions({ field: 'scheduledDate', date: value });
        }
        if (recurrenceFrequency !== 'none') {
          clearRecurrence();
        }
        break;
      case 'deadlineDate':
        setDeadlineDate(value);
        if (persistedTodo && !isCompleted && !abandonedAt && title.trim()) {
          setQuickDateActions({ field: 'deadlineDate', date: value });
        }
        if (recurrenceFrequency !== 'none') {
          clearRecurrence();
        }
        break;
      case 'completedDate':
        setCompletedAt((previous) => replaceCompletedAtDate(previous, value));
        break;
      case 'abandonedDate':
        setAbandonedAt((previous) => replaceCompletedAtDate(previous, value));
        break;
      case 'recurrenceStartDate':
        setRecurrenceStartDate(value);
        break;
      case 'recurrenceEndDate':
        setRecurrenceEndDate(value);
        break;
      default:
        break;
    }
  };

  const handleDatePickerClear = () => {
    switch (activeDatePicker) {
      case 'scheduledDate':
        setScheduledDate('');
        break;
      case 'deadlineDate':
        setDeadlineDate('');
        break;
      case 'recurrenceStartDate':
        setRecurrenceStartDate(getTodayDateKey());
        break;
      case 'recurrenceEndDate':
        setRecurrenceEndDate('');
        break;
      default:
        break;
    }
  };

  const resolvedDatePickerTitle = activeDatePicker === 'maybeDates'
    ? '选择 Maybe Date'
    : datePickerTitle;

  const resolvedDatePickerValue = activeDatePicker === 'maybeDates'
    ? ''
    : datePickerValue;

  const resolvedDatePickerValues = activeDatePicker === 'maybeDates'
    ? maybeDates
    : undefined;

  const handleResolvedDatePickerSelect = (value: string) => {
    if (activeDatePicker === 'maybeDates') {
      return;
    }

    handleDatePickerSelect(value);
  };

  const handleMaybeDatesSelect = (values: string[]) => {
    setMaybeDates(normalizeMaybeDates(values) || []);
  };

  const handleResolvedDatePickerClear = () => {
    if (activeDatePicker === 'maybeDates') {
      setMaybeDates([]);
      return;
    }

    handleDatePickerClear();
  };

  const buildTodoPayload = (overrides?: Partial<TodoItem>): TodoItem => ({
    id: todoId,
    kind: todoKind,
    categoryId: isQuickReminder ? QUICK_TODO_CATEGORY_ID : resolvedCategoryId,
    parentTodoId: isQuickReminder ? undefined : parentTodoId,
    childOrder: isQuickReminder ? undefined : childOrder,
    title: title.trim(),
    icon: persistedTodo?.icon ?? initialTodo?.icon ?? initialDraft?.icon,
    uiIcon: persistedTodo?.uiIcon ?? initialTodo?.uiIcon ?? initialDraft?.uiIcon,
    occurrenceCompletions: persistedTodo ? persistedTodo.occurrenceCompletions : initialTodo?.occurrenceCompletions,
    occurrenceReschedules: persistedTodo ? persistedTodo.occurrenceReschedules : initialTodo?.occurrenceReschedules,
    isCompleted,
    abandonedAt: abandonedAt || undefined,
    completedAt: isCompleted
      ? (completedAt || (persistedTodo?.isCompleted ? persistedTodo.completedAt : new Date().toISOString()))
      : undefined,
    note: note.trim(),
    linkedCategoryId: isQuickReminder ? undefined : (effectiveLinkedCategoryId || undefined),
    linkedActivityId: isQuickReminder ? undefined : (resolvedLinkedActivityId || undefined),
    defaultScopeIds: isQuickReminder ? undefined : resolvedDefaultScopeIds,
    executionTags: executionTags.length > 0 ? normalizeTodoExecutionTags(executionTags) : undefined,
    isProgress: isQuickReminder ? false : isProgress,
    progressTrackingMode: isQuickReminder ? 'none' : resolvedProgressTrackingMode,
    totalAmount: isQuickReminder ? undefined : (isManualProgress ? totalAmount : (isSubtaskAutoProgress ? progressSnapshot.totalAmount : undefined)),
    unitAmount: isQuickReminder ? undefined : (isManualProgress ? unitAmount : (isSubtaskAutoProgress ? progressSnapshot.unitAmount : undefined)),
    completedUnits: isQuickReminder ? 0 : (isManualProgress ? completedUnits : (isSubtaskAutoProgress ? progressSnapshot.completedUnits : undefined)),
    pin,
    heatmapMin: isQuickReminder ? undefined : heatmapMin,
    heatmapMax: isQuickReminder ? undefined : heatmapMax,
    coverImage: isQuickReminder ? undefined : coverImage,
    scheduledDate: scheduledDate || undefined,
    deadlineDate: deadlineDate || undefined,
    reminders: effectiveReminders,
    maybeDates: maybeDates.length > 0 ? maybeDates : undefined,
    recurrenceRule: isSubtask || isQuickReminder ? undefined : recurrenceRule,
    recurringPlan: isSubtask || isQuickReminder || !recurrenceRule ? undefined : recurringPlanConfig,
    ...overrides
  });

  // 实时保存：当状态变化时自动保存
  React.useEffect(() => {
    if (!title.trim()) return; // 不保存空标题

    // 检查是否有实际变化
    if (persistedTodo) {
      const hasChanges = 
        todoKind !== getTodoKind(persistedTodo) ||
        resolvedCategoryId !== persistedTodo.categoryId ||
        title.trim() !== persistedTodo.title ||
        note.trim() !== normalizeOptionalText(persistedTodo.note) ||
        isCompleted !== persistedTodo.isCompleted ||
        (abandonedAt || undefined) !== persistedTodo.abandonedAt ||
        (isCompleted ? completedAt : undefined) !== persistedTodo.completedAt ||
        (isQuickReminder ? '' : effectiveLinkedCategoryId) !== normalizeOptionalText(persistedTodo.linkedCategoryId) ||
        (isQuickReminder ? '' : resolvedLinkedActivityId) !== normalizeOptionalText(persistedTodo.linkedActivityId) ||
        JSON.stringify(normalizeOptionalScopeIds(isQuickReminder ? undefined : resolvedDefaultScopeIds)) !== JSON.stringify(normalizeOptionalScopeIds(persistedTodo.defaultScopeIds)) ||
        JSON.stringify(normalizeTodoExecutionTags(executionTags)) !== JSON.stringify(normalizeTodoExecutionTags(persistedTodo.executionTags)) ||
        (isQuickReminder ? 'none' : resolvedProgressTrackingMode) !== persistedProgressTrackingMode ||
        (!isQuickReminder && isManualProgress && totalAmount !== persistedTodo.totalAmount) ||
        (!isQuickReminder && isManualProgress && unitAmount !== persistedTodo.unitAmount) ||
        (!isQuickReminder && isManualProgress && completedUnits !== persistedTodo.completedUnits) ||
        (isQuickReminder ? undefined : heatmapMin) !== persistedTodo.heatmapMin ||
        (isQuickReminder ? undefined : heatmapMax) !== persistedTodo.heatmapMax ||
        pin !== Boolean(persistedTodo.pin) ||
        (isQuickReminder ? undefined : coverImage) !== persistedTodo.coverImage ||
        (isQuickReminder ? undefined : parentTodoId) !== persistedTodo.parentTodoId ||
        (isQuickReminder ? undefined : childOrder) !== persistedTodo.childOrder ||
        scheduledDate !== normalizeOptionalText(persistedTodo.scheduledDate) ||
        deadlineDate !== normalizeOptionalText(persistedTodo.deadlineDate) ||
        JSON.stringify(effectiveReminders) !== JSON.stringify(normalizeTodoReminders(persistedTodo)) ||
        normalizeMaybeDateListForComparison(maybeDates) !== normalizeMaybeDateListForComparison(persistedTodo.maybeDates) ||
        normalizeRecurrenceRuleForComparison(isSubtask || isQuickReminder ? undefined : recurrenceRule) !== normalizeRecurrenceRuleForComparison(persistedTodo.recurrenceRule) ||
        normalizeRecurringPlanForComparison(isSubtask || isQuickReminder || !recurrenceRule ? undefined : recurringPlanConfig) !== normalizeRecurringPlanForComparison(persistedTodo.recurringPlan);
      
      if (!hasChanges) return;
    }

    onSave(buildTodoPayload());
  }, [selectedCategoryId, title, note, isCompleted, completedAt, abandonedAt, linkedCategoryId, linkedActivityId, defaultScopeIds, executionTags, resolvedProgressTrackingMode, isManualProgress, totalAmount, unitAmount, completedUnits, heatmapMin, heatmapMax, pin, coverImage, parentTodoId, childOrder, scheduledDate, deadlineDate, effectiveReminders, isSubtask, recurrenceRule, recurringPlanConfig, initialTodo, onSave, todos]); // 监听所有状态变化

  React.useEffect(() => {
    if (!title.trim()) return;
    if (!persistedTodo) {
      onSave(buildTodoPayload());
      return;
    }

    if (normalizeMaybeDateListForComparison(maybeDates) === normalizeMaybeDateListForComparison(persistedTodo.maybeDates)) {
      return;
    }

    onSave(buildTodoPayload());
  }, [maybeDates, persistedTodo, title, onSave]);

  const selectedCategory = realTodoCategories.find(c => c.id === resolvedCategoryId) || currentCategory;

  const handleTogglePin = () => {
    setPin((prev) => !prev);
  };

  const handleCompletionToggle = () => {
    setAbandonedAt('');
    if (isCompleted) {
      setCompletedAt('');
      setIsCompleted(false);
      return;
    }

    setCompletedAt(new Date().toISOString());
    setIsCompleted(true);
  };

  const handleAbandonToggle = () => {
    setAbandonedAt(abandonedAt ? '' : new Date().toISOString());
    setIsCompleted(false);
    setCompletedAt('');
  };

  const handleUnlinkParent = () => {
    if (!title.trim()) return;
    const independentTodo = buildTodoParentUnlink(buildTodoPayload(), todos);
    if (!independentTodo) return;

    setSelectedCategoryId(independentTodo.categoryId);
    setLinkedCategoryId(independentTodo.linkedCategoryId || '');
    setLinkedActivityId(independentTodo.linkedActivityId || '');
    setDefaultScopeIds(independentTodo.defaultScopeIds);
    setParentTodoId(undefined);
    setChildOrder(undefined);
    onSave(independentTodo);
  };

  const handleUpgradeQuickTodoToProject = () => {
    if (isSubtask || !isQuickReminder) {
      return;
    }

    const nextProjectCategoryId = realTodoCategories[0]?.id || resolvedCategoryId;
    setTodoKind('project');
    setSelectedCategoryId(nextProjectCategoryId);
    onSave(buildTodoPayload({
      kind: 'project',
      categoryId: nextProjectCategoryId
    }));
  };

  const openInlineSubtaskComposer = () => {
    if (isQuickReminder) {
      addToast('info', '小事不支持子任务。');
      return;
    }

    if (recurrenceRule) {
      addToast('info', '循环任务不能添加子任务');
      return;
    }

    setActiveTab('子任务');
    setIsInlineSubtaskComposerOpen(true);
  };

  const closeInlineSubtaskComposer = () => {
    setIsInlineSubtaskComposerOpen(false);
    setInlineSubtaskTitle('');
  };

  const handleCreateInlineSubtask = () => {
    if (!initialTodo || isSubtask || recurrenceRule || isQuickReminder) {
      if (recurrenceRule) {
        addToast('info', '循环任务不能添加子任务');
      }
      return;
    }

    const nextTitle = inlineSubtaskTitle.trim();
    if (!nextTitle) {
      inlineSubtaskTitleInputRef.current?.focus();
      return;
    }

    const parentTodoForInheritance = buildTodoPayload();

    onSave({
      id: crypto.randomUUID(),
      categoryId: parentTodoForInheritance.categoryId,
      parentTodoId: parentTodoForInheritance.id,
      childOrder: getNextChildOrder(todos, parentTodoForInheritance.id),
      title: nextTitle,
      isCompleted: false,
      note: undefined,
      linkedCategoryId: parentTodoForInheritance.linkedCategoryId,
      linkedActivityId: parentTodoForInheritance.linkedActivityId,
      defaultScopeIds: parentTodoForInheritance.defaultScopeIds ? [...parentTodoForInheritance.defaultScopeIds] : undefined,
      executionTags: undefined,
      isProgress: false,
      progressTrackingMode: 'none',
      completedUnits: 0,
      pin: false,
      recurrenceRule: undefined
    });

    setInlineSubtaskTitle('');
    setIsInlineSubtaskComposerOpen(true);
  };

  const handleDelete = () => {
    if (initialTodo && onDelete) {
      // 如果有封面图片，删除它
      if (initialTodo.coverImage) {
        imageService.deleteImage(initialTodo.coverImage).catch(err => {
          console.error('Failed to delete cover image:', err);
        });
      }
      onDelete(initialTodo.id);
      onClose();
    }
  };

  // 处理图片上传
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 检查文件类型
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }

    // 检查文件大小（限制为 10MB）
    if (file.size > 10 * 1024 * 1024) {
      alert('图片大小不能超过 10MB');
      return;
    }

    setIsUploadingImage(true);
    try {
      // 如果已有封面图片，先删除旧的
      if (coverImage) {
        await imageService.deleteImage(coverImage);
      }

      // 保存新图片
      const filename = await imageService.saveImage(file);
      setCoverImage(filename);
      console.log('Cover image uploaded:', filename);
    } catch (error) {
      console.error('Failed to upload cover image:', error);
      alert('图片上传失败，请重试');
    } finally {
      setIsUploadingImage(false);
    }
  };

  // 删除封面图片
  const handleRemoveCoverImage = async () => {
    if (!coverImage) return;

    try {
      await imageService.deleteImage(coverImage);
      setCoverImage(undefined);
      console.log('Cover image removed:', coverImage);
    } catch (error) {
      console.error('Failed to remove cover image:', error);
      alert('删除图片失败，请重试');
    }
  };

  const handleLogProgressChange = (log: Log, change: number) => {
    if (!onLogUpdate) return;
    const currentIncrement = log.progressIncrement || 0;
    const newIncrement = Math.max(0, currentIncrement + change);

    onLogUpdate({
      ...log,
      progressIncrement: newIncrement
    });
  };

  const linkedActivityLabel = resolvedLinkedActivityCategory && resolvedLinkedActivity
    ? (() => {
      const category = resolvedLinkedActivityCategory;
      const activity = resolvedLinkedActivity;
      return activity && category ? `${category.name} / ${activity.name}` : '未关联活动';
    })()
    : '未关联活动';
  const inheritedScopeLabel = resolvedDefaultScopeIds && resolvedDefaultScopeIds.length > 0
    ? resolvedDefaultScopeIds
      .map((scopeId) => scopes.find((scope) => scope.id === scopeId)?.name)
      .filter(Boolean)
      .join(' · ')
    : '未关联领域';

  // Linked Logs
  const ownLinkedLogs = useMemo(
    () => filterCountableLogs(logs).filter((log) => log.linkedTodoId === todoId),
    [logs, todoId]
  );
  const timelineLinkedTodoIds = useMemo(
    () => (isSubtask ? [todoId] : [todoId, ...childTodos.map((todo) => todo.id)]),
    [childTodos, isSubtask, todoId]
  );
  const timelineLinkedLogs = useMemo(() => {
    const linkedTodoIdSet = new Set(timelineLinkedTodoIds);
    return logs.filter((log) => log.linkedTodoId && linkedTodoIdSet.has(log.linkedTodoId));
  }, [logs, timelineLinkedTodoIds]);
  const countableTimelineLinkedLogs = useMemo(
    () => filterCountableLogs(timelineLinkedLogs),
    [timelineLinkedLogs]
  );
  const timelineTodos = isSubtask ? [buildTodoPayload()] : [buildTodoPayload(), ...childTodos];

  const handleOpenLinkedTodo = (todo?: TodoItem | null) => {
    if (!todo || !onOpenTodo) {
      return;
    }

    onOpenTodo(todo);
  };

  const handleRecalculateProgressFromLogs = () => {
    if (!isManualProgress) return;
    const recalculated = ownLinkedLogs.reduce((sum, log) => sum + (log.progressIncrement || 0), 0);
    setCompletedUnits(Math.max(0, recalculated));
    addToast('success', `已按日志重算进度：${Math.max(0, recalculated)}`);
  };

  // Stats
  const totalSeconds = countableTimelineLinkedLogs.reduce((acc, curr) => acc + curr.duration, 0);
  const totalHours = Math.floor(totalSeconds / 3600);
  const totalMins = Math.floor((totalSeconds % 3600) / 60);

  // Check if linked activity has focus enabled
  const linkedActivity = resolvedLinkedActivity;
  const linkedActivityCategory = resolvedLinkedActivityCategory;
  
  // 检查是否应该显示专注打分：
  // 1. 首先检查日志中是否有专注打分数据（最直接的判断）
  // 2. 如果有关联活动，也检查活动的设置
  // 3. 如果日志中有任何一个活动启用了专注打分，就显示
  const hasLogFocusData = countableTimelineLinkedLogs.some(log => log.focusScore !== undefined && log.focusScore > 0);
  const linkedActivityFocusEnabled = linkedActivity 
    ? (linkedActivity.enableFocusScore ?? linkedActivityCategory?.enableFocusScore ?? false)
    : false;
  
  // 检查日志所属的活动是否有启用专注打分的
  const logActivitiesFocusEnabled = countableTimelineLinkedLogs.some(log => {
    const logCategory = categories?.find(c => c.id === log.categoryId);
    const logActivity = logCategory?.activities.find(a => a.id === log.activityId);
    return logActivity && (logActivity.enableFocusScore ?? logCategory?.enableFocusScore ?? false);
  });
  
  const enableFocusScore = hasLogFocusData || linkedActivityFocusEnabled || logActivitiesFocusEnabled;

  // 检查是否应该显示情绪评分
  const hasLogMoodData = countableTimelineLinkedLogs.some(log => log.moodScore !== undefined && log.moodScore > 0);
  const linkedActivityMoodEnabled = linkedActivity 
    ? (linkedActivity.enableMoodScore ?? linkedActivityCategory?.enableMoodScore ?? false)
    : false;
  
  const logActivitiesMoodEnabled = countableTimelineLinkedLogs.some(log => {
    const logCategory = categories?.find(c => c.id === log.categoryId);
    const logActivity = logCategory?.activities.find(a => a.id === log.activityId);
    return logActivity && (logActivity.enableMoodScore ?? logCategory?.enableMoodScore ?? false);
  });
  
  const enableMoodScore = hasLogMoodData || linkedActivityMoodEnabled || logActivitiesMoodEnabled;

  // Unit Heatmap Constants
  const totalSquares = Math.ceil(totalAmount / unitAmount);
  const renderSquares = totalSquares > 3000 ? 3000 : totalSquares;
  const containerClassName = displayMode === 'page'
    ? 'h-full bg-[#faf9f6] flex flex-col pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)]'
    : `fixed inset-0 z-[180] bg-[#faf9f6] flex flex-col pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)] ${isEntering ? 'animate-in slide-in-from-right duration-300' : ''}`;

  return (
    <div
      className={containerClassName}
    >

      {/* Top Bar */}
      <div className="px-4 py-3 flex items-center shrink-0 justify-center relative">
        <button onClick={onClose} className="absolute left-4 p-2 text-stone-400 hover:text-stone-600 rounded-full">
          <ChevronLeft size={24} />
        </button>
        <span className="font-bold text-stone-800 text-lg font-serif">待办详情</span>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-24 no-scrollbar pt-2">

        {/* Header Section (Like TagDetail) */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-1">
            {(persistedTodo?.icon || initialTodo?.icon) ? <IconRenderer icon={persistedTodo?.icon || initialTodo!.icon!} uiIcon={persistedTodo?.uiIcon ?? initialTodo?.uiIcon} size={24} /> : <span className="text-2xl font-bold text-stone-300">@</span>}
            <span className="text-2xl font-bold text-stone-900 break-all line-clamp-2">{title || '新待办'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-stone-500 text-sm font-medium bg-stone-100 px-3 py-1 rounded-full flex items-center gap-2">
              <IconRenderer icon={selectedCategory.icon} uiIcon={selectedCategory.uiIcon} className="text-sm" />
              <span><PrivacyText kind="group">{selectedCategory.name}</PrivacyText></span>
            </span>
            {isQuickReminder && (
              <span className="text-stone-500 text-sm font-medium bg-stone-100 px-3 py-1 rounded-full">小事</span>
            )}
            {!isQuickReminder && isProgress && (
              <span className="btn-template-filled text-xs font-bold px-2 py-1 rounded-md flex items-center gap-1">
                <TrendingUp size={12} />
                进度追踪
              </span>
            )}
            {pin && (
              <span className="px-2 py-1 rounded-md border border-stone-200 bg-white text-xs font-bold text-stone-500 flex items-center gap-1">
                <Pin size={10} className="rotate-[28deg]" />
                Pin
              </span>
            )}
            {isSubtask && (
              <button
                type="button"
                onClick={handleUnlinkParent}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-stone-200 bg-white text-xs font-bold text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"
              >
                <Unlink size={12} />
                独立为主任务
              </button>
            )}
            {isQuickReminder && !isSubtask && (
              <button
                type="button"
                onClick={handleUpgradeQuickTodoToProject}
                className="px-2.5 py-1 rounded-md border border-stone-200 bg-white text-xs font-bold text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
              >
                升级为项目
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-8 border-b border-stone-200 mb-8">
          {tabItems.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as Tab)}
              className={`pb-3 text-sm font-serif tracking-wide transition-colors ${activeTab === tab ? 'text-[var(--accent-color)] border-b-2 border-[var(--accent-color)] font-bold' : 'text-stone-400 hover:text-stone-600'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Content */}
        {activeTab === '细节' && (
          <div className="space-y-12 animate-in slide-in-from-left-4 fade-in">
            {/* Edit Form */}
            <section className="space-y-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">01 / Identity</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">基本信息</h2>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleAbandonToggle}
                    aria-pressed={Boolean(abandonedAt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-2 ${abandonedAt ? 'bg-stone-200 text-stone-700' : 'text-stone-400 hover:bg-stone-100 hover:text-stone-600'}`}
                  >
                    {abandonedAt ? <RotateCcw size={14} /> : <Ban size={14} />}
                    {abandonedAt ? '恢复' : '放弃'}
                  </button>
                  <button
                    onClick={handleCompletionToggle}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${isCompleted ? 'text-white shadow-md' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'}`}
                    style={isCompleted ? ACCENT_SELECTION_STYLE : undefined}
                  >
                    {isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                    {recurrenceRule ? (isCompleted ? '恢复循环' : '结束循环') : (isCompleted ? '已完成' : '标记完成')}
                  </button>
                </div>
              </div>
              {isSubtask ? (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-stone-600">继承信息</label>
                  <div className="space-y-2 text-sm leading-6 text-stone-500">
                    <div>分类：<PrivacyText kind="group">{selectedCategory.name}</PrivacyText></div>
                    <div>关联活动：{linkedActivityLabel}</div>
                    <div>关联领域：{inheritedScopeLabel}</div>
                    {parentTodo && (
                      <button
                        type="button"
                        onClick={() => handleOpenLinkedTodo(parentTodo)}
                        className="block text-left transition-colors hover:text-stone-800"
                      >
                        <span className="underline decoration-dashed underline-offset-4">
                          主任务：<PrivacyText>{parentTodo.title}</PrivacyText>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-stone-600">分类</label>
                  <AssociationOptionGrid
                    items={realTodoCategories}
                    privacyKind="group"
                    isSelected={(cat) => selectedCategoryId === cat.id}
                    onSelect={(cat) => setSelectedCategoryId(cat.id)}
                    selectedClassName="bg-[var(--accent-color)] text-white border-transparent"
                    unselectedClassName="bg-stone-50 text-stone-500 border-stone-100 hover:bg-stone-100"
                    iconClassName="text-xs"
                  />
                </div>
              )}
              <div>
                <label className="mb-2 block text-sm font-semibold text-stone-600">待办名称</label>
                <PrivacyInput privacyKind="todo"
                  ref={taskNameInputRef}
                  type="text"
                  value={inputTitle}
                  onChange={e => setInputTitle(e.target.value)}
                  onBlur={() => setTitle(inputTitle)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      taskNameInputRef.current?.blur();
                    }
                  }}
                  className="h-11 w-full rounded-lg border border-stone-200 bg-stone-50 px-3.5 text-[13px] font-medium text-stone-800 outline-none transition-colors focus:border-stone-400"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-stone-600">备注</label>
                <PrivacyTextarea
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  className="min-h-[100px] w-full resize-none rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-3 text-[13px] text-stone-700 outline-none transition-colors focus:border-stone-400"
                  placeholder="添加备注..."
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-stone-600">{'\u6267\u884c\u6807\u7b7e'}</label>
                <TodoExecutionTagPicker
                  executionTags={executionTags}
                  onChange={setExecutionTags}
                  todos={todos}
                  currentTodoId={persistedTodo?.id}
                  onSaveTodo={onSave}
                />
              </div>

              {initialTodo && !isQuickReminder && (
                <div className="pt-1">
                  <DataCollectionSelector
                    itemType="todo"
                    itemId={initialTodo.id}
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                    <Pin size={10} className="rotate-[28deg]" />
                    Pin 置顶
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-stone-400">{pin ? '已开启' : '关闭'}</span>
                    <button
                      type="button"
                      onClick={handleTogglePin}
                      className={`w-12 h-6 rounded-full relative transition-colors ${pin ? '' : 'bg-stone-200'}`}
                      style={pin ? { backgroundColor: 'var(--accent-color)' } : undefined}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${pin ? 'left-7' : 'left-1'}`}></div>
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-stone-400">开启后会在「排期 &gt; 今」里置顶显示，并带有 Pin 标签。</p>
              </div>

              {/* Cover Image */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs text-stone-400 font-medium">封面图片</label>
                    <FeatureHint
                      hintId="todo-detail-cover-image"
                      title="封面图片说明"
                      iconSize={13}
                      className="text-stone-400 hover:text-stone-600"
                      message={'待办封面的建议比例为 1：1。\n\n时间线顶部的月历需要切换至画廊模式，才会显示封面图片。关联至该待办的时间记录会共享同一张封面图片：图片会渲染在脉络顶部可展开的月历图中，也会显示在关联至此记录的标签或领域详情时间线月历中。'}
                    />
                  </div>
                  {coverImage && (
                    <button
                      type="button"
                      onClick={handleRemoveCoverImage}
                      className="p-1 text-red-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="删除封面图片"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                {coverImage ? (
                  // 显示已上传的图片 - 缩小尺寸
                  <div className="h-20 rounded-lg overflow-hidden bg-stone-100">
                    <TimelineImage 
                      filename={coverImage} 
                      className="w-full h-full object-cover"
                      useThumbnail={false}
                    />
                  </div>
                ) : (
                  // 上传按钮 - 缩小尺寸
                  <label className="block">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      disabled={isUploadingImage}
                    />
                    <div className="h-20 rounded-lg border-2 border-dashed border-stone-200 hover:border-stone-400 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1 bg-stone-50 hover:bg-stone-100">
                      {isUploadingImage ? (
                        <>
                          <div className="w-5 h-5 border-2 border-stone-300 border-t-stone-600 rounded-full animate-spin" />
                          <span className="text-[10px] text-stone-500 font-medium">上传中...</span>
                        </>
                      ) : (
                        <>
                          <ImageIcon size={18} className="text-stone-400" />
                          <span className="text-[10px] text-stone-500 font-medium">点击上传封面图片</span>
                        </>
                      )}
                    </div>
                  </label>
                )}
              </div>

              {!isQuickReminder && (
                <>
              {/* Progress Tracking */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-stone-400 font-medium">进度追踪</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRecalculateProgressFromLogs}
                      disabled={!isManualProgress}
                      className={`text-[10px] px-2 py-1 rounded-md border transition-colors flex items-center gap-1 ${isManualProgress ? 'text-stone-600 border-stone-200 hover:bg-stone-50' : 'text-stone-300 border-stone-100 cursor-not-allowed'}`}
                      title={isProgress ? '按关联日志重算进度' : '请先开启进度追踪'}
                    >
                      <RotateCcw size={10} />
                      重算
                    </button>
                    <div className={`grid gap-1.5 ${canUseSubtaskProgress ? 'grid-cols-3' : 'grid-cols-2'}`}>
                      {([
                        { value: 'none', label: '关闭' },
                        { value: 'manual', label: '手动进度' },
                        ...(canUseSubtaskProgress ? [{ value: 'subtasks', label: '子任务自动' }] : [])
                      ] as Array<{ value: TodoProgressTrackingMode; label: string }>).map((option) => {
                        const isSelected = resolvedProgressTrackingMode === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setProgressTrackingMode(option.value)}
                            className={`rounded-lg border px-2 py-1.5 text-[10px] font-medium transition-colors ${
                              isSelected
                                ? 'text-white'
                                : 'bg-stone-50 text-stone-500 border-stone-200 hover:bg-white hover:border-stone-300'
                            }`}
                            style={isSelected ? ACCENT_SELECTION_STYLE : undefined}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {isManualProgress && (
                  <div className="pt-2 grid grid-cols-2 gap-4 animate-in slide-in-from-top-2 fade-in">
                    <div>
                      <label className="text-xs text-stone-400 font-medium mb-1.5 block">总量</label>
                      <input type="number" value={totalAmount} onChange={e => setTotalAmount(parseInt(e.target.value) || 0)} className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-stone-800 font-bold outline-none focus:border-stone-400 transition-colors" />
                    </div>
                    <div>
                      <label className="text-xs text-stone-400 font-medium mb-1.5 block">单位大小</label>
                      <input type="number" value={unitAmount} onChange={e => setUnitAmount(parseInt(e.target.value) || 0)} className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-stone-800 font-bold outline-none focus:border-stone-400 transition-colors" />
                    </div>
                  </div>
                )}
                {isSubtaskAutoProgress && (
                  <div className="pt-2 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-500 animate-in slide-in-from-top-2 fade-in">
                    <p>进度按已完成子任务自动计算。</p>
                    <p className="mt-1 font-mono text-stone-700">{progressSnapshot.completedUnits} / {progressSnapshot.totalAmount}</p>
                  </div>
                )}
              </div>

              {/* Heatmap Scale */}
              <div>
                <label className="text-xs text-stone-400 font-medium mb-1.5 block">热力图范围（分钟）</label>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="text-xs text-stone-400 font-medium mb-1.5 block">最小值（最浅）</label>
                    <input
                      type="number"
                      min={0}
                      value={heatmapMin ?? ''}
                      onChange={(e) => setHeatmapMin(parseInt(e.target.value) || undefined)}
                      placeholder="默认：0"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-stone-800 font-bold outline-none focus:border-stone-400 transition-colors"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-xs text-stone-400 font-medium mb-1.5 block">最大值（最深）</label>
                    <input
                      type="number"
                      min={0}
                      value={heatmapMax ?? ''}
                      onChange={(e) => setHeatmapMax(parseInt(e.target.value) || undefined)}
                      placeholder="默认：240"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-stone-800 font-bold outline-none focus:border-stone-400 transition-colors"
                    />
                  </div>
                </div>
              </div>
                </>
              )}
            </section>

            {!isSubtask && !isQuickReminder && (
              <>
                {/* Link Activity */}
                <section className="border-t border-stone-300 pt-6">
                  <div className="mb-7 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">02 / Associations</p>
                      <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">关联标签</h2>
                    </div>
                    {(linkedCategoryId || linkedActivityId) && (
                      <button
                        onClick={() => {
                          setLinkedCategoryId('');
                          setLinkedActivityId('');
                        }}
                        className="text-[10px] text-stone-400 hover:text-red-400 transition-colors"
                      >
                        清除
                      </button>
                    )}
                  </div>
                  <TagAssociation
                    categories={categories}
                    selectedCategoryId={linkedCategoryId || categories[0]?.id || ''}
                    selectedActivityId={linkedActivityId || categories[0]?.activities[0]?.id || ''}
                    onCategorySelect={setLinkedCategoryId}
                    onActivitySelect={setLinkedActivityId}
                  />
                </section>

                {/* Scope Association */}
                <section className="border-t border-stone-300 pt-6">
                  <div className="mb-7 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">03 / Domains</p>
                      <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">关联领域</h2>
                    </div>
                  </div>
                  <ScopeAssociation
                    scopes={scopes}
                    selectedScopeIds={defaultScopeIds}
                    onSelect={setDefaultScopeIds}
                    hideTitle
                  />
                </section>
              </>
            )}

            <section className="border-t border-stone-300 pt-6">
              <div className="mb-7 flex items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-stone-400">
                    {!isSubtask && !isQuickReminder ? '04 / Schedule' : '02 / Schedule'}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <h2 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">时间安排</h2>
                    <FeatureHint
                      hintId="todo-detail-schedule-types"
                      title="时间安排说明"
                      iconSize={13}
                      className="text-stone-400 hover:text-stone-600"
                      message={'一个任务可以拥有七种排期类型：\n\nArrange：我安排这天完成\nDue：这天之前要完成\nMaybe：这几天可能做，但还没定\nRepeat：循环任务\nPlan：这天有计划块\nTrace：这天推进过\nComplete：这天正式完成\n\n前四种可以手动指定，后三种由系统自动在排期日历中生成。\n\n安排日期和截止日期可以各指定一个。可能日期可以指定未来的多个，但是当此日期过去之后，可能日期会自动更新删除。循环日期可以设定循环规则，在循环结束前，不需要点击完成。设定跳过日期可以跳过此周期循环。'}
                    />
                  </div>
                </div>
                {(scheduledDate || deadlineDate || maybeDates.length > 0 || recurrenceRule) && (
                  <button
                    type="button"
                    onClick={() => {
                      setScheduledDate('');
                      setDeadlineDate('');
                      setMaybeDates([]);
                      clearRecurrence();
                    }}
                    className="text-[10px] text-stone-400 hover:text-red-400 transition-colors"
                  >
                    清除全部
                  </button>
                )}
              </div>

                <div className="space-y-4">
                  {abandonedAt && (
                    <div className="space-y-1.5">
                      <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                        <Ban size={12} />
                        放弃日期
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveDatePicker('abandonedDate')}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                      >
                        {formatDateFieldValue(formatDateKey(new Date(abandonedAt)))}
                      </button>
                    </div>
                  )}
                  {isCompleted && (
                    <div className="space-y-1.5">
                      <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                        <CheckCircle2 size={12} />
                        完成日期
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveDatePicker('completedDate')}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                      >
                        {formatDateFieldValue(formatDateKey(new Date(completedAt || new Date().toISOString())))}
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                        <CalendarDays size={12} />
                      分配日期
                    </label>
                    <div className="flex items-center gap-1">
                      <TodoReminderButton date={scheduledDate} field="scheduledDate" setting={effectiveReminders?.scheduledDate}
                        completed={isCompleted || Boolean(abandonedAt)} disabled={!title.trim()} onClick={() => setReminderField('scheduledDate')} />
                    {scheduledDate && (
                      <button
                        type="button"
                        onClick={() => setScheduledDate('')}
                        className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors"
                      >
                        清除
                      </button>
                    )}
                    </div>
                  </div>
                    <button
                      type="button"
                      onClick={() => setActiveDatePicker('scheduledDate')}
                      aria-label="选择安排日期"
                      className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                    >
                      {formatDateFieldValue(scheduledDate)}
                    </button>
                    {!isSubtask && recurrenceFrequency !== 'none' && (
                      <p className="text-[11px] text-stone-400">设置具体日期后会自动关闭循环规则。</p>
                    )}
                  </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                      <Flag size={12} />
                      截止日期
                    </label>
                    <div className="flex items-center gap-1">
                      <TodoReminderButton date={deadlineDate} field="deadlineDate" setting={effectiveReminders?.deadlineDate}
                        completed={isCompleted || Boolean(abandonedAt)} disabled={!title.trim()} onClick={() => setReminderField('deadlineDate')} />
                    {deadlineDate && (
                      <button
                        type="button"
                        onClick={() => setDeadlineDate('')}
                        className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors"
                      >
                        清除
                      </button>
                    )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDatePicker('deadlineDate')}
                    aria-label="选择截止日期"
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    {formatDateFieldValue(deadlineDate)}
                  </button>
                  {!isSubtask && recurrenceFrequency !== 'none' && (
                    <p className="text-[11px] text-stone-400">设置截止日期后会自动关闭循环规则。</p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                      <CalendarDays size={12} />
                      Maybe Date
                    </label>
                    {maybeDates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMaybeDates([])}
                        className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDatePicker('maybeDates')}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                  >
                    {maybeDates.length > 0 ? `${maybeDates.length} dates selected` : 'Select future dates'}
                  </button>
                  {maybeDates.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {maybeDates.map((dateKey) => (
                        <button
                          key={dateKey}
                          type="button"
                          onClick={() => setMaybeDates((previous) => previous.filter((value) => value !== dateKey))}
                          className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
                        >
                          <span>{formatDateFieldValue(dateKey)}</span>
                          <X size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {!isSubtask && !isQuickReminder && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                        <Repeat2 size={12} />
                        循环规则
                      </label>
                      {recurrenceFrequency !== 'none' && (
                        <button
                          type="button"
                          onClick={clearRecurrence}
                          className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors"
                        >
                          关闭循环
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { value: 'none' as const, label: '不循环' },
                        { value: 'daily' as const, label: '每天' },
                        { value: 'weekly' as const, label: '每周' },
                        { value: 'monthly' as const, label: '每月' }
                      ].map((option) => {
                        const isSelected = recurrenceFrequency === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleRecurrenceFrequencyChange(option.value)}
                            className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                              isSelected
                                ? 'text-white'
                                : 'bg-stone-50 text-stone-500 border-stone-200 hover:bg-white hover:border-stone-300'
                            }`}
                            style={isSelected ? {
                              ...ACCENT_SELECTION_STYLE,
                              boxShadow: '0 8px 18px -10px color-mix(in srgb, var(--accent-color) 45%, transparent)'
                            } : undefined}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-stone-400">循环规则与分配日期、截止日期互斥。开启循环后会自动清空这两个日期。</p>

                    {recurrenceFrequency !== 'none' && (
                      <div className="space-y-4 pt-1 animate-in slide-in-from-top-2 fade-in">
                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-1.5">
                            <label className="text-[11px] text-stone-400 font-medium">开始日期</label>
                            <button
                              type="button"
                              onClick={() => setActiveDatePicker('recurrenceStartDate')}
                              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left text-sm text-stone-700 transition-colors hover:border-stone-300"
                            >
                              {formatDateFieldValue(recurrenceStartDate)}
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] text-stone-400 font-medium">结束日期</label>
                            <button
                              type="button"
                              onClick={() => setActiveDatePicker('recurrenceEndDate')}
                              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left text-sm text-stone-700 transition-colors hover:border-stone-300"
                            >
                              {formatDateFieldValue(recurrenceEndDate)}
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] text-stone-400 font-medium">周期</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={recurrenceIntervalInput}
                              onChange={(e) => setRecurrenceIntervalInput(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                              className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 text-stone-700 text-sm outline-none focus:border-stone-400 transition-colors"
                            />
                          </div>
                        </div>

                        {recurrenceFrequency === 'weekly' && (
                          <div className="space-y-2">
                            <label className="text-[11px] text-stone-400 font-medium">每周日期</label>
                            <div className="grid grid-cols-7 gap-2">
                              {WEEKDAY_OPTIONS.map((weekday) => {
                                const isSelected = recurrenceWeekdays.includes(weekday.value);
                                return (
                                  <button
                                    key={weekday.value}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => toggleRecurrenceWeekday(weekday.value)}
                                    className={`rounded-xl px-0 py-2 text-xs font-bold border transition-colors ${
                                      isSelected
                                        ? 'text-white'
                                        : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
                                    }`}
                                    style={isSelected ? {
                                      ...ACCENT_SELECTION_STYLE,
                                      boxShadow: '0 8px 18px -10px color-mix(in srgb, var(--accent-color) 45%, transparent)'
                                    } : undefined}
                                  >
                                    {weekday.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {recurrenceFrequency === 'monthly' && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] text-stone-400 font-medium">每月日期（多天用空格隔开）</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={recurrenceMonthDaysInput}
                              onChange={(e) => setRecurrenceMonthDaysInput(normalizeMonthlyDayInput(e.target.value))}
                              placeholder="例如 1 15 31"
                              className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 text-stone-700 text-sm outline-none focus:border-stone-400 transition-colors"
                            />
                            {parsedRecurrenceMonthDays.includes(31) && (
                              <MonthEndFallbackToggle
                                checked={recurrenceFallbackToMonthEnd}
                                onCheckedChange={setRecurrenceFallbackToMonthEnd}
                              />
                            )}
                          </div>
                        )}

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs text-stone-400 font-medium flex items-center gap-1.5">
                              <CalendarDays size={12} />
                              Skip Date
                            </label>
                            {skipDates.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSkipDates([])}
                                className="text-[10px] text-stone-400 hover:text-stone-600 transition-colors"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveDatePicker('skipDates')}
                            className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-left text-sm text-stone-700 transition-colors hover:border-stone-300 hover:bg-white"
                          >
                            {skipDates.length > 0 ? `${skipDates.length} dates selected` : 'Select dates to skip'}
                          </button>
                          {skipDates.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {skipDates.map((dateKey) => (
                                <button
                                  key={dateKey}
                                  type="button"
                                  onClick={() => setSkipDates((previous) => previous.filter((value) => value !== dateKey))}
                                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
                                >
                                  <span>{formatDateFieldValue(dateKey)}</span>
                                  <X size={12} />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 border-t border-stone-100 pt-4">
                          <button
                            type="button"
                            aria-pressed={recurringPlanEnabled}
                            onClick={() => setRecurringPlanEnabled((previous) => !previous)}
                            className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-stone-300"
                          >
                            <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-stone-600">
                              <CalendarDays size={12} className="text-stone-400" />
                              <span className="truncate">自动排入时间轴</span>
                            </span>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[0.35rem] border transition-colors ${
                                recurringPlanEnabled
                                  ? 'text-white'
                                  : 'border-stone-300 bg-white text-transparent'
                              }`}
                              style={recurringPlanEnabled ? ACCENT_SELECTION_STYLE : undefined}
                            >
                              <Check size={10} strokeWidth={3} />
                            </span>
                          </button>

                          {recurringPlanEnabled && (
                            <div className="grid gap-3 md:grid-cols-3">
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-medium text-stone-400">开始时间</label>
                                <input
                                  type="time"
                                  value={recurringPlanStartTime}
                                  onChange={(event) => setRecurringPlanStartTime(event.target.value)}
                                  className={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-stone-700 outline-none transition-colors focus:border-stone-400 ${
                                    isRecurringPlanTimeInvalid ? 'border-red-200' : 'border-stone-200'
                                  }`}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-medium text-stone-400">结束时间</label>
                                <input
                                  type="time"
                                  value={recurringPlanEndTime}
                                  onChange={(event) => setRecurringPlanEndTime(event.target.value)}
                                  className={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-stone-700 outline-none transition-colors focus:border-stone-400 ${
                                    isRecurringPlanTimeInvalid ? 'border-red-200' : 'border-stone-200'
                                  }`}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-medium text-stone-400">往后周期</label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={recurringPlanHorizonInput}
                                  onChange={(event) => setRecurringPlanHorizonInput(event.target.value.replace(/[^\d]/g, '').slice(0, 2))}
                                  onBlur={() => setRecurringPlanHorizonInput(String(normalizeRecurringPlanHorizonCount(recurringPlanHorizonInput)))}
                                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none transition-colors focus:border-stone-400"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>


            {initialTodo && onDelete && (
              <button onClick={handleDelete} className="w-full py-4 text-red-500 font-bold text-sm hover:bg-red-50 rounded-xl transition-colors">
                删除待办
              </button>
            )}
          </div>
        )}

        {activeTab === '子任务' && (
          <div className="space-y-8 animate-in slide-in-from-left-4 fade-in">
            {parentTodo && (
              <section className="border-b border-stone-200/80 pb-6">
                <div className="mb-4">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.28em] text-stone-400">主任务</h3>
                  <p className="mt-2 text-sm leading-6 text-stone-500">当前子任务会实时继承主任务的分类、关联活动和领域。</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenLinkedTodo(parentTodo)}
                  className="group flex w-full items-start justify-between gap-4 py-2 text-left transition-colors hover:text-stone-900"
                >
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-stone-700 transition-colors group-hover:text-stone-900"><PrivacyText>{parentTodo.title}</PrivacyText></div>
                    <div className="mt-1 text-[11px] tracking-[0.12em] text-stone-400">
                      {parentTodo.scheduledDate ? `安排 ${formatDateFieldValue(parentTodo.scheduledDate)}` : '主任务未设置安排日期'}
                    </div>
                  </div>
                  <ChevronRight size={14} className="mt-1 shrink-0 text-stone-300 transition-colors group-hover:text-stone-500" />
                </button>
              </section>
            )}

            {initialTodo && !isSubtask && !isQuickReminder && (
              <section>
                <div className="mb-4 flex items-end justify-between gap-4">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.28em] text-stone-400">子任务</h3>
                    <p className="mt-2 text-sm text-stone-500">{completedChildTodoCount}/{childTodoCount} 已完成</p>
                  </div>
                  <button
                    type="button"
                    onClick={openInlineSubtaskComposer}
                    className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 transition-colors hover:text-stone-900"
                  >
                    <Plus size={12} />
                    <span>添加子任务</span>
                  </button>
                </div>

                {isInlineSubtaskComposerOpen && (
                  <div className="border-t border-stone-200/80 py-4">
                    <div className="flex items-start gap-3">
                      <input
                        ref={inlineSubtaskTitleInputRef}
                        type="text"
                        value={inlineSubtaskTitle}
                        onChange={(event) => setInlineSubtaskTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            handleCreateInlineSubtask();
                          }
                        }}
                        placeholder="输入子任务标题，回车可直接保存"
                        className="min-w-0 flex-1 bg-transparent text-base font-semibold text-stone-800 outline-none placeholder:text-stone-300"
                      />
                      <button
                        type="button"
                        onClick={handleCreateInlineSubtask}
                        className="shrink-0 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 transition-colors hover:text-stone-900"
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        onClick={closeInlineSubtaskComposer}
                        className="shrink-0 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-300 transition-colors hover:text-stone-500"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}

                {childTodos.length > 0 ? (
                  <div className="border-t border-stone-200/80">
                    {childTodos.map((childTodo) => (
                      <div
                        key={childTodo.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpenTodo?.(childTodo)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onOpenTodo?.(childTodo);
                          }
                        }}
                        className="group flex w-full cursor-pointer items-start justify-between gap-4 border-b border-stone-200/70 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
                      >
                        <div className="min-w-0">
                          <div className={`truncate text-base font-semibold transition-colors ${childTodo.isCompleted || childTodo.abandonedAt ? 'text-stone-400 line-through' : 'text-stone-700 group-hover:text-stone-900'}`}>
                            <PrivacyText>{childTodo.title}</PrivacyText>
                          </div>
                          {childTodo.abandonedAt ? (
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-stone-400" aria-label="放弃日期">
                              <Ban size={11} />
                              {formatDateFieldValue(formatDateKey(new Date(childTodo.abandonedAt)))}
                            </div>
                          ) : (childTodo.scheduledDate || childTodo.deadlineDate) && (
                            <div className="mt-1 text-[11px] tracking-[0.12em] text-stone-400">
                              {childTodo.scheduledDate ? `安排 ${formatDateFieldValue(childTodo.scheduledDate)}` : ''}
                              {childTodo.scheduledDate && childTodo.deadlineDate ? ' · ' : ''}
                              {childTodo.deadlineDate ? `截止 ${formatDateFieldValue(childTodo.deadlineDate)}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="ml-3 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSave(setTodoCompletion(childTodo, !childTodo.isCompleted));
                            }}
                            className={`rounded-full p-1 transition-colors ${childTodo.isCompleted ? 'text-stone-900' : 'text-stone-300 hover:text-stone-600'}`}
                          >
                            {childTodo.isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                          </button>
                          <ChevronRight size={14} className="mt-0.5 shrink-0 text-stone-300 transition-colors group-hover:text-stone-500" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-t border-stone-200/80 pt-4 text-sm leading-6 text-stone-400">
                    还没有子任务，可以从这里继续拆分执行项。
                  </div>
                )}
              </section>
            )}

            {!parentTodo && (!initialTodo || isSubtask) && (
              <div className="border-t border-stone-200/80 pt-4 text-sm leading-6 text-stone-400">
                当前没有可展示的层级关系。
              </div>
            )}
          </div>
        )}

        {activeTab === '时间线' && (
          <DetailTimelineCard
            filteredLogs={timelineLinkedLogs}
              displayDate={displayDate}
              onDateChange={setDisplayDate}
              customScale={
                (heatmapMin !== undefined || heatmapMax !== undefined)
                  ? { min: (heatmapMin || 30) * 60, max: (heatmapMax || 240) * 60 }
                  : undefined
              }
              entityInfo={{
                icon: '@',
                name: title || 'Task',
                type: 'other'
              }}
            onEditLog={onEditLog}
            categories={categories}
            todos={timelineTodos}
            enableFocusScore={enableFocusScore}
            enableMoodScore={enableMoodScore}
            progressTracking={isProgress ? {
              isProgress,
              totalAmount: progressSnapshot.totalAmount,
              unitAmount: progressSnapshot.unitAmount,
              completedUnits: progressSnapshot.completedUnits
            } : undefined}
            renderLogMetadata={(log, { collectionNames } = { collectionNames: [] }) => {
              const category = categories?.find(c => c.id === log.categoryId);
              const activity = category?.activities.find(a => a.id === log.activityId);
              const linkedTodo = timelineTodos.find((todo) => todo.id === log.linkedTodoId);
              const isDirectChildLog = Boolean(linkedTodo?.parentTodoId === todoId);

              return (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  {/* Category Tag */}
                  <span className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                    <span className="font-bold text-stone-400">#</span>
                    <IconRenderer icon={category?.icon || ''} uiIcon={category?.uiIcon} className="text-xs" size={12} />
                    <span className="flex items-center">
                      <span>{category?.name}</span>
                      <span className="mx-1 text-stone-300">/</span>
                      <IconRenderer icon={activity?.icon || ''} uiIcon={activity?.uiIcon} className="text-xs" size={12} />
                      <span className="text-stone-500">{activity?.name}</span>
                    </span>
                  </span>

                  {collectionNames.map((collectionName) => (
                    <span key={`${log.id}-collection-${collectionName}`} className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                      <span className="text-stone-400 font-bold">◬</span>
                      <span className="line-clamp-1">{collectionName}</span>
                    </span>
                  ))}

                  {isDirectChildLog && linkedTodo?.title && (
                    <span className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded bg-stone-50/30">
                      @<PrivacyText>{linkedTodo.title}</PrivacyText>
                    </span>
                  )}

                  {/* Scope Tags */}
                  {log.scopeIds && log.scopeIds.length > 0 && log.scopeIds.map(scopeId => {
                    const linkedScope = scopes.find(s => s.id === scopeId);
                    if (linkedScope) {
                      return (
                        <span key={scopeId} className="text-[10px] font-medium text-stone-500 border border-stone-200 px-2 py-0.5 rounded flex items-center gap-1 bg-stone-50/30">
                          <span className="text-stone-400 font-bold">%</span>
                          <IconRenderer icon={linkedScope.icon || '📍'} uiIcon={linkedScope.uiIcon} className="text-xs" />
                          <span>{linkedScope.name}</span>
                        </span>
                      );
                    }
                    return null;
                  })}

                  {/* Progress Increment */}
                  {log.progressIncrement && log.progressIncrement > 0 && (
                    <span className="text-[10px] font-medium border px-2 py-0.5 rounded flex items-center gap-1 btn-template-filled">
                      <TrendingUp size={10} />
                      <span className="font-mono">+{log.progressIncrement}</span>
                    </span>
                  )}
                </div>
              );
            }}
          />
        )}
      </div>

      {reminderField && !isCompleted && !abandonedAt && (reminderField === 'scheduledDate' ? scheduledDate : deadlineDate) && (
        <TodoReminderModal
          key={reminderField}
          field={reminderField}
          date={reminderField === 'scheduledDate' ? scheduledDate : deadlineDate}
          value={effectiveReminders?.[reminderField]}
          onSave={(setting) => setReminders((previous) => {
            const next = { ...previous };
            if (setting) next[reminderField] = setting;
            else delete next[reminderField];
            return Object.keys(next).length ? next : undefined;
          })}
          onClose={() => setReminderField(null)}
        />
      )}
      <TodoDatePickerModal
        isOpen={activeDatePicker !== null}
        title={activeDatePicker === 'skipDates' ? '选择 Skip Date' : resolvedDatePickerTitle}
        value={activeDatePicker === 'skipDates' ? undefined : (resolvedDatePickerValue || undefined)}
        values={activeDatePicker === 'skipDates' ? skipDates : resolvedDatePickerValues}
        mode={activeDatePicker === 'maybeDates' || activeDatePicker === 'skipDates' ? 'multi-date' : 'date'}
        minMultiDate={activeDatePicker === 'skipDates' ? 'today-or-future' : 'future'}
        isDateSelectable={activeDatePicker === 'skipDates' && recurrenceRule
          ? (dateKey) => matchesRecurrenceRule({ ...recurrenceRule, skipDates: [] }, dateKey)
          : undefined}
        onSelect={handleResolvedDatePickerSelect}
        onSelectMultiple={(values) => {
          if (activeDatePicker === 'skipDates') {
            setSkipDates(normalizeSkipDates(values));
            return;
          }

          handleMaybeDatesSelect(values);
        }}
        onClear={activeDatePicker === 'completedDate' || activeDatePicker === 'abandonedDate' ? undefined : () => {
          if (activeDatePicker === 'skipDates') {
            setSkipDates([]);
            return;
          }

          handleResolvedDatePickerClear();
        }}
        onClose={() => setActiveDatePicker(null)}
      />
      {quickDateActions && persistedTodo && (
        <TodoDateQuickActionsModal
          key={`${persistedTodo.id}-${quickDateActions.field}-${quickDateActions.date}`}
          date={quickDateActions.date}
          field={quickDateActions.field}
          todo={{ ...buildTodoPayload(), id: persistedTodo.id }}
          onSavePlan={onLogUpdate}
          reminder={effectiveReminders?.[quickDateActions.field]}
          onSaveReminder={(setting) => setReminders((previous) => {
            const next = { ...(previous || {}) };
            if (setting) next[quickDateActions.field] = setting;
            else delete next[quickDateActions.field];
            return Object.keys(next).length ? next : undefined;
          })}
          onClose={() => setQuickDateActions(null)}
        />
      )}
    </div >
  );
};

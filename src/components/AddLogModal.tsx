/**
 * @file AddLogModal.tsx
 * @updated 2026-11-25: Changes the end shortcut to “到下始” when a later record starts inside the current gap, so a backfill stops at the next activity instead of extending to now.
 * @updated 2026-11-18: Disables record modal entrance motion on desktop to prevent a visible flash over gallery and multi-day views.
 * @updated 2026-11-18: Removes the overlay backdrop blur that popped over gallery images when a record opened.
 * @updated 2026-11-04: Uses an icon-only completion toggle and quick task creation in the todo picker.
 * @updated 2026-10-16: Completes the recurring occurrence on the log start date.
 * @updated 2026-10-11: Settles note positioning after delayed keyboard panning/native scroll and stops correction on manual navigation.
 * @updated 2026-10-10: Aligns note shortcuts near the visible scroll area's top and corrects their position after keyboard viewport changes.
 * @updated 2026-10-09: Adds single inline history-based note completion with Tab and touch acceptance.
 * @updated 2026-10-07: Adds a selection/caret-preserving node bracket shortcut beside the Note heading.
 * @updated 2026-10-07: Adds contextual guidance for node links, the node directory, and common node workflows.
 * @updated 2026-10-06: Shows opt-in node name/alias suggestions directly below the note draft.
 * @updated 2026-10-01: Sends the current record's full attachment list to the shared preview so swiping, download, and deletion stay on the active image.
 * @updated 2026-09-17: Uses an adaptive equal-sided time grid so the start/end inputs and center separator stay horizontally and vertically aligned across modal widths.
 * @updated 2026-09-05: Shows a linked todo's pre-record progress when editing an existing progress log.
 * @updated 2026-09-03: Passes record notes to shared attributes for automatic choice-option matching.
 * @updated 2026-08-27: Expanded the record time tool into split-and-merge with adjacent-record targeting.
 * @updated 2026-08-27: Keeps start/end time shortcuts aligned under their corresponding inputs when split is unavailable.
 * @updated 2026-08-27: Lets the split-and-merge action reserve its own responsive center column without wrapping.
 * @updated 2026-08-26: Added an existing-record time split entry that opens a single-layer split timeline modal.
 * @updated 2026-08-24: Added shared Activity custom attribute fields for backfill and record editing.
 * @updated 2026-07-21: Added dark-mode detail outlines and high-contrast time range slider handles.
 * @input props: initialLog, time ranges, categories, todos, etc.
 * @output Modal Interaction (Save/Delete Log)
 * @pos Component (Modal)
 * @description A complex modal for creating or editing time logs. Handles duration calculation, activity selection, todo association, focus scoring, segmented time entry, and inline note template recommendations.
 * @lastModified 2026-07-11
 * @change Raised the log detail overlay above todo detail overlays so collection-launched todo timelines can open record details as the topmost layer.
 * @change Added multi-image picker uploads for both desktop file selection and mobile gallery selection inside the log/backfill modal, including batch-upload result toasts and input reset handling so the same images can be reselected if needed. Added a one-shot completion-mode toggle beside the associated todo picker so saving a log can also complete the linked unfinished task after the record is stored. Added click-to-focus behavior on the existing Total Time summary so tapping it jumps to the note field, while preserving the original two-line header layout. Auto-advance across hour/minute inputs and continue from start time to end time after segmented time entry. Added direct camera capture functionality using Capacitor Camera plugin and native camera-path persistence fallback for Android photo attachments. Enabled hierarchical todo selection in the backfill picker so subtasks stay nested under collapsed parent tasks.
 * @change Added an inline log-detail `Collection` selector so saved records can join themed collections without opening a separate modal.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { formatDateKey } from '../utils/todoScheduleUtils';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Category, Log, TodoItem, TodoCategory, Scope, AutoLinkRule, Comment } from '../types';
import { X, Trash2, TrendingUp, Plus, Minus, Lightbulb, Check, CheckCircle2, Clock, Camera, Image as ImageIcon, Maximize2, Minimize2, Share2, Scissors } from 'lucide-react';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { TodoAssociation } from '../components/TodoAssociation';
import { TagAssociation } from '../components/TagAssociation';
import { ScopeAssociation } from '../components/ScopeAssociation';
import { FocusScoreSelector } from '../components/FocusScoreSelector';
import { MoodScoreSelector } from '../components/MoodScoreSelector';
import { CommentSection } from '../components/CommentSection';
import { ImagePreviewModal } from './ImagePreviewModal';
import { ReactionPicker, ReactionList } from './ReactionComponents';
import { IconRenderer } from './IconRenderer';
import { RecommendedNoteTemplates } from './RecommendedNoteTemplates';
import { DataCollectionSelector } from './DataCollectionSelector';
import { ActivityAttributeFields } from './ActivityAttributeFields';
import { SplitLogModal } from './SplitLogModal';
import { useLogForm, useTimeCalculation, useImageManager, useSuggestions, LogFormState } from '../hooks';
import { useNoteFocus } from '../hooks/useNoteFocus';
import { useNavigation } from '../contexts/NavigationContext';
import { useToast } from '../contexts/ToastContext';
import { imageService } from '../services/imageService';
import { appendTemplateToNote, getRecommendedNoteTemplates, RecommendedNoteTemplate } from '../utils/noteTemplateUtils';
import { NodeNoteSuggestions } from './NodeNoteSuggestions';
import { NoteAutocompleteTextarea } from './NoteAutocompleteTextarea';
import { FeatureHint } from './FeatureHint';
import { insertNodeBrackets } from '../utils/nodeUtils';
import {
  getTodoProgressDisplayCompletedUnits,
  getTodoProgressSnapshot,
  shouldTodoUseManualProgressInput
} from '../utils/todoProgressUtils';
import { filterAttributeValuesForActivity } from '../utils/activityAttributeUtils';
import { getAdjacentActualLogs, getNextActualLogStartTime } from '../utils/logSplitUtils';
import {
  getCompletionModeTodoId,
  isTodoEligibleForCompletionMode,
  runPrimaryActionWithOptionalTodoCompletion
} from '../utils/todoCompletionModeUtils';

interface AddLogModalProps {
  initialLog?: Log | null;
  initialStartTime?: number;
  initialEndTime?: number;
  prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string };
  onClose: () => void;
  onSave: (log: Log) => void;
  onSplit?: (id: string, splitTime: number) => boolean;
  onMerge?: (sourceLogId: string, targetLogId: string) => boolean;
  onCompleteLinkedTodo?: (todoId: string, occurrenceDateKey?: string) => boolean;
  onCreateTodo?: (todo: TodoItem) => void;

  onDelete?: (id: string) => void;
  onImageRemove?: (logId: string, filename: string) => void;
  categories: Category[];
  onUpdateActivity?: (activity: Category['activities'][number]) => void;
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  scopes: Scope[];
  autoLinkRules?: AutoLinkRule[];
  autoApplyAutoLinkRules?: boolean;
  autoApplyTodoLink?: boolean;
  lastLogEndTime?: number;
  autoFocusNote?: boolean;
  allLogs?: Log[]; // 添加所有日志用于计算上一条记录
}

export const AddLogModal: React.FC<AddLogModalProps> = ({ initialLog, initialStartTime, initialEndTime, prefilledData, onClose, onSave, onSplit, onMerge, onCompleteLinkedTodo, onCreateTodo, onDelete, onImageRemove, categories, onUpdateActivity, todos, todoCategories, scopes, autoLinkRules = [], autoApplyAutoLinkRules = true, autoApplyTodoLink = true, lastLogEndTime, autoFocusNote = true, allLogs = [] }) => {
  // 使用自定义 Hooks 管理状态
  const { setIsShareViewOpen, setSharingLog } = useNavigation();
  const { addToast } = useToast();
  const [logId] = useState(() => initialLog?.id || crypto.randomUUID());
  
  // 草稿保存的key
  const DRAFT_KEY = 'lumostime_addlog_draft';
  
  // 检查是否有草稿（仅在新建模式下，且没有预填充数据时）
  const loadDraft = (): Partial<LogFormState> | null => {
    if (initialLog) return null; // 编辑模式不加载草稿
    if (prefilledData) return null; // 有预填充数据时不加载草稿（避免与场景卡片传递的数据冲突）
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const draft = JSON.parse(saved);
        // 检查草稿是否在24小时内
        if (draft.savedAt && Date.now() - draft.savedAt < 24 * 60 * 60 * 1000) {
          return draft.formState;
        }
      }
    } catch (e) {
      console.error('Failed to load draft:', e);
    }
    return null;
  };
  
  // 保存草稿
  const saveDraft = (state: LogFormState) => {
    if (initialLog) return; // 编辑模式不保存草稿
    if (prefilledData) return; // 有预填充数据时不保存草稿（这是从场景卡片触发的）
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        formState: state,
        savedAt: Date.now()
      }));
    } catch (e) {
      console.error('Failed to save draft:', e);
    }
  };
  
  // 清除草稿
  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (e) {
      console.error('Failed to clear draft:', e);
    }
  };
  
  const { formState, updateField, updateFields, previousLogEndTime } = useLogForm({
    initialLog,
    initialStartTime,
    initialEndTime,
    prefilledData,
    categories,
    todos,
    todoCategories,
    lastLogEndTime,
    allLogs,
    draft: loadDraft() // 传递草稿数据
  });

  // 时间计算
  const timeCalc = useTimeCalculation(
    formState.currentStartTime,
    formState.currentEndTime,
    formState.trackStartTime,
    formState.trackEndTime
  );

  // 图片管理
  const imageManager = useImageManager(formState.images);

  // 建议系统
  const suggestions = useSuggestions(
    formState.linkedTodoId,
    formState.note,
    formState.selectedActivityId,
    formState.scopeIds,
    categories,
    todos,
    scopes,
    autoLinkRules
  );
  const linkedTodo = useMemo(
    () => todos.find((todo) => todo.id === formState.linkedTodoId),
    [formState.linkedTodoId, todos]
  );
  const canUseManualProgressIncrement = useMemo(
    () => shouldTodoUseManualProgressInput(linkedTodo, todos),
    [linkedTodo, todos]
  );
  const selectedActivity = useMemo(() => categories
    .flatMap((category) => category.activities)
    .find((activity) => activity.id === formState.selectedActivityId), [categories, formState.selectedActivityId]);
  const mergeNeighbors = useMemo(
    () => initialLog ? getAdjacentActualLogs(allLogs, initialLog.id) : { previousLog: null, nextLog: null },
    [allLogs, initialLog]
  );
  const nextLogStartTime = useMemo(
    () => getNextActualLogStartTime(
      allLogs,
      formState.currentStartTime,
      formState.trackEndTime,
      initialLog?.id
    ),
    [allLogs, formState.currentStartTime, formState.trackEndTime, initialLog]
  );

  // UI 状态
  const [isNoteExpanded, setIsNoteExpanded] = useState(false);
  const [isDraggingStart, setIsDraggingStart] = useState(false);
  const [isDraggingEnd, setIsDraggingEnd] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [completeLinkedTodoOnSave, setCompleteLinkedTodoOnSave] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);

  // Refs
  const sliderRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const noteBracketCaretRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endHourInputRef = useRef<HTMLInputElement>(null);
  const startMinuteInputRef = useRef<HTMLInputElement>(null);
  const endMinuteInputRef = useRef<HTMLInputElement>(null);

  const focusNoteInput = useNoteFocus(noteRef, scrollContainerRef);

  useLayoutEffect(() => {
    const caret = noteBracketCaretRef.current;
    const element = noteRef.current;
    if (caret === null || !element) return;
    noteBracketCaretRef.current = null;
    element.focus({ preventScroll: true });
    element.setSelectionRange(caret, caret);
  }, [formState.note]);
  
  // 跟踪已自动应用的规则，避免重复应用
  const autoAppliedRulesRef = useRef<Set<string>>(new Set());
  
  // 检查是否有草稿
  useEffect(() => {
    if (!initialLog && !prefilledData) {
      try {
        const saved = localStorage.getItem(DRAFT_KEY);
        setHasDraft(!!saved);
      } catch (e) {
        setHasDraft(false);
      }
    }
  }, [initialLog, prefilledData]);

  // Auto-focus note on new log
  useEffect(() => {
    if (!initialLog && noteRef.current && autoFocusNote) {
      const timer = window.setTimeout(focusNoteInput, 400);
      return () => window.clearTimeout(timer);
    }
  }, [initialLog, autoFocusNote, focusNoteInput]);

  useEffect(() => {
    if (!canUseManualProgressIncrement && formState.progressIncrement !== 0) {
      updateField('progressIncrement', 0);
    }
  }, [canUseManualProgressIncrement, formState.progressIncrement, updateField]);

  useEffect(() => {
    if (!isTodoEligibleForCompletionMode(linkedTodo) && completeLinkedTodoOnSave) {
      setCompleteLinkedTodoOnSave(false);
    }
  }, [completeLinkedTodoOnSave, linkedTodo]);

  // 同步图片状态到 formState
  useEffect(() => {
    if (imageManager.images !== formState.images) {
      updateField('images', imageManager.images);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageManager.images]); // 只依赖 imageManager.images，避免循环

  // 自动应用规则（如果开关开启）
  useEffect(() => {
    if (suggestions.scopes.length > 0) {
      const currentScopeIds = formState.scopeIds || [];
      const scopesToAdd = suggestions.scopes
        .filter(s => {
          // 检查是否已经在当前scopeIds中
          if (currentScopeIds.includes(s.id)) return false;
          
          // 自动应用"自动规则"类型的建议（如果开关开启）
          if (s.reason === '自动规则' && autoApplyAutoLinkRules) {
            const ruleKey = `${formState.selectedActivityId}-${s.id}`;
            if (autoAppliedRulesRef.current.has(ruleKey)) return false;
            return true;
          }
          
          // 自动应用"关联待办"类型的建议（如果开关开启）
          if (s.reason === '关联待办' && autoApplyTodoLink) {
            const todoKey = `todo-scope-${formState.linkedTodoId}-${s.id}`;
            if (autoAppliedRulesRef.current.has(todoKey)) return false;
            return true;
          }
          
          return false;
        })
        .map(s => s.id);
      
      if (scopesToAdd.length > 0) {
        // 标记这些规则已经应用
        suggestions.scopes.forEach(s => {
          if (scopesToAdd.includes(s.id)) {
            if (s.reason === '自动规则') {
              const ruleKey = `${formState.selectedActivityId}-${s.id}`;
              autoAppliedRulesRef.current.add(ruleKey);
            } else if (s.reason === '关联待办') {
              const todoKey = `todo-scope-${formState.linkedTodoId}-${s.id}`;
              autoAppliedRulesRef.current.add(todoKey);
            }
          }
        });
        updateField('scopeIds', [...currentScopeIds, ...scopesToAdd]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestions.scopes, autoApplyAutoLinkRules, autoApplyTodoLink, formState.linkedTodoId]); // 添加 autoApplyTodoLink 和 linkedTodoId 依赖
  
  // 自动应用待办关联的标签（如果开关开启）
  useEffect(() => {
    if (autoApplyTodoLink && suggestions.activity && suggestions.activity.reason === '关联待办') {
      // 检查是否已经应用过这个待办的标签建议
      const suggestionKey = `todo-${formState.linkedTodoId}-${suggestions.activity.id}`;
      if (!autoAppliedRulesRef.current.has(suggestionKey)) {
        // 自动应用标签
        updateFields({
          selectedCategoryId: suggestions.activity.categoryId,
          selectedActivityId: suggestions.activity.id
        });
        // 标记已应用
        autoAppliedRulesRef.current.add(suggestionKey);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestions.activity, autoApplyTodoLink, formState.linkedTodoId]); // 只在建议变化时触发

  // 事件处理函数
  const handleTimeInput = (type: 'start' | 'end', field: 'h' | 'm', value: number) => {
    const newTime = timeCalc.createTimeFromInput(
      type === 'start' ? formState.currentStartTime : formState.currentEndTime,
      field,
      value
    );
    updateField(type === 'start' ? 'currentStartTime' : 'currentEndTime', newTime);
  };

  const focusTimeInput = (inputRef: React.RefObject<HTMLInputElement | null>) => {
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  };

  const handleSegmentedTimeChange = (type: 'start' | 'end', field: 'h' | 'm', rawValue: string) => {
    const normalizedDigits = rawValue.replace(/\D/g, '').slice(-2);
    if (normalizedDigits === '') return;

    const num = parseInt(normalizedDigits, 10);
    if (Number.isNaN(num)) return;

    handleTimeInput(type, field, num);

    if (normalizedDigits.length !== 2) return;

    if (field === 'h') {
      focusTimeInput(type === 'start' ? startMinuteInputRef : endMinuteInputRef);
      return;
    }

    if (type === 'start') {
      focusTimeInput(endHourInputRef);
    }
  };

  const handleInsertNodeBrackets = () => {
    const element = noteRef.current;
    if (!element) return;
    const result = insertNodeBrackets(formState.note, element.selectionStart, element.selectionEnd);
    if (result.text === formState.note) {
      element.focus({ preventScroll: true });
      element.setSelectionRange(result.caret, result.caret);
      return;
    }
    noteBracketCaretRef.current = result.caret;
    updateField('note', result.text);
  };

  const handleSetStartToNow = () => {
    const now = timeCalc.setToNow('start', formState.currentStartTime);
    updateField('currentStartTime', now);
  };

  const handleSetEndToNow = () => {
    const now = timeCalc.setToNow('end', formState.currentStartTime);
    updateField('currentEndTime', now);
  };

  const handleSetEndToNextStart = () => {
    if (nextLogStartTime !== null) {
      updateField('currentEndTime', nextLogStartTime);
      return;
    }
    handleSetEndToNow();
  };

  const handleSetStartToPreviousEnd = () => {
    if (previousLogEndTime) {
      updateField('currentStartTime', previousLogEndTime);
    } else {
      handleSetStartToNow();
    }
  };

  const handleAddImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = Array.from(input.files || []);

    if (files.length === 0) {
      return;
    }

    try {
      const { added, failed } = await imageManager.handleAddImages(files);

      if (added.length === files.length) {
        addToast('success', `已添加 ${added.length} 张图片`);
      } else if (added.length > 0) {
        addToast('warning', `已添加 ${added.length} 张图片，另有 ${failed.length} 张失败`);
      } else {
        addToast('error', '图片上传失败，请重试');
      }
    } finally {
      input.value = '';
    }
  };

  const handleTakePhoto = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const image = await CapCamera.getPhoto({
          quality: 60,                   // 降低压缩质量
          width: 1200,                   // 限制尺寸避免原生系统传输大文件崩溃(TransactionTooLargeException)
          allowEditing: false,
          resultType: CameraResultType.Uri,
          source: CameraSource.Camera
        });

        if (image.path) {
          const filename = await imageService.saveNativeCameraImage(image.path, image.format || 'jpeg');
          updateField('images', [...imageManager.images, filename]);
        } else if (image.webPath) {
          const mimeType = `image/${image.format || 'jpeg'}`;
          // 安全读取缩放后的图片，尺寸足够小，在写入到本地存储时不会突破 IPC 桥接限制
          const response = await fetch(image.webPath);
          const blob = await response.blob();
          
          if (blob.size === 0) {
              throw new Error("相片数据为空");
          }
          
          const file = new File([blob], `camera_${Date.now()}.${image.format || 'jpg'}`, { type: mimeType });
          await imageManager.handleAddImage(file);
        } else {
          addToast('error', '未获取到相片路径');
        }
      } else {
        addToast('warning', '相机功能目前仅在手机端可用');
      }
    } catch (err: any) {
      console.error('Failed to take photo', err);
      // 如果不是用户主动取消拍照，显示报错
      if (err.message && !err.message.includes('User cancelled')) {
        addToast('error', `相机调用失败: ${err.message}`);
      }
    }
  };

  const handleDeleteImage = async (filename: string) => {
    await imageManager.handleDeleteImage(filename);
    if (initialLog && onImageRemove) {
      onImageRemove(initialLog.id, filename);
    }
  };

  const handleAddComment = (content: string) => {
    const newComment: Comment = {
      id: crypto.randomUUID(),
      content,
      createdAt: Date.now()
    };
    updateField('comments', [...formState.comments, newComment]);
  };

  const handleEditComment = (commentId: string, content: string) => {
    updateField('comments', formState.comments.map(comment =>
      comment.id === commentId ? { ...comment, content } : comment
    ));
  };

  const handleDeleteComment = (commentId: string) => {
    updateField('comments', formState.comments.filter(c => c.id !== commentId));
  };

  const handleToggleReaction = (emoji: string) => {
    const reactions = formState.reactions;
    if (reactions.includes(emoji)) {
      updateField('reactions', reactions.filter(r => r !== emoji));
    } else {
      updateField('reactions', [...reactions, emoji]);
    }
  };

  const handleAcceptActivity = () => {
    if (suggestions.activity) {
      updateFields({
        selectedCategoryId: suggestions.activity.categoryId,
        selectedActivityId: suggestions.activity.id
      });
    }
  };

  const handleAcceptScope = (scopeId: string) => {
    const currentScopeIds = formState.scopeIds || [];
    if (!currentScopeIds.includes(scopeId)) {
      updateField('scopeIds', [...currentScopeIds, scopeId]);
    }
  };

  const handleSave = () => {
    const duration = (formState.currentEndTime - formState.currentStartTime) / 1000;
    if (duration <= 0) return;

    const newLog: Log = {
      id: logId,
      categoryId: formState.selectedCategoryId,
      activityId: formState.selectedActivityId,
      startTime: formState.currentStartTime,
      endTime: formState.currentEndTime,
      duration: duration,
      note: formState.note.trim(),
      attributeValues: formState.attributeValues.length > 0 ? formState.attributeValues : undefined,
      linkedTodoId: formState.linkedTodoId,
      progressIncrement: canUseManualProgressIncrement && formState.progressIncrement ? formState.progressIncrement : undefined,
      focusScore: formState.focusScore,
      moodScore: formState.moodScore,
      scopeIds: formState.scopeIds,
      images: imageManager.images,
      comments: formState.comments.length > 0 ? formState.comments : undefined,
      reactions: formState.reactions.length > 0 ? formState.reactions : undefined,
    };
    
    // 保存成功后清除草稿
    clearDraft();
    
    const linkedTodoIdToComplete = getCompletionModeTodoId(completeLinkedTodoOnSave, linkedTodo);
    const submitResult = runPrimaryActionWithOptionalTodoCompletion({
      runPrimaryAction: () => onSave(newLog),
      linkedTodoId: linkedTodoIdToComplete,
      completeLinkedTodo: onCompleteLinkedTodo,
      occurrenceDateKey: linkedTodo?.recurrenceRule ? formatDateKey(new Date(newLog.startTime)) : undefined
    });

    if (submitResult.attemptedTodoCompletion && !submitResult.todoCompletionSucceeded) {
      addToast('warning', '记录已保存，但关联待办未完成');
    }
  };
  
  // 在关闭时保存草稿（如果有内容）
  const handleClose = () => {
    // 检查是否有值得保存的内容
    const hasContent = 
      formState.note.trim() ||
      formState.attributeValues.length > 0 ||
      formState.linkedTodoId ||
      formState.progressIncrement > 0 ||
      formState.focusScore !== undefined ||
      formState.moodScore !== undefined ||
      (formState.scopeIds && formState.scopeIds.length > 0) ||
      formState.images.length > 0 ||
      formState.comments.length > 0 ||
      formState.reactions.length > 0;
    
    if (hasContent && !initialLog) {
      // 只在新建模式下保存草稿
      saveDraft(formState);
    }
    
    onClose();
  };
  
  // 清除草稿并重置表单
  const handleClearDraft = () => {
    clearDraft();
    setHasDraft(false);
    
    // 重置表单到初始状态
    const defaultCategory = categories[0];
    const now = Date.now();
    const startTime = lastLogEndTime || now - 60 * 60 * 1000;
    
    updateFields({
      selectedCategoryId: defaultCategory?.id || '',
      selectedActivityId: '', // 不默认选中任何活动
      attributeValues: [],
      note: '',
      linkedTodoId: undefined,
      progressIncrement: 0,
      focusScore: undefined,
      moodScore: undefined,
      scopeIds: undefined,
      images: [],
      comments: [],
      reactions: [],
      currentStartTime: startTime,
      currentEndTime: now,
    });
  };

  const handleDelete = () => {
    if (initialLog && onDelete) {
      onDelete(initialLog.id);
    }
  };

  // 滑块拖动逻辑
  const handleDragUpdate = (clientX: number) => {
    if (!sliderRef.current) return;
    
    const rect = sliderRef.current.getBoundingClientRect();
    const newTime = timeCalc.calculateTimeFromClientX(clientX, rect);
    if (newTime === null) return;

    if (isDraggingStart) {
      if (newTime > formState.currentEndTime) {
        updateField('currentStartTime', formState.currentEndTime);
      } else if (newTime < formState.trackStartTime) {
        updateField('currentStartTime', formState.trackStartTime);
      } else {
        updateField('currentStartTime', newTime);
      }
    } else if (isDraggingEnd) {
      if (newTime < formState.currentStartTime) {
        updateField('currentEndTime', formState.currentStartTime);
      } else if (newTime > formState.trackEndTime) {
        updateField('currentEndTime', formState.trackEndTime);
      } else {
        updateField('currentEndTime', newTime);
      }
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    handleDragUpdate(e.clientX);
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 0) {
      handleDragUpdate(e.touches[0].clientX);
    }
  };

  const handleMouseUp = () => {
    setIsDraggingStart(false);
    setIsDraggingEnd(false);
  };

  useEffect(() => {
    if (isDraggingStart || isDraggingEnd) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDraggingStart, isDraggingEnd, formState.currentStartTime, formState.currentEndTime, formState.trackStartTime, formState.trackEndTime]);

  // Derived values
  const recommendedNoteTemplates = useMemo(() => getRecommendedNoteTemplates({
    categories,
    scopes,
    todos,
    selectedCategoryId: formState.selectedCategoryId,
    selectedActivityId: formState.selectedActivityId,
    selectedScopeIds: formState.scopeIds,
    linkedTodoId: formState.linkedTodoId
  }), [
    categories,
    scopes,
    todos,
    formState.selectedCategoryId,
    formState.selectedActivityId,
    formState.scopeIds,
    formState.linkedTodoId
  ]);
  const hasSuggestions = suggestions.activity || suggestions.scopes.length > 0;
  const handleApplyNoteTemplate = (template: RecommendedNoteTemplate) => {
    updateField('note', appendTemplateToNote(formState.note, template.content));
    focusNoteInput();
  };

  const handleConfirmSplit = (splitTime: number) => {
    if (initialLog && onSplit?.(initialLog.id, splitTime)) {
      setIsSplitModalOpen(false);
    }
  };

  const getLogActivityLabel = (log: Log) => categories
    .flatMap((category) => category.activities)
    .find((activity) => activity.id === log.activityId)?.name || log.note || '未命名活动';

  if (isSplitModalOpen && initialLog) {
    return (
      <SplitLogModal
        log={initialLog}
        previousLog={mergeNeighbors.previousLog}
        nextLog={mergeNeighbors.nextLog}
        getLogLabel={getLogActivityLabel}
        onClose={handleClose}
        onConfirm={handleConfirmSplit}
        onMerge={(targetLog) => onMerge?.(initialLog.id, targetLog.id) === true}
      />
    );
  }

  return (
    <div
      className="record-detail-modal-backdrop fixed inset-0 z-[220] flex items-end md:items-center justify-center bg-stone-900/40 animate-fadeIn pb-[env(safe-area-inset-bottom)]"
      onClick={handleClose}
    >
      {/* Modal Content - Bottom Sheet on Mobile, Center on Desktop */}
      <div
        className="record-detail-modal w-full h-[85vh] md:h-auto md:max-h-[85vh] md:max-w-2xl bg-[#faf9f6] rounded-t-[2rem] md:rounded-3xl shadow-2xl flex flex-col overflow-hidden relative animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >

        {/* Header */}
        <div className="record-detail-modal-header flex items-center justify-between p-6 border-b border-stone-100 bg-white/50">
          <button onClick={handleClose} className="p-2 -ml-2 hover:bg-stone-100 rounded-full text-stone-500 transition-colors">
            <X size={24} />
          </button>
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase tracking-widest text-stone-400 font-bold mb-1" onClick={focusNoteInput}>Total Time</span>
            <span className="text-2xl font-bold text-stone-900 tabular-nums font-mono" onClick={focusNoteInput}>{timeCalc.durationDisplay}</span>
            {!initialLog && hasDraft && (
              <button
                type="button"
                onClick={handleClearDraft}
                className="mt-1 text-[10px] text-stone-400 hover:text-red-500 transition-colors"
                title="清除草稿并重置表单"
              >
                清除草稿
              </button>
            )}
          </div>
          <div className="w-10 flex justify-end">
            <button
              onClick={handleSave}
              className="p-2 -mr-2 rounded-full transition-colors"
              style={{ color: 'var(--accent-color)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Check size={20} strokeWidth={2.5} />
            </button>
          </div>
        </div>

        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-8 no-scrollbar pb-60">

          {/* Time Input & Slider */}
          <div className="space-y-6">
            {/* Manual Inputs */}
            <div className="mx-auto grid w-full max-w-[42rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 max-[400px]:gap-x-2">
              <div className="col-start-1 row-start-1 flex flex-col items-center">
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-1">Start</span>
                <div className="flex items-center bg-white rounded-xl border border-stone-200 px-3 py-2 shadow-sm max-[400px]:px-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={String(timeCalc.startHM.h).padStart(2, '0')}
                    onChange={e => handleSegmentedTimeChange('start', 'h', e.target.value)}
                    onBlur={e => {
                      const val = e.target.value;
                      if (val === '') handleTimeInput('start', 'h', 0);
                    }}
                    onFocus={e => e.target.select()}
                    className="w-8 text-center text-xl font-mono font-bold text-stone-800 outline-none bg-transparent"
                  />
                  <span className="text-stone-300 mx-1">:</span>
                  <input
                    ref={startMinuteInputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={String(timeCalc.startHM.m).padStart(2, '0')}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '') return; // 允许清空
                      const num = parseInt(val);
                      if (!isNaN(num)) handleSegmentedTimeChange('start', 'm', val);
                    }}
                    onBlur={e => {
                      const val = e.target.value;
                      if (val === '') handleTimeInput('start', 'm', 0);
                    }}
                    onFocus={e => e.target.select()}
                    className="w-8 text-center text-xl font-mono font-bold text-stone-800 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div className="col-start-2 row-start-1 mt-6 h-px w-8 justify-self-center bg-stone-300" />

              <div className="col-start-3 row-start-1 flex flex-col items-center">
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-1">End</span>
                <div className="flex items-center bg-white rounded-xl border border-stone-200 px-3 py-2 shadow-sm max-[400px]:px-2">
                  <input
                    ref={endHourInputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={String(timeCalc.endHM.h).padStart(2, '0')}
                    onChange={e => handleSegmentedTimeChange('end', 'h', e.target.value)}
                    onBlur={e => {
                      const val = e.target.value;
                      if (val === '') handleTimeInput('end', 'h', 0);
                    }}
                    onFocus={e => e.target.select()}
                    className="w-8 text-center text-xl font-mono font-bold text-stone-800 outline-none bg-transparent"
                  />
                  <span className="text-stone-300 mx-1">:</span>
                  <input
                    ref={endMinuteInputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={String(timeCalc.endHM.m).padStart(2, '0')}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '') return; // 允许清空
                      const num = parseInt(val);
                      if (!isNaN(num)) handleSegmentedTimeChange('end', 'm', val);
                    }}
                    onBlur={e => {
                      const val = e.target.value;
                      if (val === '') handleTimeInput('end', 'm', 0);
                    }}
                    onFocus={e => e.target.select()}
                    className="w-8 text-center text-xl font-mono font-bold text-stone-800 outline-none bg-transparent"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleSetStartToPreviousEnd}
                className="col-start-1 row-start-2 flex justify-self-center items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 active:scale-95"
                title="设置开始时间为上一条记录的结束时间"
              >
                <Clock size={12} />
                <span>到上尾</span>
              </button>
              {initialLog && (onSplit || onMerge) && (
                <button
                  type="button"
                  onClick={() => setIsSplitModalOpen(true)}
                  className="col-start-2 row-start-2 flex justify-self-center items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 active:scale-95"
                  title="拆分记录或合并到相邻记录"
                >
                  <Scissors size={12} />
                  <span>拆合</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSetEndToNextStart}
                className="col-start-3 row-start-2 flex justify-self-center items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 active:scale-95"
                title={nextLogStartTime !== null ? '设置结束时间为下一个活动的开始时间' : '设置结束时间为当前时间'}
              >
                <Clock size={12} />
                <span>{nextLogStartTime !== null ? '到下始' : '到现在'}</span>
              </button>
            </div>

            {/* Slider (Dual Handle) */}
            <div className="px-2 pt-4 pb-2">
              <div
                ref={sliderRef}
                className="log-time-slider relative h-2 bg-stone-200 rounded-full w-full touch-none"
              >
                {/* Track Fill */}
                <div
                  className="absolute top-0 h-full opacity-20 rounded-full"
                  style={{ 
                    left: `${timeCalc.startPercent}%`, 
                    width: `${timeCalc.endPercent - timeCalc.startPercent}%`,
                    backgroundColor: 'var(--accent-color)'
                  }}
                />

                {/* Left Handle */}
                <div
                  onMouseDown={() => setIsDraggingStart(true)}
                  onTouchStart={(e) => { e.stopPropagation(); setIsDraggingStart(true); }}
                  className="log-time-slider-handle absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-2 rounded-full z-10 flex items-center justify-center hover:scale-110 transition-transform cursor-grab active:cursor-grabbing"
                  style={{ 
                    left: `calc(${timeCalc.startPercent}% - 12px)`,
                    borderColor: 'var(--accent-color)'
                  }}
                >
                  <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-color)' }} />
                </div>

                {/* Right Handle */}
                <div
                  onMouseDown={() => setIsDraggingEnd(true)}
                  onTouchStart={(e) => { e.stopPropagation(); setIsDraggingEnd(true); }}
                  className="log-time-slider-handle absolute top-1/2 -translate-y-1/2 w-6 h-6 border-2 rounded-full z-10 flex items-center justify-center hover:scale-110 transition-transform cursor-grab active:cursor-grabbing"
                  style={{ 
                    left: `calc(${timeCalc.endPercent}% - 12px)`,
                    backgroundColor: 'var(--accent-color)',
                    borderColor: 'var(--accent-color)'
                  }}
                >
                  <div className="w-1.5 h-1.5 bg-white rounded-full" />
                </div>
              </div>
              <div className="flex justify-between mt-2 text-[10px] text-stone-400 font-mono">
                <span>{new Date(formState.trackStartTime).getHours()}:{String(new Date(formState.trackStartTime).getMinutes()).padStart(2, '0')}</span>
                <span>Max: {Math.floor(timeCalc.trackDuration / 1000 / 60)}m</span>
                <span>{new Date(formState.trackEndTime).getHours()}:{String(new Date(formState.trackEndTime).getMinutes()).padStart(2, '0')}</span>
              </div>
            </div>
          </div>

          {/* Activity Selection (Grid) */}
          <TagAssociation
            categories={categories}
            selectedCategoryId={formState.selectedCategoryId}
            selectedActivityId={formState.selectedActivityId}
            onCategorySelect={(id) => updateFields({
              selectedCategoryId: id,
              selectedActivityId: '',
              attributeValues: []
            })}
            onActivitySelect={(id) => {
              const nextCategory = categories.find((category) => category.activities.some((activity) => activity.id === id));
              const nextActivity = nextCategory?.activities.find((activity) => activity.id === id);
              updateFields({
                selectedActivityId: id,
                selectedCategoryId: nextCategory?.id || formState.selectedCategoryId,
                attributeValues: filterAttributeValuesForActivity(formState.attributeValues, nextActivity)
              });
            }}
          />

          <ActivityAttributeFields
            activity={selectedActivity}
            values={formState.attributeValues}
            onChange={(attributeValues) => updateField('attributeValues', attributeValues)}
            onActivityChange={onUpdateActivity}
            usageLogs={allLogs}
            includeReferencedArchived={Boolean(initialLog)}
            note={formState.note}
          />

          {/* Todo Association with Embedded Progress */}
          <div className="space-y-0">
            <TodoAssociation
              todos={todos}
              todoCategories={todoCategories}
              categories={categories}
              onCreateTodo={onCreateTodo}
              linkedTodoId={formState.linkedTodoId}
              headerActions={(
                <button
                  type="button"
                  onClick={() => {
                    if (!isTodoEligibleForCompletionMode(linkedTodo)) {
                      return;
                    }
                    setCompleteLinkedTodoOnSave((current) => !current);
                  }}
                  disabled={!isTodoEligibleForCompletionMode(linkedTodo)}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400 ${
                    isTodoEligibleForCompletionMode(linkedTodo)
                      ? completeLinkedTodoOnSave
                        ? 'text-stone-900'
                        : 'bg-stone-100 text-stone-500 hover:bg-stone-200/80 hover:text-stone-700'
                      : 'bg-stone-100 text-stone-300 cursor-not-allowed'
                  }`}
                  style={completeLinkedTodoOnSave && isTodoEligibleForCompletionMode(linkedTodo)
                    ? {
                        color: 'var(--accent-color)',
                        backgroundColor: 'color-mix(in srgb, var(--accent-color) 12%, white)'
                      }
                    : undefined}
                  aria-pressed={completeLinkedTodoOnSave}
                  aria-label="完成模式"
                  title={isTodoEligibleForCompletionMode(linkedTodo) ? '提交时同时完成关联待办' : '请选择一个未完成待办'}
                >
                  <CheckCircle2 size={16} className={completeLinkedTodoOnSave ? 'fill-current' : ''} />
                </button>
              )}
              enableHierarchy={true}
              onChange={(id) => {
                updateFields({
                  linkedTodoId: id,
                  progressIncrement: 0
                });
              }}
              renderExtraContent={(tId) => {
                const t = todos.find(x => x.id === tId);
                const progress = getTodoProgressSnapshot(t, todos);
                if (!progress.supportsManualEntry) return null;
                const displayCompletedUnits = getTodoProgressDisplayCompletedUnits(
                  progress.completedUnits,
                  tId,
                  initialLog
                );
                return (
                  <div className="pt-0 flex items-center justify-between animate-in slide-in-from-top-2">
                    {/* Left: Label + Stats */}
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-stone-400">P.</span>
                      <div className="flex items-center gap-1.5 text-[10px] text-stone-400 px-2 py-1 rounded-md border border-stone-100 bg-stone-50">
                        <TrendingUp size={10} />
                        <span className="font-mono">
                          {displayCompletedUnits}
                          {" / "}{progress.totalAmount}
                        </span>
                      </div>
                    </div>

                    {/* Right: Controls */}
                    <div className="flex items-center rounded-lg p-0.5 scale-90 origin-right">
                      <button
                        onClick={() => updateField('progressIncrement', Math.max(0, formState.progressIncrement - 1))}
                        className="w-8 h-8 flex items-center justify-center text-stone-400 hover:text-stone-600 hover:bg-stone-100/50 rounded-md transition-colors active:scale-95"
                      >
                        <Minus size={16} />
                      </button>
                      <div className="flex items-center justify-center min-w-[40px]">
                        {formState.progressIncrement > 0 && <span className="text-xs font-bold text-stone-800 mr-0.5">+</span>}
                        <input
                          type="number"
                          min={0}
                          value={formState.progressIncrement}
                          onChange={(e) => updateField('progressIncrement', Math.max(0, parseInt(e.target.value) || 0))}
                          className={`w-8 text-left text-sm font-bold tabular-nums bg-transparent outline-none p-0 border-none focus:ring-0 ${formState.progressIncrement > 0 ? 'text-stone-800' : 'text-stone-300'}`}
                        />
                      </div>
                      <button
                        onClick={() => updateField('progressIncrement', formState.progressIncrement + 1)}
                        className="w-8 h-8 flex items-center justify-center text-stone-600 hover:bg-stone-100/50 rounded-md transition-colors active:scale-95"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          </div>

          {/* Scope Association */}
          <div className="space-y-0">
            <ScopeAssociation
              scopes={scopes}
              selectedScopeIds={formState.scopeIds}
              onSelect={(ids) => updateField('scopeIds', ids)}
            />
          </div>

          {/* Focus Score Selector */}
          {
            (() => {
              const cat = categories.find(c => c.id === formState.selectedCategoryId);
              const act = cat?.activities.find(a => a.id === formState.selectedActivityId);

              // Check if should show focus score: activity > category > any associated scope
              let shouldShowFocus = act?.enableFocusScore ?? cat?.enableFocusScore;

              // Also check if any of the selected scopes has enableFocusScore
              if (!shouldShowFocus && formState.scopeIds && formState.scopeIds.length > 0) {
                shouldShowFocus = formState.scopeIds.some(sid => {
                  const scope = scopes.find(s => s.id === sid);
                  return scope?.enableFocusScore === true;
                });
              }

              if (shouldShowFocus) {
                return (
                  <div className="space-y-4 animate-in slide-in-from-top-2">
                    <FocusScoreSelector value={formState.focusScore} onChange={(score) => updateField('focusScore', score)} />
                  </div>
                );
              }
              return null;
            })()
          }

          {/* Mood Score Selector */}
          {
            (() => {
              const cat = categories.find(c => c.id === formState.selectedCategoryId);
              const act = cat?.activities.find(a => a.id === formState.selectedActivityId);

              // Check if should show mood score: activity > category > any associated scope
              let shouldShowMood = act?.enableMoodScore ?? cat?.enableMoodScore;

              // Also check if any of the selected scopes has enableMoodScore
              if (!shouldShowMood && formState.scopeIds && formState.scopeIds.length > 0) {
                shouldShowMood = formState.scopeIds.some(sid => {
                  const scope = scopes.find(s => s.id === sid);
                  return scope?.enableMoodScore === true;
                });
              }

              if (shouldShowMood) {
                return (
                  <div className="space-y-4 animate-in slide-in-from-top-2">
                    <MoodScoreSelector value={formState.moodScore} onChange={(score) => updateField('moodScore', score)} />
                  </div>
                );
              }
              return null;
            })()
          }

          {/* Smart Association Suggestion (Unified) */}
          {hasSuggestions && (
            <div className="p-3 rounded-xl animate-in slide-in-from-top-2" style={{ backgroundColor: 'var(--secondary-button-bg)', borderColor: 'var(--secondary-button-border)', borderWidth: '1px' }}>
              <div className="flex items-start gap-2">
                <Lightbulb size={16} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--accent-color)' }} />
                <div className="flex-1">
                  <p className="text-xs font-bold mb-2" style={{ color: 'var(--accent-color)' }}>建议关联</p>
                  <div className="flex flex-wrap gap-2">

                    {/* Activity Suggestions */}
                    {suggestions.activity && (
                      <button
                        onClick={handleAcceptActivity}
                        className="flex items-center gap-1 px-2 py-1 bg-white rounded-lg text-xs font-medium transition-colors active:scale-95"
                        style={{ borderColor: 'var(--accent-color)', borderWidth: '1px', color: 'var(--accent-color)' }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--secondary-button-hover-bg)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                      >
                        <span className="opacity-70 text-[10px] mr-0.5">[{suggestions.activity.reason}]</span>
                        <IconRenderer icon={suggestions.activity.icon} className="text-xs" />
                        <span>{suggestions.activity.name}</span>
                        <CheckCircle2 size={12} />
                      </button>
                    )}

                    {/* Scope Suggestions */}
                    {suggestions.scopes.map(scope => (
                      <button
                        key={scope.id}
                        onClick={() => handleAcceptScope(scope.id)}
                        className="flex items-center gap-1 px-2 py-1 bg-white rounded-lg text-xs font-medium transition-colors active:scale-95"
                        style={{ borderColor: 'var(--accent-color)', borderWidth: '1px', color: 'var(--accent-color)' }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--secondary-button-hover-bg)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                      >
                        <span className="opacity-70 text-[10px] mr-0.5">[{scope.reason}]</span>
                        <IconRenderer 
                            icon={scope.icon} 
                            className="text-xs" 
                        />
                        <span>{scope.name}</span>
                        <CheckCircle2 size={12} />
                      </button>
                    ))}

                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Note Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Note</span>
                <button type="button" aria-label="插入节点双括号" title="插入节点双括号" onMouseDown={(event) => event.preventDefault()} onClick={handleInsertNodeBrackets}
                  className="rounded-md px-1.5 py-1 font-mono text-xs text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700">[[]]</button>
                <FeatureHint
                  hintId="note-node-links"
                  title="节点怎么用"
                  message={'节点用于把备注中的人、地点、项目或主题串成可回看的脉络。\n\n入口：打开设置 → 内容 → 节点，或在脉络页顶部快捷按钮中添加“节点”。节点目录支持搜索名称/别名、按最近使用或记录数量查看，也可以进入分类与排序管理。\n\n创建与关联：在备注中输入 [[节点名称]]，保存记录后会自动创建或关联节点；选中一段文字后点击“[[]]”按钮，会自动包裹为节点链接。也支持全角括号：［［节点名称］］。\n\n节点详情：点击备注里的节点链接，或从节点目录点击节点，可查看全部历史记录、反向链接和相关节点；详情页中的节点名称可以继续点击，返回会按进入顺序逐级回退。\n\n使用场景：用节点追踪一个人的所有互动、一个项目的相关记录、一个地点的经历，或一个主题在不同时间的变化。节点别名适合处理简称、旧名称和不同写法。'}
                  className="text-stone-400/80 hover:text-stone-700"
                />
              </div>
              <button
                onClick={() => setIsNoteExpanded(!isNoteExpanded)}
                className="text-stone-400 hover:text-stone-600 transition-all duration-200 p-1 rounded-md hover:bg-stone-100"
                title={isNoteExpanded ? "收缩输入框" : "扩展输入框"}
              >
                {isNoteExpanded ? <Minimize2 size={16} /> : <Minimize2 size={16} className="rotate-180" />}
              </button>
            </div>
            <NoteAutocompleteTextarea
              ref={noteRef}
              value={formState.note}
              onValueChange={(note) => updateField('note', note)}
              history={allLogs}
              activityId={formState.selectedActivityId}
              className={`w-full bg-white border border-stone-200 rounded-2xl p-4 text-stone-800 text-sm shadow-sm focus:outline-none focus:ring-1 focus:border-stone-200 resize-none placeholder:text-stone-300 font-serif transition-[height] duration-150 ease-out ${isNoteExpanded ? 'h-[400px]' : 'h-[100px]'
                }`}
              style={{
                '--tw-ring-color': 'var(--accent-color)'
              } as React.CSSProperties}
              placeholder="Add a note..."
            />

            <NodeNoteSuggestions note={formState.note} onChange={(note) => { updateField('note', note); focusNoteInput(); }} />

            <RecommendedNoteTemplates
              templates={recommendedNoteTemplates}
              onApply={handleApplyNoteTemplate}
              className="mt-3"
            />
          </div>

          <div>
            <DataCollectionSelector
              itemType="log"
              itemId={logId}
            />
          </div>

          {/* Image Attachments */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Images</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleTakePhoto}
                  className="text-stone-500 hover:text-stone-800 transition-colors"
                  title="拍照"
                >
                  <Camera size={18} />
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="text-stone-500 hover:text-stone-800 transition-colors"
                  title="添加图片"
                >
                  <Plus size={18} />
                </button>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*"
                multiple
                onChange={handleAddImage}
              />
            </div>

            {imageManager.images.length > 0 ? (
              <div className="flex flex-wrap gap-3 pb-2">
                {imageManager.images.map(img => (
                  <div key={img} className="relative group flex-shrink-0">
                    <div
                      className="w-20 h-20 rounded-xl overflow-hidden border border-stone-200 cursor-zoom-in"
                      onClick={() => imageManager.setPreviewFilename(img)}
                    >
                      {imageManager.imageUrls[img] ? (
                        <img src={imageManager.imageUrls[img]} alt="attachment" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-stone-100 flex items-center justify-center">
                          <ImageIcon size={20} className="text-stone-300" />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex gap-2 w-full">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-4 border border-dashed border-stone-200 rounded-xl flex items-center justify-center gap-2 text-stone-400 hover:text-stone-600 hover:bg-stone-50 cursor-pointer transition-colors"
                >
                  <ImageIcon size={18} />
                  <span className="text-sm">Add Photos</span>
                </div>
                <div
                  onClick={handleTakePhoto}
                  className="flex-1 py-4 border border-dashed border-stone-200 rounded-xl flex items-center justify-center gap-2 text-stone-400 hover:text-stone-600 hover:bg-stone-50 cursor-pointer transition-colors"
                >
                  <Camera size={18} />
                  <span className="text-sm">Take Photo</span>
                </div>
              </div>
            )}
          </div>

          {/* Reactions Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Reactions</span>
              <ReactionPicker
                onSelect={(emoji) => handleToggleReaction(emoji)}
                currentReactions={formState.reactions}
                align="inline-slide-left"
              />
            </div>
            {formState.reactions.length > 0 ? (
              <ReactionList
                reactions={formState.reactions}
                onToggle={handleToggleReaction}
                className="mt-2"
              />
            ) : (
              <div className="text-xs text-stone-300 italic pt-1 pb-2">No reactions yet</div>
            )}

          </div>

          {/* Comments Section */}
          <div>
            <CommentSection
              comments={formState.comments}
              onAddComment={handleAddComment}
              onEditComment={handleEditComment}
              onDeleteComment={handleDeleteComment}
            />
          </div>

          {/* Share Button */}
          {initialLog && (
            <div className="pt-6">
              <button
                onClick={() => {
                  setSharingLog(initialLog);
                  setIsShareViewOpen(true);
                  // 不关闭详情页，让 ShareView 覆盖在上面
                }}
                className="w-full py-2.5 text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-full font-medium text-sm transition-colors active:scale-95"
              >
                Share
              </button>
            </div>
          )}

          {/* Delete Button */}
          {initialLog && onDelete && (
            <div className="pt-2">
              <button
                onClick={handleDelete}
                className="w-full py-2.5 text-red-500 hover:text-red-600 hover:bg-red-50 rounded-full font-medium text-sm transition-colors active:scale-95"
              >
                Delete Log
              </button>
            </div>
          )}

        </div>

      </div >

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
        .animate-slideUp {
          animation: slideUp 0.3s cubic-bezier(0.32, 0.72, 0, 1);
        }
        @media (min-width: 768px) {
          .record-detail-modal,
          .record-detail-modal-backdrop {
            animation: none;
          }
        }
      `}</style>

      {/* Full Screen Image Preview */}
      <ImagePreviewModal
        imageUrl={imageManager.previewFilename}
        images={imageManager.images}
        initialIndex={imageManager.previewFilename ? imageManager.images.indexOf(imageManager.previewFilename) : undefined}
        downloadFilename={imageManager.previewFilename || undefined}
        onClose={() => imageManager.setPreviewFilename(null)}
        onDelete={(item) => {
          if (item.source) {
            handleDeleteImage(item.source);
            imageManager.setPreviewFilename(null);
          }
        }}
      />
    </div >
  );
};

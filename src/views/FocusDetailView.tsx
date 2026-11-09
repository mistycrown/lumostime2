/**
 * @updated 2026-10-04: Save focus-note drafts on blur/exit/background and discard after completion or cancellation.
 * @file FocusDetailView.tsx
 * @updated 2026-11-09: Adds a desktop split workspace with a stationary timer overview and a bounded editor.
 * @updated 2026-11-04: Uses an icon-only completion toggle and creates/links tasks without leaving the timer.
 * @updated 2026-11-01: Adds persistent local gallery/camera attachments and waits for photo saves before submission.
 * @updated 2026-10-16: Completes the recurring occurrence on the session start date.
 * @updated 2026-10-09: Adds inline historical note completion while preserving buffered focus-note commits.
 * @input Active Session Data, Todos, Categories, Scopes
 * @output Session Updates (Note, Association), Completion Event
 * @pos View (Active Focus Overlay)
 * @description The main interface displayed during an active focus session. Shows the timer, allows associating the session with a Todo or Scope, editing the note, completing the session, and applying inline note templates.
 * @updated 2026-09-03: Passes focus notes to shared attributes for automatic choice-option matching.
 * @updated 2026-09-12: Uses keyword-source Activity attribute options for note-based activity suggestions.
 * @updated 2026-08-24: Added inline Activity custom attribute fields persisted on active focus sessions.
 * @updated 2026-05-13: Kept the focus detail overlay on the shared topmost `z-[100]` layer so collection-launched detail flows still cover the underlying settings stack cleanly.
 * @updated 2026-05-11: Added a one-shot completion-mode toggle beside the associated todo picker so finishing a focus session can also complete the linked unfinished task after the log is saved.
 * @updated 2026-05-05: Registered immersive focus mode with the shared Android back-handler stack so system back exits fullscreen before dismissing the focus detail overlay.
 * @updated 2026-04-22: Enabled hierarchical todo selection so focus-session todo pickers can expand subtasks beneath collapsed parent tasks.
 *
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { formatDateKey } from '../utils/todoScheduleUtils';
import { useBufferedRecord } from '../hooks/useBufferedRecord';
import { useMediaQuery } from '../hooks/useMediaQuery';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ActiveSession, TodoItem, Category, Activity, TodoCategory, Scope, AutoLinkRule, Log } from '../types';
import { X, Check, ChevronDown, TrendingUp, Plus, Minus, Lightbulb, CheckCircle2, Maximize2 } from 'lucide-react';
import { TodoAssociation } from '../components/TodoAssociation';
import { ScopeAssociation } from '../components/ScopeAssociation';
import { getActiveActivities } from '../utils/archiveUtils';
import { FocusScoreSelector } from '../components/FocusScoreSelector';
import { MoodScoreSelector } from '../components/MoodScoreSelector';
import { ImmersiveTimer } from '../components/ImmersiveTimer';
import { FocusImageAttachments } from '../components/FocusImageAttachments';
import { IconRenderer } from '../components/IconRenderer';
import { ReactionPicker, ReactionList } from '../components/ReactionComponents';
import { RecommendedNoteTemplates } from '../components/RecommendedNoteTemplates';
import { NoteAutocompleteTextarea } from '../components/NoteAutocompleteTextarea';
import { ActivityAttributeFields } from '../components/ActivityAttributeFields';
import { useToast } from '../contexts/ToastContext';
import { appendTemplateToNote, getRecommendedNoteTemplates, RecommendedNoteTemplate } from '../utils/noteTemplateUtils';
import { getTodoProgressSnapshot, shouldTodoUseManualProgressInput } from '../utils/todoProgressUtils';
import { registerHardwareBackHandler } from '../utils/hardwareBackHandlerStack';
import { filterAttributeValuesForActivity } from '../utils/activityAttributeUtils';
import { getActivityKeywordCandidates } from '../utils/detailTimelineKeywordUtils';
import {
    getCompletionModeTodoId,
    isTodoEligibleForCompletionMode,
    runPrimaryActionWithOptionalTodoCompletion
} from '../utils/todoCompletionModeUtils';

interface FocusDetailViewProps {
    session: ActiveSession;
    todos: TodoItem[];
    categories: Category[];
    todoCategories: TodoCategory[];
    scopes: Scope[];
    autoLinkRules?: AutoLinkRule[];
    autoApplyAutoLinkRules?: boolean;
    autoApplyTodoLink?: boolean;
    onClose: () => void;
    onCancel?: (sessionId: string) => void;
    onComplete: (session: ActiveSession) => void;
    onCompleteLinkedTodo?: (todoId: string, occurrenceDateKey?: string) => boolean;
    onCreateTodo?: (todo: TodoItem) => void;
    onUpdate: (session: ActiveSession) => void;
    onImagesChange?: React.Dispatch<React.SetStateAction<string[]>>;
    onUpdateActivity?: (activity: Activity) => void;
    logs?: Log[];
    autoFocusNote?: boolean;
    autoEnterImmersive?: boolean; // 新增：是否自动进入沉浸式模式
}

export const FocusDetailView: React.FC<FocusDetailViewProps> = ({ session, todos, categories, todoCategories, scopes, autoLinkRules = [], autoApplyAutoLinkRules = true, autoApplyTodoLink = true, onClose, onCancel, onComplete, onCompleteLinkedTodo, onCreateTodo, onUpdate, onImagesChange, onUpdateActivity, logs = [], autoFocusNote = true, autoEnterImmersive = false }) => {
    const [elapsed, setElapsed] = useState(0);
    const [isSavingImages, setIsSavingImages] = useState(false);
    const savingImagesRef = useRef(false);
    const noteDraft = useBufferedRecord(session, onUpdate);
    const note = noteDraft.value.note || '';
    const setNote = (value: string | ((current: string) => string)) => {
        noteDraft.update({ ...noteDraft.value, note: typeof value === 'function' ? value(note) : value });
    };
    const [attributeValues, setAttributeValues] = useState(session.attributeValues || []);
    const [isActivitySelectorOpen, setIsActivitySelectorOpen] = useState(false);
    const [completeLinkedTodoOnSubmit, setCompleteLinkedTodoOnSubmit] = useState(false);
    const { addToast } = useToast();
    const [isImmersiveMode, setIsImmersiveMode] = useState(autoEnterImmersive); // 根据 autoEnterImmersive 初始化

    // Progress Increment State
    const [progressAmount, setProgressAmount] = useState(0);
    const noteRef = useRef<HTMLTextAreaElement>(null);
    const isDesktop = useMediaQuery('(min-width: 1200px)');
    
    // Reactions State
    const [reactions, setReactions] = useState<string[]>(session.reactions || []);
    const linkedTodo = useMemo(
        () => todos.find((todo) => todo.id === session.linkedTodoId),
        [session.linkedTodoId, todos]
    );
    const canUseManualProgressIncrement = useMemo(
        () => shouldTodoUseManualProgressInput(linkedTodo, todos),
        [linkedTodo, todos]
    );
    const selectedActivity = useMemo(() => categories
        .flatMap((category) => category.activities)
        .find((activity) => activity.id === session.activityId), [categories, session.activityId]);

    useEffect(() => {
        setAttributeValues((current) => filterAttributeValuesForActivity(current, selectedActivity));
    }, [selectedActivity, session.activityId]);
    
    // 跟踪已自动应用的规则，避免重复应用
    const autoAppliedRulesRef = useRef<Set<string>>(new Set());

    // 清除已应用规则的记录，当关联的待办改变时
    useEffect(() => {
        autoAppliedRulesRef.current.clear();
    }, [session.linkedTodoId, session.activityId]);

    useEffect(() => {
        if (!canUseManualProgressIncrement && progressAmount !== 0) {
            setProgressAmount(0);
        }
    }, [canUseManualProgressIncrement, progressAmount]);

    useEffect(() => {
        if (!isTodoEligibleForCompletionMode(linkedTodo) && completeLinkedTodoOnSubmit) {
            setCompleteLinkedTodoOnSubmit(false);
        }
    }, [completeLinkedTodoOnSubmit, linkedTodo]);

    useEffect(() => {
        if (!isImmersiveMode) {
            return;
        }

        return registerHardwareBackHandler(() => {
            setIsImmersiveMode(false);
            return true;
        });
    }, [isImmersiveMode]);

    // Auto-focus note input
    useEffect(() => {
        // Delay focus allowing for animation
        const timer = setTimeout(() => {
            if (noteRef.current && autoFocusNote) {
                noteRef.current.focus({ preventScroll: isDesktop });
                // Smooth scroll to ensure it's visible even with keyboard
                if (!isDesktop) setTimeout(() => {
                    noteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 300);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [autoFocusNote, isDesktop]);

    // Unified Suggestion State
    const [suggestions, setSuggestions] = useState<{
        activity?: { id: string; categoryId: string; name: string; icon: string; uiIcon?: string; reason: string; matchedKeyword?: string };
        scopes: { id: string; name: string; icon: string; uiIcon?: string; reason: string }[];
    }>({ scopes: [] });

    // Unified Suggestion Logic
    useEffect(() => {
        const newSuggestions: typeof suggestions = { scopes: [] };

        const linkedTodo = todos.find(t => t.id === session.linkedTodoId);

        // 1. Activity Suggestions (Priority: Linked Todo > Note Keywords)
        if (linkedTodo?.linkedActivityId && linkedTodo.linkedCategoryId) {
            if (linkedTodo.linkedActivityId !== session.activityId) {
                const cat = categories.find(c => c.id === linkedTodo.linkedCategoryId);
                const act = cat?.activities.find(a => a.id === linkedTodo.linkedActivityId);
                if (cat && act) {
                    newSuggestions.activity = {
                        id: act.id, categoryId: cat.id, name: act.name, icon: act.icon, uiIcon: act.uiIcon, reason: '关联待办'
                    };
                }
            }
        }

        // If no todo suggestion, check Note Keywords
        if (!newSuggestions.activity && note) {
            for (const cat of categories) {
                for (const act of cat.activities) {
                    if (act.id === session.activityId) continue;
                    for (const kw of getActivityKeywordCandidates(act)) {
                        if (note.includes(kw)) {
                            newSuggestions.activity = {
                                id: act.id, categoryId: cat.id, name: act.name, icon: act.icon, uiIcon: act.uiIcon, reason: '关键词匹配', matchedKeyword: kw
                            };
                            break;
                        }
                    }
                    if (newSuggestions.activity) break;
                }
                if (newSuggestions.activity) break;
            }
        }

        // 2. Scope Suggestions
        const candidateScopes = new Map<string, { id: string; name: string; icon: string; uiIcon?: string; reason: string }>();
        const currentScopeIds = session.scopeIds || [];

        // From Linked Todo
        if (linkedTodo?.defaultScopeIds) {
            for (const sId of linkedTodo.defaultScopeIds) {
                if (currentScopeIds.includes(sId)) continue;
                const s = scopes.find(scope => scope.id === sId);
                if (s) {
                    candidateScopes.set(sId, { id: s.id, name: s.name, icon: s.icon, uiIcon: s.uiIcon, reason: '关联待办' });
                }
            }
        }

        // From AutoLink Rules
        const activeRules = autoLinkRules.filter(r => r.activityId === session.activityId);
        for (const rule of activeRules) {
            if (currentScopeIds.includes(rule.scopeId)) continue;
            const s = scopes.find(scope => scope.id === rule.scopeId);
            if (s) {
                if (!candidateScopes.has(rule.scopeId)) {
                    candidateScopes.set(rule.scopeId, { id: s.id, name: s.name, icon: s.icon, uiIcon: s.uiIcon, reason: '自动规则' });
                }
            }
        }

        newSuggestions.scopes = Array.from(candidateScopes.values());
        setSuggestions(newSuggestions);

        // 自动应用领域建议（如果开关开启）
        if (newSuggestions.scopes.length > 0) {
            const currentScopeIds = session.scopeIds || [];
            const scopesToAdd = newSuggestions.scopes
                .filter(s => {
                    // 检查是否已经在当前scopeIds中
                    if (currentScopeIds.includes(s.id)) return false;
                    
                    // 自动应用"自动规则"类型的建议（如果开关开启）
                    if (s.reason === '自动规则' && autoApplyAutoLinkRules) {
                        const ruleKey = `${session.activityId}-${s.id}`;
                        if (autoAppliedRulesRef.current.has(ruleKey)) return false;
                        return true;
                    }
                    
                    // 自动应用"关联待办"类型的建议（如果开关开启）
                    if (s.reason === '关联待办' && autoApplyTodoLink) {
                        const todoKey = `todo-scope-${session.linkedTodoId}-${s.id}`;
                        if (autoAppliedRulesRef.current.has(todoKey)) return false;
                        return true;
                    }
                    
                    return false;
                })
                .map(s => s.id);
            
            if (scopesToAdd.length > 0) {
                // 标记这些规则已经应用
                newSuggestions.scopes.forEach(s => {
                    if (scopesToAdd.includes(s.id)) {
                        if (s.reason === '自动规则') {
                            const ruleKey = `${session.activityId}-${s.id}`;
                            autoAppliedRulesRef.current.add(ruleKey);
                        } else if (s.reason === '关联待办') {
                            const todoKey = `todo-scope-${session.linkedTodoId}-${s.id}`;
                            autoAppliedRulesRef.current.add(todoKey);
                        }
                    }
                });
                const updatedSession = { ...session, scopeIds: [...currentScopeIds, ...scopesToAdd] };
                onUpdate(updatedSession);
            }
        }
        
        // 自动应用待办关联的标签（如果开关开启）
        if (autoApplyTodoLink && newSuggestions.activity && newSuggestions.activity.reason === '关联待办') {
            if (session.activityId !== newSuggestions.activity.id) {
                const suggestionKey = `todo-${session.linkedTodoId}-${newSuggestions.activity.id}`;
                if (!autoAppliedRulesRef.current.has(suggestionKey)) {
                    const cat = categories.find(c => c.id === newSuggestions.activity!.categoryId);
                    const act = cat?.activities.find(a => a.id === newSuggestions.activity!.id);
                    if (act && cat) {
                        onUpdate({ 
                            ...session, 
                            categoryId: cat.id,
                            activityId: act.id,
                            activityName: act.name,
                            activityIcon: act.icon,
                            activityUiIcon: act.uiIcon,
                            attributeValues: filterAttributeValuesForActivity(session.attributeValues, act)
                        });
                        autoAppliedRulesRef.current.add(suggestionKey);
                    }
                }
            }
        }

    }, [session.linkedTodoId, note, session.activityId, session.scopeIds, categories, todos, scopes, autoLinkRules, autoApplyAutoLinkRules, autoApplyTodoLink]);

    const handleAcceptActivity = () => {
        if (suggestions.activity) {
            const cat = categories.find(c => c.id === suggestions.activity!.categoryId);
            const act = cat?.activities.find(a => a.id === suggestions.activity!.id);
            if (act && cat) {
                handleActivitySelect(act, cat.id);
            }
        }
    };

    const handleAcceptScope = (scopeId: string) => {
        const current = session.scopeIds || [];
        if (!current.includes(scopeId)) {
            onUpdate({ ...session, scopeIds: [...current, scopeId] });
        }
    };

    const hasSuggestions = suggestions.activity || suggestions.scopes.length > 0;
    const recommendedNoteTemplates = useMemo(() => getRecommendedNoteTemplates({
        categories,
        scopes,
        todos,
        selectedCategoryId: session.categoryId,
        selectedActivityId: session.activityId,
        selectedScopeIds: session.scopeIds,
        linkedTodoId: session.linkedTodoId
    }), [
        categories,
        scopes,
        todos,
        session.categoryId,
        session.activityId,
        session.scopeIds,
        session.linkedTodoId
    ]);

    const handleApplyNoteTemplate = (template: RecommendedNoteTemplate) => {
        setNote((current) => appendTemplateToNote(current, template.content));
        window.setTimeout(() => {
            noteRef.current?.focus();
            noteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 0);
    };

    // 计时器
    useEffect(() => {
        const interval = setInterval(() => {
            const newElapsed = Math.floor((Date.now() - session.startTime) / 1000);
            setElapsed(newElapsed);
        }, 1000);

        return () => clearInterval(interval);
    }, [session.startTime]);

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    // Immediate non-text session updates use the latest callback and session.
    const sessionRef = useRef(session);
    const onUpdateRef = useRef(onUpdate);
    
    useEffect(() => {
        sessionRef.current = session;
        onUpdateRef.current = onUpdate;
    });
    
    useEffect(() => {
        onUpdateRef.current({
            ...sessionRef.current,
            attributeValues: attributeValues.length > 0 ? attributeValues : undefined
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [attributeValues]);

    const handleActivitySelect = (activity: Activity, categoryId: string) => {
        const nextAttributeValues = filterAttributeValuesForActivity(session.attributeValues, activity);
        setAttributeValues(nextAttributeValues);
        onUpdate({
            ...session,
            activityId: activity.id,
            categoryId: categoryId,
            activityName: activity.name,
            activityIcon: activity.icon,
            activityUiIcon: activity.uiIcon,
            attributeValues: nextAttributeValues.length > 0 ? nextAttributeValues : undefined
        });
        setIsActivitySelectorOpen(false);
    };

    const handleTodoSelect = (todoId: string | undefined) => {
        onUpdate({ ...session, linkedTodoId: todoId });
        setProgressAmount(0); // Reset progress check when changing todo
    };

    const handleToggleReaction = (emoji: string) => {
        setReactions(prev => {
            if (prev.includes(emoji)) {
                return prev.filter(r => r !== emoji);
            } else {
                return [...prev, emoji];
            }
        });
    };

    // Auto-save reactions
    useEffect(() => {
        onUpdateRef.current({ ...sessionRef.current, reactions });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reactions]);

    const handleComplete = () => {
        if (savingImagesRef.current) return;
        noteDraft.discard();
        const linkedTodoIdToComplete = getCompletionModeTodoId(completeLinkedTodoOnSubmit, linkedTodo);
        const finalSession = {
            ...session,
            note,
            attributeValues: attributeValues.length > 0 ? attributeValues : undefined,
            progressIncrement: canUseManualProgressIncrement ? progressAmount : undefined,
            reactions: reactions.length > 0 ? reactions : undefined
        };

        const submitResult = runPrimaryActionWithOptionalTodoCompletion({
            runPrimaryAction: () => onComplete(finalSession),
            linkedTodoId: linkedTodoIdToComplete,
            completeLinkedTodo: onCompleteLinkedTodo,
            occurrenceDateKey: linkedTodo?.recurrenceRule ? formatDateKey(new Date(session.startTime)) : undefined
        });

        if (submitResult.attemptedTodoCompletion && !submitResult.todoCompletionSucceeded) {
            addToast('warning', '记录已保存，但关联待办未完成');
        }
    };

    const handleCancel = () => {
        if (savingImagesRef.current) return;
        noteDraft.discard();
        if (onCancel) {
            onCancel(session.id);
        }
        onClose();
    };

    return (
        <>
            {isImmersiveMode && (
                <ImmersiveTimer 
                    elapsed={elapsed} 
                    onExit={() => setIsImmersiveMode(false)}
                    onSubmit={handleComplete}
                />
            )}
            
            {!isImmersiveMode && (
            <div className="focus-detail-page fixed inset-0 z-[100] bg-white flex flex-col animate-in slide-in-from-bottom-[100%] duration-500 ease-out pt-[var(--app-safe-area-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-label="正在计时">

                {/* Header */}
                <div className="focus-detail-header flex items-center justify-between px-6 py-6 shrink-0">
                    <button onClick={onClose} aria-label="收起计时详情" className="p-2 -ml-2 rounded-full hover:bg-stone-100 transition-colors text-stone-500">
                        <X size={28} />
                    </button>
                    <h1 className="focus-detail-desktop-title">正在计时</h1>
                    
                    {/* Immersive Mode Button */}
                    <button
                        onClick={() => setIsImmersiveMode(true)}
                        disabled={isSavingImages}
                        className="p-2 rounded-full hover:bg-stone-100 transition-colors text-stone-400 hover:text-stone-600"
                        title="沉浸式计时"
                    >
                        <Maximize2 size={24} />
                    </button>
                    
                    <button
                        onClick={handleComplete}
                        disabled={isSavingImages}
                        aria-label="提交计时"
                        className="btn-template-filled w-12 h-12 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform disabled:opacity-40"
                    >
                        <Check size={24} strokeWidth={3} />
                    </button>
                </div>

                {/* Main Content */}
                <div className="focus-detail-content flex-1 flex flex-col items-center overflow-y-auto no-scrollbar pt-4 pb-[50vh]">
                <div className="focus-detail-overview w-full">
                {/* Timer Display */}
                <div className="focus-detail-clock flex flex-col items-center mb-10">
                    <button type="button" aria-label="切换计时活动" className="focus-detail-activity-icon text-[90px] mb-4 animate-bounce-slow cursor-pointer hover:scale-105 transition-transform" onClick={() => setIsActivitySelectorOpen(true)}>
                        <IconRenderer 
                            icon={session.activityIcon} 
                            uiIcon={session.activityUiIcon}
                            size={80} 
                        />
                    </button>
                    <div 
                        className="focus-detail-elapsed text-6xl font-medium tracking-wider"
                        style={{ 
                            color: 'var(--text-deep)',
                            fontFamily: 'Georgia, "Times New Roman", serif',
                            fontVariantNumeric: 'lining-nums tabular-nums',
                            fontFeatureSettings: '"tnum" 1'
                        }}
                    >
                        {formatTime(elapsed)}
                    </div>
                </div>

                {/* Activity Selector (Dropdown/Modal) */}
                <div className="focus-detail-activity w-full px-8 mb-8">
                    <button
                        onClick={() => setIsActivitySelectorOpen(!isActivitySelectorOpen)}
                        aria-label="选择计时活动"
                        aria-expanded={isActivitySelectorOpen}
                        className="w-full flex items-center justify-between bg-stone-50 border border-stone-200 rounded-2xl p-4 active:scale-[0.99] transition-all"
                    >
                        <div className="flex items-center gap-3">
                            <IconRenderer 
                                icon={session.activityIcon} 
                                uiIcon={session.activityUiIcon}
                                className="text-2xl" 
                            />
                            <span className="text-lg font-bold text-stone-700">{session.activityName}</span>
                        </div>
                        <ChevronDown size={20} className="text-stone-400" />
                    </button>

                    {isActivitySelectorOpen && (
                        <div className="mt-4 bg-white border border-stone-100 rounded-2xl shadow-xl p-4 animate-in fade-in zoom-in-95 duration-200">
                            <div className="grid grid-cols-4 gap-3">
                                {categories.flatMap(cat => getActiveActivities(cat).map(act => (
                                    <button
                                        key={act.id}
                                        onClick={() => handleActivitySelect(act, cat.id)}
                                        className={`flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-stone-50 ${session.activityId === act.id ? 'bg-stone-100 ring-1 ring-stone-200' : ''}`}
                                    >
                                        <IconRenderer 
                                            icon={act.icon} 
                                            uiIcon={act.uiIcon}
                                            className="text-2xl" 
                                        />
                                        <span className="text-[10px] text-stone-500 font-medium truncate w-full text-center">{act.name}</span>
                                    </button>
                                )))}
                            </div>
                        </div>
                    )}
                </div>
                </div>

                <div className="focus-detail-editor w-full">
                {/* Todo Association */}
                <div className="w-full px-8 mb-4">
                    <TodoAssociation
                        todos={todos}
                        todoCategories={todoCategories}
                        categories={categories}
                        onCreateTodo={onCreateTodo}
                        linkedTodoId={session.linkedTodoId}
                        headerActions={(
                            <button
                                type="button"
                                onClick={() => {
                                    if (!isTodoEligibleForCompletionMode(linkedTodo)) {
                                        return;
                                    }
                                    setCompleteLinkedTodoOnSubmit((current) => !current);
                                }}
                                disabled={!isTodoEligibleForCompletionMode(linkedTodo)}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400 ${
                                    isTodoEligibleForCompletionMode(linkedTodo)
                                        ? completeLinkedTodoOnSubmit
                                            ? 'text-stone-900'
                                            : 'bg-stone-100 text-stone-500 hover:bg-stone-200/80 hover:text-stone-700'
                                        : 'bg-stone-100 text-stone-300 cursor-not-allowed'
                                }`}
                                style={completeLinkedTodoOnSubmit && isTodoEligibleForCompletionMode(linkedTodo)
                                    ? {
                                        color: 'var(--accent-color)',
                                        backgroundColor: 'color-mix(in srgb, var(--accent-color) 12%, white)'
                                    }
                                    : undefined}
                                aria-pressed={completeLinkedTodoOnSubmit}
                                aria-label="完成模式"
                                title={isTodoEligibleForCompletionMode(linkedTodo) ? '提交时同时完成关联待办' : '请选择一个未完成待办'}
                            >
                                <CheckCircle2 size={16} className={completeLinkedTodoOnSubmit ? 'fill-current' : ''} />
                            </button>
                        )}
                        enableHierarchy={true}
                        onChange={handleTodoSelect}
                        renderExtraContent={(tId) => {
                            const t = todos.find(x => x.id === tId);
                            const progress = getTodoProgressSnapshot(t, todos);
                            if (!progress.supportsManualEntry) return null;
                            return (
                                <div className="pt-0 flex items-center justify-between animate-in slide-in-from-top-2">
                                    {/* Left: Label + Stats */}
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs font-bold text-stone-400">P.</span>
                                        <div className="flex items-center gap-1.5 text-[10px] text-stone-400 px-2 py-1 rounded-md border border-stone-100 bg-stone-50">
                                            <TrendingUp size={10} />
                                            <span className="font-mono">
                                                {progressAmount > 0 ? (
                                                    <span className="font-bold" style={{ color: 'var(--accent-color)' }}>{progress.completedUnits + progressAmount}</span>
                                                ) : (
                                                    progress.completedUnits
                                                )}
                                                {" / "}{progress.totalAmount}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Right: Controls */}
                                    <div className="flex items-center rounded-lg p-0.5 scale-90 origin-right">
                                        <button
                                            onClick={() => setProgressAmount(Math.max(0, progressAmount - 1))}
                                            className="w-8 h-8 flex items-center justify-center text-stone-400 hover:text-stone-600 hover:bg-stone-100/50 rounded-md transition-colors active:scale-95"
                                        >
                                            <Minus size={16} />
                                        </button>
                                        <div className="flex items-center justify-center min-w-[40px]">
                                            {progressAmount > 0 && <span className="text-xs font-bold text-stone-800 mr-0.5">+</span>}
                                            <input
                                                type="number"
                                                min={0}
                                                value={progressAmount}
                                                onChange={(e) => setProgressAmount(Math.max(0, parseInt(e.target.value) || 0))}
                                                className={`w-8 text-left text-sm font-bold tabular-nums bg-transparent outline-none p-0 border-none focus:ring-0 ${progressAmount > 0 ? 'text-stone-800' : 'text-stone-300'}`}
                                            />
                                        </div>
                                        <button
                                            onClick={() => setProgressAmount(progressAmount + 1)}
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
                <div className="w-full px-8 mb-4">
                    <ScopeAssociation
                        scopes={scopes}
                        selectedScopeIds={session.scopeIds}
                        onSelect={(scopeIds) => onUpdate({ ...session, scopeIds })}
                    />
                </div>

                <div className="w-full px-8 mb-8">
                    <ActivityAttributeFields
                        activity={selectedActivity}
                        values={attributeValues}
                        onChange={setAttributeValues}
                        onActivityChange={onUpdateActivity}
                        usageLogs={logs}
                        note={note}
                    />
                </div>

                {/* Focus Score Selector */}
                {(() => {
                    const currentCategory = categories.find(c => c.id === session.categoryId);
                    const currentActivity = currentCategory?.activities.find(a => a.id === session.activityId);

                    // Check if should show focus score: activity > category > any associated scope
                    let shouldShowFocus = currentActivity?.enableFocusScore ?? currentCategory?.enableFocusScore;

                    // Also check if any of the selected scopes has enableFocusScore
                    if (!shouldShowFocus && session.scopeIds && session.scopeIds.length > 0) {
                        shouldShowFocus = session.scopeIds.some(sid => {
                            const scope = scopes.find(s => s.id === sid);
                            return scope?.enableFocusScore === true;
                        });
                    }

                    if (shouldShowFocus) {
                        return (
                            <div className="w-full px-8 mb-8">
                                <FocusScoreSelector
                                    value={session.focusScore}
                                    onChange={(score) => onUpdate({ ...session, focusScore: score || undefined })}
                                />
                            </div>
                        );
                    }
                    return null;
                })()}

                {/* Mood Score Selector */}
                {(() => {
                    const currentCategory = categories.find(c => c.id === session.categoryId);
                    const currentActivity = currentCategory?.activities.find(a => a.id === session.activityId);

                    // Check if should show mood score: activity > category > any associated scope
                    let shouldShowMood = currentActivity?.enableMoodScore ?? currentCategory?.enableMoodScore;

                    // Also check if any of the selected scopes has enableMoodScore
                    if (!shouldShowMood && session.scopeIds && session.scopeIds.length > 0) {
                        shouldShowMood = session.scopeIds.some(sid => {
                            const scope = scopes.find(s => s.id === sid);
                            return scope?.enableMoodScore === true;
                        });
                    }

                    if (shouldShowMood) {
                        return (
                            <div className="w-full px-8 mb-8">
                                <MoodScoreSelector
                                    value={session.moodScore}
                                    onChange={(score) => onUpdate({ ...session, moodScore: score || undefined })}
                                />
                            </div>
                        );
                    }
                    return null;
                })()}

                {/* Smart Association Suggestion (Unified) */}
                {hasSuggestions && (
                    <div className="w-full px-8 mb-4 animate-in slide-in-from-top-2">
                        <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--secondary-button-bg)', borderColor: 'var(--secondary-button-border)', borderWidth: '1px' }}>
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
                                                <IconRenderer icon={suggestions.activity.icon} uiIcon={suggestions.activity.uiIcon} className="text-xs" />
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
                                                    uiIcon={scope.uiIcon}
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
                    </div>
                )}

                {/* Note Input */}
                <div className="focus-detail-note w-full px-8 mb-8">
                    <span className="text-xs font-bold text-stone-400 uppercase tracking-widest mb-2 block px-1">Note</span>
                    <NoteAutocompleteTextarea
                        ref={noteRef}
                        value={note}
                        onValueChange={setNote}
                        history={logs}
                        activityId={session.activityId}
                        onBlur={noteDraft.commit}
                        placeholder="Add a note..."
                        className="w-full bg-white border border-stone-200 rounded-2xl p-4 text-stone-800 text-sm min-h-[100px] shadow-sm focus:outline-none focus:ring-1 focus:ring-stone-900 focus:border-stone-900 transition-all resize-none placeholder:text-stone-300 font-serif"
                    />

                    <RecommendedNoteTemplates
                        templates={recommendedNoteTemplates}
                        onApply={handleApplyNoteTemplate}
                        className="mt-3"
                    />
                </div>

                <div className="w-full px-8 mb-8">
                    <FocusImageAttachments
                        sessionId={session.id}
                        images={session.images || []}
                        onChange={onImagesChange || ((update) => {
                            const current = sessionRef.current;
                            onUpdateRef.current({ ...current, images: typeof update === 'function' ? update(current.images || []) : update });
                        })}
                        onBusyChange={(busy) => {
                            savingImagesRef.current = busy;
                            setIsSavingImages(busy);
                        }}
                    />
                </div>

                {/* Reactions Section */}
                <div className="w-full px-8 mb-8">
                    <div className="flex items-center justify-between mb-2 px-1">
                        <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Reactions</span>
                        <ReactionPicker
                            onSelect={handleToggleReaction}
                            currentReactions={reactions}
                            align="inline-slide-left"
                        />
                    </div>
                    {reactions.length > 0 ? (
                        <ReactionList
                            reactions={reactions}
                            onToggle={handleToggleReaction}
                            className="mt-2 px-1"
                        />
                    ) : (
                        <div className="text-xs text-stone-300 italic pt-1 pb-2 px-1">No reactions yet</div>
                    )}
                </div>

                {/* Cancel Timer Button */}
                <div className="focus-detail-cancel w-full px-8 mb-8">
                    <button
                        onClick={handleCancel}
                        disabled={isSavingImages}
                        className="w-full py-2.5 text-red-500 hover:text-red-600 hover:bg-red-50 rounded-full font-medium text-sm transition-colors active:scale-95"
                    >
                        取消计时
                    </button>
                </div>
                </div>

            </div>

            </div>
            )}
        </>
    );
};

/**
 * @file RecordView.tsx
 * @updated 2026-11-20: Replaces private todo and daily-check display text with equal-length examples.
 * @updated 2026-11-09: Reduces desktop category rail labels to match primary navigation text.
 * @updated 2026-11-08: Adds desktop category/grid layout markers and keyboard-accessible activity buttons.
 * @input Categories, Activities
 * @output Measurement Start Event
 * @pos View (Main Tab)
 * @description The primary interface for starting new time blocks. Features a category sidebar and a grid of activity buttons with larger start-card icons.
 * @updated 2026-09-30: Defers its local wallpaper to MainLayout while transparent title bars are active so the header and content share one continuous image.
 * @updated 2026-05-05: Reworked the custom-background surface stack so the whole record page gets one shared base scrim and the right content panel adds a second warm overlay, eliminating sidebar seams without separate left-rail patches.
 * @updated 2026-05-05: Matched the record-page sidebar width behavior to TodoView so the left-rail scrim and panel bridge render with the same visual footprint.
 * @updated 2026-05-05: Softened the custom-background sidebar scrim with a warm bridge into the main panel so the record layout no longer shows a visible wallpaper seam.
 * @updated 2026-05-04: Added a custom-background-only sidebar scrim so left-rail category buttons stay legible over busy wallpapers.
 * @updated 2026-04-12: Softened the sidebar toggle button styling to reduce visual weight and keep it aligned with TodoView controls.
 * @updated 2026-07-21: Muted activity icon circles in dark mode while preserving each activity color as a low-contrast accent.
 * @updated 2026-07-22: Preserved custom background images behind a readable dark-mode page overlay.
 * @updated 2026-04-20: Switched custom background rendering to the shared preloaded display hook and reduced mobile blur cost.
 * @updated 2026-08-26: Renders and toggles the current step's Markdown checklist in the active Routine card.
 * @updated 2026-08-26: Added category-scoped Routine launch list and active Routine control card.
 * @updated 2026-08-26: Displays Routine step Activity, Scope, and Todo associations using #, %, and @ markers.
 * @updated 2026-08-26: Rendered Routine icons through the shared emoji/UI icon renderer.
 * @updated 2026-08-26: Uses icon-only controls for Routine step advance and completion actions.
 * @updated 2026-08-27: Uses neutral gray completion markers for Routine checklists.
 * @updated 2026-09-12: Falls back to activity ID lookup for Routine steps with stale category IDs.
 * @updated 2026-09-12: Slightly reduces Routine checklist checkbox size for the active card.
 * @updated 2026-09-12: Further reduces the active Routine checklist markers to match timeline previews.
 *
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */
import { PrivacyText } from '../components/PrivacyText';
import React, { useState, useEffect, useMemo, type CSSProperties } from 'react';
import { ActiveRoutineRun, Category, Activity, Routine, Scope, TodoItem } from '../types';
import { ChevronLeft, ChevronRight, X, Check, ArrowRight } from 'lucide-react';
import { IconRenderer } from '../components/IconRenderer';
import { getColorHexForCharts, getSoftColorCircleStyle } from '../utils/colorAdapterUtils';
import { useBackgroundDisplay } from '../hooks/useBackgroundDisplay';
import { useResponsiveSidebar } from '../hooks/useResponsiveSidebar';
import { getActiveActivities } from '../utils/archiveUtils';
import { parseRoutineChecklist } from '../utils/routineChecklist';


interface RecordViewProps {
  onStartActivity: (activity: Activity, categoryId: string) => void;
  categories: Category[];
  scopes?: Scope[];
  todos?: TodoItem[];
  routines?: Routine[];
  activeRoutineRun?: ActiveRoutineRun | null;
  onStartRoutine?: (routine: Routine) => void;
  onAdvanceRoutine?: () => void;
  onToggleRoutineChecklist?: (index: number) => void;
  onExitRoutine?: () => void;
}

export const RecordView: React.FC<RecordViewProps> = ({
  onStartActivity,
  categories,
  scopes = [],
  todos = [],
  routines = [],
  activeRoutineRun = null,
  onStartRoutine,
  onAdvanceRoutine,
  onToggleRoutineChecklist,
  onExitRoutine
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [isSidebarOpen, setIsSidebarOpen] = useResponsiveSidebar();
  const { backgroundUrl, hasBackground, panelOverlayOpacity, useReducedEffects } = useBackgroundDisplay();
  const pageOverlayOpacity = hasBackground
    ? Math.min(0.64, Math.max(0.46, panelOverlayOpacity + 0.06))
    : 0.5;
  const pageSurfaceColor = `rgba(250, 249, 246, ${pageOverlayOpacity})`;
  const panelLayerOpacity = hasBackground
    ? Math.max(0.18, panelOverlayOpacity - 0.08)
    : panelOverlayOpacity;
  const panelSurfaceColor = `rgba(250, 249, 246, ${panelLayerOpacity})`;
  const activeCategories = useMemo(() => categories
    .map(category => ({ ...category, activities: getActiveActivities(category) }))
    .filter(category => category.activities.length > 0), [categories]);

  // 初始化时从 localStorage 恢复用户上次选择的分组
  useEffect(() => {
    const savedCategoryId = localStorage.getItem('lastSelectedCategoryId');
    
    if (savedCategoryId && activeCategories.some(c => c.id === savedCategoryId)) {
      // 如果保存的分组 ID 仍然存在，则使用它
      setSelectedCategoryId(savedCategoryId);
    } else if (activeCategories.length > 0) {
      // 否则使用第一个分组
      setSelectedCategoryId(activeCategories[0].id);
    }
  }, [activeCategories]);

  // 保存用户选择的分组到 localStorage
  useEffect(() => {
    if (selectedCategoryId) {
      localStorage.setItem('lastSelectedCategoryId', selectedCategoryId);
    }
  }, [selectedCategoryId]);

  // Fallback to first category if selected one is not found (e.g. was deleted)
  // Or if 'recent' is not implemented yet, just default to first.
  // Note: 'recent' logic was not fully implemented in previous code, it just defaulted to CATEGORIES[0] if not found.
  const selectedCategory = activeCategories.find(c => c.id === selectedCategoryId) || activeCategories[0];
  const selectedRoutines = routines.filter(routine => routine.categoryId === selectedCategory?.id && routine.steps.length > 0);
  const activeRoutine = activeRoutineRun ? routines.find(routine => routine.id === activeRoutineRun.routineId) : undefined;
  const activeStep = activeRoutine && activeRoutineRun
    ? activeRoutine.steps[activeRoutineRun.currentStepIndex]
    : undefined;
  const activeStepTodo = activeStep?.linkedTodoId ? todos.find(todo => todo.id === activeStep.linkedTodoId) : undefined;
  const activeStepCategoryId = activeStepTodo?.linkedCategoryId || activeStep?.categoryId;
  const activeStepActivityId = activeStepTodo?.linkedActivityId || activeStep?.activityId;
  const activeStepActivity = activeStep && activeStepActivityId
    ? categories.find(category => category.id === activeStepCategoryId)?.activities.find(activity => activity.id === activeStepActivityId)
      || categories.reduce<Activity | undefined>((match, category) => match || category.activities.find(activity => activity.id === activeStepActivityId), undefined)
    : undefined;
  const activeStepScopeIds = activeStepTodo?.defaultScopeIds || activeStep?.scopeIds || [];
  const activeStepScopes = activeStepScopeIds
    .map(scopeId => scopes.find(scope => scope.id === scopeId))
    .filter((scope): scope is Scope => Boolean(scope));
  const activeChecklist = parseRoutineChecklist(activeRoutineRun?.checklistMarkdown ?? activeStep?.checklistMarkdown);
  const [routineElapsed, setRoutineElapsed] = useState(0);

  useEffect(() => {
    if (!activeRoutineRun) {
      setRoutineElapsed(0);
      return;
    }

    const updateElapsed = () => {
      setRoutineElapsed(Math.max(0, Math.floor((Date.now() - activeRoutineRun.routineStartedAt) / 1000)));
    };
    updateElapsed();
    const interval = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(interval);
  }, [activeRoutineRun]);

  const formatElapsed = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours > 0 ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  const getActivityButtonStyle = (activity: Activity): CSSProperties => {
    return {
      ...getSoftColorCircleStyle(activity.color || '', 0.15),
      '--record-activity-accent': getColorHexForCharts(activity.color || '')
    } as CSSProperties;
  };

  return (
    <div 
      className="flex h-full relative isolate"
      style={{
        backgroundColor: hasBackground ? 'transparent' : '#faf9f6'
      }}
    >
      {/* 背景图片层 */}
      {hasBackground && (
        <div 
          className="record-page-background-image absolute inset-0 -z-20"
          style={{
            backgroundImage: `url(${backgroundUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
            transform: 'translateZ(0)'
          }}
        />
      )}
      
      {/* 全局半透明遮罩层 - 覆盖整个下半部分 */}
      <div className="page-background-overlay absolute inset-0 -z-10" style={{ backgroundColor: pageSurfaceColor }}></div>
      
      {/* Left Sidebar - Categories */}
      <div
        data-expanded={isSidebarOpen}
        className={`desktop-category-rail flex-shrink-0 flex flex-col overflow-y-auto pt-6 pb-20 pl-0 pr-2 no-scrollbar z-0 transition-all duration-300 relative ${isSidebarOpen ? 'w-auto md:min-w-[12rem]' : 'w-16 items-center'}`}
      >
        <div className="relative z-10 flex-1 w-full">
          {activeCategories.map((category) => {
            const isSelected = selectedCategoryId === category.id;
            return (
              <button
                key={category.id}
                onClick={() => setSelectedCategoryId(category.id)}
                className={`
                  flex items-center gap-2 mb-1 transition-all duration-200 text-left relative rounded-r-2xl group
                  ${isSelected
                    ? 'text-stone-900 font-bold bg-white shadow-[2px_2px_10px_rgba(0,0,0,0.02)] z-10'
                    : 'text-stone-600 hover:text-stone-800'
                  }
                  ${!isSidebarOpen ? 'justify-center w-12 h-12 md:w-14 md:h-14' : 'w-full h-12 md:h-14 px-4'}
                `}
                title={!isSidebarOpen ? category.name : undefined}
              >
                {isSelected && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full" style={{ backgroundColor: 'var(--accent-color)' }}></div>
                )}
                <IconRenderer 
                  icon={category.icon} 
                  uiIcon={category.uiIcon}
                  size={20}
                  className={`text-xl flex-shrink-0 ${isSelected ? 'opacity-100' : 'opacity-100'}`} 
                />
                {/* whitespace-nowrap ensures text never wraps */}
                {isSidebarOpen && (
                  <span className={`desktop-category-label text-sm whitespace-nowrap transition-all ${isSelected ? 'font-bold' : 'font-medium'}`}>
                    {category.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sidebar Toggle Button */}
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className={`
            relative z-10 mt-4 mx-auto p-2 rounded-full text-stone-400 hover:bg-white/50 hover:text-stone-500 transition-all active:scale-95
            ${!isSidebarOpen ? 'bg-transparent' : 'self-end mr-4'}
          `}
        >
          {isSidebarOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
        </button>
      </div>

      {/* Right Content - Activity Grid */}
      <div 
        className="flex-1 overflow-hidden flex flex-col p-5 md:p-10 rounded-tl-[2rem] shadow-[-5px_0_20px_rgba(0,0,0,0.08)] z-10 ml-[-10px] relative"
        id="record-content"
      >
        {/* 半透明白色遮罩层 - 透明度根据用户设置动态调整 */}
        <div 
          className={`page-content-panel absolute inset-0 -z-10 rounded-tl-[2rem] ${useReducedEffects ? '' : 'backdrop-blur-sm'}`}
          style={{
            backgroundColor: panelSurfaceColor
          }}
        />

        {/* Header (Category Title) */}
        <div className="mb-8 md:mb-10 flex items-center gap-4 mt-2 md:mt-0">
          <h1 className="text-2xl md:text-base font-bold text-stone-900 tracking-tight whitespace-nowrap">
            {selectedCategory?.name || 'Select Category'}
          </h1>
          <div className="h-px flex-1 bg-stone-100"></div>
        </div>

        {activeRoutineRun && activeRoutine && activeStep && activeStepActivity && (
          <div className="mb-5 shrink-0 rounded-2xl border border-stone-200 bg-white/90 px-4 py-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-stone-400">
                  <span className="truncate">{activeRoutine.name}</span>
                  <span>{activeRoutineRun.currentStepIndex + 1} / {activeRoutine.steps.length}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="truncate text-base font-bold text-stone-800">#{activeStepActivity.name}</span>
                  <span className="shrink-0 font-mono text-sm tabular-nums text-stone-500">{formatElapsed(routineElapsed)}</span>
                </div>
                {(activeStepTodo || activeStepScopes.length > 0) && (
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-400">
                    {activeStepTodo && <span className="truncate">@<PrivacyText>{activeStepTodo.title}</PrivacyText></span>}
                    {activeStepScopes.map(scope => <span key={scope.id} className="truncate">%{scope.name}</span>)}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={onExitRoutine}
                  className="rounded-full p-2 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
                  title="退出 Routine"
                  aria-label="退出 Routine"
                >
                  <X size={18} />
                </button>
                <button
                  type="button"
                  onClick={onAdvanceRoutine}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  title={activeRoutineRun.currentStepIndex >= activeRoutine.steps.length - 1 ? '完成 Routine' : '进入下一步'}
                  aria-label={activeRoutineRun.currentStepIndex >= activeRoutine.steps.length - 1 ? '完成 Routine' : '进入下一步'}
                >
                  {activeRoutineRun.currentStepIndex >= activeRoutine.steps.length - 1 ? <Check size={18} strokeWidth={2.5} /> : <ArrowRight size={18} />}
                </button>
              </div>
            </div>
            {activeStep.note?.trim() && (
              <p className="mt-3 border-t border-stone-100 pt-3 text-sm leading-6 text-stone-600 whitespace-pre-wrap">{activeStep.note.trim()}</p>
            )}
            {activeChecklist.length > 0 && (
              <div className="mt-3 space-y-1 border-t border-stone-100 pt-3">
                {activeChecklist.map((item, index) => (
                  <button
                    key={`${item.text}-${index}`}
                    type="button"
                    onClick={() => onToggleRoutineChecklist?.(index)}
                    className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-sm text-stone-600 hover:bg-stone-50"
                  >
                    <span className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] transition-all ${item.completed ? 'border-stone-400 bg-stone-400 text-white shadow-sm' : 'border-stone-300 bg-white text-transparent'}`}>
                      <Check size={8} strokeWidth={3} />
                    </span>
                    <span className={item.completed ? 'text-stone-400 line-through' : ''}>{item.text}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Grid */}
        <div className="flex-1 overflow-y-auto pb-24 no-scrollbar">
          <div className="desktop-activity-grid grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-8 gap-x-4 md:gap-x-6 content-start">
            {selectedCategory?.activities.map((activity) => (
              <button
                type="button"
                key={activity.id}
                onClick={() => onStartActivity(activity, selectedCategory.id)}
                className="flex flex-col items-center gap-3 cursor-pointer active:scale-95 transition-transform"
              >
                <div
                  className="record-activity-icon w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center text-3xl md:text-4xl shadow-sm"
                  style={getActivityButtonStyle(activity)}
                >
                  <IconRenderer
                    icon={activity.icon}
                    uiIcon={activity.uiIcon}
                    size={32}
                    className="text-3xl md:text-4xl"
                  />
                </div>
                <span className="text-xs md:text-sm text-stone-600 font-medium text-center max-w-[80px] leading-tight">
                  {activity.name}
                </span>
              </button>
            ))}
          </div>

          {selectedRoutines.length > 0 && (
            <section className="mt-10 border-t border-stone-200 pt-5">
              <div className="mb-3 flex items-center gap-3">
                <h2 className="text-sm font-bold tracking-wide text-stone-700">Routine</h2>
                <div className="h-px flex-1 bg-stone-100" />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selectedRoutines.map((routine) => (
                  <button
                    key={routine.id}
                    type="button"
                    onClick={() => onStartRoutine?.(routine)}
                    disabled={Boolean(activeRoutineRun)}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-left transition-colors hover:border-stone-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <IconRenderer icon={routine.icon || '↻'} uiIcon={routine.uiIcon} className="text-lg" />
                      <span className="truncate text-sm font-semibold text-stone-700">{routine.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-stone-400">{routine.steps.length} 步</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};


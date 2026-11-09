/**
 * @file RecordViewContainer.tsx
 * @updated 2026-11-09: Adds individual visibility preference keys to desktop record view switches.
 * @updated 2026-11-09: Exposes both recording modes in the desktop navigation menu.
 * @updated 2026-11-08: Adds a real-data daily ledger alongside the desktop recording canvas.
 * @description 计时页面容器 - 包含标签视图和场景视图的切换
 * @updated 2026-04-25: Let the floating record-view switcher inherit button theme colors when falling back to Lucide icons under the default UI theme.
 * @updated 2026-04-25: Added a flex min-height guard so Scene mode inherits a scrollable viewport height on mobile.
 * @updated 2026-08-26: Passes Routine checklist controls into the Record view.
 * @updated 2026-08-26: Passes Routine configuration and active-run controls into the Record view.
 */
import React, { useState, useEffect } from 'react';
import { ActiveRoutineRun, Category, Activity, Scope, TodoItem, Routine } from '../types';
import { RecordView } from './RecordView';
import { SceneView } from './SceneView';
import { FloatingButton } from '../components/FloatingButton';
import { UIIcon } from '../components/UIIcon';
import { Grid3x3, Clock } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { useNavigation } from '../contexts/NavigationContext';
import { AppView } from '../types';
import { DesktopTodayPanel } from '../components/DesktopTodayPanel';
import { DesktopViewMenu } from '../components/DesktopViewMenu';

export type RecordViewMode = 'tags' | 'scenes';

interface RecordViewContainerProps {
  onStartActivity: (activity: Activity, categoryId: string, autoEnterFocus?: boolean) => void;
  onStartTodoFocus?: (todo: TodoItem, autoEnterFocus?: boolean) => void;
  onAddLog?: (startTime?: number, endTime?: number, prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string }) => void;
  categories: Category[];
  todos?: TodoItem[];
  scopes?: Scope[];
  routines?: Routine[];
  activeRoutineRun?: ActiveRoutineRun | null;
  onStartRoutine?: (routine: Routine) => void;
  onAdvanceRoutine?: () => void;
  onToggleRoutineChecklist?: (index: number) => void;
  onExitRoutine?: () => void;
}

export const RecordViewContainer: React.FC<RecordViewContainerProps> = ({
  onStartActivity,
  onStartTodoFocus,
  onAddLog,
  categories,
  todos = [],
  scopes = [],
  routines = [],
  activeRoutineRun = null,
  onStartRoutine,
  onAdvanceRoutine,
  onToggleRoutineChecklist,
  onExitRoutine
}) => {
  const { defaultRecordView } = useSettings();
  const { currentView } = useNavigation();
  
  // 从默认设置初始化视图模式
  const [viewMode, setViewMode] = useState<RecordViewMode>(() => {
    return defaultRecordView === 'SCENE' ? 'scenes' : 'tags';
  });
  
  // 当切换到记录页时，重置为默认视图
  useEffect(() => {
    if (currentView === AppView.RECORD) {
      const defaultMode = defaultRecordView === 'SCENE' ? 'scenes' : 'tags';
      setViewMode(defaultMode);
      
      // 触发一个自定义事件，通知 SceneView 重新检测时间
      window.dispatchEvent(new CustomEvent('recordViewActivated'));
    }
  }, [currentView, defaultRecordView]);

  // 保存视图模式到 localStorage（用于在同一会话中记住用户的手动切换）
  useEffect(() => {
    localStorage.setItem('lumostime_recordViewMode', viewMode);
  }, [viewMode]);

  // 切换视图模式
  const toggleViewMode = () => {
    setViewMode(prev => prev === 'tags' ? 'scenes' : 'tags');
  };

  // 配置场景的处理函数
  const handleConfigureSlots = () => {
    alert('请前往「设置 → 通用 → 场景设置」配置时间段和快捷方式');
  };
  
  // 包装 onStartActivity 以支持 autoEnterFocus 参数
  const handleStartActivity = (activity: Activity, categoryId: string, autoEnterFocus?: boolean) => {
    onStartActivity(activity, categoryId, autoEnterFocus);
  };
  
  // 包装 onStartTodoFocus 以支持 autoEnterFocus 参数
  const handleStartTodoFocus = (todo: TodoItem, autoEnterFocus?: boolean) => {
    onStartTodoFocus?.(todo, autoEnterFocus);
  };

  return (
    <div className="desktop-record-workspace h-full min-h-0 relative">
      <DesktopViewMenu label="记录视图" items={[
        { id: 'tags', visibilityKey: 'record:tags', label: '活动', icon: Grid3x3, active: viewMode === 'tags', onClick: () => setViewMode('tags') },
        { id: 'scenes', visibilityKey: 'record:scenes', label: '场景', icon: Clock, active: viewMode === 'scenes', onClick: () => setViewMode('scenes') }
      ]} />
      <div className="desktop-record-main h-full min-h-0 min-w-0 flex-1">
      {/* 主内容区域 */}
      {viewMode === 'tags' ? (
        <RecordView 
          onStartActivity={onStartActivity}
          categories={categories}
          todos={todos}
          scopes={scopes}
          routines={routines}
          activeRoutineRun={activeRoutineRun}
          onStartRoutine={onStartRoutine}
          onAdvanceRoutine={onAdvanceRoutine}
          onToggleRoutineChecklist={onToggleRoutineChecklist}
          onExitRoutine={onExitRoutine}
        />
      ) : (
        <SceneView 
          onConfigureSlots={handleConfigureSlots}
          onStartActivity={handleStartActivity}
          onStartTodoFocus={handleStartTodoFocus}
          onAddLog={onAddLog}
          categories={categories}
          todos={todos}
        />
      )}

      </div>
      <DesktopTodayPanel onAddLog={onAddLog} />

      {/* 悬浮切换按钮 */}
      <FloatingButton
        className="mobile-only-control"
        onClick={toggleViewMode}
        ariaLabel={viewMode === 'tags' ? '切换到场景视图' : '切换到标签视图'}
        title={viewMode === 'tags' ? '切换到场景视图' : '切换到标签视图'}
      >
        {viewMode === 'tags' ? (
          <UIIcon type="calendar" fallbackIcon={Clock} size={24} />
        ) : (
          <UIIcon type="location" fallbackIcon={Grid3x3} size={24} />
        )}
      </FloatingButton>
    </div>
  );
};

/**
 * @file useLogForm.ts
 * @description Custom hook for managing log form state
 * @updated 2026-11-16: Builds the initial record form synchronously so editing a log never paints a default empty form first.
 * @updated 2026-08-24: Added Activity custom attribute values to editable record form state.
 * @updated 2026-08-10: Excluded timeline Plan blocks from backfill previous-record inference.
 */

import { useState, useMemo, useCallback } from 'react';
import { Log, Category, TodoItem, TodoCategory, Scope, AutoLinkRule, Comment, ActivityAttributeValue } from '../types';
import { filterActualLogs } from '../utils/statLogUtils';

interface UseLogFormProps {
  initialLog?: Log | null;
  initialStartTime?: number;
  initialEndTime?: number;
  prefilledData?: { categoryId?: string; activityId?: string; linkedTodoId?: string };
  categories: Category[];
  todos: TodoItem[];
  todoCategories: TodoCategory[];
  lastLogEndTime?: number;
  allLogs?: Log[];
  draft?: Partial<LogFormState> | null; // 新增：草稿数据
}

export interface LogFormState {
  selectedCategoryId: string;
  selectedActivityId: string;
  attributeValues: ActivityAttributeValue[];
  note: string;
  linkedTodoId?: string;
  progressIncrement: number;
  focusScore?: number;
  moodScore?: number;
  scopeIds?: string[];
  images: string[];
  comments: Comment[];
  reactions: string[];
  currentStartTime: number;
  currentEndTime: number;
  trackStartTime: number;
  trackEndTime: number;
}

const createInitialLogFormState = ({
  initialLog,
  initialStartTime,
  initialEndTime,
  prefilledData,
  categories,
  lastLogEndTime,
  draft
}: UseLogFormProps): LogFormState => {
  const base: LogFormState = {
    selectedCategoryId: categories[0]?.id || '',
    selectedActivityId: '',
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
    currentStartTime: 0,
    currentEndTime: 0,
    trackStartTime: 0,
    trackEndTime: 0
  };

  if (initialLog) {
    return {
      ...base,
      selectedCategoryId: initialLog.categoryId,
      selectedActivityId: initialLog.activityId,
      attributeValues: initialLog.attributeValues || [],
      note: initialLog.note || '',
      linkedTodoId: initialLog.linkedTodoId,
      progressIncrement: initialLog.progressIncrement || 0,
      focusScore: initialLog.focusScore,
      moodScore: initialLog.moodScore,
      scopeIds: initialLog.scopeIds,
      images: initialLog.images || [],
      comments: initialLog.comments || [],
      reactions: initialLog.reactions || [],
      currentStartTime: initialLog.startTime,
      currentEndTime: initialLog.endTime,
      trackStartTime: initialLog.startTime,
      trackEndTime: initialLog.endTime
    };
  }

  if (initialStartTime && initialEndTime) {
    const timeRange = {
      currentStartTime: initialStartTime,
      currentEndTime: initialEndTime,
      trackStartTime: initialStartTime,
      trackEndTime: initialEndTime
    };

    if (prefilledData) {
      return {
        ...base,
        ...timeRange,
        selectedCategoryId: prefilledData.categoryId || base.selectedCategoryId,
        selectedActivityId: prefilledData.activityId || '',
        linkedTodoId: prefilledData.linkedTodoId
      };
    }

    return {
      ...base,
      ...(draft || {}),
      ...timeRange
    };
  }

  const now = Date.now();
  const startTime = lastLogEndTime || now - 60 * 60 * 1000;

  return {
    ...base,
    ...(draft || {}),
    currentStartTime: startTime,
    currentEndTime: now,
    trackStartTime: startTime,
    trackEndTime: now
  };
};

export const useLogForm = ({
  initialLog,
  initialStartTime,
  initialEndTime,
  prefilledData,
  categories,
  todos,
  todoCategories,
  lastLogEndTime,
  allLogs = [],
  draft = null // 新增：草稿数据
}: UseLogFormProps) => {
  // 合并状态到单个对象
  const [formState, setFormState] = useState<LogFormState>(() => createInitialLogFormState({
    initialLog,
    initialStartTime,
    initialEndTime,
    prefilledData,
    categories,
    todos,
    todoCategories,
    lastLogEndTime,
    draft
  }));

  // 计算上一条记录的结束时间
  const previousLogEndTime = useMemo(() => {
    const actualLogs = filterActualLogs(allLogs);
    if (actualLogs.length === 0) return lastLogEndTime;
    
    const referenceTime = formState.currentStartTime || formState.trackStartTime || Date.now();
    const referenceDate = new Date(referenceTime);
    referenceDate.setHours(0, 0, 0, 0);
    const dayStartTime = referenceDate.getTime();
    
    const previousLogs = actualLogs.filter(log => {
      if (initialLog && log.id === initialLog.id) return false;
      return log.endTime <= referenceTime;
    });
    
    if (previousLogs.length === 0) return lastLogEndTime;
    
    const sortedPreviousLogs = previousLogs.sort((a, b) => b.endTime - a.endTime);
    const closestLog = sortedPreviousLogs[0];
    
    if (closestLog.endTime < dayStartTime) {
      return dayStartTime;
    }
    
    return closestLog.endTime;
  }, [allLogs, formState.currentStartTime, formState.trackStartTime, initialLog, lastLogEndTime]);

  // 更新单个字段 - 使用 useCallback 保持引用稳定
  const updateField = useCallback(<K extends keyof LogFormState>(field: K, value: LogFormState[K]) => {
    setFormState(prev => ({ ...prev, [field]: value }));
  }, []);

  // 批量更新字段 - 使用 useCallback 保持引用稳定
  const updateFields = useCallback((updates: Partial<LogFormState>) => {
    setFormState(prev => ({ ...prev, ...updates }));
  }, []);

  return {
    formState,
    updateField,
    updateFields,
    previousLogEndTime
  };
};

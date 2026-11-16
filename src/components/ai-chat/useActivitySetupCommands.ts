/**
 * @file useActivitySetupCommands.ts
 * @updated 2026-11-16: Bridges live and native migration snapshots without exposing them to the model.
 * @updated 2026-11-15: Supplies locally classified new-user evidence for default-name reuse.
 * @updated 2026-11-15: Includes persisted active timers when checking unused-label deletion.
 * @updated 2026-11-09: Includes widget, TimePal and month-filter references without invoking migrations.
 * @input Live core state, dependency snapshots and existing application state setters
 * @output Stable confirmed-change commands backed by current React state
 * @pos Hook (Settings Assistant Skills)
 * @updated 2026-11-08: Bridges durable setup commands into existing category/timer/todo persistence flows.
 */
import { useMemo, useRef } from 'react';
import { TIMEPAL_KEYS, USER_DATA_KEYS } from '../../constants/storageKeys';
import { createActivitySetupCommands } from '../../services/activitySetupCommands';
import { readWidgetReferenceDependenciesFromStorage } from '../../services/widgetService';
import type { ActivitySetupMigrationAdapter, ActivitySetupState } from '../../types/activitySetup';
import type { ActivitySetupUsage } from '../../services/activitySetupProfile';

interface Options {
  state: ActivitySetupState;
  ready: boolean;
  applyState: (state: ActivitySetupState) => void;
  dependencies: unknown[];
  usage?: ActivitySetupUsage;
  migration?: ActivitySetupMigrationAdapter;
}

export function useActivitySetupCommands(options: Options) {
  const ref = useRef(options);
  ref.current = options;
  return useMemo(() => createActivitySetupCommands({
    getState: () => {
      if (!ref.current.ready) throw new Error('应用数据尚未加载完成，请稍后再试。');
      return ref.current.state;
    },
    applyState: (state) => ref.current.applyState(state),
    getUsage: () => ref.current.usage ?? {},
    migration: options.migration ? {
      refresh: async () => { await ref.current.migration!.refresh?.(); },
      snapshot: () => ref.current.migration!.snapshot(), apply: (entries) => ref.current.migration!.apply(entries),
      syncNative: (entries, changed, migrations) => ref.current.migration!.syncNative(entries, changed, migrations)
    } : undefined,
    getDependencies: () => [
      ...ref.current.dependencies,
      ...['sceneGroupState', 'sceneTimeSlots', USER_DATA_KEYS.ACTIVE_SESSIONS, USER_DATA_KEYS.ROUTINES, USER_DATA_KEYS.ACTIVE_ROUTINE_RUN,
        TIMEPAL_KEYS.FILTER_ACTIVITIES, 'todoMonthViewDisplayFilterPresets'].map((name) => JSON.parse(localStorage.getItem(name) || 'null')),
      { filterExpression: localStorage.getItem('todoMonthViewHiddenFilterExpression') || '' },
      ...readWidgetReferenceDependenciesFromStorage()
    ]
  }), []);
}

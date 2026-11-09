/**
 * @file useActivitySetupCommands.ts
 * @input Live core state, dependency snapshots and existing application state setters
 * @output Stable confirmed-change commands backed by current React state
 * @pos Hook (Settings Assistant Skills)
 * @updated 2026-11-08: Bridges durable setup commands into existing category/timer/todo persistence flows.
 */
import { useMemo, useRef } from 'react';
import { USER_DATA_KEYS } from '../../constants/storageKeys';
import { createActivitySetupCommands } from '../../services/activitySetupCommands';
import type { ActivitySetupState } from '../../types/activitySetup';

interface Options {
  state: ActivitySetupState;
  ready: boolean;
  applyState: (state: ActivitySetupState) => void;
  dependencies: unknown[];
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
    getDependencies: () => [
      ...ref.current.dependencies,
      ...['sceneGroupState', 'sceneTimeSlots', USER_DATA_KEYS.ROUTINES, USER_DATA_KEYS.ACTIVE_ROUTINE_RUN].map((name) => JSON.parse(localStorage.getItem(name) || 'null'))
    ]
  }), []);
}

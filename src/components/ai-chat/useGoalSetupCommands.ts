/**
 * @file useGoalSetupCommands.ts
 * @input Live goal arrays, filter catalogs, readiness and category-scope setters
 * @output Stable goal proposal commands for the settings assistant
 * @pos Hook (Settings Assistant Skills)
 * @updated 2026-11-10: Connects goal plans to the existing atomic storage repository.
 */
import { useMemo, useRef } from 'react';
import { createGoalSetupCommands } from '../../services/goalSetupCommands';
import type { GoalSetupCatalogs } from '../../services/goalSetupPreview';
import type { GoalSetupState } from '../../types/goalSetup';

export function useGoalSetupCommands(
  state: GoalSetupState,
  catalogs: GoalSetupCatalogs,
  ready: boolean,
  applyState: (state: GoalSetupState) => void
) {
  const ref = useRef({ state, catalogs, ready, applyState });
  ref.current = { state, catalogs, ready, applyState };
  return useMemo(() => createGoalSetupCommands({
    getState: () => ref.current.state,
    getCatalogs: () => ref.current.catalogs,
    ready: () => ref.current.ready,
    applyState: (next) => ref.current.applyState(next)
  }), []);
}

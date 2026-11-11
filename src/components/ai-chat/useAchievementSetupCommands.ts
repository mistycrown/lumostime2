/**
 * @file useAchievementSetupCommands.ts
 * @input Current achievement rules, target catalogs and the application rule updater
 * @output Stable, explicitly confirmed rule setup commands
 * @pos Hook (Settings Assistant)
 */
import { useMemo, useRef } from 'react';
import type { AchievementRule } from '../../types';
import type { AchievementSetupCatalogs } from '../../types/achievementSetup';
import { createAchievementSetupCommands } from '../../services/achievementSetupCommands';

export function useAchievementSetupCommands(rules: AchievementRule[], catalogs: AchievementSetupCatalogs, ready: boolean, applyRules: (rules: AchievementRule[]) => void) {
  const current = useRef({ rules, catalogs, ready, applyRules }); current.current = { rules, catalogs, ready, applyRules };
  return useMemo(() => createAchievementSetupCommands({ getRules: () => current.current.rules, getCatalogs: () => current.current.catalogs,
    ready: () => current.current.ready, applyRules: (next) => current.current.applyRules(next) }), []);
}

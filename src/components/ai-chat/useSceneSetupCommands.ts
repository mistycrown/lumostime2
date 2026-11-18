/**
 * @file useSceneSetupCommands.ts
 * @updated 2026-11-18: Supplies live scene-card target choices for proposals and confirmation.
 * @input Current ready activity structure
 * @output Stable scene commands reading live structure at confirmation time
 * @pos Hook (Settings Assistant Skills)
 * @updated 2026-11-09: Connects time-block proposals to the existing scene storage/events.
 */
import { useMemo, useRef } from 'react';
import { createSceneSetupCommands } from '../../services/sceneSetupCommands';
import type { ActivitySetupState } from '../../types/activitySetup';
import type { CheckTemplate, ReviewTemplate } from '../../types';
import { readSceneCardTargets } from '../../services/sceneCardTargets';

export function useSceneSetupCommands(structure: ActivitySetupState, ready: boolean, checkTemplates: CheckTemplate[], reviewTemplates: ReviewTemplate[]) {
  const ref = useRef({ structure, ready, checkTemplates, reviewTemplates });
  ref.current = { structure, ready, checkTemplates, reviewTemplates };
  return useMemo(() => createSceneSetupCommands({ getStructure: () => {
    if (!ref.current.ready) throw new Error('应用数据尚未加载完成，请稍后再试。');
    return ref.current.structure;
  }, getCardTargets: () => readSceneCardTargets(ref.current) }), []);
}

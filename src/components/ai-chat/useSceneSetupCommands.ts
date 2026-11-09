/**
 * @file useSceneSetupCommands.ts
 * @input Current ready activity structure
 * @output Stable scene commands reading live structure at confirmation time
 * @pos Hook (Settings Assistant Skills)
 * @updated 2026-11-09: Connects time-block proposals to the existing scene storage/events.
 */
import { useMemo, useRef } from 'react';
import { createSceneSetupCommands } from '../../services/sceneSetupCommands';
import type { ActivitySetupState } from '../../types/activitySetup';

export function useSceneSetupCommands(structure: ActivitySetupState, ready: boolean) {
  const ref = useRef({ structure, ready }); ref.current = { structure, ready };
  return useMemo(() => createSceneSetupCommands({ getStructure: () => {
    if (!ref.current.ready) throw new Error('应用数据尚未加载完成，请稍后再试。');
    return ref.current.structure;
  } }), []);
}

/**
 * @file sceneSetup.ts
 * @updated 2026-11-18: Existing groups and time slots accept only the fields being changed.
 * @input Discussed daily routines and existing scene/domain records
 * @output Typed scene proposals, durable operation intents and preview summaries
 * @pos Type Definitions (Settings Assistant Skills)
 * @updated 2026-11-09: Adds confirmed time-block scene setup without executing card actions.
 */
import type { SceneGroup, SceneGroupAutoSwitchConfig, SceneGroupState } from '../types';
import type { ActivitySetupState } from './activitySetup';

interface SceneEntity { ref: string; id?: string }
export interface SceneSetupCard extends SceneEntity {
  title: string;
  type: 'timer' | 'todo' | 'principle';
  icon: string;
  uiIcon: string;
  activityId?: string;
  todoId?: string;
  frontText?: string;
  backText?: string;
  autoEnterFocus?: boolean;
}
export interface SceneSetupSlot extends SceneEntity {
  name?: string;
  icon?: string;
  uiIcon?: string;
  startTime?: string;
  endTime?: string;
  disableAutoSwitch?: boolean;
  cards: SceneSetupCard[];
}
export interface SceneSetupProposal {
  title: string;
  groups: (SceneEntity & { name?: string; autoSwitch?: SceneGroupAutoSwitchConfig; timeSlots: SceneSetupSlot[] })[];
  switchMode?: 'auto' | 'manual';
  activeGroupRef?: string;
}
export interface SceneSetupSummary { label: string; detail: string; icon?: string; uiIcon?: string }
export interface SceneSetupPlan {
  id: string;
  version: 1;
  skillId: 'time_blocks';
  title: string;
  createdAt: number;
  baseScene: SceneGroupState;
  baseStructureRevision: string;
  changes: { id: string; before: SceneGroup | null; after: SceneGroup }[];
  switching: { before: Pick<SceneGroupState, 'switchMode' | 'activeGroupId'>; after: Pick<SceneGroupState, 'switchMode' | 'activeGroupId'> };
  summary: SceneSetupSummary[];
  warnings: string[];
  status: 'pending' | 'saving' | 'applied' | 'cancelled' | 'reverting' | 'undone';
  execution?: { before: SceneGroupState; after: SceneGroupState };
}
export interface SceneSetupSnapshot { scenes: SceneGroupState; structure: ActivitySetupState }
export interface SceneSetupExecution { plan: SceneSetupPlan; status: 'applied' | 'undone' | 'partial'; message: string }

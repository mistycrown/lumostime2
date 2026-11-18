/**
 * @file achievementSetup.ts
 * @updated 2026-11-18: Adds sparse rule edits and explicit removal IDs.
 * @input Discussed achievement bottle rule proposals
 * @output Typed proposals and local, explicitly confirmed rule plans
 * @pos Type Definitions (Settings Assistant)
 */
import type { AchievementRule } from '../types';

export interface AchievementSetupInput extends Partial<Pick<AchievementRule, 'name' | 'enabled' | 'effectType' | 'targetType' | 'targetIds'
  | 'filterExpression' | 'unitAmount' | 'deltaPerUnit' | 'includeSubtasks' | 'useCheckStreakMultiplier' | 'note' | 'attributeEffects'>> {
  ref: string;
  id?: string;
}
export interface AchievementSetupProposal { title: string; rules: AchievementSetupInput[]; deleteRuleIds?: string[] }
export interface AchievementSetupCatalogs {
  activities: { id: string; name: string; isArchived?: boolean }[];
  scopes: { id: string; name: string; isArchived?: boolean }[];
  todoCategories: { id: string; name: string; isArchived?: boolean }[];
  checkCategories: { id: string; name: string }[];
  attributes?: { id: string; name: string; enabled: boolean }[];
}
export interface AchievementSetupPreviewItem {
  id: string;
  name: string;
  enabled: boolean;
  effectType: AchievementRule['effectType'];
  targetType: AchievementRule['targetType'];
  targets: string[];
  filterExpression?: string;
  unitAmount: number;
  deltaPerUnit: number;
  includeSubtasks?: boolean;
  useCheckStreakMultiplier?: boolean;
  attributeEffects?: { name: string; expPerUnit: number; direction: 'gain' | 'loss' }[];
  noteChanged?: boolean;
  change?: 'create' | 'update' | 'delete';
}
export interface AchievementSetupPlan {
  id: string;
  version: 1;
  skillId: 'achievement_rules';
  title: string;
  createdAt: number;
  status: 'pending' | 'applied' | 'cancelled' | 'undone';
  before: AchievementRule[];
  after: AchievementRule[];
  catalogRevision: string;
  attributeCatalogRevision?: string;
  preview: AchievementSetupPreviewItem[];
}

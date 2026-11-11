/**
 * @file achievementSetup.ts
 * @input Discussed achievement bottle rule proposals
 * @output Typed proposals and local, explicitly confirmed rule plans
 * @pos Type Definitions (Settings Assistant)
 */
import type { AchievementRule } from '../types';

export interface AchievementSetupInput {
  ref: string;
  id?: string;
  name: string;
  effectType: AchievementRule['effectType'];
  targetType: AchievementRule['targetType'];
  targetIds: string[];
  filterExpression?: string;
  unitAmount: number;
  deltaPerUnit: number;
  includeSubtasks?: boolean;
  useCheckStreakMultiplier?: boolean;
}
export interface AchievementSetupProposal { title: string; rules: AchievementSetupInput[] }
export interface AchievementSetupCatalogs {
  activities: { id: string; name: string; isArchived?: boolean }[];
  scopes: { id: string; name: string; isArchived?: boolean }[];
  todoCategories: { id: string; name: string; isArchived?: boolean }[];
  checkCategories: { id: string; name: string }[];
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
  change?: 'create' | 'update';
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
  preview: AchievementSetupPreviewItem[];
}

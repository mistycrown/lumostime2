/**
 * @file goalSetup.ts
 * @input Goal-series and stage-goal setup proposals
 * @output Typed proposal, preview snapshot and conditional operation contracts
 * @pos Type Definitions (Settings Assistant Skills)
 */
import type { Goal, MajorGoal } from '../types';

export type GoalSetupMetric = Goal['metric'];
export interface GoalSetupEntityInput {
  ref: string;
  id?: string;
  title: string;
  scopeId: string;
  metric: GoalSetupMetric;
  targetValue: number;
  startDate: string;
  endDate: string;
  filterActivityIds?: string[];
  filterTodoCategories?: string[];
  filterTodoCategorySource?: string[];
  filterExpression?: string;
}
export interface GoalSetupGoalInput extends GoalSetupEntityInput {
  majorGoalId?: string;
  majorGoalRef?: string;
}
export interface GoalSetupProposal {
  title: string;
  majorGoals: GoalSetupEntityInput[];
  goals: GoalSetupGoalInput[];
}
export interface GoalSetupState { goals: Goal[]; majorGoals: MajorGoal[] }
export interface GoalSetupPreviewEntity {
  id: string;
  title: string;
  scopeId: string;
  scopeName: string;
  metric: GoalSetupMetric;
  metricLabel: string;
  targetValue: number;
  targetUnit: 'seconds' | 'days' | 'count';
  startDate: string;
  endDate: string;
  filters: string[];
  status: Goal['status'] | MajorGoal['status'];
  change?: 'create' | 'update';
  inherited?: boolean;
  missingSeriesId?: string;
}
export interface GoalSetupPreview {
  majorGoals: (GoalSetupPreviewEntity & { goals: GoalSetupPreviewEntity[] })[];
  standaloneGoals: GoalSetupPreviewEntity[];
}
export interface GoalSetupPlan {
  id: string;
  version: 1;
  skillId: 'goal_breakdown';
  title: string;
  createdAt: number;
  baseState: GoalSetupState;
  nextState: GoalSetupState;
  catalogRevision: string;
  preview: GoalSetupPreview;
  status: 'pending' | 'applied' | 'cancelled' | 'undone';
}
export interface GoalSetupExecution { plan: GoalSetupPlan; status: 'applied' | 'undone'; message: string }

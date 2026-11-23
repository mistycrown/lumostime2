/**
 * @file goalSetup.ts
 * @updated 2026-11-18: Adds sparse goal edits, lifecycle changes and explicit deletions.
 * @input Goal-series and stage-goal setup proposals
 * @output Typed proposal, preview snapshot and conditional operation contracts
 * @pos Type Definitions (Settings Assistant Skills)
 */
import type { Goal, GoalV2, MajorGoal } from '../types';

export type GoalSetupMetric = Goal['metric'];
export interface GoalSetupEntityInput extends Partial<Pick<Goal, 'title' | 'scopeId' | 'metric' | 'targetValue' | 'startDate' | 'endDate'
  | 'filterActivityIds' | 'filterTodoCategories' | 'filterTodoCategorySource' | 'filterExpression' | 'motivation'>> {
  ref: string;
  id?: string;
  status?: 'active' | 'archived';
  description?: string;
}
export interface GoalSetupGoalInput extends GoalSetupEntityInput {
  majorGoalId?: string | null;
  majorGoalRef?: string;
}
export interface GoalSetupProposal {
  title: string;
  majorGoals: GoalSetupEntityInput[];
  goals: GoalSetupGoalInput[];
  deleteGoalIds?: string[];
  deleteMajorGoals?: { id: string; deleteChildren: boolean }[];
  v2Goals?: GoalV2[];
}
export interface GoalSetupState { goals: Goal[]; majorGoals: MajorGoal[]; goalsV2?: GoalV2[] }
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
  previousSeries?: string;
}
export interface GoalSetupPreview {
  majorGoals: (GoalSetupPreviewEntity & { goals: GoalSetupPreviewEntity[] })[];
  standaloneGoals: GoalSetupPreviewEntity[];
  removed?: { id: string; title: string; kind: 'series' | 'goal'; keptChildren?: boolean }[];
  v2Goals?: Array<{ id: string; title: string; scopeId: string; itemCount: number; change: 'create' | 'update' }>;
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

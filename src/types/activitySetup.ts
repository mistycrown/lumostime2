/**
 * @file activitySetup.ts
 * @updated 2026-11-15: Marks personal-only onboarding previews without changing stored domain data.
 * @updated 2026-11-15: Models explicitly reviewed category/activity deletions and removal previews.
 * @updated 2026-11-09: Adds optional display-only snapshots of the complete proposed system and exact change markers.
 * @input Activity-system skill proposals and existing domain state
 * @output Typed preview, confirmation, persistence and undo contracts
 * @pos Type Definitions (Settings Assistant Skills)
 * @updated 2026-11-08: Adds confirmed activity-system changes with dual icons and stable references.
 */
import type { AutoLinkRule, Category, Scope, TodoCategory, TodoItem } from '../types';

export interface ActivitySetupEntity {
  ref: string;
  id?: string;
  name: string;
  icon: string;
  uiIcon: string;
}
export interface ActivitySetupDeletion {
  kind: 'category' | 'activity';
  id: string;
}
export interface ActivitySetupProposal {
  title: string;
  categories: (ActivitySetupEntity & { activities: ActivitySetupEntity[] })[];
  scopes: ActivitySetupEntity[];
  todoCategories: ActivitySetupEntity[];
  todos: (ActivitySetupEntity & { categoryRef: string; activityRef?: string; scopeRefs: string[] })[];
  links: { activityRef: string; scopeRef: string }[];
  deletions?: ActivitySetupDeletion[];
}
export interface ActivitySetupState {
  categories: Category[];
  scopes: Scope[];
  todoCategories: TodoCategory[];
  todos: TodoItem[];
  autoLinkRules: AutoLinkRule[];
}
export type ActivitySetupCollection = 'categories' | 'scopes' | 'todoCategories' | 'todos';
export interface ActivitySetupChange {
  collection: ActivitySetupCollection;
  id: string;
  name: string;
  before: unknown | null;
  after: unknown | null;
  beforeIndex?: number;
}
export interface ActivitySetupPreviewEntity {
  id: string;
  name: string;
  icon: string;
  uiIcon?: string;
  change?: 'create' | 'update';
  previousName?: string;
  isArchived?: boolean;
}
export interface ActivitySetupPreview {
  initialDefaultsOmitted?: true;
  removed?: (ActivitySetupPreviewEntity & { kind: 'category' | 'activity' })[];
  categories: (ActivitySetupPreviewEntity & { activities: ActivitySetupPreviewEntity[] })[];
  scopes: ActivitySetupPreviewEntity[];
  todoCategories: (ActivitySetupPreviewEntity & { todos: (ActivitySetupPreviewEntity & {
    depth: number;
    isCompleted?: boolean;
    activity?: ActivitySetupPreviewEntity;
    scopes: ActivitySetupPreviewEntity[];
  })[] })[];
  links: { activity: ActivitySetupPreviewEntity; scopes: (ActivitySetupPreviewEntity & { ruleId: string; change?: 'create' | 'update' })[] }[];
}
export interface ActivitySetupPlan {
  id: string;
  version: 1;
  skillId: 'activity_system';
  title: string;
  createdAt: number;
  baseRevision: string;
  status: 'pending' | 'core_saved' | 'applied' | 'cancelled' | 'undo_core_saved' | 'undone';
  changes: ActivitySetupChange[];
  deletions?: ActivitySetupDeletion[];
  rulesBefore: AutoLinkRule[];
  rulesAfter: AutoLinkRule[];
  summary: { label: string; icon: string; uiIcon: string; action: 'create' | 'update' | 'delete'; detail?: string }[];
  preview?: ActivitySetupPreview;
}
export interface ActivitySetupExecution {
  plan: ActivitySetupPlan;
  state: ActivitySetupState;
  status: 'applied' | 'partial' | 'undone';
  message: string;
}

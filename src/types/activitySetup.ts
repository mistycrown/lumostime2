/**
 * @file activitySetup.ts
 * @updated 2026-11-16: Separates iconless todo proposals from icon-bearing setup entities.
 * @updated 2026-11-16: Adds migration approval, public review and device-local transaction contracts.
 * @updated 2026-11-15: Defines reviewed tag migrations and recoverable local transaction snapshots.
 * @updated 2026-11-16: Removed the former new-user preview omission marker after context consolidation.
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
export interface ActivitySetupTodoEntity {
  ref: string;
  id?: string;
  name: string;
  categoryRef: string;
  activityRef?: string;
  scopeRefs: string[];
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
  todos: ActivitySetupTodoEntity[];
  links: { activityRef: string; scopeRef: string }[];
  deletions?: ActivitySetupDeletion[];
  merges?: { sourceActivityId: string; targetActivityRef: string }[];
}
export interface ActivitySetupMigration {
  sourceActivityId: string;
  targetActivityId: string;
  sourceCategoryId: string;
  targetCategoryId: string;
  sourceName: string;
  targetName: string;
}
export interface ActivitySetupMigrationEntry {
  kind: 'data' | 'local' | 'runtime';
  key: string;
  label: string;
  value: unknown;
  stored?: string | null;
}
export interface ActivitySetupMigrationTransaction {
  before: ActivitySetupMigrationEntry[];
  after: ActivitySetupMigrationEntry[];
}
export interface ActivitySetupMigrationAdapter {
  refresh?: () => Promise<void>;
  snapshot: () => ActivitySetupMigrationEntry[];
  apply: (entries: ActivitySetupMigrationEntry[]) => void;
  syncNative: (entries: ActivitySetupMigrationEntry[], changed?: ActivitySetupMigrationEntry[], migrations?: ActivitySetupMigration[]) => Promise<void>;
}
export interface ActivitySetupMigrationReview {
  operations: string[];
  impacts: { label: string; count: number }[];
  filters: { before: string; after: string }[];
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
  icon?: string;
  uiIcon?: string;
  change?: 'create' | 'update';
  previousName?: string;
  isArchived?: boolean;
}
export interface ActivitySetupPreview {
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
  migrations?: ActivitySetupMigration[];
  migrationTransaction?: ActivitySetupMigrationTransaction;
  migrationReview?: ActivitySetupMigrationReview;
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

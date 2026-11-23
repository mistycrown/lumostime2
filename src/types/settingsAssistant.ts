/**
 * @file settingsAssistant.ts
 * @updated 2026-11-18: Adds safe attribute context and concise replies for goal and rule proposals.
 * @updated 2026-11-18: Adds a read-only catalog for linked scene-card targets.
 * @updated 2026-11-18: Scene proposals can carry the same optional reply as activity proposals.
 * @updated 2026-11-18: Allows an optional bounded model reply alongside activity proposals.
 * @updated 2026-11-15: Carries local seed-log classification without sending original logs.
 * @updated 2026-11-15: Supplies aggregate onboarding evidence separately from private history.
 * @updated 2026-11-11: Adds goal and achievement proposal types and bounded context modules.
 * @updated 2026-11-09: Describes typed structure filters and explicit pagination coverage.
 * @updated 2026-11-09: Adds time-block skill reads and scene-only proposals.
 * @updated 2026-11-08: Adds on-demand onboarding skills and proposal-only activity-system output.
 * @input Settings-assistant requests, runtime snapshots and help metadata
 * @output Provider-independent context reads and preview-only proposal contracts
 * @pos Type Definitions (AI Settings Assistant)
 * @updated 2026-11-08: Defines the first-stage read-only profile and bounded context protocol.
 */
import type { AchievementAttribute, AchievementRule, AutoLinkRule, Category, CheckTemplate, Goal, GoalV2, MajorGoal, ReviewTemplate, Scope, TodoCategory, TodoItem } from '../types';
import type { ActivitySetupProposal } from './activitySetup';
import type { GoalSetupProposal } from './goalSetup';
import type { AchievementSetupProposal } from './achievementSetup';
import type { SceneSetupProposal } from './sceneSetup';

export interface SettingsAssistantTemplateMeta {
  templateType: 'settings_assistant';
  stage: 'ready';
}

export interface SettingsAssistantSnapshot {
  settings: Record<string, unknown>;
  goals: Goal[];
  goalsV2?: GoalV2[];
  majorGoals?: MajorGoal[];
  achievementRules?: AchievementRule[];
  achievementAttributes?: Pick<AchievementAttribute, 'id' | 'name' | 'enabled'>[];
  checkTemplates?: CheckTemplate[];
  reviewTemplates?: ReviewTemplate[];
  achievementReady?: boolean;
  scopes: Scope[];
  ready: boolean;
  categories?: Category[];
  todos?: TodoItem[];
  todoCategories?: TodoCategory[];
  autoLinkRules?: AutoLinkRule[];
  timeRecordCount?: number;
  timeRecordState?: 'empty' | 'initial' | 'personal';
  activeTimerCount?: number;
  tagDeletionAvailability?: ReturnType<typeof import('../services/activitySetupSafety').inspectActivitySetupDeletions>;
}

export type SettingsAssistantModuleId =
  | 'settings.preferences'
  | 'settings.appearance'
  | 'goals.items'
  | 'scopes.catalog'
  | 'scenes.groups';
// Onboarding modules are read only; confirmed writes use the separate command service.
export type SettingsAssistantContextModuleId = SettingsAssistantModuleId | 'setup.structure' | 'icons.catalog' | 'scenes.structure' | 'scenes.cardTargets' | 'goals.structure' | 'achievement.rules';
export type SettingsAssistantStructureKind = 'category' | 'activity' | 'scope' | 'todoCategory' | 'todo' | 'autoLink';

export type SettingsAssistantRequest =
  | { tool: 'search_help'; query: string }
  | { tool: 'get_help_topic'; id: string }
  | { tool: 'read_skill'; id: 'activity_system' | 'time_blocks' | 'goal_breakdown' | 'achievement_rules' }
  | {
    tool: 'read_context';
    moduleId: SettingsAssistantContextModuleId;
    query?: string;
    id?: string;
    keys?: string[];
    kinds?: SettingsAssistantStructureKind[];
    offset?: number;
    limit?: number;
  };

export interface SettingsAssistantContextResult {
  source: string;
  schemaVersion: 1;
  dataRevision: string;
  loadedAt: string;
  status: 'ok' | 'empty' | 'not_ready' | 'error' | 'rejected_duplicate';
  items: unknown[];
  totalCount: number;
  truncated: boolean;
  nextOffset?: number;
  offset?: number;
  collectionRevision?: string;
  countsByKind?: Record<SettingsAssistantStructureKind, number>;
  retrievedCount?: number;
  readPages?: number;
  paginationStopReason?: 'page_limit' | 'size_limit' | 'read_error' | 'invalid_page' | 'changed';
  error?: string;
  setupProfile?: ReturnType<typeof import('../services/activitySetupProfile').getActivitySetupProfile>;
}

export type SettingsAssistantStep =
  | { kind: 'read'; requests: SettingsAssistantRequest[] }
  | { kind: 'reply' | 'clarify'; reply: string; pageIds?: string[] }
  | { kind: 'proposal'; proposal: ActivitySetupProposal; reply?: string }
  | { kind: 'scene_proposal'; proposal: SceneSetupProposal; reply?: string }
  | { kind: 'goal_proposal'; proposal: GoalSetupProposal; reply?: string }
  | { kind: 'achievement_proposal'; proposal: AchievementSetupProposal; reply?: string };

export interface SettingsAssistantHelpTopic {
  id: string;
  title: string;
  keywords: string[];
  content: string;
  pageIds: string[];
}

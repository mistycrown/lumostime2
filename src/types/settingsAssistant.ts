/**
 * @file settingsAssistant.ts
 * @input Settings-assistant requests, runtime snapshots and help metadata
 * @output Provider-independent read-only assistant contracts
 * @pos Type Definitions (AI Settings Assistant)
 * @updated 2026-11-08: Defines the first-stage read-only profile and bounded context protocol.
 */
import type { Goal, Scope } from '../types';

export interface SettingsAssistantTemplateMeta {
  templateType: 'settings_assistant';
  stage: 'ready';
}

export interface SettingsAssistantSnapshot {
  settings: Record<string, unknown>;
  goals: Goal[];
  scopes: Scope[];
  ready: boolean;
}

export type SettingsAssistantModuleId =
  | 'settings.preferences'
  | 'settings.appearance'
  | 'goals.items'
  | 'scopes.catalog'
  | 'scenes.groups';

export type SettingsAssistantRequest =
  | { tool: 'search_help'; query: string }
  | { tool: 'get_help_topic'; id: string }
  | {
    tool: 'read_context';
    moduleId: SettingsAssistantModuleId;
    query?: string;
    id?: string;
    keys?: string[];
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
  error?: string;
}

export type SettingsAssistantStep =
  | { kind: 'read'; requests: SettingsAssistantRequest[] }
  | { kind: 'reply' | 'clarify'; reply: string; pageIds?: string[] };

export interface SettingsAssistantHelpTopic {
  id: string;
  title: string;
  keywords: string[];
  content: string;
  pageIds: string[];
}

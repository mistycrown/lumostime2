/**
 * @file settingsAssistantInitialData.ts
 * @updated 2026-11-16: Resolves merge target refs alongside new-user default reference normalization.
 * @input Local records and configuration snapshots; no network or storage writes
 * @output Seed-data classification and personal-only context for new-user onboarding
 * @pos Service (Settings Assistant Context)
 * @updated 2026-11-15: Excludes built-in examples without mistaking edited examples for personal-free data.
 */
import { CATEGORIES, INITIAL_GOALS, INITIAL_LOGS, INITIAL_TODOS, MOCK_TODO_CATEGORIES, SCOPES } from '../constants';
import type { Log } from '../types';
import type { SettingsAssistantSnapshot } from '../types/settingsAssistant';
import { getActivitySetupProfile } from './activitySetupProfile';
import type { ActivitySetupEntity, ActivitySetupPlan, ActivitySetupProposal, ActivitySetupState } from '../types/activitySetup';

const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const without = (value: object, keys: string[]) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
export const matchesInitialSettingsItem = (value: { id: string }, template: { id: string }, ignored: string[] = ['icon', 'uiIcon']) => (
  value.id === template.id && canonical(without(value, ignored)) === canonical(without(template, ignored))
);
const calendarDay = (time: number) => { const date = new Date(time); return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()); };
const wallTime = (time: number) => { const date = new Date(time); return [date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()]; };

export function classifySettingsAssistantLogs(logs: Log[]): 'empty' | 'initial' | 'personal' {
  if (!logs.length) return 'empty';
  if (logs.length !== INITIAL_LOGS.length || new Set(logs.map((item) => item.id)).size !== logs.length) return 'personal';
  const anchor = logs.find((item) => item.id === 'l_today_1');
  const templateAnchor = INITIAL_LOGS.find((item) => item.id === 'l_today_1');
  if (!anchor || !templateAnchor) return 'personal';
  const dayShift = calendarDay(anchor.startTime) - calendarDay(templateAnchor.startTime);
  return logs.every((log) => {
    const template = INITIAL_LOGS.find((item) => item.id === log.id);
    if (!template || !matchesInitialSettingsItem(log, template, ['startTime', 'endTime'])) return false;
    const relative = /^l_(?:today|y|d\d+|extra)_/u.test(log.id);
    return (['startTime', 'endTime'] as const).every((key) => {
      const actual = log[key]; const expected = template[key];
      if (actual === undefined || expected === undefined) return actual === expected;
      return Number.isFinite(actual) && Number.isFinite(expected) && (relative
        ? calendarDay(actual) - calendarDay(expected) === dayShift && canonical(wallTime(actual)) === canonical(wallTime(expected))
        : actual === expected);
    });
  }) ? 'initial' : 'personal';
}

export function personalSettingsAssistantSnapshot(snapshot: SettingsAssistantSnapshot): SettingsAssistantSnapshot {
  if (!snapshot.categories || !getActivitySetupProfile(snapshot.categories, snapshot).isNewUser) return snapshot;
  const initialTodo = (todo: NonNullable<SettingsAssistantSnapshot['todos']>[number]) => INITIAL_TODOS.some((template) => {
    const fromDemoProgress = { ...template, ...(template.isProgress ? { completedUnits: INITIAL_LOGS.filter((log) => log.linkedTodoId === template.id).reduce((sum, log) => sum + (log.progressIncrement || 0), 0) } : {}) };
    return matchesInitialSettingsItem(todo, template, ['icon', 'uiIcon', 'completedAt']) || matchesInitialSettingsItem(todo, fromDemoProgress, ['icon', 'uiIcon', 'completedAt']);
  });
  return { ...snapshot,
    categories: [],
    scopes: snapshot.scopes.filter((item) => !SCOPES.some((template) => matchesInitialSettingsItem(item, template))),
    todos: snapshot.todos?.filter((item) => !initialTodo(item)),
    todoCategories: snapshot.todoCategories?.filter((item) => !MOCK_TODO_CATEGORIES.some((template) => matchesInitialSettingsItem(item, template))),
    goals: snapshot.goals.filter((item) => !INITIAL_GOALS.some((template) => matchesInitialSettingsItem(item, template)))
  };
}

/** Reuses only verified built-in names locally; the model never needs the hidden seed IDs. */
export function normalizeNewUserActivityProposal(state: ActivitySetupState, proposal: ActivitySetupProposal): ActivitySetupProposal {
  const next = structuredClone(proposal);
  const reuse = (item: ActivitySetupEntity, candidates: { id: string; name: string }[]) => {
    const existing = !item.id && candidates.find((candidate) => candidate.name.trim() === item.name);
    if (existing) item.id = existing.id;
  };
  for (const category of next.categories) {
    reuse(category, state.categories);
    const existing = state.categories.find((item) => item.id === category.id);
    for (const activity of category.activities) reuse(activity, existing?.activities ?? []);
  }
  for (const scope of next.scopes) reuse(scope, state.scopes.filter((item) => SCOPES.some((template) => matchesInitialSettingsItem(item, template))));
  for (const category of next.todoCategories) reuse(category, state.todoCategories.filter((item) => MOCK_TODO_CATEGORIES.some((template) => matchesInitialSettingsItem(item, template))));
  const entries = [
    ...next.categories.map((item) => ({ kind: 'category', item })), ...next.categories.flatMap((category) => category.activities.map((item) => ({ kind: 'activity', item }))),
    ...next.scopes.map((item) => ({ kind: 'scope', item })), ...next.todoCategories.map((item) => ({ kind: 'todoCategory', item })), ...next.todos.map((item) => ({ kind: 'todo', item }))
  ];
  const used = new Set([...state.categories, ...state.categories.flatMap((category) => category.activities), ...state.scopes, ...state.todoCategories, ...state.todos].map((item) => item.id));
  const reserved = new Set([...used, ...entries.map(({ item }) => item.ref)]);
  const refs = new Map<string, string>();
  let index = 0;
  for (const { item } of entries) if (used.has(item.ref) && item.id !== item.ref) {
    let ref: string; do { ref = `onboarding-ref-${++index}`; } while (reserved.has(ref));
    reserved.add(ref); refs.set(item.ref, ref);
  }
  const reference = (ref: string, kind: string) => entries.some((entry) => entry.kind === kind && entry.item.ref === ref) ? refs.get(ref) ?? ref : ref;
  for (const todo of next.todos) {
    todo.categoryRef = reference(todo.categoryRef, 'todoCategory');
    if (todo.activityRef) todo.activityRef = reference(todo.activityRef, 'activity');
    todo.scopeRefs = todo.scopeRefs.map((ref) => reference(ref, 'scope'));
  }
  next.links = next.links.map((link) => ({ activityRef: reference(link.activityRef, 'activity'), scopeRef: reference(link.scopeRef, 'scope') }));
  if (next.merges) next.merges = next.merges.map((merge) => ({ ...merge, targetActivityRef: reference(merge.targetActivityRef, 'activity') }));
  for (const { item } of entries) item.ref = refs.get(item.ref) ?? item.ref;
  return next;
}

/** Keeps the complete personal draft while leaving untouched seed data in local storage. */
export function personalActivitySetupPreview(plan: ActivitySetupPlan, state: ActivitySetupState): ActivitySetupPlan['preview'] {
  const preview = plan.preview;
  if (!preview) return preview;
  const visible = personalSettingsAssistantSnapshot({ ...state, settings: {}, goals: [], ready: true, timeRecordCount: 0, activeTimerCount: 0 });
  const scopes = new Set(visible.scopes.map((item) => item.id));
  const todos = new Set(visible.todos?.map((item) => item.id));
  const todoCategories = new Set(visible.todoCategories?.map((item) => item.id));
  const categories = preview.categories.map((category) => ({ ...category, activities: category.activities.filter((activity) => activity.change || !CATEGORIES.some((template) => template.activities.some((item) => item.id === activity.id))) }))
    .filter((category) => category.change || category.activities.length || !CATEGORIES.some((template) => template.id === category.id));
  return { ...preview, initialDefaultsOmitted: true, categories,
    scopes: preview.scopes.filter((scope) => scope.change || scopes.has(scope.id)),
    todoCategories: preview.todoCategories.map((category) => ({ ...category, todos: category.todos.filter((todo) => todo.change || todos.has(todo.id)) }))
      .filter((category) => category.change || category.todos.length || todoCategories.has(category.id))
  };
}

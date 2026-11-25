/**
 * @file settingsAssistantContext.ts
 * @updated 2026-11-24: Exposes only boolean and staged milestone configuration in goal context.
 * @updated 2026-11-18: Projects enabled attribute choices and rule experience effects without notes or balances.
 * @updated 2026-11-18: Projects editable scene card fields and safe linked-target names and IDs.
 * @updated 2026-11-15: Omits built-in onboarding examples from new users' personal context.
 * @updated 2026-11-15: Reports program-verified default labels and aggregate usage evidence.
 * @updated 2026-11-11: Projects paginated goal hierarchy and achievement rules without private notes or progress.
 * @updated 2026-11-09: Exposes independent kind counts, filters and a consistent collection revision for paging.
 * @updated 2026-11-09: Reads time-block guidance and paginated scene/card references without private review content.
 * @updated 2026-11-08: Adds skill loading and bounded activity-system structure projections.
 * @input Validated read requests, live whitelisted snapshots and read-only storage
 * @output Bounded help/configuration results with provenance and pagination
 * @pos Service (AI Settings Assistant)
 * @updated 2026-11-08: Adds on-demand projections without writing storage or reading credentials/logs.
 */
import { DEFAULT_SCENE_PRESETS } from '../constants/scenePresets';
import { SETTINGS_ASSISTANT_HELP, SETTINGS_ASSISTANT_STRUCTURE_KINDS } from '../constants/settingsAssistantHelp';
import { ACHIEVEMENT_RULES_SKILL, ACTIVITY_SYSTEM_SKILL, GOAL_BREAKDOWN_SKILL, TIME_BLOCKS_SKILL } from '../constants/settingsAssistantSkills';
import { readSceneSetupState } from './sceneSetupCommands';
import { sceneSetupCardTitle } from './sceneSetupCards';
import { readSceneCardTargets } from './sceneCardTargets';
import { getActivitySetupProfile } from './activitySetupProfile';
import type { SceneGroupState } from '../types';
import type {
  SettingsAssistantContextResult,
  SettingsAssistantRequest,
  SettingsAssistantSnapshot
} from '../types/settingsAssistant';
import { buildSceneGroupStateFromLegacySlots, findAutoSwitchTargetGroup } from '../utils/sceneGroupStorage';

export const SETTINGS_ASSISTANT_FIELDS = {
  'settings.preferences': [
    { key: 'autocompleteEnabled', title: '自动补全' },
    { key: 'autoFocusNote', title: '备注自动聚焦' },
    { key: 'allowConcurrentTimers', title: '允许同时计时' },
    { key: 'timelineGalleryMode', title: '时间线画廊模式' },
    { key: 'timelineSortOrder', title: '时间线排序' },
    { key: 'timelineLayout', title: '时间线布局' },
    { key: 'collapseThreshold', title: '文本折叠字数' }
  ],
  'settings.appearance': [
    { key: 'themeMode', title: '主题模式' },
    { key: 'colorScheme', title: '配色方案' },
    { key: 'fontScale', title: '字体缩放' }
  ]
} as const;

const metricLabels = {
  duration_raw: '投入时长', duration_weighted: '有效时长', duration_limit: '时长上限',
  task_count: '任务数量', frequency_days: '活跃天数', record_count: '记录次数'
} as const;

const matches = (query: string | undefined, ...values: (string | undefined)[]) => (
  !query || values.some((value) => value?.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()))
);

const revisionOf = (items: unknown[]): string => {
  let hash = 2166136261;
  for (const char of JSON.stringify(items)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
};

export const settingsAssistantResult = (
  source: string,
  items: unknown[],
  options: Partial<Pick<SettingsAssistantContextResult, 'status' | 'error' | 'nextOffset' | 'totalCount' | 'truncated'>> = {}
): SettingsAssistantContextResult => {
  if (JSON.stringify(items).length > 24000) {
    return {
      source, schemaVersion: 1, dataRevision: revisionOf([]), loadedAt: new Date().toISOString(),
      status: 'error', items: [], totalCount: options.totalCount ?? items.length, truncated: true,
      error: '结果超过单次读取预算，请使用 id、关键词或较小的 limit 缩小范围。'
    };
  }
  return {
    source,
    schemaVersion: 1,
    dataRevision: revisionOf(items),
    loadedAt: new Date().toISOString(),
    status: items.length ? 'ok' : 'empty',
    items,
    totalCount: items.length,
    truncated: false,
    ...options
  };
};

const pageItems = (source: string, items: unknown[], offset = 0, limit = 20) => {
  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.max(1, Math.min(40, Math.floor(limit)));
  const page = items.slice(safeOffset, safeOffset + safeLimit);
  const truncated = safeOffset + page.length < items.length;
  return settingsAssistantResult(source, page, {
    totalCount: items.length,
    truncated,
    ...(truncated ? { nextOffset: safeOffset + page.length } : {})
  });
};

const readScenes = (storage: Pick<Storage, 'getItem'>): SceneGroupState => {
  const raw = storage.getItem('sceneGroupState');
  if (raw !== null) {
    const state = JSON.parse(raw) as SceneGroupState;
    if (!state || !Array.isArray(state.groups) || !state.groups.every((group) => (
      group && typeof group.id === 'string' && typeof group.name === 'string' && Array.isArray(group.timeSlots)
    ))) throw new Error('Invalid scene state');
    return state;
  }
  const legacy = storage.getItem('sceneTimeSlots');
  const slots = legacy === null ? DEFAULT_SCENE_PRESETS : JSON.parse(legacy);
  if (!Array.isArray(slots)) throw new Error('Invalid legacy scene state');
  return buildSceneGroupStateFromLegacySlots(slots);
};

export function readSettingsAssistantContext(
  request: SettingsAssistantRequest,
  getSnapshot: () => SettingsAssistantSnapshot,
  storage: Pick<Storage, 'getItem'> = localStorage
): SettingsAssistantContextResult {
  const source = request.tool === 'read_context' ? request.moduleId : request.tool;
  try {
    if (request.tool === 'read_skill') {
      const skill = request.id === 'time_blocks' ? TIME_BLOCKS_SKILL : request.id === 'goal_breakdown' ? GOAL_BREAKDOWN_SKILL : request.id === 'achievement_rules' ? ACHIEVEMENT_RULES_SKILL : ACTIVITY_SYSTEM_SKILL;
      return settingsAssistantResult(source, [skill]);
    }
    if (request.tool === 'search_help') {
      const terms = request.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
      const ranked = SETTINGS_ASSISTANT_HELP.map((topic) => ({
        topic,
        score: terms.reduce((score, term) => score + (
          [topic.title, ...topic.keywords].some((value) => value.toLocaleLowerCase().includes(term) || term.includes(value.toLocaleLowerCase())) ? 3
            : topic.content.toLocaleLowerCase().includes(term) ? 1 : 0
        ), 0)
      })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
      return settingsAssistantResult(source, ranked.slice(0, 5).map(({ topic }) => ({
        id: topic.id, title: topic.title, summary: topic.content, pageIds: topic.pageIds
      })), { totalCount: ranked.length, truncated: ranked.length > 5 });
    }
    if (request.tool === 'get_help_topic') {
      const topic = SETTINGS_ASSISTANT_HELP.find((item) => item.id === request.id);
      return settingsAssistantResult(source, topic ? [{ ...topic, version: 1 }] : []);
    }
    if (request.moduleId === 'scenes.structure') {
      const state = readSceneSetupState(storage);
      const items = state.groups.flatMap((g) => [
        { kind: 'group', id: g.id, name: g.name, autoSwitch: g.autoSwitch, switchMode: state.switchMode, isActive: state.activeGroupId === g.id },
        ...g.timeSlots.flatMap((s) => [
          { kind: 'slot', id: s.id, name: s.name, groupId: g.id, groupName: g.name, icon: s.icon, uiIcon: s.uiIcon, startTime: s.startTime, endTime: s.endTime, disableAutoSwitch: s.disableAutoSwitch === true },
          ...s.cards.map((c) => ({ kind: 'card', id: c.id, name: sceneSetupCardTitle(c), groupId: g.id, groupName: g.name, slotId: s.id, slotName: s.name,
            type: c.type, icon: c.icon, uiIcon: c.uiIcon, color: c.color, autoEnterFocus: c.autoEnterFocus,
            principleSource: c.principleSource, principleId: c.principleId, principleGroupId: c.principleGroupId,
            filterActivityIds: c.filterActivityIds, enableGoal: c.enableGoal, goalValue: c.goalValue, goalType: c.goalType,
            action: { type: c.action?.type, categoryId: c.action?.categoryId, activityId: c.action?.activityId, todoId: c.action?.todoId,
              checkItemId: c.action?.checkItemId, checkActionMode: c.action?.checkActionMode, targetView: c.action?.targetView,
              sourceType: c.action?.sourceType, dateOffset: c.action?.dateOffset, questionId: c.action?.questionId } }))
        ])
      ] as Record<string, unknown>[]).filter((item) => (!request.id || item.id === request.id || item.groupId === request.id || item.slotId === request.id)
        && matches(request.query, item.name as string, item.groupName as string, item.slotName as string));
      return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
    }
    if (request.moduleId === 'scenes.cardTargets') {
      const items = readSceneCardTargets(getSnapshot(), storage).filter((item) => (!request.id || item.id === request.id)
        && matches(request.query, item.id, item.name, item.kind, 'groupName' in item ? item.groupName : undefined));
      return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
    }
    if (request.moduleId === 'goals.structure') {
      const snapshot = getSnapshot();
      if (!snapshot.ready) return settingsAssistantResult(source, [], { status: 'not_ready', error: '应用数据尚未加载完成。' });
      if (snapshot.goalsV2 !== undefined) {
        const scopeNames = new Map(snapshot.scopes.map((scope) => [scope.id, scope.name]));
        const items = snapshot.goalsV2.filter((goal) => !goal.deletedAt && (!request.id || goal.id === request.id) && matches(request.query, goal.title, goal.motivation, scopeNames.get(goal.scopeId))).map((goal) => ({
          kind: 'goal_v2', id: goal.id, title: goal.title, scopeId: goal.scopeId, scopeName: scopeNames.get(goal.scopeId) || '未找到领域', startDate: goal.startDate, endDate: goal.endDate, status: goal.status, motivation: goal.motivation, schemaVersion: goal.schemaVersion,
          items: goal.items.map((item) => ({
            id: item.id, title: item.title, kind: item.kind, weight: item.weight,
            ...(item.kind === 'log_metric'
              ? { metric: item.metric, targetValue: item.targetValue, startDate: item.startDate, endDate: item.endDate, filterExpression: item.filterExpression, checkpoints: item.checkpoints?.map((checkpoint) => ({ id: checkpoint.id, title: checkpoint.title, startDate: checkpoint.startDate, endDate: checkpoint.endDate, targetValue: checkpoint.targetValue, weight: checkpoint.weight })) }
              : item.kind === 'todo_project'
                ? { mode: item.mode, parentTodoId: item.parentTodoId, targetValue: item.targetValue, filterExpression: item.filterExpression }
                : item.kind === 'habit_rate'
                  ? { habitId: item.habitId, targetRate: item.targetRate }
                  : { inputType: item.inputType, isCompleted: item.isCompleted, completedAt: item.completedAt, stages: item.stages?.map((stage) => ({ id: stage.id, title: stage.title, weight: stage.weight, completedAt: stage.completedAt })) })
          }))
        }));
        return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
      }
      if (!snapshot.majorGoals) return settingsAssistantResult(source, [], { status: 'not_ready', error: '目标系列尚未加载完成。' });
      const scopeNames = new Map(snapshot.scopes.map((scope) => [scope.id, scope.name]));
      const project = (item: SettingsAssistantSnapshot['goals'][number] | NonNullable<SettingsAssistantSnapshot['majorGoals']>[number], kind: 'series' | 'goal') => ({
        kind, id: item.id, title: item.title, scopeId: item.scopeId, scopeName: scopeNames.get(item.scopeId) || '未找到领域',
        metric: item.metric, metricLabel: metricLabels[item.metric], targetValue: item.targetValue,
        targetUnit: ['duration_raw', 'duration_weighted', 'duration_limit'].includes(item.metric) ? 'seconds' : item.metric === 'frequency_days' ? 'days' : 'count',
        startDate: item.startDate, endDate: item.endDate, status: item.status,
        majorGoalId: kind === 'goal' ? (item as SettingsAssistantSnapshot['goals'][number]).majorGoalId : undefined,
        filterActivityIds: item.filterActivityIds, filterTodoCategories: item.filterTodoCategories,
        filterTodoCategorySource: item.filterTodoCategorySource, filterExpression: item.filterExpression
      });
      const items = [
        ...snapshot.majorGoals.map((goal) => project(goal, 'series')),
        ...snapshot.goals.map((goal) => project(goal, 'goal'))
      ].filter((item) => (!request.id || item.id === request.id || item.majorGoalId === request.id) && matches(request.query, item.title, item.scopeName));
      return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
    }
    if (request.moduleId === 'scenes.groups') {
      const state = readScenes(storage);
      const automaticGroup = state.switchMode === 'auto' ? findAutoSwitchTargetGroup(state) : null;
      const groups = state.groups.filter((group) => (
        (!request.id || group.id === request.id) && matches(request.query, group.name, ...group.timeSlots.map((slot) => slot.name))
      )).map((group) => ({
        id: group.id, name: group.name,
        switchMode: state.switchMode || 'manual',
        isStoredActiveGroup: group.id === state.activeGroupId,
        isMatchedAutomaticGroup: group.id === automaticGroup?.id,
        autoSwitch: group.autoSwitch ? {
          mode: group.autoSwitch.mode, startDate: group.autoSwitch.startDate,
          endDate: group.autoSwitch.endDate, weekdays: group.autoSwitch.weekdays
        } : undefined,
        timeSlotCount: group.timeSlots.length,
        timeSlotsTruncated: group.timeSlots.length > 12,
        timeSlots: group.timeSlots.slice(0, 12).map((slot) => ({
          id: slot.id, name: slot.name, startTime: slot.startTime, endTime: slot.endTime,
          disableAutoSwitch: slot.disableAutoSwitch === true,
          cardCount: slot.cards.length, cardsTruncated: slot.cards.length > 8,
          cards: slot.cards.slice(0, 8).map((card) => ({ id: card.id, type: card.type, title: card.title }))
        }))
      }));
      return pageItems(source, groups, request.offset, request.limit);
    }
    const snapshot = getSnapshot();
    if (!snapshot.ready) return settingsAssistantResult(source, [], { status: 'not_ready', error: '应用数据尚未加载完成，请稍后再试。' });
    if (request.moduleId === 'achievement.rules') {
      if (!snapshot.achievementReady || !snapshot.achievementRules || !snapshot.checkTemplates) return settingsAssistantResult(source, [], { status: 'not_ready', error: '成就规则或日课尚未加载完成。' });
      const items = [
        ...snapshot.achievementRules.map((rule) => ({ kind: 'rule', id: rule.id, name: rule.name, enabled: rule.enabled, effectType: rule.effectType, targetType: rule.targetType, targetIds: rule.targetIds, filterExpression: rule.filterExpression, unitAmount: rule.unitAmount, deltaPerUnit: rule.deltaPerUnit, includeSubtasks: rule.includeSubtasks, useCheckStreakMultiplier: rule.useCheckStreakMultiplier,
          attributeEffects: (rule.attributeEffects ?? (rule.attributeEffect ? [rule.attributeEffect] : [])).map(({ attributeId, expPerUnit, direction }) => ({ attributeId, expPerUnit, direction })) })),
        ...(snapshot.achievementAttributes ?? []).map(({ id, name, enabled }) => ({ kind: 'attribute', id, name, enabled })),
        ...snapshot.checkTemplates.filter((item) => item.enabled && item.isDaily).map((item) => ({ kind: 'checkCategory', id: item.title, name: item.title }))
      ].filter((item) => (!request.id || item.id === request.id) && matches(request.query, item.name));
      return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
    }
    if (request.moduleId === 'setup.structure') {
      if (!snapshot.categories || !snapshot.todos || !snapshot.todoCategories || !snapshot.autoLinkRules) {
        return settingsAssistantResult(source, [], { status: 'not_ready', error: '当前环境尚未提供活动体系数据。' });
      }
      const items = [
        ...snapshot.categories.map((category) => ({ kind: 'category', id: category.id, name: category.name, icon: category.icon, uiIcon: category.uiIcon, isArchived: category.isArchived === true,
          deletionAvailability: snapshot.tagDeletionAvailability?.categories[category.id] })),
        ...snapshot.categories.flatMap((category) => category.activities.map((activity) => ({ kind: 'activity', id: activity.id, name: activity.name, icon: activity.icon, uiIcon: activity.uiIcon, categoryId: category.id, categoryName: category.name, isArchived: category.isArchived === true || activity.isArchived === true,
          deletionAvailability: snapshot.tagDeletionAvailability?.activities[activity.id] }))),
        ...snapshot.scopes.map((scope) => ({ kind: 'scope', id: scope.id, name: scope.name, icon: scope.icon, uiIcon: scope.uiIcon, isArchived: scope.isArchived === true })),
        ...snapshot.todoCategories.map((category) => ({ kind: 'todoCategory', id: category.id, name: category.name, icon: category.icon, uiIcon: category.uiIcon, isArchived: category.isArchived === true })),
        ...snapshot.todos.map((todo) => ({ kind: 'todo', id: todo.id, name: todo.title, icon: todo.icon, uiIcon: todo.uiIcon, categoryId: todo.categoryId, activityId: todo.linkedActivityId, scopeIds: todo.defaultScopeIds, isCompleted: todo.isCompleted, abandonedAt: todo.abandonedAt, parentTodoId: todo.parentTodoId })),
        ...snapshot.autoLinkRules.map((rule) => ({ kind: 'autoLink', id: rule.id, name: '自动关联', activityId: rule.activityId, scopeId: rule.scopeId }))
      ];
      const countsByKind = Object.fromEntries(SETTINGS_ASSISTANT_STRUCTURE_KINDS.map((kind) => [kind, items.filter((item) => item.kind === kind).length])) as SettingsAssistantContextResult['countsByKind'];
      const selected = items.filter((item) => (!request.kinds || request.kinds.some((kind) => kind === item.kind)) && (!request.id || item.id === request.id) && matches(request.query, item.name, item.id));
      const setupProfile = getActivitySetupProfile(snapshot.categories!, snapshot);
      return { ...pageItems(source, selected, request.offset, request.limit ?? 40), offset: request.offset ?? 0, countsByKind, collectionRevision: revisionOf([items, setupProfile]), setupProfile };
    }
    if (request.moduleId === 'settings.preferences' || request.moduleId === 'settings.appearance') {
      const definitions = SETTINGS_ASSISTANT_FIELDS[request.moduleId];
      if (request.keys?.some((key) => !definitions.some((field) => field.key === key))) {
        return settingsAssistantResult(source, [], { status: 'error', error: '请求了未开放的设置字段，请使用目录中的 key。' });
      }
      const items = definitions.filter((field) => !request.keys || request.keys.includes(field.key)).map((field) => {
        const value = snapshot.settings[field.key];
        return {
          key: field.key, title: field.title,
          available: ['boolean', 'string', 'number'].includes(typeof value),
          value: ['boolean', 'string', 'number'].includes(typeof value) ? value : null
        };
      });
      return settingsAssistantResult(source, items);
    }
    if (request.moduleId === 'scopes.catalog') {
      const items = snapshot.scopes.filter((scope) => (
        (!request.id || scope.id === request.id) && matches(request.query, scope.name)
      )).map((scope) => ({ id: scope.id, name: scope.name }));
      return { ...pageItems(source, items, request.offset, request.limit), offset: request.offset ?? 0, collectionRevision: revisionOf(items) };
    }
    if (request.moduleId === 'goals.items') {
      const scopeNames = new Map(snapshot.scopes.map((scope) => [scope.id, scope.name]));
      return pageItems(source, snapshot.goals.filter((goal) => (
        (!request.id || goal.id === request.id) && matches(request.query, goal.title, scopeNames.get(goal.scopeId))
      )).map((goal) => ({
        id: goal.id, title: goal.title, scopeId: goal.scopeId, scopeName: scopeNames.get(goal.scopeId),
        metric: goal.metric, metricLabel: metricLabels[goal.metric], targetValue: goal.targetValue,
        targetUnit: ['duration_raw', 'duration_weighted', 'duration_limit'].includes(goal.metric) ? 'seconds'
          : goal.metric === 'frequency_days' ? 'days' : 'count',
        startDate: goal.startDate, endDate: goal.endDate, status: goal.status,
        majorGoalId: goal.majorGoalId, filterActivityIds: goal.filterActivityIds,
        filterTodoCategories: goal.filterTodoCategories, filterTodoCategorySource: goal.filterTodoCategorySource,
        filterExpression: goal.filterExpression
      })), request.offset, request.limit);
    }
    return settingsAssistantResult(source, [], { status: 'error', error: '未开放此数据模块。' });
  } catch {
    return settingsAssistantResult(source, [], { status: 'error', error: '读取失败，当前配置无法确认；请打开对应设置页面检查。' });
  }
}

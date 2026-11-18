/**
 * @file sceneSetupCards.ts
 * @input Model-proposed card fields, existing scene cards and live target choices
 * @output Validated native scene cards and concise preview labels
 * @pos Service (Settings Assistant Scene Cards)
 * @updated 2026-11-18: Supports creating and editing every scene card type without triggering actions.
 */
import type { SceneCardData, SceneCardType } from '../types';
import type { SceneCardTarget, SceneSetupCard, SceneSetupSnapshot } from '../types/sceneSetup';
import { isActivitySetupEmoji, isActivitySetupUIIcon } from './activitySetupIcons';
import { SCENE_NAVIGATION_TARGETS, SCENE_REVIEW_OFFSETS, SCENE_REVIEW_OFFSET_LABELS } from './sceneCardTargets';

export class SceneSetupProposalError extends Error {}
function fail(message: string): never { throw new SceneSetupProposalError(message); }

const TYPE_FIELDS = {
  timer: ['activityId', 'autoEnterFocus'],
  todo: ['todoId', 'autoEnterFocus'],
  checklist: ['checkItemId', 'checkActionMode'],
  navigation: ['targetView'],
  principle: ['principleSource', 'principleId', 'principleGroupId'],
  reference: ['sourceType', 'dateOffset', 'questionId', 'fallbackText'],
  stats: ['filterActivityIds', 'enableGoal', 'goalValue', 'goalType']
} satisfies Record<SceneCardType, (keyof SceneSetupCard)[]>;

const identifier = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 150;
const boundedText = (limit: number) => (value: unknown) => typeof value === 'string' && value.length <= limit;
const oneOf = (...choices: readonly string[]) => (value: unknown) => typeof value === 'string' && choices.includes(value);
const flag = (value: unknown) => typeof value === 'boolean';
const validators: Record<keyof Omit<SceneSetupCard, 'id' | 'ref'>, (value: unknown) => boolean> = {
  type: oneOf(...Object.keys(TYPE_FIELDS)),
  title: boundedText(120),
  icon: isActivitySetupEmoji,
  uiIcon: isActivitySetupUIIcon,
  color: (value) => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value),
  frontText: boundedText(600),
  backText: boundedText(600),
  autoEnterFocus: flag,
  activityId: identifier,
  todoId: identifier,
  checkItemId: identifier,
  checkActionMode: oneOf('toggle', 'increment', 'reset'),
  targetView: oneOf(...Object.keys(SCENE_NAVIGATION_TARGETS)),
  principleSource: oneOf('manual', 'library', 'random'),
  principleId: identifier,
  principleGroupId: (value) => value === null || identifier(value),
  sourceType: oneOf(...Object.keys(SCENE_REVIEW_OFFSETS)),
  dateOffset: oneOf(...Object.values(SCENE_REVIEW_OFFSETS).flat()),
  questionId: identifier,
  fallbackText: boundedText(600),
  filterActivityIds: (value) => Array.isArray(value) && value.length <= 100 && value.every(identifier) && new Set(value).size === value.length,
  enableGoal: flag,
  goalValue: (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
  goalType: oneOf('min', 'max')
};
const typedFields = new Set<string>(Object.values(TYPE_FIELDS).flat());

export function parseSceneSetupCardFields(raw: Record<string, unknown>) {
  const fields = Object.entries(raw).filter(([key]) => key !== 'id' && key !== 'ref');
  for (const [key, value] of fields) {
    if (!Object.prototype.hasOwnProperty.call(validators, key) || !validators[key as keyof typeof validators](value)) {
      fail(`场景卡片字段 ${key} 无效或不支持。`);
    }
  }
  return Object.fromEntries(fields) as Omit<SceneSetupCard, 'id' | 'ref'>;
}

export function sceneSetupCardTitle(card: SceneCardData): string {
  return card.type === 'principle' && card.principleSource === 'random' ? '随机原则' : card.title || '未命名卡片';
}

export function buildSceneSetupCard(
  patch: SceneSetupCard, old: SceneCardData | undefined, snapshot: SceneSetupSnapshot, usedTargets: Set<SceneCardTarget>
): { card: SceneCardData; detail: string } {
  const type = patch.type ?? old?.type ?? fail('新增场景卡片必须指定类型。');
  if (!Object.prototype.hasOwnProperty.call(TYPE_FIELDS, type)) fail('不支持的场景卡片类型。');
  for (const field of Object.keys(patch)) {
    if (typedFields.has(field) && !TYPE_FIELDS[type].some((allowed) => allowed === field)) fail(`${type} 卡片不支持字段 ${field}。`);
  }
  const previous = old?.type === type ? old : undefined;
  const card: SceneCardData = {
    ...previous,
    id: old?.id ?? `scene-card-${crypto.randomUUID()}`,
    type,
    title: patch.title?.trim() ?? old?.title ?? '',
    action: { ...previous?.action, type: previous?.action?.type ?? 'none' }
  };
  for (const field of ['icon', 'uiIcon', 'color', 'frontText', 'backText'] as const) {
    const value = patch[field] ?? old?.[field];
    if (value !== undefined) card[field] = value;
  }
  if (patch.autoEnterFocus !== undefined) card.autoEnterFocus = patch.autoEnterFocus;
  const target = (kind: SceneCardTarget['kind'], id: string | undefined, message: string,
    predicate: (item: SceneCardTarget) => boolean = () => true) => {
    const entry = snapshot.cardTargets?.find((item) => item.kind === kind && item.id === id && predicate(item));
    if (!entry) return fail(message);
    usedTargets.add(entry);
    return entry;
  };
  const activeCategory = (id: string | undefined) => snapshot.structure.categories
    .find((category) => !category.isArchived && category.activities.some((item) => item.id === id && !item.isArchived));
  let detail: string;
  switch (type) {
    case 'timer': {
      const id = patch.activityId ?? previous?.action?.activityId;
      if (patch.activityId !== undefined || !previous) {
        const category = activeCategory(id);
        if (!category || !id) return fail('计时卡片引用的活动不存在或已归档。');
        card.action = { ...card.action, type: 'startTimer', activityId: id, categoryId: category.id };
      }
      const category = activeCategory(id);
      detail = `计时入口：${category?.activities.find((item) => item.id === id)?.name ?? '所选活动'}`;
      const scopes = snapshot.structure.autoLinkRules.filter((rule) => rule.activityId === id)
        .map((rule) => snapshot.structure.scopes.find((scope) => scope.id === rule.scopeId)?.name).filter(Boolean);
      if (scopes.length) detail += `；已有领域关联规则：${scopes.join('、')}`;
      break;
    }
    case 'todo': {
      const id = patch.todoId ?? previous?.action?.todoId;
      const todo = snapshot.structure.todos.find((item) => item.id === id);
      if (patch.todoId !== undefined || !previous) {
        if (!todo || todo.isCompleted || todo.abandonedAt || snapshot.structure.todoCategories.some((cat) => cat.id === todo.categoryId && cat.isArchived)) return fail('待办卡片引用的任务不存在、已结束或已归档。');
        const parent = snapshot.structure.todos.find((item) => item.id === todo.parentTodoId);
        if (parent?.isCompleted || parent?.abandonedAt) return fail('此子待办的主任务已经结束，请先核对任务状态。');
        if (![todo, ...(parent ? [parent] : [])].some((item) => {
          const category = activeCategory(item.linkedActivityId);
          return category && (!item.linkedCategoryId || item.linkedCategoryId === category.id);
        })) return fail('待办尚未关联可用活动，请先完善活动关联后再设置待办卡片。');
        card.action = { ...card.action, type: 'startTodo', todoId: todo.id };
      }
      detail = `待办入口：${todo?.title ?? '所选待办'}`;
      const parent = todo?.parentTodoId ? snapshot.structure.todos.find((item) => item.id === todo.parentTodoId) : undefined;
      const scopes = (todo?.defaultScopeIds ?? parent?.defaultScopeIds ?? [])
        .map((id) => snapshot.structure.scopes.find((scope) => scope.id === id)?.name).filter(Boolean);
      if (scopes.length) detail += `；待办默认领域：${scopes.join('、')}`;
      break;
    }
    case 'checklist': {
      const id = patch.checkItemId ?? previous?.action?.checkItemId;
      detail = '手动日课';
      if (!previous || patch.checkItemId !== undefined || patch.checkActionMode !== undefined) {
        const check = target('manualCheck', id, '请选择已启用的手动日课。');
        const sameItem = previous?.action?.checkItemId === id;
        const mode = patch.checkActionMode ?? (sameItem ? previous?.action?.checkActionMode : undefined);
        if (check.kind === 'manualCheck' && check.manualMode !== 'count' && mode && mode !== 'toggle') fail('仅计数型日课支持递增或重置。');
        card.action = { type: 'toggleCheck', checkItemId: check.id, ...(mode ? { checkActionMode: mode } : {}) };
        if (!sameItem) delete card.isCompleted;
        detail = `手动日课：${check.name}${mode === 'increment' ? ' · 加一' : mode === 'reset' ? ' · 重置' : ''}`;
      }
      break;
    }
    case 'navigation': {
      const view = patch.targetView ?? previous?.action?.targetView;
      const destination = Object.entries(SCENE_NAVIGATION_TARGETS).find(([id]) => id === view);
      if (!destination && (!previous || patch.targetView !== undefined)) return fail('请选择应用内支持的导航目标。');
      if (destination && (!previous || patch.targetView !== undefined)) card.action = { type: 'navigate', targetView: destination[0] };
      detail = destination ? `导航：${destination[1]}` : '应用内导航';
      break;
    }
    case 'principle': {
      const source = patch.principleSource ?? previous?.principleSource ?? 'manual';
      if (patch.principleId !== undefined && source !== 'library') fail('只有指定原则库条目时可以提供 principleId。');
      if (patch.principleGroupId !== undefined && source !== 'random') fail('只有随机原则才可以设置随机范围。');
      if (source !== 'manual' && (patch.frontText !== undefined || patch.backText !== undefined)) fail('随机或指定原则由原则库提供内容。');
      const sourceChanged = !previous || source !== (previous.principleSource ?? 'manual');
      if (sourceChanged || patch.principleSource !== undefined) card.principleSource = source;
      if (sourceChanged) {
        card.action = { type: 'none' };
        if (source !== 'library') delete card.principleId;
        if (source !== 'random') delete card.principleGroupId;
      }
      if (source === 'random') {
        const id = patch.principleGroupId === undefined ? previous?.principleGroupId : patch.principleGroupId;
        const group = id && (sourceChanged || patch.principleGroupId !== undefined)
          ? target('principleGroup', id, '随机原则分组不存在，请重新选择。') : undefined;
        if (id) card.principleGroupId = id; else delete card.principleGroupId;
        detail = `每日随机 · ${group?.name ?? (id ? '所选分组' : '全部原则')}`;
        if (sourceChanged) card.title = '';
      } else if (source === 'library') {
        if (sourceChanged || patch.principleId !== undefined) {
          const principle = target('principle', patch.principleId, '请选择原则库中的真实原则。');
          card.principleId = principle.id;
          card.title = principle.name;
        }
        detail = '原则库指定条目';
      } else {
        detail = '手写原则';
      }
      if (source !== 'manual' && (sourceChanged || patch.principleId !== undefined)) { card.frontText = ''; card.backText = ''; }
      break;
    }
    case 'reference': {
      const sourceType = patch.sourceType ?? previous?.action?.sourceType;
      const dateOffset = patch.dateOffset ?? previous?.action?.dateOffset;
      if (!previous || patch.sourceType !== undefined || patch.dateOffset !== undefined || patch.questionId !== undefined) {
        if (!sourceType || !dateOffset || !SCENE_REVIEW_OFFSETS[sourceType]?.some((offset) => offset === dateOffset)) return fail('请选择和回顾类型匹配的日期范围。');
        const question = target('reviewQuestion', patch.questionId ?? previous?.action?.questionId, '请选择对应回顾模板中的真实问题。',
          (item) => item.kind === 'reviewQuestion' && item.sourceType === sourceType);
        card.action = { ...card.action, type: 'reference', sourceType, dateOffset, questionId: question.id };
        delete card.referencedAnswer;
        delete card.referencedQuestion;
        detail = `${SCENE_REVIEW_OFFSET_LABELS[dateOffset]}：${question.name}`;
      } else detail = '回顾引用';
      if (patch.fallbackText !== undefined) card.action.fallbackText = patch.fallbackText;
      break;
    }
    case 'stats': {
      if (!previous) card.action = { type: 'none' };
      const filterIds = patch.filterActivityIds;
      if (filterIds?.some((id) => !activeCategory(id))) fail('统计卡片引用的活动不存在或已归档。');
      if (filterIds !== undefined) card.filterActivityIds = filterIds;
      if (patch.enableGoal !== undefined) card.enableGoal = patch.enableGoal;
      if (patch.goalValue !== undefined) card.goalValue = patch.goalValue;
      if (patch.goalType !== undefined) card.goalType = patch.goalType;
      if ((!previous || patch.enableGoal !== undefined || patch.goalValue !== undefined || patch.goalType !== undefined)
        && card.enableGoal && (!card.goalValue || (!card.goalType && !previous?.enableGoal))) fail('统计目标需要明确分钟数及至少或至多。');
      const filters = card.filterActivityIds ?? [];
      const names = filters.map((id) => activeCategory(id)?.activities.find((item) => item.id === id)?.name ?? '所选活动');
      detail = `统计：${names.length ? names.join('、') : '全部活动'}${card.enableGoal ? ` · ${card.goalType === 'max' ? '至多' : '至少'} ${card.goalValue} 分钟` : ''}`;
      break;
    }
  }
  if (!card.title && !(card.type === 'principle' && card.principleSource === 'random')) fail('请提供卡片标题。');
  return { card, detail };
}

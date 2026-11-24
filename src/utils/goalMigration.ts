/**
 * @file goalMigration.ts
 * @input Legacy Goal and MajorGoal collections plus optional evaluation context
 * @output Deterministic v2 goal containers preserving legacy phases as checkpoints
 * @pos Utility (Data Migration)
 * @description Converts legacy metric goals without turning phase targets into parallel progress dimensions.
 * @updated 2026-11-24: Resolves legacy imports while preserving explicit v2 collections and local tombstones.
 */
import { Goal, GoalV2, GoalMetricCheckpoint, MajorGoal } from '../types';
import { evaluateGoal, GoalEvaluationContext } from './goalEvaluation';

interface LegacyMigrationInput {
  goals: Goal[];
  majorGoals: MajorGoal[];
  now?: Date;
  context?: GoalEvaluationContext;
}

const deterministicId = (kind: string, sourceId: string): string => `v2-${kind}-${encodeURIComponent(sourceId)}`;

const normalizeLegacyDate = (date: string): string => {
  if (/^\d{8}$/.test(date)) return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
  return date;
};
const startOf = (date: string): number => new Date(`${normalizeLegacyDate(date)}T00:00:00`).getTime();
const endOf = (date: string): number => new Date(`${normalizeLegacyDate(date)}T00:00:00`).getTime();

const dateBounds = (goals: Goal[], fallbackStart: string, fallbackEnd: string): { startDate: string; endDate: string } => {
  const dates = [...goals.flatMap((goal) => [goal.startDate, goal.endDate]), fallbackStart, fallbackEnd];
  const startDate = dates.length ? dates.reduce((earliest, date) => startOf(date) < startOf(earliest) ? date : earliest) : fallbackStart;
  const endDate = dates.length ? dates.reduce((latest, date) => endOf(date) > endOf(latest) ? date : latest) : fallbackEnd;
  return { startDate, endDate };
};

const checkpointFrom = (goal: Goal): GoalMetricCheckpoint => ({
  id: deterministicId('checkpoint', goal.id),
  title: goal.title,
  startDate: normalizeLegacyDate(goal.startDate),
  endDate: normalizeLegacyDate(goal.endDate),
  targetValue: goal.targetValue,
  motivation: goal.motivation
});

const normalizedStatus = (status: Goal['status'] | MajorGoal['status']): GoalV2['status'] => {
  if (status === 'completed' || status === 'failed' || status === 'archived') return status;
  return 'active';
};

const legacyFilterExpression = (source: Goal | MajorGoal, context?: GoalEvaluationContext): string | undefined => {
  if (source.filterExpression?.trim()) return source.filterExpression.trim();
  if (source.metric === 'task_count') {
    const names = (source.filterTodoCategories || []).flatMap((id) => {
      const category = context?.todoCategories?.find((candidate) => candidate.id === id);
      return category ? [`@${category.name}`] : [];
    });
    return names.length ? names.join(' OR ') : undefined;
  }
  const names = (source.filterActivityIds || []).flatMap((id) => {
    const activity = context?.categories?.flatMap((category) => category.activities).find((candidate) => candidate.id === id);
    return activity ? [`#${activity.name}`] : [];
  });
  return names.length ? names.join(' OR ') : undefined;
};

const makeItem = (source: Goal | MajorGoal, checkpoints: GoalMetricCheckpoint[] = [], context?: GoalEvaluationContext) => {
  const base = {
    id: deterministicId('item', source.id),
    title: source.title,
    weight: 1,
    order: 0
  };
  if (source.metric === 'task_count') {
    return {
      ...base,
      kind: 'todo_project' as const,
      mode: 'filter_count' as const,
      targetValue: source.targetValue,
      startDate: normalizeLegacyDate(source.startDate),
      endDate: normalizeLegacyDate(source.endDate),
      filterExpression: legacyFilterExpression(source, context),
      checkpoints: checkpoints.length ? checkpoints : undefined
    };
  }
  return {
    ...base,
    kind: 'log_metric' as const,
    metric: source.metric,
    targetValue: source.targetValue,
    startDate: normalizeLegacyDate(source.startDate),
    endDate: normalizeLegacyDate(source.endDate),
    filterExpression: legacyFilterExpression(source, context),
    checkpoints: checkpoints.length ? checkpoints : undefined
  };
};

const makeContainer = (
  source: Goal | MajorGoal,
  title: string,
  bounds: { startDate: string; endDate: string },
  item: ReturnType<typeof makeItem>,
  order: number,
  now: Date,
  context?: GoalEvaluationContext
): GoalV2 => {
  const status = normalizedStatus(source.status);
  const createdAt = 'createdAt' in source ? source.createdAt : now.toISOString();
  const goal: GoalV2 = {
    id: deterministicId('goal', source.id),
    title,
    scopeId: source.scopeId,
    motivation: source.motivation,
    startDate: normalizeLegacyDate(bounds.startDate),
    endDate: normalizeLegacyDate(bounds.endDate),
    status,
    completedAt: status === 'completed' ? now.toISOString() : undefined,
    failedAt: status === 'failed' ? now.toISOString() : undefined,
    archivedAt: status === 'archived' ? now.toISOString() : undefined,
    items: [item],
    adjustments: [],
    order,
    createdAt,
    updatedAt: 'updatedAt' in source ? source.updatedAt : now.toISOString(),
    schemaVersion: 2
  };
  if (status === 'archived') {
    const computed = context ? evaluateGoal({ ...goal, status: 'active' }, context, now) : null;
    goal.outcomeBeforeArchive = computed?.status === 'completed' ? 'completed' : computed?.status === 'failed' ? 'failed' : 'abandoned';
  }
  return goal;
};

export const migrateLegacyGoals = ({ goals, majorGoals, now = new Date(), context }: LegacyMigrationInput): GoalV2[] => {
  const migrated: GoalV2[] = [];
  const knownMajorIds = new Set(majorGoals.map((majorGoal) => majorGoal.id));
  const consumedGoalIds = new Set<string>();

  majorGoals.forEach((majorGoal, index) => {
    const phases = goals.filter((goal) => goal.majorGoalId === majorGoal.id);
    phases.forEach((phase) => consumedGoalIds.add(phase.id));
    const bounds = dateBounds(phases, majorGoal.startDate, majorGoal.endDate);
    const source = { ...majorGoal, startDate: normalizeLegacyDate(bounds.startDate), endDate: normalizeLegacyDate(bounds.endDate) };
    const itemSource = { ...majorGoal, startDate: normalizeLegacyDate(bounds.startDate), endDate: normalizeLegacyDate(bounds.endDate) };
    const item = makeItem(itemSource, phases.map(checkpointFrom), context);
    migrated.push(makeContainer(source, majorGoal.title, bounds, item, majorGoal.order ?? index, now, context));
  });

  goals.filter((goal) => !consumedGoalIds.has(goal.id)).forEach((goal, index) => {
    const isOrphan = Boolean(goal.majorGoalId && !knownMajorIds.has(goal.majorGoalId));
    const item = makeItem(goal, [], context);
    migrated.push(makeContainer(goal, goal.title, { startDate: normalizeLegacyDate(goal.startDate), endDate: normalizeLegacyDate(goal.endDate) }, item, goal.order ?? index, now, context));
    if (isOrphan) consumedGoalIds.add(goal.id);
  });

  return migrated;
};

// An explicitly stored empty v2 collection must never resurrect rollback data.
export const resolveMigratedGoals = ({ goalsV2, ...legacy }: LegacyMigrationInput & { goalsV2?: GoalV2[] | null }): GoalV2[] =>
  goalsV2 ?? migrateLegacyGoals(legacy);

export const addMissingMigratedGoals = (current: GoalV2[], migrated: GoalV2[]): GoalV2[] => {
  const existingIds = new Set(current.map((goal) => goal.id));
  return [...current, ...migrated.filter((goal) => !existingIds.has(goal.id))];
};

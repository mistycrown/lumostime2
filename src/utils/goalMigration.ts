/**
 * @file goalMigration.ts
 * @input Legacy Goal and MajorGoal collections plus optional evaluation context
 * @output Deterministic v2 goal containers preserving legacy phases as checkpoints
 * @pos Utility (Data Migration)
 * @description Converts legacy metric goals without turning phase targets into parallel progress dimensions.
 * @updated 2026-11-24: Resolves legacy imports while preserving explicit v2 collections and local tombstones.
 * @updated 2026-11-27: Clamps malformed legacy calendar days and preserves ID-based filters.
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
  if (!/^\d{8}$/.test(date)) return date;
  const year = Math.max(1, Number(date.slice(0, 4)));
  const month = Math.min(12, Math.max(1, Number(date.slice(4, 6))));
  const calendarYear = year < 100 ? year + 400 : year;
  const daysInMonth = new Date(calendarYear, month, 0).getDate();
  const day = Math.min(daysInMonth, Math.max(1, Number(date.slice(6, 8))));
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
const normalizeLegacyRange = (start: string, end: string): { startDate: string; endDate: string } => {
  const startDate = normalizeLegacyDate(start);
  const endDate = normalizeLegacyDate(end);
  return startDate <= endDate ? { startDate, endDate } : { startDate: endDate, endDate: startDate };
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
  ...normalizeLegacyRange(goal.startDate, goal.endDate),
  targetValue: goal.targetValue,
  motivation: goal.motivation
});

const normalizedStatus = (status: Goal['status'] | MajorGoal['status']): GoalV2['status'] => {
  if (status === 'completed' || status === 'failed' || status === 'archived') return status;
  return 'active';
};

const hasExplicitFilter = (source: Goal | MajorGoal): boolean => Boolean(source.filterExpression?.trim());

const makeItem = (source: Goal | MajorGoal, checkpoints: GoalMetricCheckpoint[] = [], context?: GoalEvaluationContext) => {
  const base = {
    id: deterministicId('item', source.id),
    title: source.title,
    weight: 1,
    order: 0
  };
  const range = normalizeLegacyRange(source.startDate, source.endDate);
  if (source.metric === 'task_count') {
    return {
      ...base,
      kind: 'todo_project' as const,
      mode: 'filter_count' as const,
      targetValue: source.targetValue,
      ...range,
      filterExpression: hasExplicitFilter(source) ? source.filterExpression?.trim() : undefined,
      filterTodoCategories: hasExplicitFilter(source) ? undefined : source.filterTodoCategories,
      checkpoints: checkpoints.length ? checkpoints : undefined
    };
  }
  return {
    ...base,
    kind: 'log_metric' as const,
    metric: source.metric,
    targetValue: source.targetValue,
    ...range,
    filterExpression: hasExplicitFilter(source) ? source.filterExpression?.trim() : undefined,
    filterActivityIds: hasExplicitFilter(source) ? undefined : source.filterActivityIds,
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
  const range = normalizeLegacyRange(bounds.startDate, bounds.endDate);
  const createdAt = 'createdAt' in source ? source.createdAt : now.toISOString();
  const goal: GoalV2 = {
    id: deterministicId('goal', source.id),
    title,
    scopeId: source.scopeId,
    motivation: source.motivation,
    ...range,
    status,
    completedAt: status === 'completed' ? now.toISOString() : undefined,
    failedAt: status === 'failed' ? now.toISOString() : undefined,
    archivedAt: status === 'archived' ? now.toISOString() : undefined,
    items: [item],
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
    const range = normalizeLegacyRange(bounds.startDate, bounds.endDate);
    const source = { ...majorGoal, ...range };
    const itemSource = { ...majorGoal, ...range };
    const item = makeItem(itemSource, phases.map(checkpointFrom), context);
    migrated.push(makeContainer(source, majorGoal.title, bounds, item, majorGoal.order ?? index, now, context));
  });

  goals.filter((goal) => !consumedGoalIds.has(goal.id)).forEach((goal, index) => {
    const isOrphan = Boolean(goal.majorGoalId && !knownMajorIds.has(goal.majorGoalId));
    const item = makeItem(goal, [], context);
    migrated.push(makeContainer(goal, goal.title, normalizeLegacyRange(goal.startDate, goal.endDate), item, goal.order ?? index, now, context));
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

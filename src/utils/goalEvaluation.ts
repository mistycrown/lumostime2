/**
 * @file goalEvaluation.ts
 * @updated 2026-12-02: Makes goal scope matching optional for filtered todos.
 * @updated 2026-12-01: Keeps zero-quota todo stages neutral and counts only in-range completions for allocated stages.
 * @updated 2026-11-30: Recalculates unpaused, unarchived goal outcomes from current progress and deadlines.
 * @updated 2026-11-30: Shares filtered todo matches and in-range completions with the editor.
 * @updated 2026-11-30: Shares log matching across evaluation, editor previews and timeline links.
 * @input GoalV2 plus logs, todos, filters and daily-review context
 * @output One authoritative progress, phase summary and lifecycle result for a v2 goal
 * @pos Utility (Goal Engine)
 * @description Pure v2 goal evaluation. All date windows are local-calendar half-open ranges.
 * @updated 2026-11-24: Evaluates only boolean and staged manual milestones.
 * @updated 2026-11-24: Returns bounded period buckets and aggregate counts instead of per-log detail copies.
 * @updated 2026-11-26: Aggregates daily-habit adherence by bounded phases instead of retaining a row for every calendar day.
 * @updated 2026-11-27: Evaluates explicitly saved habit phases alongside the full-period rate.
 * @updated 2026-11-27: Identifies active time-limit stages independently of the summary fallback.
 * @updated 2026-11-27: Applies preserved legacy activity and todo-category ID filters.
 * @updated 2026-11-27: Returns a bounded calendar strip using the same schedule as habit progress.
 * @updated 2026-11-27: Evaluates only the calendar days requested by the responsive habit strip.
 * @updated 2026-11-27: Distributes habit phase quotas using the saved curve and scheduled check-ins.
 */
import {
  Category,
  CheckTemplate,
  DailyReview,
  GoalItem,
  GoalMetricCheckpoint,
  GoalV2,
  HabitRateGoalItem,
  Log,
  LogMetricGoalItem,
  Scope,
  TodoCategory,
  TodoItem
} from '../types';
import { filterCountableLogs } from './statLogUtils';
import { matchesFilter, matchesTodoFilter, parseFilterExpression } from './filterUtils';
import { GOAL_QUOTA_WEIGHT, isGoalQuotaWeight } from './goalValidation';

export interface GoalEvaluationContext {
  logs: Log[];
  todos: TodoItem[];
  categories?: Category[];
  scopes?: Scope[];
  todoCategories?: TodoCategory[];
  dailyReviews?: DailyReview[];
  checkTemplates?: CheckTemplate[];
}

export interface GoalItemEvaluation {
  itemId: string;
  kind: GoalItem['kind'];
  progress: number;
  current: number;
  target?: number;
  details: GoalItemDetails;
}

type HabitDay = { date: string; status: 'completed' | 'missed' | 'unscheduled' };

export interface GoalItemDetails {
  matchedRecordCount?: number;
  activeDays?: number;
  missingAttributeValueCount?: number;
  buckets?: Array<{ startDate: string; value: number }>;
  stages?: Array<GoalMetricCheckpoint & { used: number; score: number; weight: number; ratio: number; state: string; isCurrent: boolean }>;
  checkpoints?: Array<GoalMetricCheckpoint & { current: number; progress: number; isCurrent: boolean; behind: boolean }>;
  overlappingCheckpoints?: boolean;
  currentStageId?: string;
  waterLevel?: number;
  waterState?: string;
  parentTodoFound?: boolean;
  leafTodoIds?: string[];
  abandonedTodoIds?: string[];
  investedSeconds?: number;
  expected?: number;
  notStarted?: boolean;
  keepRate?: number;
  habitFound?: boolean;
  habit?: {
    rate: number;
    getRecentDays: (count: number) => HabitDay[];
    phases: Array<{
      id: string;
      title: string;
      startDate: string;
      endDate: string;
      quotaWeight?: number;
      scheduled: number;
      scheduledToDate: number;
      completed: number;
      required: number;
      targetRate: number | null;
      rate: number | null;
      status: 'ended' | 'current' | 'upcoming';
    }>;
  };
}

export interface GoalEvaluation {
  goalId: string;
  progress: number;
  status: GoalV2['status'];
  items: GoalItemEvaluation[];
}

interface DateWindow {
  start: number;
  end: number;
}

const clamp = (value: number, min = 0, max = 100): number => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;

const parseDate = (value: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid calendar date: ${value}`);
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (
    date.getFullYear() !== Number(match[1])
    || date.getMonth() !== Number(match[2]) - 1
    || date.getDate() !== Number(match[3])
  ) throw new Error(`Invalid calendar date: ${value}`);
  return date;
};

const dateWindow = (startDate: string, endDate: string): DateWindow => {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  const endExclusive = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
  if (endExclusive.getTime() <= start.getTime()) throw new Error('Goal endDate must not precede startDate');
  return { start: start.getTime(), end: endExclusive.getTime() };
};

const resolveWindow = (goal: Pick<GoalV2, 'startDate' | 'endDate'>, startDate?: string, endDate?: string): DateWindow => (
  dateWindow(startDate || goal.startDate, endDate || goal.endDate)
);

const overlapSeconds = (log: Log, window: DateWindow): number => {
  const start = Math.max(log.startTime, window.start);
  const end = Math.min(log.endTime, window.end);
  return Math.max(0, (end - start) / 1000);
};

const localDateKey = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const createLogItemMatcher = (
  scopeId: string,
  item: LogMetricGoalItem,
  context: Omit<GoalEvaluationContext, 'logs'>,
  window: DateWindow
): (log: Log) => boolean => {
  const expression = item.filterExpression?.trim();
  const condition = expression ? parseFilterExpression(expression) : undefined;
  const filterContext = {
    categories: context.categories || [],
    scopes: context.scopes || [],
    todos: context.todos,
    todoCategories: context.todoCategories || []
  };
  return (log) => {
    if (log.isPlanned === true || !(overlapSeconds(log, window) > 0)) return false;
    if (item.requireGoalScope !== false && !log.scopeIds?.includes(scopeId)) return false;
    if ((item.metric === 'record_count' || item.metric === 'attribute_sum') && log.startTime < window.start) return false;
    if (item.metric === 'attribute_sum' && (!item.attributeConfig || log.activityId !== item.attributeConfig.activityId)) return false;
    if (condition) return matchesFilter(log, condition, filterContext);
    return !item.filterActivityIds?.length || item.filterActivityIds.includes(log.activityId);
  };
};

export const createGoalMetricLogMatcher = (
  goal: Pick<GoalV2, 'scopeId' | 'startDate' | 'endDate'>,
  item: LogMetricGoalItem,
  context: Omit<GoalEvaluationContext, 'logs'>
): ((log: Log) => boolean) => createLogItemMatcher(goal.scopeId, item, context, resolveWindow(goal, item.startDate, item.endDate));

export const doesLogContributeToMetricItem = (
  goal: GoalV2,
  item: Extract<GoalItem, { kind: 'log_metric' }>,
  log: Log,
  context: GoalEvaluationContext
): boolean => createGoalMetricLogMatcher(goal, item, context)(log);

const attributeNumber = (log: Log, attributeId: string): number => {
  const value = log.attributeValues?.find((entry) => entry.attributeId === attributeId);
  if (!value || !('value' in value)) return 0;
  if (typeof value.value === 'number') return Number.isFinite(value.value) ? value.value : 0;
  if (typeof value.value === 'string' && value.value.trim()) {
    const parsed = Number(value.value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const attributeValueState = (log: Log, attributeId: string): 'valid' | 'missing' | 'invalid' => {
  const value = log.attributeValues?.find((entry) => entry.attributeId === attributeId);
  if (!value || !('value' in value) || value.value === '') return 'missing';
  if (typeof value.value === 'number') return Number.isFinite(value.value) ? 'valid' : 'invalid';
  return Number.isFinite(Number(value.value)) ? 'valid' : 'invalid';
};

const buildMetricSummary = (
  logs: Log[],
  item: LogMetricGoalItem,
  window: DateWindow
): { currentValue: number; matchedRecordCount: number; activeDays: number; missingAttributeValueCount: number; buckets: Array<{ startDate: string; value: number }> } => {
  const firstDay = new Date(window.start);
  const lastDay = new Date(window.end - 1);
  const ordinal = (date: Date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const startOrdinal = ordinal(firstDay);
  const dayCount = Math.max(1, ordinal(lastDay) - startOrdinal + 1);
  const bucketSize = Math.max(1, Math.ceil(dayCount / 12));
  const buckets = Array.from({ length: Math.ceil(dayCount / bucketSize) }, (_, index) => ({
    startDate: localDateKey(new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + index * bucketSize).getTime()),
    value: 0,
    days: new Set<number>()
  }));
  const days = new Set<number>();
  let matchedRecordCount = 0;
  let missingAttributeValueCount = 0;
  let currentValue = 0;

  for (const log of logs) {
    const isCountMetric = item.metric === 'record_count' || item.metric === 'attribute_sum';
    matchedRecordCount += 1;

    if (isCountMetric) {
      const date = new Date(log.startTime);
      const day = ordinal(date);
      const bucket = buckets[Math.floor((day - startOrdinal) / bucketSize)];
      if (!bucket) continue;
      days.add(day);
      bucket.days.add(day);
      if (item.metric === 'record_count') {
        bucket.value += 1;
        currentValue += 1;
      }
      else if (item.attributeConfig) {
        if (attributeValueState(log, item.attributeConfig.attributeId) !== 'valid') missingAttributeValueCount += 1;
        const value = attributeNumber(log, item.attributeConfig.attributeId);
        bucket.value += value;
        currentValue += value;
      }
      continue;
    }

    const clippedStart = Math.max(log.startTime, window.start);
    const clippedEnd = Math.min(log.endTime, window.end);
    for (let cursor = clippedStart; cursor < clippedEnd;) {
      const date = new Date(cursor);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
      const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
      const overlapSeconds = Math.max(0, Math.min(clippedEnd, dayEnd) - Math.max(clippedStart, dayStart)) / 1000;
      const day = ordinal(date);
      const bucket = buckets[Math.floor((day - startOrdinal) / bucketSize)];
      if (bucket) {
        days.add(day);
        bucket.days.add(day);
        if (item.metric === 'frequency_days') bucket.value = bucket.days.size;
        else {
          const weightedOverlap = overlapSeconds * (item.metric === 'duration_weighted' ? (log.focusScore || 0) / 5 : 1);
          bucket.value += weightedOverlap;
          currentValue += weightedOverlap;
        }
      }
      cursor = Math.min(clippedEnd, dayEnd);
    }
  }

  return {
    matchedRecordCount,
    currentValue: item.metric === 'frequency_days' ? days.size : currentValue,
    activeDays: days.size,
    missingAttributeValueCount,
    buckets: buckets.map(({ startDate, value, days: _days }) => ({ startDate, value }))
  };
};

const evaluateLogMetric = (
  goal: GoalV2,
  item: LogMetricGoalItem,
  context: GoalEvaluationContext,
  now: Date
): GoalItemEvaluation => {
  const window = resolveWindow(goal, item.startDate, item.endDate);
  const matchingLogs = context.logs.filter(createLogItemMatcher(goal.scopeId, item, context, window));
  const summary = buildMetricSummary(matchingLogs, item, window);
  if (item.metric === 'duration_limit') {
    const stages: GoalMetricCheckpoint[] = item.checkpoints?.length
      ? item.checkpoints
      : [{ id: `${item.id}:stage`, title: item.title, startDate: item.startDate || goal.startDate, endDate: item.endDate || goal.endDate, targetValue: item.targetValue }];
    const stageResults = stages.map((stage) => {
      const stageWindow = dateWindow(stage.startDate, stage.endDate);
      const used = context.logs.filter(createLogItemMatcher(goal.scopeId, item, context, stageWindow))
        .reduce((sum, log) => sum + overlapSeconds(log, stageWindow), 0);
      const start = stageWindow.start;
      const end = stageWindow.end;
      const isCurrent = now.getTime() >= start && now.getTime() < end;
      const elapsed = now.getTime() <= start ? 0 : now.getTime() >= end ? 1 : (now.getTime() - start) / (end - start);
      const ratio = stage.targetValue > 0 ? used / stage.targetValue : Number.POSITIVE_INFINITY;
      const score = now.getTime() < start
        ? 0
        : now.getTime() >= end
          ? (ratio <= 1 ? 100 : clamp(2 - ratio) * 100)
          : elapsed * (ratio <= 1 ? 100 : clamp(2 - ratio) * 100);
      const ordinal = (timestamp: number) => { const date = new Date(timestamp); return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()); };
      const days = Math.max(1, (ordinal(end) - ordinal(start)) / 86400000);
      const state = now.getTime() < start ? 'not_started' : now.getTime() >= end ? (ratio > 1 ? 'over_limit' : 'kept') : ratio > 1 ? 'over_limit' : 'in_progress';
      return { ...stage, used, score, weight: stage.weight ?? days, ratio, state, isCurrent };
    });
    const totalWeight = stageResults.reduce((sum, stage) => sum + stage.weight, 0);
    const progress = totalWeight > 0
      ? stageResults.reduce((sum, stage) => sum + stage.score * stage.weight, 0) / totalWeight
      : 0;
    const currentStage = stageResults.find((stage) => stage.isCurrent)
      || [...stageResults].sort((a, b) => b.endDate.localeCompare(a.endDate)).find((stage) => now.getTime() >= dateWindow(stage.startDate, stage.endDate).end)
      || stageResults[0];
    return {
      itemId: item.id,
      kind: item.kind,
      progress: clamp(progress),
      current: currentStage?.used || 0,
      target: currentStage?.targetValue || item.targetValue,
      details: {
        stages: stageResults, currentStageId: currentStage?.id, waterLevel: currentStage?.ratio || 0,
        waterState: currentStage && currentStage.ratio > 1 ? 'over_limit' : currentStage && currentStage.ratio >= 0.8 ? 'warning' : 'normal',
        overlappingCheckpoints: stages.some((left, i) => stages.slice(i + 1).some((right) => left.startDate <= right.endDate && right.startDate <= left.endDate)),
        ...summary
      }
    };
  }

  const current = summary.currentValue;
  const target = item.targetValue;
  return {
    itemId: item.id,
    kind: item.kind,
    progress: target > 0 ? clamp((current / target) * 100) : 0,
    current,
    target,
    details: {
      checkpoints: item.checkpoints?.map((checkpoint) => {
        const result = evaluateLogMetric(goal, { ...item, startDate: checkpoint.startDate, endDate: checkpoint.endDate, targetValue: checkpoint.targetValue, checkpoints: undefined }, context, now);
        const range = dateWindow(checkpoint.startDate, checkpoint.endDate);
        const elapsed = Math.max(0, Math.min(1, (now.getTime() - range.start) / (range.end - range.start)));
        return { ...checkpoint, current: result.current, progress: result.progress, isCurrent: now.getTime() >= range.start && now.getTime() < range.end, behind: result.progress < elapsed * 100 };
      }),
      ...summary
    }
  };
};

const descendants = (parentId: string, todos: TodoItem[]): TodoItem[] => {
  const visited = new Set([parentId]);
  const result: TodoItem[] = [];
  const visit = (id: string) => {
    for (const child of todos.filter((todo) => todo.parentTodoId === id && !visited.has(todo.id))) {
      visited.add(child.id);
      result.push(child);
      visit(child.id);
    }
  };
  visit(parentId);
  return result;
};

const selectTodoProjectMatches = (scopeId: string, item: Extract<GoalItem, { kind: 'todo_project' }>, context: Omit<GoalEvaluationContext, 'logs'>) => {
  const expression = item.filterExpression?.trim();
  const condition = expression ? parseFilterExpression(expression) : undefined;
  const filterContext = { categories: context.categories || [], scopes: context.scopes || [], todoCategories: context.todoCategories || [] };
  const matched = context.todos.filter((todo) => condition
    ? matchesTodoFilter(todo, condition, filterContext)
    : !item.filterTodoCategories?.length || item.filterTodoCategories.includes(todo.categoryId));
  const completed = matched.flatMap((todo) => {
    if (!todo.isCompleted || todo.abandonedAt || !todo.completedAt) return [];
    if (item.requireGoalScope !== false && !todo.defaultScopeIds?.includes(scopeId)) return [];
    const timestamp = Date.parse(todo.completedAt);
    return Number.isFinite(timestamp) ? [{ id: todo.id, timestamp }] : [];
  });
  return { matched, completed };
};

const completedTodosInWindow = (completed: ReturnType<typeof selectTodoProjectMatches>['completed'], window: DateWindow) => (
  completed.filter(({ timestamp }) => timestamp >= window.start && timestamp < window.end)
);

export function previewTodoProjectMatches(scopeId: string, item: Extract<GoalItem, { kind: 'todo_project' }>, context: Omit<GoalEvaluationContext, 'logs'>, range?: Pick<GoalV2, 'startDate' | 'endDate'>) {
  const { matched, completed } = selectTodoProjectMatches(scopeId, item, context);
  return { matched: matched.length, completed: range ? completedTodosInWindow(completed, dateWindow(range.startDate, range.endDate)).length : null };
}

const evaluateTodoProject = (goal: GoalV2, item: Extract<GoalItem, { kind: 'todo_project' }>, context: GoalEvaluationContext, now: Date): GoalItemEvaluation => {
  if (item.mode === 'bound_parent_todo' && item.parentTodoId) {
    const parent = context.todos.find((todo) => todo.id === item.parentTodoId);
    const allDescendants = parent ? descendants(parent.id, context.todos) : [];
    const allLeaves = allDescendants.filter((todo) => !allDescendants.some((child) => child.parentTodoId === todo.id));
    const leaves = allLeaves.filter((todo) => !todo.abandonedAt);
    const candidates = allDescendants.length ? leaves : parent && !parent.abandonedAt ? [parent] : [];
    const completed = candidates.filter((todo) => todo.isCompleted && !todo.abandonedAt).length;
    const linkedIds = new Set([item.parentTodoId, ...allDescendants.map((todo) => todo.id)]);
    const investedSeconds = filterCountableLogs(context.logs).filter((log) => log.linkedTodoId && linkedIds.has(log.linkedTodoId))
      .reduce((sum, log) => sum + Math.max(0, log.endTime - log.startTime) / 1000, 0);
    return {
      itemId: item.id,
      kind: item.kind,
      progress: candidates.length ? (completed / candidates.length) * 100 : 0,
      current: completed,
      target: candidates.length,
      details: { parentTodoFound: Boolean(parent), leafTodoIds: candidates.map((todo) => todo.id), abandonedTodoIds: allLeaves.filter((todo) => Boolean(todo.abandonedAt)).map((todo) => todo.id), investedSeconds }
    };
  }
  const window = resolveWindow(goal, item.startDate, item.endDate);
  const { completed: allCompletions } = selectTodoProjectMatches(goal.scopeId, item, context);
  const matched = completedTodosInWindow(allCompletions, window);
  const completed = matched.length;
  const target = item.targetValue || 0;
  return { itemId: item.id, kind: item.kind, progress: target > 0 ? clamp((completed / target) * 100) : 0, current: completed, target, details: {
    leafTodoIds: matched.map((todo) => todo.id),
    checkpoints: item.checkpoints?.map((checkpoint) => {
      const range = dateWindow(checkpoint.startDate, checkpoint.endDate);
      const current = completedTodosInWindow(item.checkpointAllocation === 'weighted' ? matched : allCompletions, range).length;
      const progress = checkpoint.targetValue > 0 ? clamp(current / checkpoint.targetValue * 100) : 0;
      const elapsed = Math.max(0, Math.min(1, (now.getTime() - range.start) / (range.end - range.start)));
      return { ...checkpoint, current, progress, isCurrent: now.getTime() >= range.start && now.getTime() < range.end, behind: checkpoint.targetValue > 0 && progress < elapsed * 100 };
    })
  } };
};

const allocateHabitPhaseRates = (phases: Array<{ scheduled: number; quotaWeight?: number }>, targetRate: number): Array<number | null> => {
  const rates = phases.map((phase) => phase.scheduled > 0 ? targetRate : null);
  const scheduledPhases = phases.flatMap(({ scheduled, quotaWeight }, index) => scheduled > 0
    ? [{ index, scheduled, weight: isGoalQuotaWeight(quotaWeight) ? quotaWeight : GOAL_QUOTA_WEIGHT.baseline }]
    : []);
  if (scheduledPhases.every(({ weight }) => weight === scheduledPhases[0]?.weight)) return rates;

  // Redistribute any quota above 100% to the remaining phases, keeping the covered budget.
  let remainingQuota = scheduledPhases.reduce((total, phase) => total + phase.scheduled * targetRate, 0);
  let remainingWeight = scheduledPhases.reduce((total, phase) => total + phase.scheduled * phase.weight, 0);
  scheduledPhases.sort((left, right) => right.weight - left.weight);
  for (const phase of scheduledPhases) {
    const rate = clamp(remainingQuota / remainingWeight * phase.weight, 0, 1);
    rates[phase.index] = rate;
    if (rate === 1) {
      remainingQuota -= phase.scheduled;
      remainingWeight -= phase.scheduled * phase.weight;
    }
  }
  return rates;
};

export const evaluateGoalHabit = (
  goal: Pick<GoalV2, 'startDate' | 'endDate'>,
  item: HabitRateGoalItem,
  context: Pick<GoalEvaluationContext, 'checkTemplates' | 'dailyReviews'>,
  now: Date
): GoalItemEvaluation => {
  const window = resolveWindow(goal, item.startDate, item.endDate);
  const start = new Date(window.start);
  const habitTemplate = context.checkTemplates?.flatMap((template) => template.items).find((entry) => entry.id === item.habitId);
  const repeatRule = habitTemplate?.repeatRule;
  const dayOrdinal = (date: Date): number => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const shouldCount = (date: Date, anchor: Date): boolean => {
    if (!repeatRule || repeatRule.frequency === 'daily') return true;
    const weekdays = repeatRule.weekdays?.length ? repeatRule.weekdays : [date.getDay()];
    if (!weekdays.includes(date.getDay())) return false;
    const interval = Math.max(1, repeatRule.interval || 1);
    return Math.floor((dayOrdinal(date) - dayOrdinal(anchor)) / 7) % interval === 0;
  };
  const elapsedUntil = Math.min(now.getTime(), window.end - 1);
  const elapsedUntilDate = new Date(elapsedUntil);
  const elapsedToday = new Date(elapsedUntilDate.getFullYear(), elapsedUntilDate.getMonth(), elapsedUntilDate.getDate());
  const actualToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = localDateKey(elapsedUntil);
  const completedCheckIns = new Set((context.dailyReviews || [])
    .filter((review) => review.date >= localDateKey(window.start) && review.date <= todayKey)
    .filter((review) => review.checkItems?.some((check) => check.id === item.habitId && check.isCompleted))
    .map((review) => review.date));
  const getRecentDays = (count: number): HabitDay[] => {
    const days: HabitDay[] = [];
    const date = new Date(elapsedToday);
    while (date >= start && days.length < count) {
      const key = localDateKey(date.getTime());
      const status = !shouldCount(date, start) ? 'unscheduled' : completedCheckIns.has(key) ? 'completed' : 'missed';
      days.push({ date: key, status });
      date.setDate(date.getDate() - 1);
    }
    return days.reverse();
  };
  const countCheckIns = (phaseStart: Date, phaseEnd: Date) => {
    let scheduled = 0;
    let scheduledToDate = 0;
    let completed = 0;
    for (const date = new Date(phaseStart); date <= phaseEnd; date.setDate(date.getDate() + 1)) {
      if (!shouldCount(date, start)) continue;
      scheduled += 1;
      if (date <= elapsedToday) scheduledToDate += 1;
      if (completedCheckIns.has(localDateKey(date.getTime()))) completed += 1;
    }
    return { scheduled, scheduledToDate, completed, rate: scheduledToDate ? completed / scheduledToDate : null };
  };
  const end = parseDate(localDateKey(window.end - 1));
  const countedPhases = [...(item.phases || [])].sort((left, right) => left.startDate.localeCompare(right.startDate)).flatMap((phase) => {
    const savedStart = parseDate(phase.startDate);
    const savedEnd = parseDate(phase.endDate);
    const phaseStart = savedStart < start ? start : savedStart;
    const phaseEnd = savedEnd > end ? end : savedEnd;
    if (phaseEnd < phaseStart) return [];
    const status: 'ended' | 'current' | 'upcoming' = phaseEnd < actualToday ? 'ended' : phaseStart <= actualToday ? 'current' : 'upcoming';
    const counts = countCheckIns(phaseStart, phaseEnd);
    return [{ ...phase, startDate: localDateKey(phaseStart.getTime()), endDate: localDateKey(phaseEnd.getTime()), ...counts, status }];
  });
  const phaseRates = allocateHabitPhaseRates(countedPhases, item.targetRate);
  const phases = countedPhases.map((phase, index) => {
    const targetRate = phaseRates[index];
    const quota = phase.scheduled * (targetRate ?? 0);
    return { ...phase, targetRate, required: Math.ceil(Number(quota.toFixed(10))) };
  });
  const { scheduled: expected, completed, rate: periodRate } = countCheckIns(start, end);
  const target = Math.max(1, Math.ceil(expected * item.targetRate));
  const rate = periodRate ?? 0;
  return { itemId: item.id, kind: item.kind, progress: clamp((completed / target) * 100), current: completed, target, details: { expected, habitFound: Boolean(habitTemplate), notStarted: now.getTime() < window.start, keepRate: rate, habit: { rate, getRecentDays, phases } } };
};

const evaluateMilestone = (item: Extract<GoalItem, { kind: 'manual_milestone' }>): GoalItemEvaluation => {
  let progress = 0;
  let current = 0;
  if (item.inputType === 'boolean') {
    progress = item.isCompleted ? 100 : 0;
    current = item.isCompleted ? 1 : 0;
  } else {
    const stages = item.stages || [];
    const totalWeight = stages.reduce((sum, stage) => sum + stage.weight, 0);
    current = stages.filter((stage) => stage.isCompleted).length;
    progress = totalWeight > 0 ? (stages.filter((stage) => stage.isCompleted).reduce((sum, stage) => sum + stage.weight, 0) / totalWeight) * 100 : 0;
  }
  return { itemId: item.id, kind: item.kind, progress: clamp(progress), current, target: item.inputType === 'stages' ? item.stages?.length : 1, details: {} };
};

export const evaluateGoal = (goal: GoalV2, context: GoalEvaluationContext, now: Date = new Date()): GoalEvaluation => {
  const items = goal.items.map((item): GoalItemEvaluation => {
    switch (item.kind) {
      case 'log_metric': return evaluateLogMetric(goal, item, context, now);
      case 'todo_project': return evaluateTodoProject(goal, item, context, now);
      case 'habit_rate': return evaluateGoalHabit(goal, item, context, now);
      case 'manual_milestone': return evaluateMilestone(item);
      default: {
        const exhaustive: never = item;
        return exhaustive;
      }
    }
  });
  const totalWeight = goal.items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  const progress = totalWeight > 0 ? items.reduce((sum, item, index) => sum + clamp(item.progress) * Math.max(0, goal.items[index].weight), 0) / totalWeight : 0;
  const status = goal.status === 'archived' || goal.status === 'paused'
    ? goal.status
    : progress >= 100
      ? 'completed'
      : now.getTime() >= dateWindow(goal.startDate, goal.endDate).end
        ? 'failed'
        : 'active';
  return { goalId: goal.id, progress: clamp(progress), status, items };
};

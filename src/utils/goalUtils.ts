/**
 * @file goalUtils.ts
 * @updated 2026-11-23: Re-exports the v2 evaluator as the shared goal calculation entry point.
 * @input Goal objects, Logs array, Todos array
 * @output Progress calculations (current value, target value, percentage) for Goals
 * @pos Utility (Goal Logic)
 * @description Pure functions for calculating goal progress based on different metrics (duration, task count, frequency, etc.).
 * @updated 2026-07-21: Use explicit local calendar-day boundaries for inclusive goal ranges.
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 * @updated 2026-08-09: Planned timeline blocks are excluded from goal progress calculations.
 * @updated 2026-11-03: Preserve legacy ID filters and OR semantics when converting or selecting multiple tags.
 */
import { Category, Goal, Log, Scope, TodoCategory, TodoItem } from '../types';
import { filterCountableLogs } from './statLogUtils';
import { matchesFilter, matchesTodoFilter, parseFilterExpression } from './filterUtils';

// v2 callers should use this single evaluator instead of rebuilding progress in a view.
export { evaluateGoal } from './goalEvaluation';
export type { GoalEvaluation, GoalEvaluationContext, GoalItemEvaluation } from './goalEvaluation';

export const getGoalFilterExpression = (
    goal: Pick<Goal, 'filterExpression' | 'filterActivityIds' | 'filterTodoCategories'>,
    categories: Category[],
    todoCategories: TodoCategory[]
): string => {
    if (goal.filterExpression?.trim()) return goal.filterExpression.trim();
    const tagTokens = (goal.filterActivityIds || []).flatMap((id) => {
        for (const category of categories) {
            const activity = category.activities.find((item) => item.id === id);
            if (activity) return [`#${activity.name}`];
        }
        return [];
    });
    const todoTokens = (goal.filterTodoCategories || []).flatMap((id) => {
        const category = todoCategories.find((item) => item.id === id);
        return category ? [`@${category.name}`] : [];
    });
    return [tagTokens.join(' OR '), todoTokens.join(' OR ')].filter(Boolean).join(' ');
};

export const updateGoalFilterTags = (expression: string, activityIds: string[], categories: Category[]): string => {
    const condition = parseFilterExpression(expression);
    const activities = categories.flatMap(category => category.activities);
    const activityNames = new Set(activities.map(activity => activity.name.toLowerCase()));
    // Keep manually entered category names and partial tag keywords that the picker cannot represent.
    const otherTags = condition.tags.flat().filter(name => !activityNames.has(name.toLowerCase()));
    const selectedTags = activityIds.flatMap(id => {
        const activity = activities.find(item => item.id === id);
        return activity ? [activity.name] : [];
    });
    const tags = [...new Set([...otherTags, ...selectedTags])];
    condition.tags = tags.length ? [tags] : [];

    return ([
        ['tags', 'excludedTags', '#'],
        ['scopes', 'excludedScopes', '%'],
        ['todos', 'excludedTodos', '@'],
        ['notes', 'excludedNotes', ''],
        ['reactions', 'excludedReactions', '^']
    ] as const).flatMap(([positiveKey, negativeKey, prefix]) => [
        ...condition[positiveKey].map(group => group.map(name => `${prefix}${name}`).join(' OR ')),
        ...condition[negativeKey].map(name => `-${prefix}${name}`)
    ]).join(' ');
};

export const getGoalDateRange = (startDate: string, endDate: string): { start: number; end: number } => {
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const [endYear, endMonth, endDay] = endDate.split('-').map(Number);

    return {
        start: new Date(startYear, startMonth - 1, startDay, 0, 0, 0, 0).getTime(),
        end: new Date(endYear, endMonth - 1, endDay, 23, 59, 59, 999).getTime()
    };
};

/**
 * 计算目标的当前进度值
 */
export const calculateGoalProgress = (
    goal: Goal,
    logs: Log[],
    todos: TodoItem[],
    categories: Category[] = [],
    scopes: Scope[] = [],
    todoCategories: TodoCategory[] = []
): { current: number; target: number; percentage: number } => {
    const { metric, targetValue, scopeId, filterActivityIds, filterTodoCategories, startDate, endDate } = goal;

    // 转换日期为时间戳
    const { start, end } = getGoalDateRange(startDate, endDate);
    const expression = goal.filterExpression?.trim();
    const condition = expression ? parseFilterExpression(expression) : null;
    const filterContext = { categories, scopes, todos, todoCategories };

    // 过滤符合条件的logs
    let relevantLogs = filterCountableLogs(logs).filter(log => {
        // 必须在时间范围内
        if (log.startTime < start || log.startTime > end) return false;

        // 必须关联到该领域
        if (!log.scopeIds?.includes(scopeId)) return false;

        if (condition) return matchesFilter(log, condition, filterContext);

        // 如果有filterActivityIds筛选器，必须匹配activityId
        if (filterActivityIds && filterActivityIds.length > 0) {
            return filterActivityIds.includes(log.activityId);
        }

        return true;
    });

    let currentValue = 0;

    switch (metric) {
        case 'duration_raw':
            // 原始时长（秒）
            currentValue = relevantLogs.reduce((acc, log) => acc + log.duration, 0);
            break;

        case 'duration_weighted':
            // 有效时长：Duration × (FocusScore / 5)
            currentValue = relevantLogs.reduce((acc, log) => {
                const weight = (log.focusScore || 0) / 5;
                return acc + (log.duration * weight);
            }, 0);
            break;

        case 'frequency_days':
            // 活跃天数
            const uniqueDays = new Set(
                relevantLogs.map(log => {
                    const d = new Date(log.startTime);
                    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
                })
            );
            currentValue = uniqueDays.size;
            break;

        case 'record_count':
            // 记录条数
            currentValue = relevantLogs.length;
            break;

        case 'task_count':
            // 待办完成数量
            const relevantTodos = todos.filter(todo => {
                if (!todo.isCompleted) return false;
                if (!todo.defaultScopeIds?.includes(scopeId)) return false;
                if (!todo.completedAt) return false;
                const completedTime = new Date(todo.completedAt).getTime();
                if (!(completedTime >= start && completedTime <= end)) return false;

                if (condition) return matchesTodoFilter(todo, condition, { categories, scopes, todoCategories });

                // 如果有filterTodoCategories筛选器，必须匹配categoryId
                if (filterTodoCategories && filterTodoCategories.length > 0) {
                    if (!filterTodoCategories.includes(todo.categoryId)) return false;
                }


                return true;
            });
            currentValue = relevantTodos.length;
            break;

        case 'duration_limit':
            // 时长上限（反向）- 计算方式同duration_raw
            currentValue = relevantLogs.reduce((acc, log) => acc + log.duration, 0);
            break;

        default:
            currentValue = 0;
    }

    const percentage = Math.max(0, (currentValue / targetValue) * 100);

    return {
        current: currentValue,
        target: targetValue,
        percentage
    };
};

/**
 * 格式化目标值显示
 */
export const formatGoalValue = (value: number, metric: Goal['metric']): string => {
    switch (metric) {
        case 'duration_raw':
        case 'duration_weighted':
        case 'duration_limit':
            // 时长：转换为小时
            const hours = Math.floor(value / 3600);
            const mins = Math.floor((value % 3600) / 60);
            return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

        case 'frequency_days':
            return `${Math.floor(value)}天`;

        case 'task_count':
            return `${Math.floor(value)}个`;

        case 'record_count':
            return `${Math.floor(value)}条`;

        default:
            return `${value}`;
    }
};

/**
 * 获取目标类型的中文名称
 */
export const getGoalMetricLabel = (metric: Goal['metric']): string => {
    switch (metric) {
        case 'duration_raw':
            return '投入时长';
        case 'duration_weighted':
            return '有效时长';
        case 'frequency_days':
            return '活跃天数';
        case 'task_count':
            return '完成任务';
        case 'duration_limit':
            return '时长上限';
        case 'record_count':
            return '记录条数';
        default:
            return '未知类型';
    }
};

/**
 * 获取目标类型的提示文本
 */
export const getGoalMetricHint = (metric: Goal['metric']): string => {
    switch (metric) {
        case 'duration_raw':
            return '设置累计投入时间目标（小时）';
        case 'duration_weighted':
            return '设置有效时长目标（考虑专注度，小时）';
        case 'frequency_days':
            return '设置活跃天数目标（天）';
        case 'task_count':
            return '设置完成待办数量目标（个）';
        case 'duration_limit':
            return '设置时长上限（不超过，小时）';
        case 'record_count':
            return '设置记录条数目标（条）';
        default:
            return '设置目标阈值';
    }
};

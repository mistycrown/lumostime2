/**
 * @file GoalReviewOverview.tsx
 * @input Active v2 goals and a review period with related product data
 * @output Read-only progress increments for weekly and monthly reviews
 * @pos Component (Review)
 * @description Summarizes goal item activity within the current review window.
 * @updated 2026-11-23: Adds evaluator-backed goal increments to review views.
 */
import React, { useMemo } from 'react';
import type { CheckTemplate, DailyReview, GoalItem, GoalV2, Log, Scope, TodoCategory, TodoItem } from '../types';
import { evaluateGoal } from '../utils/goalEvaluation';
import { filterCountableLogs } from '../utils/statLogUtils';

interface GoalReviewOverviewProps {
  goals: GoalV2[];
  logs: Log[];
  todos: TodoItem[];
  scopes: Scope[];
  todoCategories: TodoCategory[];
  dailyReviews: DailyReview[];
  checkTemplates: CheckTemplate[];
  startDate: Date;
  endDate: Date;
  periodLabel: string;
}

const dateKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const itemIncrement = (item: GoalItem, goal: GoalV2, windowLogs: Log[], windowTodos: TodoItem[], allTodos: TodoItem[], windowReviews: DailyReview[], scopes: Scope[], todoCategories: TodoCategory[], checkTemplates: CheckTemplate[], periodStart: Date, endDate: Date): string => {
  const evaluation = evaluateGoal(goal, { logs: windowLogs, todos: item.kind === 'todo_project' && item.mode === 'filter_count' ? windowTodos : allTodos, scopes, todoCategories, dailyReviews: windowReviews, checkTemplates }, endDate);
  const result = evaluation.items.find((entry) => entry.itemId === item.id);
  if (!result) return '';
  if (item.kind === 'log_metric') {
    const behind = (result.details.checkpoints || []).filter((checkpoint) => checkpoint.behind).map((checkpoint) => checkpoint.title);
    const lagging = behind.length ? ` · 落后：${behind.join('、')}` : '';
    if (item.metric === 'duration_limit') return `本期消耗 ${(result.current / 3600).toFixed(1)}h${lagging}`;
    const unit = item.metric.startsWith('duration_') ? 'h' : item.metric === 'attribute_sum' ? item.attributeConfig?.unit || '' : item.metric === 'frequency_days' ? '天' : '条';
    const amount = item.metric.startsWith('duration_') ? result.current / 3600 : result.current;
    return `本期新增 ${Number(amount.toFixed(1))}${unit}${lagging}`;
  }
  if (item.kind === 'todo_project') {
    if (item.mode === 'filter_count') return `本期完成 ${result.current} 项`;
    const ids = new Set(((result.details as { leafTodoIds?: string[] }).leafTodoIds) || []);
    const completed = windowTodos.filter((todo) => ids.has(todo.id) && todo.isCompleted && todo.completedAt && new Date(todo.completedAt) >= periodStart && new Date(todo.completedAt) <= endDate).length;
    return `本期新增完成 ${completed} 项`;
  }
  if (item.kind === 'habit_rate') {
    const calendar = result.details.calendar || [];
    const expected = calendar.filter((day) => day.expected && day.date >= dateKey(periodStart) && day.date <= dateKey(endDate)).length;
    const completed = calendar.filter((day) => day.expected && day.completed && day.date >= dateKey(periodStart) && day.date <= dateKey(endDate)).length;
    return `本期打卡 ${completed} / ${expected} 次 · 保持 ${expected ? Math.round(completed / expected * 100) : 0}%`;
  }
  if (item.inputType === 'stages') {
    const stages = item.stages || [];
    const completed = stages.filter((stage) => stage.isCompleted && stage.completedAt && new Date(stage.completedAt) >= periodStart && new Date(stage.completedAt) <= endDate).length;
    return `本期完成 ${completed} 个阶段`;
  }
  const changed = (item.logs || []).filter((entry) => new Date(entry.updatedAt) >= periodStart && new Date(entry.updatedAt) <= endDate).length;
  return changed ? `本期更新 ${changed} 次` : '本期暂无更新';
};

export const GoalReviewOverview: React.FC<GoalReviewOverviewProps> = ({ goals, logs, todos, scopes, todoCategories, dailyReviews, checkTemplates, startDate, endDate, periodLabel }) => {
  const summaries = useMemo(() => {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    const from = dateKey(start);
    const to = dateKey(end);
    const windowLogs = filterCountableLogs(logs.filter((log) => log.endTime > start.getTime() && log.startTime <= end.getTime()));
    const windowTodos = todos.filter((todo) => todo.completedAt && todo.completedAt >= `${from}T00:00:00` && todo.completedAt <= `${to}T23:59:59.999`);
    const windowReviews = dailyReviews.filter((review) => review.date >= from && review.date <= to);
    return goals.filter((goal) => !goal.deletedAt && goal.status === 'active').map((goal) => {
      const results = goal.items.map((item) => ({ item, summary: itemIncrement(item, goal, windowLogs, windowTodos, todos, windowReviews, scopes, todoCategories, checkTemplates, start, end) }));
      return { goal, rows: results.filter((row) => row.summary) };
    }).filter(({ rows }) => rows.length > 0);
  }, [checkTemplates, dailyReviews, endDate, goals, logs, scopes, startDate, todoCategories, todos]);

  if (!summaries.length) return null;
  return <section className="border-y border-stone-200 py-4" aria-label="目标推进速览">
    <h2 className="text-xs font-semibold text-stone-500">目标推进速览 · {periodLabel}</h2>
    <div className="mt-3 divide-y divide-stone-100">
      {summaries.map(({ goal, rows }) => <article key={goal.id} className="py-2 first:pt-0 last:pb-0">
        <h3 className="text-sm font-medium text-stone-800">{goal.title}</h3>
        <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone-500">
          {rows.map(({ item, summary }) => <li key={item.id}>{item.title}: {summary}</li>)}
        </ul>
      </article>)}
    </div>
  </section>;
};

/**
 * @file goalLogAssociations.ts
 * @input Logs, v2 goals, and the dictionaries used by goal evaluation
 * @output Automatic goal and progress-item links for timeline log rendering
 * @pos Utility (Goal Timeline)
 * @description Derives log associations from the same filters, scope rules, dates, and todo hierarchy used by goal progress.
 */
import type { GoalV2, Log, TodoItem } from '../types';
import type { GoalEvaluationContext } from './goalEvaluation';
import { createGoalMetricLogMatcher } from './goalEvaluation';

export interface GoalLogAssociation {
  goalId: string;
  goalTitle: string;
  itemId: string;
  itemTitle: string;
  color?: string;
}

const getTodoDescendantIds = (parentId: string, todos: TodoItem[]): Set<string> => {
  const descendants = new Set([parentId]);
  let changed = true;

  while (changed) {
    changed = false;
    for (const todo of todos) {
      if (!todo.parentTodoId || !descendants.has(todo.parentTodoId) || descendants.has(todo.id)) continue;
      descendants.add(todo.id);
      changed = true;
    }
  }

  return descendants;
};

export const buildGoalLogAssociations = (
  logs: Log[],
  goals: GoalV2[],
  context: GoalEvaluationContext
): Map<string, GoalLogAssociation[]> => {
  const result = new Map<string, GoalLogAssociation[]>();
  const add = (logId: string, association: GoalLogAssociation) => {
    const associations = result.get(logId) || [];
    if (!associations.some((entry) => entry.goalId === association.goalId && entry.itemId === association.itemId)) {
      result.set(logId, [...associations, association]);
    }
  };

  for (const goal of goals) {
    if (goal.deletedAt) continue;
    for (const item of goal.items) {
      const association: GoalLogAssociation = {
        goalId: goal.id,
        goalTitle: goal.title,
        itemId: item.id,
        itemTitle: item.title,
        color: goal.progressColor
      };

      if (item.kind === 'log_metric') {
        const contributes = createGoalMetricLogMatcher(goal, item, context);
        for (const log of logs) {
          if (contributes(log)) add(log.id, association);
        }
        continue;
      }

      if (item.kind !== 'todo_project' || item.mode !== 'bound_parent_todo' || !item.parentTodoId) continue;
      const linkedTodoIds = getTodoDescendantIds(item.parentTodoId, context.todos);
      for (const log of logs) {
        if (log.isPlanned !== true && log.linkedTodoId && linkedTodoIds.has(log.linkedTodoId)) add(log.id, association);
      }
    }
  }

  return result;
};

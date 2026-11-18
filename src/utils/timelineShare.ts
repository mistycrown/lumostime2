/**
 * @file timelineShare.ts
 * @input Selected date, actual logs and linked category/todo/scope data
 * @output Chronological daily export records and presentation data for timeline image templates
 * @pos Utils (Timeline Sharing)
 * @updated 2026-11-18: Shares the existing text export's day boundaries with image exports.
 * @updated 2026-11-18: Exposes actual todo progress ratios for terminal and spine layouts.
 */
import type { Category, Log, Scope, TodoItem } from '../types';

export const getTimelineExportLogs = (logs: Log[], date: Date): Log[] => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return logs.filter(log => !log.isPlanned && log.startTime >= start.getTime() && log.endTime <= end.getTime())
    .sort((a, b) => a.startTime - b.startTime);
};

const formatTime = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export const buildTimelineShareData = ({ date, logs, categories, todos, scopes }: {
  date: Date;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  scopes: Scope[];
}) => {
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const total = logs.reduce((sum, log) => sum + log.duration, 0);
  const ratedLogs = logs.filter(log => log.focusScore !== undefined);
  return {
    dateKey,
    dateLabel: `${dateKey} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()]}`,
    duration: `${Math.floor(total / 3600)}h ${Math.floor(total % 3600 / 60)}m`,
    averageFocus: ratedLogs.length ? (ratedLogs.reduce((sum, log) => sum + (log.focusScore ?? 0), 0) / ratedLogs.length).toFixed(1) : 'N/A',
    entries: logs.map(log => {
      const category = categories.find(item => item.id === log.categoryId);
      const activity = category?.activities.find(item => item.id === log.activityId);
      const todo = todos.find(item => item.id === log.linkedTodoId);
      let todoLabel = todo ? `@${todo.title}` : '';
      if (todo?.isProgress) {
        if (log.progressIncrement && log.progressIncrement > 0) todoLabel += ` + ${log.progressIncrement}`;
        todoLabel += ` （${todo.completedUnits ?? 0}/${todo.totalAmount ?? 0}）`;
      }
      return {
        id: log.id,
        start: formatTime(log.startTime),
        end: formatTime(log.endTime),
        minutes: `${Math.round(log.duration / 60)}m`,
        category: category?.name || '未知',
        activity: activity?.name || '未知',
        focus: log.focusScore,
        scopes: (log.scopeIds ?? []).flatMap(id => {
          const scope = scopes.find(item => item.id === id);
          return scope ? [`%${scope.name}`] : [];
        }),
        todoLabel,
        progressLabel: todo?.isProgress && todo.totalAmount && todo.totalAmount > 0
          ? `${todo.completedUnits ?? 0}/${todo.totalAmount}` : '',
        progress: todo?.isProgress && todo.totalAmount && todo.totalAmount > 0
          ? Math.max(0, Math.min(100, (todo.completedUnits ?? 0) / todo.totalAmount * 100)) : null,
        note: log.note?.trim() || ''
      };
    })
  };
};

export type TimelineShareData = ReturnType<typeof buildTimelineShareData>;

/**
 * @file timelineShare.ts
 * @input Selected date, actual logs and linked category/todo/scope data
 * @output Chronological daily export records and presentation data for timeline image templates
 * @pos Utils (Timeline Sharing)
 * @updated 2026-11-21: Adds tag colors, numeric time bounds and category totals for the workshop layouts.
 * @updated 2026-11-18: Shares the existing text export's day boundaries with image exports.
 * @updated 2026-11-18: Exposes actual todo progress ratios for terminal and spine layouts.
 */
import type { Category, Log, Scope, TodoItem } from '../types';
import { toCssColor } from './colorUtils';
import { isTimelineSleepCategory } from './timelineShareLayout';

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

const FALLBACK_TAG_COLORS = ['#4F6C84', '#A47950', '#6C876A', '#AC6B62', '#866F8D', '#5D8684', '#7A8998', '#8A8378'];

const stableColorIndex = (value: string): number => {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash) + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash) % FALLBACK_TAG_COLORS.length;
};

const resolveCategoryColor = (category?: Category): string => {
  const storedColor = category?.themeColor?.trim();
  const color = storedColor ? toCssColor(storedColor, 'fill') : '';
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return color;
  return FALLBACK_TAG_COLORS[stableColorIndex(category?.id || category?.name || 'unknown')];
};

export const buildTimelineShareData = ({ date, logs, categories, todos, scopes }: {
  date: Date;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  scopes: Scope[];
}) => {
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
  const total = logs.reduce((sum, log) => sum + log.duration, 0);
  const ratedLogs = logs.filter(log => log.focusScore !== undefined);
  const categoryMap = new Map(categories.map(category => [category.id, category]));
  const entries = logs.map(log => {
    const category = categoryMap.get(log.categoryId);
    const activity = category?.activities.find(item => item.id === log.activityId);
    const todo = todos.find(item => item.id === log.linkedTodoId);
    const start = new Date(log.startTime);
    const end = new Date(log.endTime);
    const startMin = start.getHours() * 60 + start.getMinutes();
    const endMin = Math.min(1440, Math.max(startMin, end.getHours() * 60 + end.getMinutes()));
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
      startMin,
      endMin,
      durationMinutes: Math.max(1, Math.round(log.duration / 60)),
      categoryId: log.categoryId,
      category: category?.name || '未知',
      categoryColor: resolveCategoryColor(category),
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
  });
  const categoryTotals = new Map<string, { id: string; name: string; color: string; minutes: number }>();
  entries.forEach(entry => {
    const current = categoryTotals.get(entry.categoryId);
    if (current) {
      current.minutes += entry.durationMinutes;
      return;
    }
    categoryTotals.set(entry.categoryId, {
      id: entry.categoryId,
      name: entry.category,
      color: entry.categoryColor,
      minutes: entry.durationMinutes
    });
  });
  const categorySummaries = Array.from(categoryTotals.values()).sort((a, b) => b.minutes - a.minutes);
  const nonSleepMax = Math.max(60, ...entries.filter(entry => !isTimelineSleepCategory(entry.category)).map(entry => entry.durationMinutes));
  const allMax = Math.max(60, ...entries.map(entry => entry.durationMinutes));
  return {
    dateKey,
    dateText: dateKey,
    weekday,
    dateLabel: `${dateKey} ${weekday}`,
    totalMinutes: Math.round(total / 60),
    duration: `${Math.floor(total / 3600)}h ${Math.floor(total % 3600 / 60)}m`,
    averageFocus: ratedLogs.length ? (ratedLogs.reduce((sum, log) => sum + (log.focusScore ?? 0), 0) / ratedLogs.length).toFixed(1) : 'N/A',
    nonSleepMax,
    allMax,
    categories: categorySummaries,
    entries
  };
};

export type TimelineShareData = ReturnType<typeof buildTimelineShareData>;

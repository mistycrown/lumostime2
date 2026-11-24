/**
 * @file goalExampleReviews.ts
 * @input Default time records containing actual study sessions
 * @output Example check-ins derived from recorded study duration for each day
 * @updated 2026-11-24: Gives default habit goals historical, traceable check-in progress.
 */
import type { DailyReview, Log } from '../types';

export const createGoalExampleReviews = (logs: Log[]): DailyReview[] => {
  const days = new Map<string, number>();
  logs.filter((log) => !log.isPlanned && log.categoryId === 'study').forEach((log) => {
    const date = new Date(log.startTime);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    days.set(key, (days.get(key) || 0) + log.duration);
  });
  return [...days].sort(([left], [right]) => left.localeCompare(right)).map(([date, seconds]) => ({
    id: `example-goal-review-${date}`, date, createdAt: new Date(`${date}T22:00:00`).getTime(), updatedAt: new Date(`${date}T22:00:00`).getTime(), answers: [],
    checkItems: [{ id: 'i5', category: '自动日课示例', content: '学习时长（≥4小时）', type: 'auto', isCompleted: seconds >= 14400,
      autoConfig: { filterExpression: '#学习', comparisonType: 'duration', operator: '>=', targetValue: 240 } }]
  }));
};

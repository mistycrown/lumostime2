/**
 * @file GoalLimitUsage.tsx
 * @input Used time, time limit, and goal accent
 * @output A time budget with used time in gray and the remaining allowance in color
 * @updated 2026-11-27: Displays the remaining allowance from the right in goal views.
 */
import React from 'react';

export const formatGoalHours = (seconds: number): string => {
  const hours = seconds / 3600;
  return hours > 0 && hours < 0.1 ? '<0.1 小时' : Number(hours.toFixed(1)) + ' 小时';
};

export const goalLimitBalance = (used: number, limit: number): string => {
  if (used > limit) return '超出 ' + formatGoalHours(used - limit);
  if (used === limit) return '已达上限';
  return '剩余 ' + formatGoalHours(limit - used);
};

export const GoalLimitUsage: React.FC<{ used: number; limit: number; color: string }> = ({ used, limit, color }) => {
  const remaining = limit > 0 ? Math.max(0, limit - used) / limit : 0;

  return <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-sm bg-stone-200">
    <div className="ml-auto h-full" style={{ width: (remaining * 100) + '%', backgroundColor: color }} />
  </div>;
};

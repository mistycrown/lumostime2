/**
 * @file desktopTodayUtils.ts
 * @input Timeline logs and a local calendar day
 * @output Actual records overlapping that day, with clipped recorded duration
 * @pos Utility (Desktop)
 * @updated 2026-11-08: Adds cross-midnight-safe data for the desktop today panel.
 */
import { Log } from '../types';
import { filterActualLogs } from './statLogUtils';

export const getDesktopTodaySummary = (logs: Log[], day: Date) => {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const entries = filterActualLogs(logs)
    .filter(log => log.startTime < end.getTime() && log.endTime > start.getTime() && log.endTime > log.startTime)
    .sort((left, right) => right.startTime - left.startTime)
    .map(log => ({
      log,
      seconds: Math.round(Math.max(0, log.duration) * (
        Math.min(log.endTime, end.getTime()) - Math.max(log.startTime, start.getTime())
      ) / (log.endTime - log.startTime))
    }));
  return { entries, totalSeconds: entries.reduce((sum, entry) => sum + entry.seconds, 0) };
};

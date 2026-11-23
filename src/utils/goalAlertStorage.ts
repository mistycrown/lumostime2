/**
 * @file goalAlertStorage.ts
 * @input Goal reminder records and Web Storage
 * @output Validated persistent goal alert state
 * @pos Utility (Goal Alerts)
 * @description Keeps dismissed reminder trigger keys stable across page reloads.
 * @updated 2026-11-23: Adds storage boundary for v2 goal reminders.
 */
import type { GoalAlertRecord } from '../types';
import { STORAGE_KEYS } from '../constants/storageKeys';

export const GOAL_ALERT_STORAGE_KEY = STORAGE_KEYS.GOAL_ALERTS;
export interface GoalAlertStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const readGoalAlerts = (storage: GoalAlertStorage): GoalAlertRecord[] => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(GOAL_ALERT_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is GoalAlertRecord => Boolean(item && typeof item.goalId === 'string' && typeof item.triggerKey === 'string' && ['expiring_soon', 'completed', 'failed', 'limit_exceeded'].includes(item.alertType))) : [];
  } catch {
    return [];
  }
};

export const saveGoalAlerts = (records: GoalAlertRecord[], storage: GoalAlertStorage): void => {
  storage.setItem(GOAL_ALERT_STORAGE_KEY, JSON.stringify(records));
};

export const mergeGoalAlerts = (current: GoalAlertRecord[], candidates: GoalAlertRecord[]): GoalAlertRecord[] => {
  const known = new Set(current.map((record) => `${record.goalId}:${record.alertType}:${record.triggerKey}`));
  return [...current, ...candidates.filter((record) => !known.has(`${record.goalId}:${record.alertType}:${record.triggerKey}`))];
};

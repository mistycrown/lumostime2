import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { GOAL_ALERT_STORAGE_KEY, mergeGoalAlerts, readGoalAlerts, saveGoalAlerts, type GoalAlertStorage } from './goalAlertStorage';

const memoryStorage = (): GoalAlertStorage & { values: Map<string, string> } => {
  const values = new Map<string, string>();
  return { values, getItem: (key) => values.get(key) || null, setItem: (key, value) => { values.set(key, value); } };
};

describe('goalAlertStorage', () => {
  it('uses the dedicated persistent goal-alert key', () => {
    expect(GOAL_ALERT_STORAGE_KEY).toBe(STORAGE_KEYS.GOAL_ALERTS);
  });

  it('persists dismissed records and deduplicates the same trigger key', () => {
    const storage = memoryStorage();
    const dismissed = { goalId: 'g', alertType: 'expiring_soon' as const, triggerKey: 'end:2026-12-31', dismissedAt: '2026-12-24T10:00:00.000Z' };
    saveGoalAlerts([dismissed], storage);
    expect(storage.values.has(GOAL_ALERT_STORAGE_KEY)).toBe(true);
    expect(readGoalAlerts(storage)).toEqual([dismissed]);
    expect(mergeGoalAlerts([dismissed], [{ ...dismissed, dismissedAt: undefined }])).toEqual([dismissed]);
    expect(mergeGoalAlerts([dismissed], [{ ...dismissed, triggerKey: 'end:2027-01-07', dismissedAt: undefined }])).toHaveLength(2);
  });

  it('treats corrupt storage as empty and ignores malformed records', () => {
    const storage = memoryStorage();
    storage.setItem(GOAL_ALERT_STORAGE_KEY, '{');
    expect(readGoalAlerts(storage)).toEqual([]);
    storage.setItem(GOAL_ALERT_STORAGE_KEY, JSON.stringify([{ goalId: 'x', triggerKey: 'y', alertType: 'unknown' }]));
    expect(readGoalAlerts(storage)).toEqual([]);
  });
});

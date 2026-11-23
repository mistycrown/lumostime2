import { describe, expect, it } from 'vitest';
import type { GoalV2 } from '../types';
import { mergeGoalContainers } from './goalMerge';

const goal = (id: string, scopeId: string, itemId: string, patch: Partial<GoalV2> = {}): GoalV2 => ({
  id, title: id, scopeId, startDate: '2026-01-01', endDate: '2026-01-31', status: 'active', items: [{ id: itemId, title: itemId, kind: 'log_metric', metric: 'duration_raw', targetValue: 3600, weight: 1, order: 0, startDate: '2026-01-05', endDate: '2026-01-10' }], adjustments: [], order: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', schemaVersion: 2, ...patch
});

describe('mergeGoalContainers', () => {
  it('moves items without widening their individual metric windows and soft-deletes merged containers', () => {
    const result = mergeGoalContainers([goal('first', 'scope-a', 'item-a'), goal('second', 'scope-a', 'item-b', { order: 1 })], ['first', 'second'], 'first', '2026-03-01T00:00:00.000Z');
    expect(result?.goals[0].items.map((item) => item.id)).toEqual(['item-a', 'item-b']);
    expect(result?.goals[0].items[1]).toMatchObject({ startDate: '2026-01-05', endDate: '2026-01-10' });
    expect(result?.goals[1].deletedAt).toBe('2026-03-01T00:00:00.000Z');
  });

  it('rejects goals from different scopes', () => {
    expect(mergeGoalContainers([goal('first', 'scope-a', 'a'), goal('second', 'scope-b', 'b')], ['first', 'second'], 'first', '2026-03-01')).toBeNull();
  });
});

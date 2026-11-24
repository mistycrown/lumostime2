import { describe, expect, it } from 'vitest';
import type { GoalV2 } from '../types';
import { mergeGoalV2Snapshots } from './goalSyncMerge';

const goal = (id: string, updatedAt: string, patch: Partial<GoalV2> = {}): GoalV2 => ({
  id, title: id, scopeId: 'life', startDate: '2026-01-01', endDate: '2026-12-31', status: 'active', items: [{ id: `item-${id}`, title: '推进项', kind: 'manual_milestone', inputType: 'boolean', isCompleted: false, weight: 1, order: 0 }], order: 0,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt, schemaVersion: 2, ...patch
});

describe('mergeGoalV2Snapshots', () => {
  it('merges different goals and uses the newest version for the same ID', () => {
    const result = mergeGoalV2Snapshots([goal('same', '2026-01-02T00:00:00.000Z'), goal('local', '2026-01-01T00:00:00.000Z')], [
      goal('same', '2026-01-03T00:00:00.000Z', { title: 'cloud newer' }), goal('remote', '2026-01-04T00:00:00.000Z')
    ]);
    expect(result.map((entry) => entry.id)).toEqual(['same', 'local', 'remote']);
    expect(result[0].title).toBe('cloud newer');
  });

  it('retains soft-delete tombstones and skips unsupported schema versions', () => {
    const local = goal('deleted', '2026-01-03T00:00:00.000Z', { deletedAt: '2026-01-03T00:00:00.000Z' });
    const result = mergeGoalV2Snapshots([local], [goal('deleted', '2026-01-02T00:00:00.000Z'), { ...goal('future', '2026-01-04T00:00:00.000Z'), schemaVersion: 3 }]);
    expect(result).toEqual([local]);
  });

  it('drops retired history data from legacy sync payloads', () => {
    const payload = { ...goal('legacy-field', '2026-01-02T00:00:00.000Z'), adjustments: [{ id: 'old', summary: 'must disappear' }] };
    const merged = mergeGoalV2Snapshots([], [payload]);
    expect(merged).toHaveLength(1);
    expect('adjustments' in merged[0]).toBe(false);
  });
});

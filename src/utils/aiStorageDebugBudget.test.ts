/**
 * @file aiStorageDebugBudget.test.ts
 * @input Oversized debug payloads and complete user conversation records
 * @output Coverage for bounded debug retention without loss of text/actions/rollback snapshots
 * @pos Utility test
 * @updated 2026-11-04: Tests newest-first diagnostic budgets and malformed optional debug data.
 */
import { describe, expect, it } from 'vitest';
import { AI_STORAGE_DEBUG_BUDGET_BYTES, boundAIStorageDebugData } from './aiStorageDebugBudget';

describe('AI storage diagnostic budget', () => {
  it('preserves every message and rollback field while dropping older oversized debug copies', () => {
    const payload = 'x'.repeat(AI_STORAGE_DEBUG_BUDGET_BYTES / 3);
    const messages = [1, 2, 3].map((createdAt) => ({ id: `message-${createdAt}`, role: 'assistant',
      content: '用户的完整对话内容', createdAt, debugSections: [{ exchange: { request: { body: payload } } }],
      appliedActions: [{ status: 'applied' }], memoryBefore: { profileMemory: ['saved memory'] },
      remindersBefore: [{ id: 'reminder' }] }));
    const original = [{ id: 'session', messages }];
    const result = boundAIStorageDebugData(original, 'sessions') as typeof original;
    expect(result[0].messages).toHaveLength(3);
    expect(result[0].messages[0].debugSections).toBeUndefined();
    expect(result[0].messages[2].debugSections).toEqual(messages[2].debugSections);
    result[0].messages.forEach((message, index) => {
      const { debugSections, ...persistent } = message;
      const { debugSections: originalDebug, ...expected } = messages[index];
      expect(persistent).toEqual(expected);
    });
    expect(original[0].messages[0].debugSections).toBeDefined();
  });

  it('bounds background debug data by size rather than record count and preserves replies', () => {
    const history = [{ id: 'old', completedAt: '2026-11-01T00:00:00Z', message: 'old reply',
      debugExchange: { body: 'x'.repeat(AI_STORAGE_DEBUG_BUDGET_BYTES) } },
    { id: 'new', completedAt: '2026-11-04T00:00:00Z', message: 'new reply', debugExchange: { status: 200 } }];
    const result = boundAIStorageDebugData(history, 'history') as typeof history;
    expect(result.map((entry) => entry.message)).toEqual(['old reply', 'new reply']);
    expect(result[0].debugExchange).toBeUndefined();
    expect(result[1].debugExchange).toEqual({ status: 200 });
  });

  it('does not impose a size limit on actual user text', () => {
    const records = [{ messages: [{ content: '中文'.repeat(AI_STORAGE_DEBUG_BUDGET_BYTES) }] }];
    expect(boundAIStorageDebugData(records, 'sessions')).toBe(records);
  });

  it('removes circular optional diagnostics without touching the rest of the record', () => {
    const debug: Record<string, unknown> = {};
    debug.self = debug;
    expect(boundAIStorageDebugData([{ message: 'reply', debugExchange: debug }], 'history')).toEqual([{ message: 'reply' }]);
  });
});

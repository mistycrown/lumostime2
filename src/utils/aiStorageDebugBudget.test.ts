/**
 * @file aiStorageDebugBudget.test.ts
 * @updated 2026-11-22: Covers oversized summaries and removal of diagnostics without business-data loss.
 * @input Oversized debug payloads and complete user conversation records
 * @output Coverage for bounded debug retention without loss of text/actions/rollback snapshots
 * @pos Utility test
 * @updated 2026-11-04: Tests newest-first diagnostic budgets and malformed optional debug data.
 */
import { describe, expect, it } from 'vitest';
import { AI_STORAGE_DEBUG_BUDGET_BYTES, boundAIStorageDebugData, stripAIStorageDebugData } from './aiStorageDebugBudget';

describe('AI storage diagnostic budget', () => {
  it('bounds organizer request snapshots while preserving change logs', () => {
    const records = [{ id: 'run', startedAt: '2026-11-22', changes: [{ before: 'undo', after: 'keep' }],
      debugExchanges: [{ request: { body: 'x'.repeat(AI_STORAGE_DEBUG_BUDGET_BYTES) }, response: { body: { error: 'provider error' } } }] }];
    const result = boundAIStorageDebugData(records, 'runs');
    expect(result[0].changes).toEqual(records[0].changes);
    expect(JSON.stringify(result[0].debugExchanges)).toContain('provider error');
    expect(JSON.stringify(result[0].debugExchanges).length * 2).toBeLessThan(AI_STORAGE_DEBUG_BUDGET_BYTES);
  });
  it('keeps an inspectable truncated response when the newest snapshot alone exceeds the budget', () => {
    const records = [{ messages: [{ createdAt: 1, content: 'keep', debugSections: [{ label: '模型调用', exchange: {
      request: { body: 'x'.repeat(AI_STORAGE_DEBUG_BUDGET_BYTES) }, response: { body: { error: 'actual provider error' } }
    } }] }] }];
    const result = boundAIStorageDebugData(records, 'sessions');
    expect(result[0].messages[0].debugSections.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).toContain('actual provider error');
    expect(JSON.stringify(result).length * 2).toBeLessThan(AI_STORAGE_DEBUG_BUDGET_BYTES);
    expect(JSON.stringify(result)).toContain('截断摘要');
    expect(records[0].messages[0].debugSections[0].exchange.request.body.length).toBe(AI_STORAGE_DEBUG_BUDGET_BYTES);
  });

  it('strips only debug payloads and preserves messages, changes and rollback state', () => {
    const records = [{ messages: [{ content: 'keep', memoryBefore: { version: 1 }, debugSections: [{ blocks: ['debug'] }] }] }];
    expect(stripAIStorageDebugData(records, 'sessions')).toEqual([{ messages: [{ content: 'keep', memoryBefore: { version: 1 } }] }]);
    expect(stripAIStorageDebugData([{ id: 'run', changes: ['keep'], debugExchanges: ['debug'] }], 'runs')).toEqual([{ id: 'run', changes: ['keep'] }]);
    expect(records[0].messages[0].debugSections).toBeDefined();
  });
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

/**
 * @file settingsAssistantRetrieval.test.ts
 * @updated 2026-11-11: Covers multi-page achievement rule retrieval.
 * @input Large synthetic systems, selected views and interrupted pagination
 * @output Coverage for automatic completion, exact counts and honest bounded retrieval
 * @pos Test (Settings Assistant Pagination)
 * @updated 2026-11-09: Reproduces the user's six-category/seventy-activity case end to end.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./imageService', () => ({ imageService: { getImageUrl: vi.fn() } }));
import { settingsAssistantPaginationFixture } from './__tests__/settingsAssistantPaginationFixtures';
import { readSettingsAssistantContext } from './settingsAssistantContext';
import { createSettingsAssistantRetrieval } from './settingsAssistantRetrieval';
import { parseSettingsAssistantStep, runSettingsAssistantTurn } from './settingsAssistantService';
import type { SettingsAssistantRequest, SettingsAssistantStep } from '../types/settingsAssistant';
import type { AIDebugExchange } from './aiService';
const request: SettingsAssistantRequest = { tool: 'read_context', moduleId: 'setup.structure' };
const fixture = () => {
  const snapshot = settingsAssistantPaginationFixture(); const controller = new AbortController();
  const read = vi.fn((req: SettingsAssistantRequest) => readSettingsAssistantContext(req, () => snapshot));
  return { snapshot, controller, read, retrieve: createSettingsAssistantRetrieval({ readContext: read, signal: controller.signal }) };
};

describe('activity-system paging', () => {
  it('automatically loads every goal and achievement rule page with a consistent revision', async () => {
    const h = fixture();
    const snapshot = { ...h.snapshot, majorGoals: [], achievementReady: true, checkTemplates: [], achievementRules: Array.from({ length: 45 }, (_, index) => ({
      id: `r${index}`, name: `rule${index}`, enabled: true, effectType: 'earn' as const, targetType: 'activity' as const, targetIds: ['activity'], unitAmount: 30, deltaPerUnit: 1, roundingMode: 'floor' as const, createdAt: 1, updatedAt: 1
    })) };
    const read = (req: SettingsAssistantRequest) => readSettingsAssistantContext(req, () => snapshot);
    const retrieve = createSettingsAssistantRetrieval({ readContext: read, signal: h.controller.signal });
    const result = await retrieve({ tool: 'read_context', moduleId: 'achievement.rules' });
    expect(result).toMatchObject({ totalCount: 45, retrievedCount: 45, truncated: false, readPages: 3 });
    expect(result.items.at(-1)).toMatchObject({ id: 'r44' });
  });
  it('loads all seventy activities and later tasks from one agent-selected read', async () => {
    const h = fixture(); const result = await h.retrieve(request);
    expect(result).toMatchObject({ status: 'ok', truncated: false, readPages: 3, retrievedCount: 85, totalCount: 85,
      countsByKind: { category: 6, activity: 70, scope: 4, todoCategory: 3, todo: 2, autoLink: 0 } });
    expect(h.read.mock.calls.map(([r]) => r.tool === 'read_context' ? r.offset ?? 0 : -1)).toEqual([0, 40, 80]);
    expect(result.items).toContainEqual(expect.objectContaining({ kind: 'todo', id: 'todo-1' }));
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
  });

  it('reads tasks independently of seventy earlier activities and keeps global/view counts distinct', async () => {
    const h = fixture(); const result = await h.retrieve({ ...request, kinds: ['todoCategory', 'todo'] });
    expect(result).toMatchObject({ totalCount: 5, retrievedCount: 5, readPages: 1, countsByKind: { activity: 70, todo: 2 } });
    expect(result.items.every((item: any) => ['todoCategory', 'todo'].includes(item.kind))).toBe(true);
    expect(h.read).toHaveBeenCalledOnce();
  });

  it('keeps explicit filters and page sizes while automatically continuing', async () => {
    const h = fixture(); const result = await h.retrieve({ ...request, kinds: ['todo'], limit: 1 });
    expect(result).toMatchObject({ readPages: 2, retrievedCount: 2, truncated: false });
    expect(h.read.mock.calls[1][0]).toMatchObject({ offset: 1, limit: 1, kinds: ['todo'] });
  });

  it('does not expose a partial page as a read limit requiring another user turn', async () => {
    const h = fixture();
    const requestModel = vi.fn().mockResolvedValueOnce({ result: { kind: 'read', requests: [request] } as SettingsAssistantStep, debug: {} as AIDebugExchange })
      .mockImplementationOnce(async (params) => {
        const result = JSON.parse(params.userPrompt).results[0].result;
        expect(result.truncated).toBe(false); expect(result.countsByKind.activity).toBe(70);
        expect(result.items.at(-1).id).toBe('todo-1');
        return { result: { kind: 'reply', reply: '已读取6类、70项活动、4个领域和全部待办。' } as SettingsAssistantStep, debug: {} as AIDebugExchange };
      });
    await expect(runSettingsAssistantTurn({ message: '完整梳理现有体系', history: [], platform: 'web', signal: h.controller.signal, readContext: h.read, requestModel })).resolves.toContain('全部待办');
    expect(requestModel).toHaveBeenCalledTimes(2); expect(h.read).toHaveBeenCalledTimes(3);
  });

  it('preserves completed pages when the next read fails, without leaking raw errors', async () => {
    const h = fixture(); h.read.mockImplementationOnce((req) => readSettingsAssistantContext(req, () => h.snapshot)).mockImplementationOnce(() => { throw new Error('PRIVATE_STORAGE_ERROR'); });
    const result = await h.retrieve(request);
    expect(result).toMatchObject({ retrievedCount: 40, truncated: true, nextOffset: 40, paginationStopReason: 'read_error' });
    expect(JSON.stringify(result)).not.toContain('PRIVATE_STORAGE_ERROR');
  });

  it('discards mixed-version pages if the configuration changes during reading', async () => {
    const h = fixture(); const normal = h.read.getMockImplementation()!;
    h.read.mockImplementationOnce(normal).mockImplementationOnce((req) => { h.snapshot.categories![0].name = 'changed'; return normal(req); });
    expect(await h.retrieve(request)).toMatchObject({ status: 'error', items: [], truncated: true, paginationStopReason: 'changed' });
  });

  it('stops invalid cursors without looping or duplicating the first page', async () => {
    const h = fixture(); const first = readSettingsAssistantContext(request, () => h.snapshot);
    h.read.mockReturnValue(first);
    expect(await h.retrieve(request)).toMatchObject({ retrievedCount: 40, truncated: true, paginationStopReason: 'invalid_page' });
    expect(h.read).toHaveBeenCalledTimes(2);
  });

  it('honors the automatic page budget and provides a usable continuation cursor', async () => {
    const h = fixture(); const result = await h.retrieve({ ...request, limit: 1 });
    expect(result).toMatchObject({ readPages: 12, retrievedCount: 12, truncated: true, nextOffset: 12, paginationStopReason: 'page_limit' });
    expect(h.read).toHaveBeenCalledTimes(12);
  });

  it('honors cancellation between page reads', async () => {
    const h = fixture(); h.read.mockImplementationOnce((req) => { const page = readSettingsAssistantContext(req, () => h.snapshot); h.controller.abort(); return page; });
    await expect(h.retrieve(request)).rejects.toMatchObject({ name: 'AbortError' }); expect(h.read).toHaveBeenCalledOnce();
  });

  it('bounds merged context size and leaves the unread page cursor available', async () => {
    const h = fixture();
    h.read.mockImplementation((req) => {
      const offset = req.tool === 'read_context' ? req.offset ?? 0 : 0;
      return { source: 'setup.structure', schemaVersion: 1, loadedAt: 'now', dataRevision: String(offset), status: 'ok', items: [{ id: offset, name: 'x'.repeat(18000) }], totalCount: 10, truncated: true, nextOffset: offset + 1, offset, collectionRevision: 'stable' };
    });
    expect(await h.retrieve(request)).toMatchObject({ retrievedCount: 5, readPages: 6, nextOffset: 5, truncated: true, paginationStopReason: 'size_limit' });
  });

  it('only accepts known kinds on activity structure requests', () => {
    expect(parseSettingsAssistantStep({ kind: 'read', requests: [{ ...request, kinds: ['todo', 'todo', 'todoCategory'] }] })).toMatchObject({ requests: [{ kinds: ['todo', 'todoCategory'] }] });
    for (const value of [{ ...request, kinds: ['secret'] }, { ...request, kinds: [] }, { ...request, moduleId: 'goals.items', kinds: ['todo'] }]) expect(() => parseSettingsAssistantStep({ kind: 'read', requests: [value] })).toThrow();
  });
});

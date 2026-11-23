/** @file assistantMemoryDreamService.test.ts @input Mock evidence and model operations @output Organizer mutation/conflict/checkpoint regressions @updated 2026-11-18: Checks live coverage notifications for runs without memory changes. @updated 2026-11-22: Checks debug-off retention and complete multi-batch processing for manual and scheduled runs. */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./assistantMemoryEvidenceService', () => ({ evidenceLocalDate: (value: string) => value.slice(0, 10), collectAllMemoryEvidence: vi.fn(async () => []),
  assistantMemoryEvidenceService: { getProjectContext: vi.fn(async () => ({ todos: [{ id: 'project', title: '真实论文项目' }], categories: [] })), collectMemoryEvidence: vi.fn(), validateEvidenceRefs: vi.fn(async () => true) } }));
import { aiService } from './aiService';
import { assistantMemoryEvidenceService as evidence } from './assistantMemoryEvidenceService';
import { collectAllMemoryEvidence } from './assistantMemoryEvidenceService';
import { assistantMemoryLibraryService as library } from './assistantMemoryLibraryService';
import { assistantMemoryDreamService as service } from './assistantMemoryDreamService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
import { AI_DEBUG_MODE_KEY } from '../utils/aiDebugMode';
const item = { id: 'chat:1', version: 'v1', occurredAt: '2026-11-10T00:00:00Z', content: '论文进展', label: '用户对话' };
beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  localStorage.setItem(AI_DEBUG_MODE_KEY, 'true');
  assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true });
  vi.mocked(evidence.collectMemoryEvidence).mockResolvedValue({ items: [item], hasMore: false });
  vi.mocked(evidence.validateEvidenceRefs).mockResolvedValue(true);
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValue({ result: { operations: [] }, debug: {} } as any);
});
it.each(['manual', 'scheduled'] as const)('does not persist request snapshots during %s organization with debug off', async reason => {
  localStorage.setItem(AI_DEBUG_MODE_KEY, 'false');
  const run = await service.organizeMemory({ reason });
  expect(run.debugExchanges || []).toEqual([]);
  expect(service.listRuns()[0].debugExchanges || []).toEqual([]);
  expect(service.listRuns()[0].status).toBe('completed');
});
it('keeps only the latest undo snapshot and clearing history preserves memory and evidence checkpoints', async () => {
  const entry = library.applyOperations([{ type: 'create', folderId: 'events', content: '初始内容' }], { actor: 'assistant', epoch: library.getLibrary().epoch }).changes[0].after;
  const epoch = library.getLibrary().epoch;
  const first = library.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 1, content: '第一次整理' }], { actor: 'dream', epoch });
  service.saveRun({ id: 'first', status: 'completed', startedAt: '2026-11-01', libraryEpoch: epoch, changes: first.changes, conflicts: [] });
  const second = library.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 2, content: '第二次整理' }], { actor: 'dream', epoch });
  service.saveRun({ id: 'second', status: 'completed', startedAt: '2026-11-02', libraryEpoch: epoch, changes: second.changes, conflicts: [] });
  expect(service.listRuns()[1]).toMatchObject({ undoAvailable: false });
  expect(service.listRuns()[1].changes[0].before).toBeUndefined();
  expect(service.listRuns()[0].changes[0].before?.content).toBe('第一次整理');
  await expect(service.revertRun('first')).rejects.toThrow('仅最近一次');
  await service.revertRun('second');
  expect(library.getLibrary().entries[0].content).toBe('第一次整理');
  expect(service.listRuns()[0].changes[0].before).toBeUndefined();
  service.clearRuns();
  expect(service.listRuns()).toEqual([]);
  expect(library.getLibrary().entries[0].content).toBe('第一次整理');
});
it('does not call a model when no evidence changed', async () => {
  vi.mocked(evidence.collectMemoryEvidence).mockResolvedValue({ items: [], hasMore: false });
  expect((await service.organizeMemory({ reason: 'manual' })).status).toBe('no_evidence');
  expect(aiService.requestStructuredJsonWithDebug).not.toHaveBeenCalled();
});
it.each(['manual', 'scheduled'] as const)('publishes completed %s coverage even when the model makes no memory changes', async reason => {
  library.getLibrary();
  vi.mocked(collectAllMemoryEvidence).mockResolvedValue([item]);
  vi.stubGlobal('window', new EventTarget());
  try {
    const snapshots: Array<ReturnType<typeof service.getCoverage>> = [];
    const statuses: string[] = [];
    const unsubscribe = service.subscribe(() => {
      snapshots.push(service.getCoverage());
      statuses.push(service.listRuns()[0]?.completedAt ? 'finished' : 'running');
    });
    const run = await service.organizeMemory({ reason });
    expect(run).toMatchObject({ status: 'completed', changes: [] });
    expect(statuses.at(-1)).toBe('finished');
    expect((await Promise.all(snapshots)).at(-1)).toEqual([{ date: '2026-11-10', total: 1, processed: 1 }]);
    unsubscribe();
    const notificationCount = snapshots.length;
    service.clearRuns();
    expect(snapshots).toHaveLength(notificationCount);
    expect(await service.getCoverage()).toEqual([{ date: '2026-11-10', total: 1, processed: 1 }]);
  } finally {
    vi.unstubAllGlobals();
  }
});
it('passes the focus instruction and reports organizer progress/debug exchanges', async () => {
  const progress: string[] = [];
  const run = await service.organizeMemory({
    reason: 'manual',
    range: { start: '2026-11-01', end: '2026-11-10' },
    focusInstruction: '重点关注论文项目的状态变化',
    onProgress: item => progress.push(item.phase)
  });
  const request = vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[0][0];
  expect(JSON.parse(request.userPrompt).focusInstruction).toBe('重点关注论文项目的状态变化');
  expect(JSON.parse(request.userPrompt).projectContext.todos[0].title).toBe('真实论文项目');
  expect(run.debugExchanges).toHaveLength(1);
  expect(progress).toEqual(['collecting', 'analyzing', 'applying', 'completed']);
});
it('limits organizer instructions to canonical memory and excludes principle/self-belief tools', async () => {
  await service.organizeMemory({ reason: 'manual' });
  const [request] = vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[0];
  expect(request.systemPrompt).toContain('绝不要返回 `toolCalls`，也不要修改独立的原则库或自我认知库');
  expect(request.systemPrompt).not.toContain('create_principle');
  expect(request.systemPrompt).not.toContain('create_self_belief');
});
it('passes aspect categories as attention priorities, excluding disabled categories', async () => {
  await service.organizeMemory({ reason: 'manual' });
  const firstInput = JSON.parse(vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[0][0].userPrompt);
  expect(firstInput.topics).toHaveLength(DREAM_TOPIC_PRESETS.length);
  library.createAspect({ title: 'Research progress', note: 'Look for actual progress' });
  const ignored = library.createAspect({ title: 'Ignored', note: 'Do not focus' }).aspects!.find(aspect => aspect.title === 'Ignored')!;
  library.updateAspect(ignored.id, { enabled: false });
  await service.organizeMemory({ reason: 'manual' });
  const secondInput = JSON.parse(vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[1][0].userPrompt);
  expect(secondInput.topics.map((topic: { title: string }) => topic.title)).toEqual(expect.arrayContaining([...DREAM_TOPIC_PRESETS.map(topic => topic.title), 'Research progress']));
  expect(secondInput.topics.map((topic: { title: string }) => topic.title)).not.toContain('Ignored');
  expect(secondInput.topics.find((topic: { title: string }) => topic.title === 'Research progress').note).toBe('Look for actual progress');
});
it('writes evidence-backed content inside an existing aspect category', async () => {
  const aspect = library.createAspect({ title: '写作方式', note: '观察用户写作时的变化' }).aspects!.find(item => item.title === '写作方式')!;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [
    { type: 'create', folderId: 'aspects', aspectId: aspect.id, title: '修改习惯', keywords: ['修改'], content: '常在晚间修改', sourceIds: [item.id] }
  ] } } as any);
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run.changes[0].after).toMatchObject({ folderId: 'aspects', aspectId: aspect.id, title: '修改习惯' });
  expect(library.getLibrary().aspects?.find(item => item.id === aspect.id)?.note).toBe('观察用户写作时的变化');
});
it('rejects an update that moves an existing aspect file into a paused category without naming its folder', async () => {
  const active = library.createAspect({ title: '写作方式' }).aspects!.find(aspect => aspect.title === '写作方式')!;
  const paused = library.createAspect({ title: '暂停关注' }).aspects!.find(aspect => aspect.title === '暂停关注')!;
  library.updateAspect(paused.id, { enabled: false });
  const entry = library.applyOperations([{ type: 'create', folderId: 'aspects', aspectId: active.id, title: '修改习惯', content: '晚上修改' }],
    { actor: 'assistant', epoch: library.getLibrary().epoch }).changes[0].after;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [
    { type: 'update', id: entry.id, expectedRevision: entry.revision, aspectId: paused.id, content: '新的描述', sourceIds: [item.id] }
  ] } } as any);
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run.changes).toHaveLength(0);
  expect(run.conflicts).toContain('方面记忆缺少有效分类');
  expect(library.getLibrary().entries.find(candidate => candidate.id === entry.id)?.aspectId).toBe(active.id);
});
it('creates, updates, moves and soft-deletes actual AI entries, and logs only committed changes', async () => {
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'create', title: '论文', keywords: ['论文'], content: '论文第一章', folderId: 'events', eventStatus: 'active', timeline: [{ date: '2026-11-10', description: '开始第一章' }], sourceIds: [item.id] }] } } as any);
  const created = await service.organizeMemory({ reason: 'manual' });
  expect(created.changes).toHaveLength(1);
  const entry = library.getLibrary().entries[0];
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'update', id: entry.id, expectedRevision: 1, content: '论文已完成', eventStatus: 'ended', timeline: [{ date: '2026-11-10', description: '开始第一章' }, { date: '2026-11-11', description: '已经完成' }], sourceIds: [item.id] }] } } as any);
  expect((await service.organizeMemory({ reason: 'manual' })).changes[0].after.eventStatus).toBe('ended');
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'delete', id: entry.id, expectedRevision: 2, sourceIds: [item.id] }] } } as any);
  expect((await service.organizeMemory({ reason: 'manual' })).changes[0].after.deletedAt).toBeTruthy();
  expect(service.listRuns()).toHaveLength(3);
});
it('can revise manual entries while rejecting hallucinated sources', async () => {
  const entry = library.applyOperations([{ type: 'create', content: '手动事实', folderId: 'about-me' }], { actor: 'user', epoch: library.getLibrary().epoch }).changes[0].after;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValue({ result: { operations: [
    { type: 'delete', id: entry.id, expectedRevision: 1, sourceIds: [item.id] },
    { type: 'create', content: '虚构内容', folderId: 'patterns', sourceIds: ['missing'] }
  ] } } as any);
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run.changes).toHaveLength(1); expect(run.conflicts.length).toBeGreaterThan(0);
  expect(library.getLibrary().entries[0].deletedAt).toBeTruthy();
});
it('does not overwrite edits made while the model was running', async () => {
  const entry = library.applyOperations([{ type: 'create', content: 'old', folderId: 'ongoing' }], { actor: 'assistant', epoch: library.getLibrary().epoch }).changes[0].after;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockImplementationOnce(async () => {
    library.applyOperations([{ type: 'update', id: entry.id, expectedRevision: 1, content: 'user correction' }], { actor: 'user', epoch: library.getLibrary().epoch });
    return { result: { operations: [{ type: 'update', id: entry.id, expectedRevision: 1, content: 'stale rewrite', sourceIds: [item.id] }] } } as any;
  });
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run.changes).toHaveLength(0);
  expect(library.getLibrary().entries[0].content).toBe('user correction');
});
it('retains checkpoint after source deletion or model failure', async () => {
  vi.mocked(evidence.validateEvidenceRefs).mockResolvedValueOnce(false);
  expect((await service.organizeMemory({ reason: 'manual' })).status).toBe('failed');
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockRejectedValueOnce(new Error('offline'));
  expect((await service.organizeMemory({ reason: 'manual' })).status).toBe('failed');
  expect(library.getLibrary().entries).toHaveLength(0);
  expect(vi.mocked(evidence.collectMemoryEvidence).mock.calls[1][0]).toEqual({});
});
it('retains a timed-out request snapshot without advancing the evidence checkpoint', async () => {
  const debug = { provider: 'openai', response: { status: 0, ok: false, body: { transportError: 'SocketTimeoutException' } } };
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockRejectedValueOnce(Object.assign(new Error('Request timed out'), { debug }));
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run).toMatchObject({ status: 'failed', changes: [], debugExchanges: [debug] });
  expect(service.listRuns()[0].debugExchanges).toEqual([debug]);
  vi.mocked(evidence.collectMemoryEvidence).mockImplementationOnce(async processed => {
    expect(processed).toEqual({});
    return { items: [item], hasMore: false };
  });
  await service.organizeMemory({ reason: 'manual' });
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(2);
});
it('continues across all evidence batches by default and resumes when explicitly capped', async () => {
  let batchesCollected = 0;
  const seenProcessed: number[] = [];
  vi.mocked(evidence.collectMemoryEvidence).mockImplementation(async processed => {
    batchesCollected++;
    seenProcessed.push(Object.keys(processed).length);
    return { items: [{ ...item, id: `source-${Object.keys(processed).length}` }], hasMore: batchesCollected < 4 };
  });
  await service.organizeMemory({ reason: 'manual' });
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(4);
  expect(seenProcessed).toEqual([0, 1, 2, 3]);

  vi.mocked(evidence.collectMemoryEvidence).mockImplementation(async processed => ({ items: [{ ...item, id: `source-${Object.keys(processed).length}` }], hasMore: true }));
  const firstRun = await service.organizeMemory({ reason: 'manual', maxBatches: 3 });
  expect(firstRun.error).toBeUndefined();
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(7);
  await service.organizeMemory({ reason: 'manual', maxBatches: 1 });
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(8);
});
it('does not leave checkpoint or memory changes from an incomplete multi-batch run', async () => {
  vi.mocked(collectAllMemoryEvidence).mockResolvedValue([item]);
  vi.mocked(evidence.collectMemoryEvidence)
    .mockResolvedValueOnce({ items: [item], hasMore: true })
    .mockResolvedValueOnce({ items: [{ ...item, id: 'second-source' }], hasMore: false });
  vi.mocked(aiService.requestStructuredJsonWithDebug)
    .mockResolvedValueOnce({ result: { operations: [{ type: 'create', folderId: 'events', content: '第一批记忆', sourceIds: [item.id] }] } } as any)
    .mockRejectedValueOnce(new Error('第二批模型调用失败'));

  const run = await service.organizeMemory({ reason: 'manual' });

  expect(run.status).toBe('failed');
  expect(run.changes).toEqual([]);
  expect(library.getLibrary().entries.filter(entry => !entry.deletedAt)).toEqual([]);
  expect(await service.getCoverage()).toEqual([{ date: '2026-11-10', total: 1, processed: 0 }]);
});
it('shares the lease between manual and scheduled runs and aborts disabled maintenance', async () => {
  let resolve!: (value: any) => void;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const first = service.organizeMemory({ reason: 'manual' });
  await vi.waitFor(() => expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalled());
  expect((await service.organizeMemory({ reason: 'scheduled' })).status).toBe('busy');
  assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: false });
  resolve({ result: { operations: [{ type: 'create', content: 'late', folderId: 'about-me', sourceIds: [item.id] }] } });
  expect((await first).status).toBe('failed');
  expect(library.getLibrary().entries).toHaveLength(0);
});
it('reverts only unchanged organizer entries, preserving subsequent user deletion', async () => {
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'create', content: 'new', folderId: 'ongoing', sourceIds: [item.id] }] } } as any);
  const run = await service.organizeMemory({ reason: 'manual' });
  const entry = run.changes[0].after;
  library.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: entry.revision }], { actor: 'user', epoch: library.getLibrary().epoch });
  expect((await service.revertRun(run.id)).changes).toHaveLength(0);
  expect(library.getLibrary().entries[0].deletedAt).toBeTruthy();
});
it('reprocesses a chosen date range and records per-day checkpoint coverage', async () => {
  const range = { start: '2026-11-01', end: '2026-11-14' };
  const run = await service.organizeMemory({ reason: 'manual', range });
  expect(run.status).toBe('completed');
  expect(run.evidenceDates).toEqual(['2026-11-10']);
  vi.mocked(collectAllMemoryEvidence).mockResolvedValue([item]);
  expect(await service.getCoverage()).toEqual([{ date: '2026-11-10', total: 1, processed: 1 }]);
  expect(vi.mocked(evidence.collectMemoryEvidence).mock.calls[0][3]).toEqual(range);
  expect(JSON.parse(vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[0][0].userPrompt).range).toEqual(range);
  const second = await service.organizeMemory({ reason: 'manual', range });
  expect(second.status).toBe('completed');
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(2);
});
it('rejects impossible historical dates before collecting evidence', async () => {
  const run = await service.organizeMemory({ reason: 'manual', range: { start: '2026-02-30', end: '2026-03-10' } });
  expect(run.status).toBe('failed');
  expect(evidence.collectMemoryEvidence).not.toHaveBeenCalled();
});
it('pauses an inactive AI event without a model request', async () => {
  vi.mocked(evidence.collectMemoryEvidence).mockResolvedValue({ items: [], hasMore: false });
  const epoch = library.getLibrary().epoch;
  const event = library.applyOperations([{ type: 'create', folderId: 'events', title: '旧项目', content: '曾在推进', eventStatus: 'active',
    sourceRefs: [{ id: 'old', version: '1', occurredAt: '2026-01-01T00:00:00Z' }] }], { actor: 'assistant', epoch }).changes[0].after;
  const run = await service.organizeMemory({ reason: 'scheduled' });
  expect(run.status).toBe('completed');
  expect(run.changes[0].after.eventStatus).toBe('paused');
  expect(library.getLibrary().entries.find(entry => entry.id === event.id)?.eventStatus).toBe('paused');
  expect(aiService.requestStructuredJsonWithDebug).not.toHaveBeenCalled();
});

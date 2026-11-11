/** @file assistantMemoryDreamService.test.ts @input Mock evidence and model operations @output Organizer mutation/conflict/checkpoint regressions @updated 2026-11-11: Verifies attention topics in model input. */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./aiService', () => ({ aiService: { requestStructuredJsonWithDebug: vi.fn() } }));
vi.mock('./assistantMemoryEvidenceService', () => ({ assistantMemoryEvidenceService: { collectMemoryEvidence: vi.fn(), validateEvidenceRefs: vi.fn(async () => true) } }));
import { aiService } from './aiService';
import { assistantMemoryEvidenceService as evidence } from './assistantMemoryEvidenceService';
import { assistantMemoryLibraryService as library } from './assistantMemoryLibraryService';
import { assistantMemoryDreamService as service } from './assistantMemoryDreamService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
const item = { id: 'chat:1', version: 'v1', occurredAt: '2026-11-10T00:00:00Z', content: '论文进展', label: '用户对话' };
beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true });
  vi.mocked(evidence.collectMemoryEvidence).mockResolvedValue({ items: [item], hasMore: false });
  vi.mocked(evidence.validateEvidenceRefs).mockResolvedValue(true);
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValue({ result: { operations: [] }, debug: {} } as any);
});
it('does not call a model when no evidence changed', async () => {
  vi.mocked(evidence.collectMemoryEvidence).mockResolvedValue({ items: [], hasMore: false });
  expect((await service.organizeMemory({ reason: 'manual' })).status).toBe('no_evidence');
  expect(aiService.requestStructuredJsonWithDebug).not.toHaveBeenCalled();
});
it('passes default or enabled custom topics as attention priorities, without disabled topics', async () => {
  await service.organizeMemory({ reason: 'manual' });
  const firstInput = JSON.parse(vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[0][0].userPrompt);
  expect(firstInput.topics).toHaveLength(DREAM_TOPIC_PRESETS.length);
  localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify({ topics: [
    { id: 'active', title: 'Research progress', note: 'Look for actual progress', enabled: true },
    { id: 'disabled', title: 'Ignored', enabled: false }
  ] }));
  await service.organizeMemory({ reason: 'manual' });
  const secondInput = JSON.parse(vi.mocked(aiService.requestStructuredJsonWithDebug).mock.calls[1][0].userPrompt);
  expect(secondInput.topics.map((topic: { id: string }) => topic.id)).toEqual(['active']);
});
it('creates, updates, moves and soft-deletes actual AI entries, and logs only committed changes', async () => {
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'create', content: '论文第一章', folderId: 'ongoing', sourceIds: [item.id] }] } } as any);
  const created = await service.organizeMemory({ reason: 'manual' });
  expect(created.changes).toHaveLength(1);
  const entry = library.getLibrary().entries[0];
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'update', id: entry.id, expectedRevision: 1, content: '论文已完成', folderId: 'past', sourceIds: [item.id] }] } } as any);
  expect((await service.organizeMemory({ reason: 'manual' })).changes[0].after.folderId).toBe('past');
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValueOnce({ result: { operations: [{ type: 'delete', id: entry.id, expectedRevision: 2, sourceIds: [item.id] }] } } as any);
  expect((await service.organizeMemory({ reason: 'manual' })).changes[0].after.deletedAt).toBeTruthy();
  expect(service.listRuns()).toHaveLength(3);
});
it('protects manual entries and rejects hallucinated sources', async () => {
  const entry = library.applyOperations([{ type: 'create', content: '手动事实', folderId: 'about-me' }], { actor: 'user', epoch: library.getLibrary().epoch }).changes[0].after;
  vi.mocked(aiService.requestStructuredJsonWithDebug).mockResolvedValue({ result: { operations: [
    { type: 'delete', id: entry.id, expectedRevision: 1, sourceIds: [item.id] },
    { type: 'create', content: '虚构内容', folderId: 'patterns', sourceIds: ['missing'] }
  ] } } as any);
  const run = await service.organizeMemory({ reason: 'manual' });
  expect(run.changes).toHaveLength(0); expect(run.conflicts.length).toBeGreaterThan(0);
  expect(library.getLibrary().entries[0].deletedAt).toBeUndefined();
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
it('processes at most three batches and resumes from acknowledged source versions', async () => {
  vi.mocked(evidence.collectMemoryEvidence).mockImplementation(async processed => ({ items: [{ ...item, id: `source-${Object.keys(processed).length}` }], hasMore: true }));
  await service.organizeMemory({ reason: 'manual' });
  expect(aiService.requestStructuredJsonWithDebug).toHaveBeenCalledTimes(3);
  expect(Object.keys(vi.mocked(evidence.collectMemoryEvidence).mock.calls[2][0])).toHaveLength(3);
  // The checkpoint object is persisted and the next invocation continues beyond the first 3 batches.
  await service.organizeMemory({ reason: 'manual', maxBatches: 1 });
  expect(Object.keys(vi.mocked(evidence.collectMemoryEvidence).mock.calls[3][0])).toHaveLength(4);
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

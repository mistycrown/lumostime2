/**
 * @file assistantMemoryDreamService.ts
 * @updated 2026-11-22: Captures snapshots only in debug mode and supports bounded, independent cleanup.
 * @updated 2026-11-22: Completes automatic and manual organization across all available evidence batches unless a caller explicitly sets a batch limit.
 * @updated 2026-11-18: Publishes persisted organizer state independently of memory entry changes.
 * @updated 2026-11-12: Keeps undo snapshots only for the most recent organizer run and supports clearing history.
 * @updated 2026-11-12: Preserves failed request debug snapshots for organizer diagnostics.
 * @updated 2026-11-12: Supports visible progress, custom focus instructions, and persisted debug exchanges.
 * @updated 2026-11-11: Validates the target aspect category for updates that omit folderId.
 * @input Incremental verified evidence and versioned canonical entries
 * @output Actual applied Dream changes, checkpoint and reversible run history
 * @updated 2026-11-11: Uses enabled aspect categories to guide writes inside each category.
 * @updated 2026-11-10: Shared manual/automatic organizer with lease and conflict protection.
 */
import { aiService } from './aiService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryEvidenceService, collectAllMemoryEvidence, evidenceLocalDate, type MemoryEvidenceRange } from './assistantMemoryEvidenceService';
import { normalizeMemoryOperations } from '../utils/assistantMemoryOperations';
import type { MemoryDreamRun, MemoryOperation, MemorySourceRef } from '../types/assistantMemory';
import { lexicalMemoryScore } from './assistantMemoryRetrievalService';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import { assistantPromptService } from './assistantPromptService';
import { memoryDate } from '../utils/assistantMemoryStructure';
import { isAIDebugEnabled } from '../utils/aiDebugMode';
import { boundAIStorageDebugData, stripAIStorageDebugData } from '../utils/aiStorageDebugBudget';

const CHECKPOINT = '{{SECRET_ekfuzwy4}}';
const HISTORY = '{{SECRET_hhyfv7oi}}';
const LEASE = '{{SECRET_qnkvd6la}}';
const CHANGED = 'lumostime:memory-organizer-changed';
const publish = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED));
};
let running = false;
const abortIfNeeded = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException('已停止整理', 'AbortError'); };
const normalizeRunHistory = (runs: MemoryDreamRun[]): MemoryDreamRun[] => boundAIStorageDebugData(runs.map((run, index) => ({
  ...run,
  undoAvailable: index === 0 && run.changes.length > 0 && !run.revertedAt,
  changes: index === 0 && !run.revertedAt ? run.changes : run.changes.map(({ before: _before, ...change }) => change)
})), 'runs');
export const assistantMemoryDreamService = {
  subscribe(listener: () => void): () => void {
    const storageListener = (event: StorageEvent) => {
      if (!event.key || event.key === CHECKPOINT || event.key === HISTORY) listener();
    };
    window.addEventListener(CHANGED, listener);
    window.addEventListener('storage', storageListener);
    return () => {
      window.removeEventListener(CHANGED, listener);
      window.removeEventListener('storage', storageListener);
    };
  },
  listRuns(): MemoryDreamRun[] {
    const raw = localStorage.getItem(HISTORY) || '[]';
    const runs = normalizeRunHistory(JSON.parse(raw));
    if (JSON.stringify(runs) !== raw) localStorage.setItem(HISTORY, JSON.stringify(runs));
    return runs;
  },
  clearRuns(): void {
    localStorage.setItem(HISTORY, '[]');
    notifyAIBackupDataChanged();
    publish();
  },
  clearDebugCache(): void {
    localStorage.setItem(HISTORY, JSON.stringify(stripAIStorageDebugData(this.listRuns(), 'runs')));
    notifyAIBackupDataChanged();
    publish();
  },
  async getCoverage(): Promise<Array<{ date: string; total: number; processed: number }>> {
    const evidence = await collectAllMemoryEvidence();
    const checkpoint: Record<string, string> = JSON.parse(localStorage.getItem(CHECKPOINT) || '{}');
    const dates = new Map<string, { date: string; total: number; processed: number }>();
    for (const item of evidence) {
      const date = evidenceLocalDate(item.occurredAt);
      const bucket = dates.get(date) || { date, total: 0, processed: 0 };
      bucket.total++;
      if (checkpoint[item.id] === item.version) bucket.processed++;
      dates.set(date, bucket);
    }
    return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
  },
  restoreRuns(runs: MemoryDreamRun[]): void {
    const current = this.listRuns();
    const map = new Map<string, MemoryDreamRun>(current.map(run => [run.id, run]));
    for (const run of stripAIStorageDebugData(runs, 'runs')) if (run?.id && Array.isArray(run.changes) && (!map.has(run.id) || run.revertedAt)) map.set(run.id, run);
    localStorage.setItem(HISTORY, JSON.stringify(normalizeRunHistory([...map.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)))));
    publish();
  },
  async organizeMemory({ reason, signal, maxBatches, lockHeld = false, range, focusInstruction, onProgress, debugMode = isAIDebugEnabled() }: { reason: 'manual' | 'scheduled'; signal?: AbortSignal; maxBatches?: number; lockHeld?: boolean; range?: MemoryEvidenceRange; focusInstruction?: string; debugMode?: boolean; onProgress?: (progress: { phase: 'collecting' | 'analyzing' | 'applying' | 'completed'; batchIndex: number; batchTotal: number; evidenceCount: number; message: string }) => void }): Promise<MemoryDreamRun> {
    if (!lockHeld && typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('lumostime-memory-dream', { ifAvailable: true }, lock => lock
        ? this.organizeMemory({ reason, signal, maxBatches, lockHeld: true, range, focusInstruction, onProgress, debugMode })
        : Promise.resolve({ id: crypto.randomUUID(), status: 'busy', startedAt: new Date().toISOString(), changes: [], conflicts: [] }));
    }
    const run: MemoryDreamRun = { id: crypto.randomUUID(), status: 'completed', startedAt: new Date().toISOString(), changes: [], conflicts: [],
      rangeStart: range?.start, rangeEnd: range?.end, evidenceDates: [], ...(focusInstruction?.trim() ? { focusInstruction: focusInstruction.trim() } : {}), debugExchanges: [], processedEvidenceCount: 0, batchCount: 0 };
    if (range && (!/^\d{4}-\d{2}-\d{2}$/.test(range.start) || !/^\d{4}-\d{2}-\d{2}$/.test(range.end)
      || memoryDate(range.start) !== range.start || memoryDate(range.end) !== range.end
      || range.start > range.end || Date.parse(range.end) - Date.parse(range.start) > 31 * 86400000)) {
      return { ...run, status: 'failed', error: '整理范围需为有效且不超过 31 天的日期' };
    }
    if (!assistantMemoryConfigService.isEnabled()) return { ...run, status: 'disabled' };
    const lease = JSON.parse(localStorage.getItem(LEASE) || 'null');
    if (running || (lease && lease.expiresAt > Date.now())) return { ...run, status: 'busy' };
    running = true;
    const renew = () => localStorage.setItem(LEASE, JSON.stringify({ owner: run.id, expiresAt: Date.now() + 5 * 60000 }));
    renew();
    const renewal = setInterval(renew, 60000);
    const processed: Record<string, string> = JSON.parse(localStorage.getItem(CHECKPOINT) || '{}');
    const pendingCheckpoint = { ...processed };
    const runProcessed: Record<string, string> = range ? {} : processed;
    const asOf = Date.now();
    const batchLimit = maxBatches ?? Number.POSITIVE_INFINITY;
    const progressBatchTotal = Number.isFinite(batchLimit) ? batchLimit : 0;
    try {
      for (let index = 0; index < batchLimit; index++) {
        abortIfNeeded(signal);
        if (!assistantMemoryConfigService.isEnabled() || (reason === 'scheduled' && !assistantMemoryConfigService.getConfig().autoDreamEnabled)) throw new DOMException('已停止整理', 'AbortError');
        onProgress?.({ phase: 'collecting', batchIndex: index + 1, batchTotal: progressBatchTotal, evidenceCount: run.processedEvidenceCount || 0, message: `正在读取第 ${index + 1} 批材料` });
        const batch = await assistantMemoryEvidenceService.collectMemoryEvidence(runProcessed, asOf, 200, range);
        if (!batch.items.length) { if (index === 0) run.status = 'no_evidence'; break; }
        run.batchCount = index + 1;
        run.processedEvidenceCount = (run.processedEvidenceCount || 0) + batch.items.length;
        const library = assistantMemoryLibraryService.getLibrary();
        if (run.libraryEpoch && run.libraryEpoch !== library.epoch) throw new Error('记忆库已重置，已停止整理');
        run.libraryEpoch = library.epoch;
        const evidenceText = batch.items.map(item => item.content).join('\n');
        const related = library.entries.filter(entry => !entry.deletedAt && !entry.archived && (entry.folderId !== 'aspects'
          || library.aspects?.some(aspect => aspect.id === entry.aspectId && aspect.enabled && !aspect.deletedAt)))
          .sort((a, b) => lexicalMemoryScore(`${b.title} ${(b.keywords || []).join(' ')} ${b.content}`, evidenceText) - lexicalMemoryScore(`${a.title} ${(a.keywords || []).join(' ')} ${a.content}`, evidenceText));
        let used = 0;
        const selected = related.filter(entry => { used += entry.content.length + 200; return used < 16000; });
        const topics = (library.aspects || []).filter(aspect => !aspect.deletedAt && aspect.enabled)
          .map(aspect => ({ id: aspect.id, title: aspect.title, note: aspect.note || '' }));
        onProgress?.({ phase: 'analyzing', batchIndex: index + 1, batchTotal: progressBatchTotal, evidenceCount: run.processedEvidenceCount || 0, message: `正在分析第 ${index + 1} 批材料` });
        const { result, debug } = await aiService.requestStructuredJsonWithDebug<{ operations: MemoryOperation[] }>({
          systemPrompt: await assistantPromptService.getDreamModePrompt(),
          userPrompt: JSON.stringify({ reason, range, focusInstruction: focusInstruction?.trim() || undefined, lastOrganizedAt: this.listRuns().find(item => item.status === 'completed')?.completedAt, folders: library.folders, topics,
            projectContext: await assistantMemoryEvidenceService.getProjectContext(), entries: selected, evidence: batch.items }),
          normalizeResult: (raw: any) => {
            if (!Array.isArray(raw?.operations)) throw new Error('整理结果格式无效，原记忆已保留。');
            return raw;
          }
        }, { signal });
        if (debugMode && debug) run.debugExchanges = [...(run.debugExchanges || []), debug];
        abortIfNeeded(signal);
        if (!assistantMemoryConfigService.isEnabled() || (reason === 'scheduled' && !assistantMemoryConfigService.getConfig().autoDreamEnabled)) throw new DOMException('已停止整理', 'AbortError');
        const refs = batch.items.map(({ content: _, ...ref }) => ref);
        if (!await assistantMemoryEvidenceService.validateEvidenceRefs(refs)) throw new Error('整理来源已修改或删除，下次将重新整理。');
        if (JSON.parse(localStorage.getItem(LEASE) || 'null')?.owner !== run.id) throw new Error('整理租约已失效');
        const operations: MemoryOperation[] = [];
        for (const raw of result.operations as any[]) {
          const [operation] = normalizeMemoryOperations([raw]) || [];
          const sourceRefs: MemorySourceRef[] = Array.isArray(raw.sourceIds) ? refs.filter(ref => raw.sourceIds.includes(ref.id)) : [];
          if (!operation || !sourceRefs.length) { run.conflicts.push('跳过缺少有效操作或来源的修改'); continue; }
          const existing = operation.type === 'update' ? selected.find(entry => entry.id === operation.id) : undefined;
          const targetFolder = operation.type === 'create' || operation.type === 'update' ? operation.folderId || existing?.folderId : undefined;
          const targetAspectId = operation.type === 'create' || operation.type === 'update' ? operation.aspectId || existing?.aspectId : undefined;
          if (targetFolder === 'aspects'
            && (!targetAspectId || !library.aspects?.some(aspect => aspect.id === targetAspectId && aspect.enabled && !aspect.deletedAt))) {
            run.conflicts.push('方面记忆缺少有效分类'); continue;
          }
          if (operation.type !== 'create' && !selected.some(entry => entry.id === operation.id && entry.revision === operation.expectedRevision)) { run.conflicts.push('修改目标不在本次读取版本中'); continue; }
          if (operation.type === 'delete') operations.push(operation);
          else if (operation.type === 'create' || operation.type === 'update') operations.push({ ...operation, sourceRefs });
        }
        onProgress?.({ phase: 'applying', batchIndex: index + 1, batchTotal: progressBatchTotal, evidenceCount: run.processedEvidenceCount || 0, message: `正在写入第 ${index + 1} 批记忆` });
        const applied = assistantMemoryLibraryService.applyOperations(operations, { actor: 'dream', epoch: library.epoch, operationId: `${run.id}:${index}` });
        run.changes.push(...applied.changes); run.conflicts.push(...applied.conflicts);
        for (const ref of refs) pendingCheckpoint[ref.id] = ref.version;
        for (const ref of refs) runProcessed[ref.id] = ref.version;
        run.evidenceDates = [...new Set([...(run.evidenceDates || []), ...refs.map(ref => evidenceLocalDate(ref.occurredAt))])].sort();
        if (!batch.hasMore) break;
      }
      // Inactivity is a state transition, not a new fact. It needs no model call.
      const latest = assistantMemoryLibraryService.getLibrary();
      const stale = (range ? [] : latest.entries).filter(entry => !entry.deletedAt && entry.folderId === 'events'
        && entry.eventStatus === 'active' && Date.parse(entry.lastEvidenceAt) < asOf - 21 * 86400000)
        .map(entry => ({ type: 'update' as const, id: entry.id, expectedRevision: entry.revision, eventStatus: 'paused' as const }));
      if (stale.length) {
        run.libraryEpoch = latest.epoch;
        const applied = assistantMemoryLibraryService.applyOperations(stale, { actor: 'dream', epoch: latest.epoch, operationId: `${run.id}:stale` });
        run.changes.push(...applied.changes); run.conflicts.push(...applied.conflicts);
        if (run.status === 'no_evidence' && applied.changes.length) run.status = 'completed';
      }
      localStorage.setItem(CHECKPOINT, JSON.stringify(pendingCheckpoint));
    } catch (error) {
      run.status = 'failed';
      run.error = error instanceof Error ? error.message : '整理失败';
      if (run.changes.length && run.libraryEpoch) {
        const rollback = assistantMemoryLibraryService.revertChanges({ changes: run.changes, conflicts: [], epoch: run.libraryEpoch });
        if (rollback.conflicts.length) run.error += `；部分记忆回滚失败：${rollback.conflicts.join('；')}`;
        run.changes = [];
      }
      const debug = (error as { debug?: import('./aiService').AIDebugExchange } | null)?.debug;
      if (debugMode && debug) run.debugExchanges = [...(run.debugExchanges || []), debug];
    } finally {
      clearInterval(renewal); running = false;
      if (JSON.parse(localStorage.getItem(LEASE) || 'null')?.owner === run.id) localStorage.removeItem(LEASE);
    }
    run.completedAt = new Date().toISOString();
    onProgress?.({ phase: 'completed', batchIndex: run.batchCount || 0, batchTotal: progressBatchTotal, evidenceCount: run.processedEvidenceCount || 0, message: run.status === 'no_evidence' ? '没有发现新的整理材料' : run.status === 'failed' ? '整理失败' : '记忆整理完成' });
    this.saveRun(run);
    return run;
  },
  saveRun(run: MemoryDreamRun): void {
    const runs = this.listRuns().filter(item => item.id !== run.id);
    localStorage.setItem(HISTORY, JSON.stringify(normalizeRunHistory([run, ...runs])));
    notifyAIBackupDataChanged();
    publish();
  },
  async revertRun(id: string) {
    const run = this.listRuns()[0];
    if (!run || run.id !== id || !run.undoAvailable) throw new Error('仅最近一次整理可以撤回');
    const library = assistantMemoryLibraryService.getLibrary();
    if (run.libraryEpoch !== library.epoch) throw new Error('记忆库已重置，该次整理不可撤回');
    const conflicts: string[] = [];
    const validChanges = [];
    for (const change of run.changes) {
      const refs = change.before?.sourceRefs.filter(ref => !ref.id.startsWith('legacy:') && !ref.id.startsWith('dream:')) || [];
      if (refs.length && !await assistantMemoryEvidenceService.validateEvidenceRefs(refs)) { conflicts.push(`${change.after.id}: 原来源已失效，未恢复`); continue; }
      validChanges.push(change);
    }
    const result = assistantMemoryLibraryService.revertChanges({ epoch: run.libraryEpoch!, changes: validChanges, conflicts: [] });
    run.revertedAt = new Date().toISOString(); this.saveRun(run);
    return { ...result, conflicts: [...result.conflicts, ...conflicts] };
  }
};

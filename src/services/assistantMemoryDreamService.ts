/**
 * @file assistantMemoryDreamService.ts
 * @input Incremental verified evidence and versioned canonical entries
 * @output Actual applied Dream changes, checkpoint and reversible run history
 * @updated 2026-11-11: Includes enabled attention topics even before the settings page initializes defaults.
 * @updated 2026-11-10: Shared manual/automatic organizer with lease and conflict protection.
 */
import { aiService } from './aiService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryEvidenceService } from './assistantMemoryEvidenceService';
import { normalizeMemoryOperations } from '../utils/assistantMemoryOperations';
import type { MemoryDreamRun, MemoryOperation, MemorySourceRef } from '../types/assistantMemory';
import { LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { lexicalMemoryScore } from './assistantMemoryRetrievalService';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import { DREAM_MODE_SYSTEM_PROMPT } from '../constants/dreamModePrompt';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';

const CHECKPOINT = '{{SECRET_ekfuzwy4}}';
const HISTORY = '{{SECRET_hhyfv7oi}}';
const LEASE = '{{SECRET_qnkvd6la}}';
let running = false;
const abortIfNeeded = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException('已停止整理', 'AbortError'); };
export const assistantMemoryDreamService = {
  listRuns(): MemoryDreamRun[] { return JSON.parse(localStorage.getItem(HISTORY) || '[]'); },
  restoreRuns(runs: MemoryDreamRun[]): void {
    const current = this.listRuns();
    const map = new Map<string, MemoryDreamRun>(current.map(run => [run.id, run]));
    for (const run of runs) if (run?.id && Array.isArray(run.changes) && (!map.has(run.id) || run.revertedAt)) map.set(run.id, run);
    localStorage.setItem(HISTORY, JSON.stringify([...map.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt))));
  },
  async organizeMemory({ reason, signal, maxBatches = 3, lockHeld = false }: { reason: 'manual' | 'scheduled'; signal?: AbortSignal; maxBatches?: number; lockHeld?: boolean }): Promise<MemoryDreamRun> {
    if (!lockHeld && typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('lumostime-memory-dream', { ifAvailable: true }, lock => lock
        ? this.organizeMemory({ reason, signal, maxBatches, lockHeld: true })
        : Promise.resolve({ id: crypto.randomUUID(), status: 'busy', startedAt: new Date().toISOString(), changes: [], conflicts: [] }));
    }
    const run: MemoryDreamRun = { id: crypto.randomUUID(), status: 'completed', startedAt: new Date().toISOString(), changes: [], conflicts: [] };
    if (!assistantMemoryConfigService.isEnabled()) return { ...run, status: 'disabled' };
    const lease = JSON.parse(localStorage.getItem(LEASE) || 'null');
    if (running || (lease && lease.expiresAt > Date.now())) return { ...run, status: 'busy' };
    running = true;
    const renew = () => localStorage.setItem(LEASE, JSON.stringify({ owner: run.id, expiresAt: Date.now() + 5 * 60000 }));
    renew();
    const renewal = setInterval(renew, 60000);
    const processed: Record<string, string> = JSON.parse(localStorage.getItem(CHECKPOINT) || '{}');
    const asOf = Date.now();
    try {
      for (let index = 0; index < Math.min(3, maxBatches); index++) {
        abortIfNeeded(signal);
        if (!assistantMemoryConfigService.isEnabled() || (reason === 'scheduled' && !assistantMemoryConfigService.getConfig().autoDreamEnabled)) throw new DOMException('已停止整理', 'AbortError');
        const batch = await assistantMemoryEvidenceService.collectMemoryEvidence(processed, asOf);
        if (!batch.items.length) { if (index === 0) run.status = 'no_evidence'; break; }
        const library = assistantMemoryLibraryService.getLibrary();
        if (run.libraryEpoch && run.libraryEpoch !== library.epoch) throw new Error('记忆库已重置，已停止整理');
        run.libraryEpoch = library.epoch;
        const evidenceText = batch.items.map(item => item.content).join('\n');
        const related = library.entries.filter(entry => !entry.deletedAt && !entry.archived)
          .sort((a, b) => lexicalMemoryScore(b.content, evidenceText) - lexicalMemoryScore(a.content, evidenceText));
        let used = 0;
        const selected = related.filter(entry => { used += entry.content.length + 200; return used < 16000; });
        const topicState = JSON.parse(localStorage.getItem(LEGACY_DREAM_KEY) || '{}');
        const topics = Array.isArray(topicState.topics)
          ? topicState.topics.filter((topic: { enabled?: boolean }) => topic.enabled)
          : DREAM_TOPIC_PRESETS.map(topic => ({ ...topic, enabled: true }));
        const { result } = await aiService.requestStructuredJsonWithDebug<{ operations: MemoryOperation[] }>({
          systemPrompt: DREAM_MODE_SYSTEM_PROMPT,
          userPrompt: JSON.stringify({ reason, folders: library.folders, topics,
            entries: selected, evidence: batch.items }),
          normalizeResult: (raw: any) => {
            if (!Array.isArray(raw?.operations)) throw new Error('整理结果格式无效，原记忆已保留。');
            return raw;
          }
        }, { signal });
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
          if (operation.type !== 'create' && !selected.some(entry => entry.id === operation.id && entry.revision === operation.expectedRevision)) { run.conflicts.push('修改目标不在本次读取版本中'); continue; }
          if (operation.type === 'delete') operations.push(operation);
          else if (operation.type === 'create' || operation.type === 'update') operations.push({ ...operation, sourceRefs });
        }
        const applied = assistantMemoryLibraryService.applyOperations(operations, { actor: 'dream', epoch: library.epoch, operationId: `${run.id}:${index}` });
        run.changes.push(...applied.changes); run.conflicts.push(...applied.conflicts);
        // Persist the actual change log before acknowledging evidence. Retry-safe operation IDs are retained.
        this.saveRun(run);
        for (const ref of refs) processed[ref.id] = ref.version;
        localStorage.setItem(CHECKPOINT, JSON.stringify(processed));
        if (!batch.hasMore) break;
      }
    } catch (error) {
      run.status = 'failed';
      run.error = error instanceof Error ? error.message : '整理失败';
    } finally {
      clearInterval(renewal); running = false;
      if (JSON.parse(localStorage.getItem(LEASE) || 'null')?.owner === run.id) localStorage.removeItem(LEASE);
    }
    run.completedAt = new Date().toISOString();
    this.saveRun(run);
    return run;
  },
  saveRun(run: MemoryDreamRun): void {
    const runs = this.listRuns().filter(item => item.id !== run.id);
    localStorage.setItem(HISTORY, JSON.stringify([run, ...runs]));
    notifyAIBackupDataChanged();
  },
  async revertRun(id: string) {
    const run = this.listRuns().find(item => item.id === id);
    if (!run || run.revertedAt) throw new Error('该整理记录不可撤回');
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

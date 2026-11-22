/** @file assistantMemoryFormatMigrationService.ts @input Explicit user migration request @output Revision-checked AI format migration with preserved original sources @updated 2026-11-12 @updated 2026-11-22: Captures migration snapshots only when debugging is enabled. */
import { aiService } from './aiService';
import { assistantMemoryLibraryService as libraryService } from './assistantMemoryLibraryService';
import { assistantMemoryEvidenceService } from './assistantMemoryEvidenceService';
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { normalizeMemoryOperations } from '../utils/assistantMemoryOperations';
import migrationPrompt from '../prompts/assistant/memory-format-migration.md?raw';
import type { MemoryDreamRun, MemoryOperation } from '../types/assistantMemory';
import { isAIDebugEnabled } from '../utils/aiDebugMode';

export const assistantMemoryFormatMigrationService = {
  async migrate(signal?: AbortSignal, onProgress?: (message: string) => void, debugMode = isAIDebugEnabled()): Promise<MemoryDreamRun> {
    const library = libraryService.getLibrary();
    const run: MemoryDreamRun = { id: crypto.randomUUID(), libraryEpoch: library.epoch, status: 'completed', startedAt: new Date().toISOString(), changes: [], conflicts: [], debugExchanges: [] };
    const candidates = library.entries.filter(entry => !entry.deletedAt && (entry.origin === 'legacy' || entry.folderId === 'about-me'));
    try {
      if (!candidates.length) run.status = 'no_evidence';
      for (let offset = 0; offset < candidates.length; offset += 20) {
        if (signal?.aborted) throw new DOMException('已停止迁移', 'AbortError');
        const entries = candidates.slice(offset, offset + 20);
        onProgress?.(`正在迁移第 ${Math.floor(offset / 20) + 1} 批旧记忆（${Math.min(offset + 20, candidates.length)}/${candidates.length}）`);
        const { result, debug } = await aiService.requestStructuredJsonWithDebug<{ operations: unknown[] }>({
          systemPrompt: migrationPrompt,
          userPrompt: JSON.stringify({ entries, folders: library.folders, aspects: library.aspects, projectContext: await assistantMemoryEvidenceService.getProjectContext() }),
          normalizeResult: raw => {
            if (!raw || !Array.isArray((raw as any).operations)) throw new Error('迁移格式无效，原记忆已保留');
            return raw as { operations: unknown[] };
          }
        }, { signal });
        if (debugMode && debug) run.debugExchanges!.push(debug);
        if (signal?.aborted) throw new DOMException('已停止迁移', 'AbortError');
        // Only the explicitly selected files may be rewritten; no model-generated deletes or new files.
        const operations: MemoryOperation[] = (normalizeMemoryOperations(result.operations) || []).flatMap(operation => {
          if (operation.type !== 'update') return [];
          const original = entries.find(entry => entry.id === operation.id && entry.revision === operation.expectedRevision);
          if (!original) return [];
          return [{ ...operation, sourceRefs: original.sourceRefs }];
        });
        const applied = libraryService.applyOperations(operations, { actor: 'user', epoch: library.epoch, operationId: run.id + ':' + offset });
        run.changes.push(...applied.changes);
        run.conflicts.push(...applied.conflicts);
        assistantMemoryDreamService.saveRun(run);
      }
    } catch (error) {
      run.status = 'failed';
      run.error = error instanceof Error ? error.message : '迁移失败';
      const debug = (error as { debug?: import('./aiService').AIDebugExchange } | null)?.debug;
      if (debugMode && debug) run.debugExchanges = [...(run.debugExchanges || []), debug];
    }
    run.completedAt = new Date().toISOString();
    assistantMemoryDreamService.saveRun(run);
    return run;
  }
};

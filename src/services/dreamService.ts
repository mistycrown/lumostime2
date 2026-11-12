/**
 * @file dreamService.ts
 * @updated 2026-11-11: Exposes per-day organizer coverage through the compatibility facade.
 * @input Organizer invocation and legacy Dream topic configuration
 * @output Unified memory maintenance; compatibility facade backed by aspect categories
 * @updated 2026-11-11: Reads and edits canonical aspect categories instead of writing a second Dream topic store.
 */
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
import type { DreamPatch, DreamState, DreamTopic } from '../types/assistant';
export const dreamService = {
  getCoverage: assistantMemoryDreamService.getCoverage.bind(assistantMemoryDreamService),
  listRuns: assistantMemoryDreamService.listRuns.bind(assistantMemoryDreamService),
  restoreRuns: assistantMemoryDreamService.restoreRuns.bind(assistantMemoryDreamService),
  revertRun: assistantMemoryDreamService.revertRun.bind(assistantMemoryDreamService),
  getStorageKey: () => LEGACY_DREAM_KEY,
  getState(): DreamState {
    const library = assistantMemoryLibraryService.getLibrary();
    return { version: 1, updatedAt: library.updatedAt,
      topics: (library.aspects || []).filter(aspect => !aspect.deletedAt).map(aspect => ({
        id: aspect.id, title: aspect.title, note: aspect.note, enabled: aspect.enabled,
        createdAt: aspect.createdAt, updatedAt: aspect.updatedAt
      })), entries: [] };
  },
  saveState(state: DreamState): DreamState {
    assistantMemoryLibraryService.importLegacy(undefined, state);
    return this.getState();
  },
  createTopic(input: { title: string; note?: string }): DreamState {
    assistantMemoryLibraryService.createAspect(input);
    return this.getState();
  },
  updateTopic(id: string, patch: Partial<Pick<DreamTopic, 'title' | 'note' | 'enabled'>>): DreamState {
    assistantMemoryLibraryService.updateAspect(id, patch);
    return this.getState();
  },
  deleteTopic(id: string): DreamState {
    assistantMemoryLibraryService.deleteAspect(id);
    return this.getState();
  },
  resetState(): DreamState {
    for (const aspect of this.getState().topics) {
      const preset = DREAM_TOPIC_PRESETS.find(item => item.id === aspect.id);
      if (preset) assistantMemoryLibraryService.updateAspect(aspect.id, { title: preset.title, note: preset.note, enabled: true });
      else if (!assistantMemoryLibraryService.getLibrary().entries.some(entry => !entry.deletedAt && entry.aspectId === aspect.id)) assistantMemoryLibraryService.deleteAspect(aspect.id);
      else assistantMemoryLibraryService.updateAspect(aspect.id, { enabled: false });
    }
    for (const preset of DREAM_TOPIC_PRESETS) {
      if (!this.getState().topics.some(topic => topic.id === preset.id)) assistantMemoryLibraryService.createAspect({ title: preset.title, note: preset.note });
    }
    return this.getState();
  },
  listEntriesByTopic(_id: string) { return []; },
  updateEntry(_id: string, _patch: { content: string }): DreamState { throw new Error('请在记忆文件夹中编辑'); },
  deleteEntry(_id: string): DreamState { throw new Error('请在记忆文件夹中删除'); },
  applyPatch(_patch: DreamPatch): DreamState { throw new Error('旧 Dream 写入已停用，请重新整理记忆'); },
  buildContext(_options?: { query?: string; maxEntries?: number }): string | undefined { return undefined; },
};

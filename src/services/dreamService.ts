/**
 * @file dreamService.ts
 * @updated 2026-11-11: Exposes per-day organizer coverage through the compatibility facade.
 * @input Organizer invocation and legacy Dream topic configuration
 * @output Unified memory maintenance; compatibility facade for historical topic APIs
 * @updated 2026-11-10: Dream no longer owns a second memory store or month-based workflow.
 */
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { LEGACY_DREAM_KEY } from '../constants/assistantMemoryStorageKeys';
import { DREAM_TOPIC_PRESETS } from '../constants/dreamTopicPresets';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import type { AIDebugExchange } from './aiService';
import type { DreamPatch, DreamState, DreamTopic, DreamUpdateCard } from '../types/assistant';
export interface DreamWorkflowResult { assistantReply: string; patch: DreamPatch; cards: DreamUpdateCard[]; debug?: AIDebugExchange }
export const dreamService = {
  organizeMemory: assistantMemoryDreamService.organizeMemory.bind(assistantMemoryDreamService),
  getCoverage: assistantMemoryDreamService.getCoverage.bind(assistantMemoryDreamService),
  listRuns: assistantMemoryDreamService.listRuns.bind(assistantMemoryDreamService),
  restoreRuns: assistantMemoryDreamService.restoreRuns.bind(assistantMemoryDreamService),
  revertRun: assistantMemoryDreamService.revertRun.bind(assistantMemoryDreamService),
  getStorageKey: () => LEGACY_DREAM_KEY,
  getState(): DreamState {
    assistantMemoryLibraryService.getLibrary();
    const raw = localStorage.getItem(LEGACY_DREAM_KEY);
    if (raw) return { ...JSON.parse(raw), entries: [] };
    const time = new Date().toISOString();
    const state: DreamState = { version: 1, updatedAt: time, topics: DREAM_TOPIC_PRESETS.map(topic => ({ ...topic, enabled: true, createdAt: time, updatedAt: time })), entries: [] };
    localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify(state));
    return state;
  },
  saveState(state: DreamState): DreamState {
    assistantMemoryLibraryService.importLegacy(undefined, state);
    const next: DreamState = { ...state, version: 1, updatedAt: new Date().toISOString(), entries: [] };
    localStorage.setItem(LEGACY_DREAM_KEY, JSON.stringify(next));
    notifyAIBackupDataChanged(); return next;
  },
  createTopic(input: { title: string; note?: string }): DreamState {
    if (!input.title.trim()) throw new Error('请输入整理主题');
    const state = this.getState(); const time = new Date().toISOString();
    return this.saveState({ ...state, topics: [...state.topics, { id: crypto.randomUUID(), title: input.title.trim(), note: input.note, enabled: true, createdAt: time, updatedAt: time }] });
  },
  updateTopic(id: string, patch: Partial<Pick<DreamTopic, 'title' | 'note' | 'enabled'>>): DreamState {
    const state = this.getState();
    return this.saveState({ ...state, topics: state.topics.map(topic => topic.id === id ? { ...topic, ...patch, updatedAt: new Date().toISOString() } : topic) });
  },
  deleteTopic(id: string): DreamState {
    const state = this.getState(); return this.saveState({ ...state, topics: state.topics.filter(topic => topic.id !== id) });
  },
  resetState(): DreamState {
    const state = this.getState(); const time = new Date().toISOString();
    return this.saveState({ ...state, topics: DREAM_TOPIC_PRESETS.map(topic => ({ ...topic, enabled: true, createdAt: time, updatedAt: time })) });
  },
  listEntriesByTopic(_id: string) { return []; },
  updateEntry(_id: string, _patch: { content: string }): DreamState { throw new Error('请在记忆文件夹中编辑'); },
  deleteEntry(_id: string): DreamState { throw new Error('请在记忆文件夹中删除'); },
  applyPatch(_patch: DreamPatch): DreamState { throw new Error('旧 Dream 写入已停用，请重新整理记忆'); },
  buildContext(_options?: { query?: string; maxEntries?: number }): string | undefined { return undefined; },
  async runDreamWorkflow(_params: unknown): Promise<DreamWorkflowResult> {
    const run = await this.organizeMemory({ reason: 'manual' });
    if (run.status === 'failed') throw new Error(run.error);
    return { assistantReply: run.status === 'no_evidence' ? '暂无新材料。' : `记忆整理完成，共 ${run.changes.length} 项变更。`,
      patch: { updatedAt: run.completedAt || run.startedAt },
      cards: run.changes.map(change => ({ topicId: change.after.folderId, topicTitle: change.after.folderId,
        action: change.after.deletedAt ? 'deleted' : change.before ? 'updated' : 'created', content: change.after.content, updatedAt: change.after.updatedAt })) };
  }
};

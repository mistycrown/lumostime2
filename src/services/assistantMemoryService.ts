/**
 * @file assistantMemoryService.ts
 * @updated 2026-11-11: Prevents versioned model turns from writing legacy durable-memory fields.
 * @updated 2026-11-11: Rejects stale versioned writes before updating short-lived runtime state.
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @updated 2026-11-10: Compatibility facade delegates durable facts to the unified folder library; no item limit.
 * @updated 2026-11-04: Keeps memory reads usable under storage pressure and reports failed writes without losing saved values.
 * @updated 2026-10-02: Persists normalized defaults once so repeated backup reads keep stable timestamps.
 * @input Local storage state plus optional assistant memory patches and decision summaries
 * @output Persistent structured assistant memory snapshots
 * @pos Service (Assistant Memory)
 * @description Stores and updates the Android-first assistant agent's structured memory so background turns can rely on compact durable state instead of replaying unbounded chat history.
 *
 * @updated 2026-05-17: AI memory writes now mark the unified AI backup state as changed so exports and cloud sync can see memory-only updates immediately.
 * @updated 2026-05-10: Preserved scheduled-task reminder linkage in memory snapshots so active reminder state stays lossless across queue syncs.
 * @updated 2026-04-27: Accepted malformed single-string memory patch fields such as recentDecisions so foreground/background turns do not silently lose durable memory writes when model output drifts from the exact schema.
 * @updated 2026-04-27: Collapsed recent decision memory down to the latest single summary so the assistant keeps only the newest behavior snapshot.
 * @updated 2026-04-26: Removed an unused long-term-memory normalization and merge path from assistant memory persistence.
 * @updated 2026-04-26: Added narrow helpers for manually appending and removing profile/preference memory entries so the long-term-memory viewer can manage user-maintained notes without owning persistence logic.
 * @updated 2026-04-26: Fixed active-reminder replacement so completed background reminders are truly removed from memory instead of being merged back in.
 * @updated 2026-04-26: Added structured assistant memory persistence, patch application, and decision-summary helpers for the new background AI agent.
 */

import type {
  AssistantEditableMemoryListKey,
  AssistantMemory,
  AssistantMemoryPatch,
  AssistantReminder
} from '../types/assistant';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import { reportAIStorageFailure } from './aiErrorReporting';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantRuntimeStateService } from './assistantRuntimeStateService';
import { assistantMemoryConfigService } from './assistantMemoryConfigService';

const ASSISTANT_MEMORY_KEY = 'lumostime_assistant_memory_v1';

const MAX_MEMORY_ITEMS = Infinity;
const MAX_DECISIONS = 1;

const normalizeStringArray = (value: unknown, limit = MAX_MEMORY_ITEMS): string[] => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed].slice(0, limit) : [];
  }

  return (
    Array.isArray(value)
      ? value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
        .slice(0, limit)
      : []
  );
};

const normalizeLatestDecisionArray = (value: unknown): string[] => {
  const normalized = normalizeStringArray(value, MAX_MEMORY_ITEMS);
  return normalized.length > 0 ? [normalized[normalized.length - 1]] : [];
};

const normalizeReminder = (value: unknown): AssistantReminder | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<AssistantReminder>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const type = typeof candidate.type === 'string' ? candidate.type.trim() : '';
  const dueAt = typeof candidate.dueAt === 'string' ? candidate.dueAt.trim() : '';
  const status = typeof candidate.status === 'string' ? candidate.status.trim() : '';
  const text = typeof candidate.text === 'string' ? candidate.text.trim() : '';
  const source = typeof candidate.source === 'string' ? candidate.source.trim() : '';
  const createdAt = typeof candidate.createdAt === 'string' ? candidate.createdAt.trim() : '';

  if (!id || !type || !dueAt || !status || !text || !source || !createdAt) {
    return null;
  }

  return {
    id,
    type: candidate.type!,
    dueAt,
    status: candidate.status!,
    text,
    ...(typeof candidate.todoId === 'string' && candidate.todoId.trim() ? { todoId: candidate.todoId.trim() } : {}),
    ...(typeof candidate.scheduledTaskId === 'string' && candidate.scheduledTaskId.trim()
      ? { scheduledTaskId: candidate.scheduledTaskId.trim() }
      : {}),
    source: candidate.source!,
    createdAt
  };
};

const createDefaultMemory = (): AssistantMemory => ({
  version: 1,
  updatedAt: new Date().toISOString(),
  profileMemory: [],
  preferenceMemory: [],
  activeReminders: [],
  recentDecisions: []
});

const normalizeMemory = (value: unknown): AssistantMemory => {
  if (!value || typeof value !== 'object') {
    return createDefaultMemory();
  }

  const candidate = value as Partial<AssistantMemory>;

  return {
    version: 1,
    updatedAt: typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim()
      ? candidate.updatedAt.trim()
      : new Date().toISOString(),
    profileMemory: normalizeStringArray(candidate.profileMemory),
    preferenceMemory: normalizeStringArray(candidate.preferenceMemory),
    ...(typeof candidate.lastKnownState === 'string' && candidate.lastKnownState.trim()
      ? { lastKnownState: candidate.lastKnownState.trim() }
      : {}),
    ...(typeof candidate.workingMemorySummary === 'string' && candidate.workingMemorySummary.trim()
      ? { workingMemorySummary: candidate.workingMemorySummary.trim() }
      : {}),
    activeReminders: Array.isArray(candidate.activeReminders)
      ? candidate.activeReminders.map(normalizeReminder).filter((item): item is AssistantReminder => Boolean(item))
      : [],
    recentDecisions: normalizeLatestDecisionArray(candidate.recentDecisions),
    ...(typeof candidate.lastAgentRunAt === 'string' && candidate.lastAgentRunAt.trim()
      ? { lastAgentRunAt: candidate.lastAgentRunAt.trim() }
      : {})
  };
};

const dedupeStrings = (items: string[], limit = MAX_MEMORY_ITEMS): string[] => {
  const seen = new Set<string>();
  const next: string[] = [];

  items.forEach((item) => {
    const normalized = item.trim();
    if (!normalized || seen.has(normalized)) {
      return;
    }

    seen.add(normalized);
    next.push(normalized);
  });

  return next.slice(0, limit);
};

const mergeReminders = (
  current: AssistantReminder[],
  patch: AssistantReminder[] | undefined
): AssistantReminder[] => {
  if (!patch) {
    return current;
  }

  const nextMap = new Map<string, AssistantReminder>();
  current.forEach((reminder) => nextMap.set(reminder.id, reminder));
  patch.forEach((reminder) => {
    const normalized = normalizeReminder(reminder);
    if (!normalized) {
      return;
    }
    nextMap.set(normalized.id, normalized);
  });
  return Array.from(nextMap.values())
    .sort((left, right) => left.dueAt.localeCompare(right.dueAt))
    .slice(0, MAX_MEMORY_ITEMS);
};

const normalizeReminderList = (value: unknown): AssistantReminder[] => (
  Array.isArray(value)
    ? value
      .map(normalizeReminder)
      .filter((item): item is AssistantReminder => Boolean(item))
      .sort((left, right) => left.dueAt.localeCompare(right.dueAt))
      .slice(0, MAX_MEMORY_ITEMS)
    : []
);

const safeParseJson = <T>(raw: string | null, fallback: T): T => {
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error('[assistantMemoryService] Failed to parse assistant memory JSON', error);
    return fallback;
  }
};

export const assistantMemoryService = {
  getStorageKey(): string {
    return ASSISTANT_MEMORY_KEY;
  },

  getMemory(): AssistantMemory {
    const raw = localStorage.getItem(ASSISTANT_MEMORY_KEY);
    // Snapshot raw legacy JSON before normalization can alter any source field.
    try { assistantMemoryLibraryService.getLibrary(); } catch (error) { reportAIStorageFailure(error, 'initialize_memory_library'); }
    const memory = normalizeMemory(safeParseJson<unknown>(raw, null));
    const serialized = JSON.stringify(memory);
    // Persist generated defaults/migrations once; a read must not invent a new backup version.
    if (serialized !== raw) {
      try {
        localStorage.setItem(ASSISTANT_MEMORY_KEY, serialized);
      } catch (error) {
        reportAIStorageFailure(error, 'normalize_memory');
      }
    }
    try {
      const library = assistantMemoryLibraryService.getLibrary();
      memory.updatedAt = library.updatedAt;
      const active = library.entries.filter(entry => !entry.deletedAt && !entry.archived);
      memory.profileMemory = active.filter(entry => entry.legacyGroup === 'profileMemory').map(entry => entry.content);
      memory.preferenceMemory = active.filter(entry => entry.legacyGroup === 'preferenceMemory').map(entry => entry.content);
    } catch (error) { reportAIStorageFailure(error, 'read_memory_library'); }
    return memory;
  },

  saveMemory(memory: AssistantMemory): AssistantMemory {
    const normalized = normalizeMemory(memory);
    const next = {
      ...normalized,
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(ASSISTANT_MEMORY_KEY, JSON.stringify(next));
    } catch (error) {
      reportAIStorageFailure(error, 'save_memory');
      const failure = new Error(/quota/i.test(String((error as Error)?.name || ''))
        ? '本地存储空间不足，记忆未保存。请先导出备份，再清理不需要的聊天记录。'
        : '记忆保存失败，请重试。');
      failure.name = 'AssistantMemoryStorageError';
      throw failure;
    }
    notifyAIBackupDataChanged();
    assistantMemoryLibraryService.importLegacy(next);
    return next;
  },

  applyPatch(patch: AssistantMemoryPatch): AssistantMemory {
    if (!assistantMemoryConfigService.isEnabled()) throw new Error('记忆已关闭，本轮修改未保存。');
    if (patch.operations) {
      if (!patch.libraryEpoch || assistantMemoryLibraryService.getLibrary().epoch !== patch.libraryEpoch) {
        throw new Error('记忆库已重置，本轮修改未保存。');
      }
      const result = assistantMemoryLibraryService.applyOperations(patch.operations, {
        actor: 'assistant', epoch: patch.libraryEpoch, operationId: patch.operationId
      });
      if (patch.rejectedOperationCount) result.conflicts.push(`${patch.rejectedOperationCount} 项记忆操作格式无效，未应用`);
      if (typeof patch.lastKnownState === 'string') assistantRuntimeStateService.setState({ text: patch.lastKnownState });
      else if (patch.lastKnownState === null) assistantRuntimeStateService.clear();
      return { ...assistantMemoryService.getMemory(), memoryChangeSet: result };
    }
    if (patch.libraryEpoch && assistantMemoryLibraryService.getLibrary().epoch !== patch.libraryEpoch) {
      throw new Error('记忆库已重置，本轮旧记忆修改未保存。');
    }
    if (patch.libraryEpoch && (patch.profileMemory?.length || patch.preferenceMemory?.length || patch.workingMemorySummary !== undefined)) {
      throw new Error('旧版记忆字段已停用，请使用记忆库操作新增或修改。');
    }
    const current = assistantMemoryService.getMemory();
    const next: AssistantMemory = {
      ...current,
      updatedAt: new Date().toISOString(),
      profileMemory: patch.profileMemory
        ? dedupeStrings([...current.profileMemory, ...normalizeStringArray(patch.profileMemory)])
        : current.profileMemory,
      preferenceMemory: patch.preferenceMemory
        ? dedupeStrings([...current.preferenceMemory, ...normalizeStringArray(patch.preferenceMemory)])
        : current.preferenceMemory,
      activeReminders: mergeReminders(current.activeReminders, patch.activeReminders),
      recentDecisions: patch.recentDecisions
        ? normalizeLatestDecisionArray(patch.recentDecisions)
        : current.recentDecisions
    };

    if (patch.lastKnownState === null) {
      delete next.lastKnownState;
      assistantRuntimeStateService.clear();
    } else if (typeof patch.lastKnownState === 'string' && patch.lastKnownState.trim()) {
      next.lastKnownState = patch.lastKnownState.trim();
      assistantRuntimeStateService.setState({ text: patch.lastKnownState });
    }

    if (patch.workingMemorySummary === null) {
      delete next.workingMemorySummary;
    } else if (typeof patch.workingMemorySummary === 'string' && patch.workingMemorySummary.trim()) {
      next.workingMemorySummary = patch.workingMemorySummary.trim();
    }

    if (patch.lastAgentRunAt === null) {
      delete next.lastAgentRunAt;
    } else if (typeof patch.lastAgentRunAt === 'string' && patch.lastAgentRunAt.trim()) {
      next.lastAgentRunAt = patch.lastAgentRunAt.trim();
    }

    return assistantMemoryService.saveMemory(next);
  },

  replaceActiveReminders(reminders: AssistantReminder[]): AssistantMemory {
    const current = assistantMemoryService.getMemory();
    return assistantMemoryService.saveMemory({
      ...current,
      activeReminders: normalizeReminderList(reminders)
    });
  },

  appendEditableListEntry(key: AssistantEditableMemoryListKey, value: string): AssistantMemory {
    const trimmed = value.trim();
    if (!trimmed) {
      return assistantMemoryService.getMemory();
    }

    const result = assistantMemoryService.applyPatch({
      [key]: [trimmed]
    } as AssistantMemoryPatch);
    const library = assistantMemoryLibraryService.getLibrary();
    const entry = library.entries.find(item => !item.deletedAt && item.legacyGroup === key && item.content === trimmed);
    if (entry) assistantMemoryLibraryService.applyOperations([{ type: 'update', id: entry.id, expectedRevision: entry.revision }], { actor: 'user', epoch: library.epoch });
    return result;
  },

  removeEditableListEntry(key: AssistantEditableMemoryListKey, value: string): AssistantMemory {
    const trimmed = value.trim();
    if (!trimmed) {
      return assistantMemoryService.getMemory();
    }

    const current = assistantMemoryService.getMemory();
    const library = assistantMemoryLibraryService.getLibrary();
    const entry = library.entries.find(item => !item.deletedAt && item.legacyGroup === key && item.content === trimmed);
    if (entry) assistantMemoryLibraryService.applyOperations([{ type: 'delete', id: entry.id, expectedRevision: entry.revision }], { actor: 'user', epoch: library.epoch });
    const nextList = current[key].filter((item) => item !== trimmed);
    if (nextList.length === current[key].length) {
      return current;
    }

    return assistantMemoryService.saveMemory({
      ...current,
      [key]: nextList
    });
  },

  appendDecisionSummary(summary: string): AssistantMemory {
    const trimmed = summary.trim();
    if (!trimmed) {
      return assistantMemoryService.getMemory();
    }

    return assistantMemoryService.applyPatch({
      recentDecisions: [trimmed],
      lastAgentRunAt: new Date().toISOString()
    });
  },

  clearMemory(): void {
    assistantMemoryLibraryService.clearLibrary();
    const memory = assistantMemoryService.getMemory();
    localStorage.setItem(ASSISTANT_MEMORY_KEY, JSON.stringify({ ...memory, profileMemory: [], preferenceMemory: [], workingMemorySummary: undefined, lastKnownState: undefined, recentDecisions: [] }));
    assistantRuntimeStateService.clear();
    notifyAIBackupDataChanged();
  }
};

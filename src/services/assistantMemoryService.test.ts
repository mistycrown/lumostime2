/**
 * @file assistantMemoryService.test.ts
 * @updated 2026-11-11: Covers versioned create/update and stale-patch isolation.
 * @input Memory edits and unavailable local persistence
 * @output Memory normalization, editing and quota regression coverage
 * @pos Service test
 * @updated 2026-11-04: Covers quota failures preserving existing memory and usable reads.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantMemoryService } from './assistantMemoryService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';
import { assistantRuntimeStateService } from './assistantRuntimeStateService';

type LocalStorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

const createLocalStorageMock = (): LocalStorageMock => {
  const store = new Map<string, string>();

  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
};

const reminderA = {
  id: 'reminder-a',
  type: 'self_followup' as const,
  dueAt: '2026-04-26T03:30:00.000Z',
  status: 'pending' as const,
  text: '收衣服',
  source: 'user' as const,
  createdAt: '2026-04-26T03:25:00.000Z'
};

const reminderB = {
  id: 'reminder-b',
  type: 'self_followup' as const,
  dueAt: '2026-04-26T04:00:00.000Z',
  status: 'pending' as const,
  text: '关窗',
  source: 'agent' as const,
  createdAt: '2026-04-26T03:40:00.000Z'
};

describe('assistantMemoryService', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createLocalStorageMock(),
      configurable: true
    });
    vi.useRealTimers();
    assistantMemoryService.clearMemory();
  });

  it('replaceActiveReminders truly clears completed reminders', () => {
    assistantMemoryService.replaceActiveReminders([reminderA, reminderB]);
    expect(assistantMemoryService.getMemory().activeReminders).toHaveLength(2);

    assistantMemoryService.replaceActiveReminders([]);

    expect(assistantMemoryService.getMemory().activeReminders).toEqual([]);
  });

  it('retains the previous persisted memory when a new entry exceeds quota', () => {
    assistantMemoryService.appendEditableListEntry('profileMemory', 'existing memory');
    const previous = localStorage.getItem(assistantMemoryService.getStorageKey());
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === assistantMemoryService.getStorageKey()) throw new DOMException('full', 'QuotaExceededError');
      write(key, value);
    });
    expect(() => assistantMemoryService.appendEditableListEntry('profileMemory', 'new memory')).toThrow('本地存储空间不足');
    expect(localStorage.getItem(assistantMemoryService.getStorageKey())).toBe(previous);
    expect(assistantMemoryService.getMemory().profileMemory).toEqual(['existing memory']);
  });

  it('allows memory reads when persisting normalized defaults exceeds quota', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(assistantMemoryService.getMemory().profileMemory).toEqual([]);
  });

  it('replaceActiveReminders overwrites old reminder ids instead of merging stale entries', () => {
    assistantMemoryService.replaceActiveReminders([reminderA, reminderB]);
    assistantMemoryService.replaceActiveReminders([reminderB]);

    expect(assistantMemoryService.getMemory().activeReminders).toEqual([reminderB]);
  });

  it('appendEditableListEntry adds profile memory once and trims whitespace', () => {
    assistantMemoryService.appendEditableListEntry('profileMemory', '  用户正在准备论文答辩  ');
    assistantMemoryService.appendEditableListEntry('profileMemory', '用户正在准备论文答辩');

    expect(assistantMemoryService.getMemory().profileMemory).toEqual(['用户正在准备论文答辩']);
  });

  it('appendEditableListEntry keeps preference memory isolated from profile memory', () => {
    assistantMemoryService.appendEditableListEntry('preferenceMemory', '喜欢简短提醒');

    const memory = assistantMemoryService.getMemory();
    expect(memory.preferenceMemory).toEqual(['喜欢简短提醒']);
    expect(memory.profileMemory).toEqual([]);
  });

  it('removeEditableListEntry deletes only the targeted editable memory entry', () => {
    assistantMemoryService.appendEditableListEntry('profileMemory', '用户在准备作品集');
    assistantMemoryService.appendEditableListEntry('profileMemory', '用户最近在搬家');
    assistantMemoryService.appendEditableListEntry('preferenceMemory', '偏好先做一小步');

    assistantMemoryService.removeEditableListEntry('profileMemory', '用户在准备作品集');

    const memory = assistantMemoryService.getMemory();
    expect(memory.profileMemory).toEqual(['用户最近在搬家']);
    expect(memory.preferenceMemory).toEqual(['偏好先做一小步']);
  });

  it('removeEditableListEntry ignores missing values', () => {
    assistantMemoryService.appendEditableListEntry('profileMemory', '用户固定周三开组会');

    assistantMemoryService.removeEditableListEntry('profileMemory', '不存在的记忆');

    expect(assistantMemoryService.getMemory().profileMemory).toEqual(['用户固定周三开组会']);
  });
  it('appendDecisionSummary stores the latest readable summary only', () => {
    assistantMemoryService.appendDecisionSummary('这次先不打扰：当前状态还比较清晰。');
    assistantMemoryService.appendDecisionSummary('这次先不打扰：后续关注已经安排好了。');

    expect(assistantMemoryService.getMemory().recentDecisions).toEqual([
      '这次先不打扰：后续关注已经安排好了。'
    ]);
  });
  it('applyPatch accepts a single-string recentDecisions value from malformed model output', () => {
    assistantMemoryService.applyPatch({
      recentDecisions: 'keep the next reminder lightweight'
    } as any);

    expect(assistantMemoryService.getMemory().recentDecisions).toEqual([
      'keep the next reminder lightweight'
    ]);
  });

  it('applies a versioned create and update, and rejects a stale patch before changing runtime state', () => {
    const epoch = assistantMemoryLibraryService.getLibrary().epoch;
    const created = assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [
      { type: 'create', folderId: 'events', title: '论文', keywords: ['论文'], content: '开始写论文', eventStatus: 'active' }
    ] });
    const entry = created.memoryChangeSet!.changes[0].after;
    assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [
      { type: 'update', id: entry.id, expectedRevision: entry.revision, content: '完成初稿', eventStatus: 'ended' }
    ] });
    expect(assistantMemoryLibraryService.getLibrary().entries.find(item => item.id === entry.id)).toMatchObject({ content: '完成初稿', eventStatus: 'ended', revision: 2 });
    assistantMemoryLibraryService.clearLibrary();
    expect(() => assistantMemoryService.applyPatch({ libraryEpoch: epoch, operations: [], lastKnownState: '过期状态' })).toThrow('记忆库已重置');
    expect(assistantRuntimeStateService.getActive()).toBeUndefined();
  });

  it('rejects legacy durable fields in a model turn without creating a second memory entry', () => {
    const epoch = assistantMemoryLibraryService.getLibrary().epoch;
    expect(() => assistantMemoryService.applyPatch({ libraryEpoch: epoch, profileMemory: ['旧字段写入'] })).toThrow('旧版记忆字段已停用');
    expect(assistantMemoryLibraryService.getLibrary().entries).toHaveLength(0);
  });
  it('surfaces malformed model operations alongside successfully applied writes', () => {
    const epoch = assistantMemoryLibraryService.getLibrary().epoch;
    const after = assistantMemoryService.applyPatch({ libraryEpoch: epoch, rejectedOperationCount: 1, operations: [
      { type: 'create', folderId: 'about-me', content: '我是一个设计师' }
    ] });
    expect(after.memoryChangeSet?.changes).toHaveLength(1);
    expect(after.memoryChangeSet?.conflicts).toContain('1 项记忆操作格式无效，未应用');
  });
});

/**
 * @file useAIBackfillChatAssistantTaskHandlers.test.ts
 * @updated 2026-11-09: Models durable flush success/failure rather than treating an initialization attempt as hydration.
 * @input Manual memory edits and storage initialization/persistence outcomes
 * @output Regression coverage for retained drafts and honest save notifications
 * @pos Component support test
 * @updated 2026-11-04: Covers memory quota failures and waiting for chat migration.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assistantMemoryService } from '../../services/assistantMemoryService';
import { aiChatStorageService } from '../../services/aiChatStorageService';
import { useAIBackfillChatAssistantTaskHandlers, type AIBackfillChatAssistantTaskHandlerOptions } from './useAIBackfillChatAssistantTaskHandlers';

describe('manual assistant memory persistence', () => {
  afterEach(() => vi.restoreAllMocks());

  const createHandlers = () => {
    const options = {
      assistantEditableMemoryDrafts: { profileMemory: 'unsaved draft', preferenceMemory: '' },
      assistantMemorySnapshot: { profileMemory: [], preferenceMemory: [] },
      addToast: vi.fn(), setAssistantEditableMemoryDrafts: vi.fn(),
      setAssistantEditableMemoryComposerKey: vi.fn(), setAssistantEditableMemoryDeleteTarget: vi.fn(),
      refreshAssistantMemorySnapshot: vi.fn(), notifyAssistantTaskStateChanged: vi.fn()
    };
    return { options, handlers: useAIBackfillChatAssistantTaskHandlers(options as unknown as AIBackfillChatAssistantTaskHandlerOptions) };
  };

  it('keeps the draft and composer open when saving fails', async () => {
    vi.spyOn(aiChatStorageService, 'flush').mockResolvedValue();
    vi.spyOn(assistantMemoryService, 'appendEditableListEntry').mockImplementation(() => { throw new Error('本地存储空间不足'); });
    const { handlers, options } = createHandlers();
    await handlers.handleSaveAssistantEditableMemoryEntry('profileMemory');
    expect(options.addToast).toHaveBeenCalledWith('error', '本地存储空间不足');
    expect(options.setAssistantEditableMemoryDrafts).not.toHaveBeenCalled();
    expect(options.setAssistantEditableMemoryComposerKey).not.toHaveBeenCalled();
    expect(options.notifyAssistantTaskStateChanged).not.toHaveBeenCalled();
  });

  it('waits for migration to free storage before saving and closing the composer', async () => {
    let finish!: () => void;
    vi.spyOn(aiChatStorageService, 'flush').mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const save = vi.spyOn(assistantMemoryService, 'appendEditableListEntry').mockReturnValue({} as never);
    const { handlers, options } = createHandlers();
    const pending = handlers.handleSaveAssistantEditableMemoryEntry('profileMemory');
    expect(save).not.toHaveBeenCalled();
    finish();
    await pending;
    expect(save).toHaveBeenCalledWith('profileMemory', 'unsaved draft');
    expect(options.setAssistantEditableMemoryDrafts).toHaveBeenCalledOnce();
    expect(options.addToast).toHaveBeenCalledWith('success', expect.any(String));
  });

  it('retains the draft when unread chat storage blocks the durable flush', async () => {
    vi.spyOn(aiChatStorageService, 'flush').mockRejectedValue(new Error('聊天记录尚未读取'));
    const save = vi.spyOn(assistantMemoryService, 'appendEditableListEntry');
    const { handlers, options } = createHandlers();
    await handlers.handleSaveAssistantEditableMemoryEntry('profileMemory');
    expect(save).not.toHaveBeenCalled();
    expect(options.addToast).toHaveBeenCalledWith('error', '聊天记录尚未读取');
    expect(options.setAssistantEditableMemoryDrafts).not.toHaveBeenCalled();
  });
});

/** @file dreamService.test.ts @input Legacy Dream topic calls @output Canonical aspect edits without a second topic store @updated 2026-11-11 */
import { beforeEach, expect, it } from 'vitest';
import { dreamService } from './dreamService';
import { assistantMemoryLibraryService } from './assistantMemoryLibraryService';

beforeEach(() => localStorage.clear());

it('reads and edits attention categories through the canonical memory library', () => {
  const created = dreamService.createTopic({ title: '研究方向', note: '关注项目进度' });
  const topic = created.topics.find(item => item.title === '研究方向')!;
  expect(assistantMemoryLibraryService.getLibrary().aspects?.find(item => item.id === topic.id)?.note).toBe('关注项目进度');
  dreamService.updateTopic(topic.id, { title: '论文方向', enabled: false });
  expect(assistantMemoryLibraryService.getLibrary().aspects?.find(item => item.id === topic.id)).toMatchObject({ title: '论文方向', enabled: false });
  dreamService.deleteTopic(topic.id);
  expect(dreamService.getState().topics.some(item => item.id === topic.id)).toBe(false);
  expect(localStorage.getItem(dreamService.getStorageKey())).toBeNull();
});

it('imports a historical Dream entry only once into its category', () => {
  const time = '2026-10-01T00:00:00.000Z';
  const legacy = { version: 1 as const, updatedAt: time,
    topics: [{ id: 'old-topic', title: '作息', enabled: true, createdAt: time, updatedAt: time }],
    entries: [{ id: 'old-entry', topicId: 'old-topic', content: '晚上效率高', observedRangeStart: '2026-10-01', observedRangeEnd: '2026-10-01', observedAt: time, updatedAt: time, status: 'stable' as const }] };
  dreamService.saveState(legacy);
  dreamService.saveState(legacy);
  const library = assistantMemoryLibraryService.getLibrary();
  const aspect = library.aspects?.find(item => item.title === '作息');
  expect(library.entries.filter(item => item.content === '晚上效率高')).toHaveLength(1);
  expect(library.entries.find(item => item.content === '晚上效率高')?.aspectId).toBe(aspect?.id);
});

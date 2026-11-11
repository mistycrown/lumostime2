/** @file assistantMemoryHome.test.ts @input Mixed folder revisions @output Recent-first home ordering @updated 2026-11-11 */
import { expect, it } from 'vitest';
import { getHomeMemoryFolders } from './assistantMemoryHome';
import type { MemoryLibrary } from '../types/assistantMemory';

it('sorts folders by their latest change and counts only active entries', () => {
  const library = {
    folders: [
      { id: 'a', name: '关于我', updatedAt: '2026-01-01' },
      { id: 'b', name: '正在做的事', updatedAt: '2026-01-01' },
      { id: 'c', name: '发现的规律', updatedAt: '2026-04-01' }
    ],
    entries: [
      { id: 'a1', folderId: 'a', updatedAt: '2026-03-01' },
      { id: 'b1', folderId: 'b', updatedAt: '2026-05-01' },
      { id: 'b2', folderId: 'b', updatedAt: '2026-06-01', deletedAt: '2026-06-02' }
    ]
  } as MemoryLibrary;
  expect(getHomeMemoryFolders(library).map(item => [item.folder.id, item.count])).toEqual([['b', 1], ['c', 0], ['a', 1]]);
});

it('shows the number of aspect categories and moves recent category edits to the front', () => {
  const library = {
    folders: [{ id: 'about-me', name: '关于我', updatedAt: '2026-01-01' }, { id: 'aspects', name: '方面', updatedAt: '2026-01-01' }],
    entries: [{ id: 'a', folderId: 'about-me', updatedAt: '2026-05-01' }, { id: 'b', folderId: 'aspects', updatedAt: '2026-02-01' }],
    aspects: [{ id: 'one', title: '写作', updatedAt: '2026-06-01' }, { id: 'two', title: '阅读', updatedAt: '2026-04-01', deletedAt: '2026-04-02' }]
  } as MemoryLibrary;
  expect(getHomeMemoryFolders(library).map(item => [item.folder.id, item.count])).toEqual([['aspects', 1], ['about-me', 1]]);
});

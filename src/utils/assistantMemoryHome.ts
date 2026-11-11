/**
 * @file assistantMemoryHome.ts
 * @input Canonical memory library
 * @output Recent-first folder summaries for the AI home page
 * @updated 2026-11-11: Counts aspect categories and sorts the folder by category edits too.
 */
import type { MemoryFolder, MemoryLibrary } from '../types/assistantMemory';

export interface HomeMemoryFolder {
  folder: MemoryFolder;
  count: number;
  latestAt: string;
}

export function getHomeMemoryFolders(library: MemoryLibrary): HomeMemoryFolder[] {
  return library.folders.map(folder => {
    const entries = library.entries.filter(entry => entry.folderId === folder.id);
    const aspects = folder.id === 'aspects' ? (library.aspects || []) : [];
    return {
      folder,
      count: folder.id === 'aspects' ? aspects.filter(aspect => !aspect.deletedAt).length : entries.filter(entry => !entry.deletedAt).length,
      latestAt: [...entries, ...aspects].reduce((latest, item) => item.updatedAt > latest ? item.updatedAt : latest, folder.updatedAt)
    };
  }).sort((left, right) => right.latestAt.localeCompare(left.latestAt) || left.folder.name.localeCompare(right.folder.name));
}

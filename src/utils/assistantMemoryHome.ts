/**
 * @file assistantMemoryHome.ts
 * @input Canonical memory library
 * @output Recent-first folder summaries for the AI home page
 * @updated 2026-11-11: Uses actual folder and entry changes instead of legacy memory labels.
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
    return {
      folder,
      count: entries.filter(entry => !entry.deletedAt).length,
      latestAt: entries.reduce((latest, entry) => entry.updatedAt > latest ? entry.updatedAt : latest, folder.updatedAt)
    };
  }).sort((left, right) => right.latestAt.localeCompare(left.latestAt) || left.folder.name.localeCompare(right.folder.name));
}

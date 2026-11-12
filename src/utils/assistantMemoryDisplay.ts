/** @file assistantMemoryDisplay.ts @input Actual change result @output User-visible folder-aware changes and conflicts @updated 2026-11-12 */
import { MEMORY_FOLDER_DEFAULTS } from '../constants/assistantMemoryDefaults';
import { assistantMemoryLibraryService } from '../services/assistantMemoryLibraryService';
import type { MemoryApplyResult } from '../types/assistantMemory';
export function buildMemoryChangeSections(result: MemoryApplyResult): { label: string; items: string[] }[] {
  const library = assistantMemoryLibraryService.getLibrary();
  const groups = new Map<string, { label: string; items: string[] }>();
  result.changes.forEach(change => {
      const entry = change.after;
      const folderName = library.folders.find(folder => folder.id === entry.folderId)?.name
        || MEMORY_FOLDER_DEFAULTS.find(folder => folder.id === entry.folderId)?.name
        || entry.folderId;
      const aspectName = entry.folderId === 'aspects' && entry.aspectId
        ? library.aspects?.find(aspect => aspect.id === entry.aspectId)?.title
        : undefined;
      const itemName = entry.folderId === 'aspects'
        ? [aspectName, entry.title].filter(Boolean).join(' · ')
        : entry.title;
      const action = entry.deletedAt ? '删除记忆' : change.before ? '修改记忆' : '新增记忆';
      const label = folderName;
      const group = groups.get(label) || { label, items: [] };
      group.items.push(`${[itemName, action].filter(Boolean).join(' · ')}：${entry.content}`);
      groups.set(label, group);
    });
  return [
    ...groups.values(),
    ...(result.conflicts.length ? [{ label: '未应用的记忆修改', items: result.conflicts }] : [])
  ];
}

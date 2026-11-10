/** @file AIBackfillChatMemoryEntryEditor.tsx @input Entry/folders @output Protected manual entry editor @updated 2026-11-10 */
import React, { useState } from 'react';
import { CustomSelect } from '../CustomSelect';
import type { MemoryEntry, MemoryFolder, MemoryOperation } from '../../types/assistantMemory';
export interface MemoryTheme { textPrimary: string; textSecondary: string; textMuted: string; panelBorder: string; panelBg: string; inputBg: string; dangerText: string }
export const memoryControlClass = 'rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-stone-400';
export function AIBackfillChatMemoryEntryEditor({ entry, folderId, folders, theme, onSave, onCancel, onDirty }: {
  entry?: MemoryEntry; folderId: string; folders: MemoryFolder[]; theme: MemoryTheme;
  onSave: (operation: MemoryOperation) => void; onCancel: () => void; onDirty: (dirty: boolean) => void;
}) {
  const [content, setContent] = useState(entry?.content || '');
  const [destination, setDestination] = useState(entry?.folderId || folderId);
  const [pinned, setPinned] = useState(entry?.pinned || false);
  return <form className="space-y-4 border-y py-5" style={{ borderColor: theme.panelBorder }} onSubmit={event => {
    event.preventDefault();
    onSave(entry ? { type: 'update', id: entry.id, expectedRevision: entry.revision, content, folderId: destination, pinned }
      : { type: 'create', content, folderId: destination, pinned });
  }}>
    <h4 className="font-serif text-lg">{entry ? '编辑记忆' : '新建记忆'}</h4>
    <CustomSelect ariaLabel="记忆文件夹" value={destination} options={folders.map(folder => ({ value: folder.id, label: folder.name }))} onChange={value => { setDestination(value); onDirty(true); }} />
    <textarea aria-label="记忆内容" autoFocus rows={8} value={content} onChange={event => { setContent(event.target.value); onDirty(true); }} className={`${memoryControlClass} w-full resize-y leading-7`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pinned} onChange={event => { setPinned(event.target.checked); onDirty(true); }} className="accent-stone-600" />始终记住</label>
      <div className="flex gap-2"><button type="button" className={memoryControlClass} onClick={onCancel}>取消</button><button type="submit" className={memoryControlClass} disabled={!content.trim()}>保存</button></div>
    </div>
  </form>;
}

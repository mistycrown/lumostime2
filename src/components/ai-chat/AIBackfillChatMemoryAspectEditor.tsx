/**
 * @file AIBackfillChatMemoryAspectEditor.tsx
 * @input Aspect category draft and shared memory theme
 * @output A title and organizer instruction without creating a memory entry
 * @updated 2026-11-11: Separates attention categories from their written observations.
 */
import React, { useState } from 'react';
import type { MemoryAspect } from '../../types/assistantMemory';
import { memoryControlClass as control, type MemoryTheme } from './AIBackfillChatMemoryEntryEditor';

export function AIBackfillChatMemoryAspectEditor({ aspect, theme, onSave, onCancel, onDirty }: {
  aspect?: MemoryAspect; theme: MemoryTheme; onSave: (draft: { title: string; note: string }) => void;
  onCancel: () => void; onDirty: () => void;
}) {
  const [title, setTitle] = useState(aspect?.title || '');
  const [note, setNote] = useState(aspect?.note || '');
  return <form className="space-y-4 border-y py-5" style={{ borderColor: theme.panelBorder }} onSubmit={event => {
    event.preventDefault(); if (title.trim()) onSave({ title: title.trim(), note: note.trim() });
  }}>
    <h4 className="font-serif text-lg">{aspect ? '编辑方面' : '新增方面'}</h4>
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>方面名称<input aria-label="方面名称" autoFocus value={title} onChange={event => { setTitle(event.target.value); onDirty(); }} className={`${control} w-full`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>整理说明<textarea aria-label="方面整理说明" rows={4} value={note} onChange={event => { setNote(event.target.value); onDirty(); }} className={`${control} w-full resize-y leading-7`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    <div className="flex justify-end gap-2"><button type="button" className={control} onClick={onCancel}>取消</button><button type="submit" className={control} disabled={!title.trim()}>保存</button></div>
  </form>;
}

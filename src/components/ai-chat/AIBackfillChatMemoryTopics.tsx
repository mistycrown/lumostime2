/** @file AIBackfillChatMemoryTopics.tsx @input Legacy/custom Dream attention topics @output Organizer topic settings @updated 2026-11-10 */
import React, { useState } from 'react';
import { dreamService } from '../../services/dreamService';
import { memoryControlClass as control, type MemoryTheme } from './AIBackfillChatMemoryEntryEditor';
export function AIBackfillChatMemoryTopics({ theme }: { theme: MemoryTheme }) {
  const [state, setState] = useState(() => dreamService.getState());
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState(''); const [note, setNote] = useState('');
  const [error, setError] = useState(''); const [deleting, setDeleting] = useState<string | null>(null);
  const save = () => { try {
    setState(editing === 'new' ? dreamService.createTopic({ title, note }) : dreamService.updateTopic(editing!, { title, note })); setEditing(null); setError('');
  } catch (e) { setError(String(e)); } };
  return <details className="border-t py-4" style={{ borderColor: theme.panelBorder }}><summary className="cursor-pointer text-sm">整理关注主题</summary><div className="mt-4 divide-y" style={{ borderColor: theme.panelBorder }}>
    {state.topics.map(topic => <div key={topic.id} className="py-3 text-sm"><div className="flex flex-wrap items-center gap-3"><label className="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" checked={topic.enabled} onChange={event => setState(dreamService.updateTopic(topic.id, { enabled: event.target.checked }))} className="accent-stone-600" /><span className="break-words">{topic.title}</span></label><button className="text-xs" onClick={() => { setEditing(topic.id); setTitle(topic.title); setNote(topic.note || ''); }}>编辑</button><button className="text-xs" onClick={() => setDeleting(topic.id)}>删除</button></div>{deleting === topic.id && <div className="mt-3 flex gap-2"><button className={control} onClick={() => { setState(dreamService.deleteTopic(topic.id)); setDeleting(null); }}>确认删除主题</button><button className={control} onClick={() => setDeleting(null)}>取消</button></div>}</div>)}
    <button className={`${control} mt-3`} onClick={() => { setEditing('new'); setTitle(''); setNote(''); }}>新建主题</button>
    {editing && <form className="mt-4 space-y-3 py-4" onSubmit={event => { event.preventDefault(); save(); }}><input aria-label="主题名称" className={`${control} w-full`} style={{ backgroundColor: theme.inputBg }} value={title} onChange={event => setTitle(event.target.value)} /><textarea aria-label="主题内容" className={`${control} w-full`} style={{ backgroundColor: theme.inputBg }} rows={4} value={note} onChange={event => setNote(event.target.value)} /><div className="flex gap-2"><button type="submit" className={control} disabled={!title.trim()}>保存主题</button><button type="button" className={control} onClick={() => setEditing(null)}>取消</button></div></form>}
    {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
  </div></details>;
}

/**
 * @file AIBackfillChatMemoryEntryEditor.tsx
 * @input One file-like memory and its fixed section
 * @output Protected title, keyword, body, date, event-state and timeline edits
 * @updated 2026-11-11: Selects an aspect category for entries inside the aspects folder.
 */
import React, { useState } from 'react';
import { CustomSelect } from '../CustomSelect';
import type { MemoryAspect, MemoryEntry, MemoryFolder, MemoryOperation, MemoryEventStatus } from '../../types/assistantMemory';
import { memoryDate } from '../../utils/assistantMemoryStructure';
export interface MemoryTheme { textPrimary: string; textSecondary: string; textMuted: string; panelBorder: string; panelBg: string; inputBg: string; dangerText: string }
export const memoryControlClass = 'rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-stone-400';
const digits = (value: string) => value.replace(/\D/g, '').slice(0, 8);
const todayDigits = () => { const date = new Date(); return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`; };
const isoDate = (value: string): string | undefined => {
  if (!/^\d{8}$/.test(value)) return undefined;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  return memoryDate(iso) === iso ? iso : undefined;
};
type TimelineDraft = { date: string; endDate: string; description: string };
export function AIBackfillChatMemoryEntryEditor({ entry, folderId, aspectId, folders, aspects, theme, onSave, onCancel, onDirty }: {
  entry?: MemoryEntry; folderId: string; aspectId?: string; folders: MemoryFolder[]; aspects: MemoryAspect[]; theme: MemoryTheme;
  onSave: (operation: MemoryOperation) => void; onCancel: () => void; onDirty: (dirty: boolean) => void;
}) {
  const [title, setTitle] = useState(entry?.title || '');
  const [keywords, setKeywords] = useState((entry?.keywords || []).join('，'));
  const [content, setContent] = useState(entry?.content || '');
  const [writtenAt, setWrittenAt] = useState(entry?.writtenAt?.replace(/-/g, '') || todayDigits());
  const [destination, setDestination] = useState(entry?.folderId || folderId);
  const [destinationAspectId, setDestinationAspectId] = useState(entry?.aspectId || aspectId || aspects.find(item => !item.deletedAt)?.id || '');
  const [eventStatus, setEventStatus] = useState<MemoryEventStatus>(entry?.eventStatus || 'active');
  const [timeline, setTimeline] = useState<TimelineDraft[]>(entry?.timeline?.map(point => ({ date: point.date.replace(/-/g, ''), endDate: point.endDate?.replace(/-/g, '') || '', description: point.description })) || []);
  const [error, setError] = useState('');
  const mark = () => onDirty(true);
  const updatePoint = (index: number, patch: Partial<TimelineDraft>) => {
    setTimeline(current => current.map((point, position) => position === index ? { ...point, ...patch } : point)); mark();
  };
  return <form className="space-y-4 border-y py-5" style={{ borderColor: theme.panelBorder }} onSubmit={event => {
    event.preventDefault();
    const date = isoDate(writtenAt);
    if (!title.trim() || !content.trim() || !date) { setError('请填写标题、正文和有效的 8 位撰写日期'); return; }
    if (destination === 'aspects' && !aspects.some(item => item.id === destinationAspectId && !item.deletedAt)) { setError('请选择方面分类'); return; }
    if (destination === 'about-me' && content.trim().split(/[。！？.!?]/).filter(Boolean).length > 1) { setError('「关于我」的每条记忆请只写一句话'); return; }
    const parsedTimeline = timeline.filter(point => point.description.trim()).map(point => ({ date: isoDate(point.date), endDate: point.endDate ? isoDate(point.endDate) : undefined, description: point.description.trim() }));
    if (destination === 'events' && !parsedTimeline.length) { setError('事件至少需要一个时间点和状态描述'); return; }
    if (destination === 'events' && (parsedTimeline.some(point => !point.date || (point.endDate && point.endDate < point.date)) || timeline.some(point => point.description.trim() && !isoDate(point.date)))) { setError('时间线日期需为有效的 YYYYMMDD，结束日期不能早于开始日期'); return; }
    const fields = { title: title.trim(), keywords: keywords.split(/[,，、]/).map(value => value.trim()).filter(Boolean), content: content.trim(),
      writtenAt: date, folderId: destination,
      ...(destination === 'aspects' ? { aspectId: destinationAspectId } : {}),
      ...(destination === 'events' ? { eventStatus, timeline: parsedTimeline.map(point => ({ date: point.date!, ...(point.endDate ? { endDate: point.endDate } : {}), description: point.description })) } : {}),
    };
    onSave(entry ? { type: 'update', id: entry.id, expectedRevision: entry.revision, ...fields } : { type: 'create', ...fields });
  }}>
    <h4 className="font-serif text-lg">{entry ? '编辑记忆' : '新建记忆'}</h4>
    <CustomSelect ariaLabel="记忆文件夹" value={destination} options={folders.map(folder => ({ value: folder.id, label: folder.name }))} onChange={value => { setDestination(value); mark(); }} />
    {destination === 'aspects' && <CustomSelect ariaLabel="方面分类" label="方面分类" value={destinationAspectId} options={aspects.filter(item => !item.deletedAt).map(item => ({ value: item.id, label: item.title }))} onChange={value => { setDestinationAspectId(value); mark(); }} />}
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>标题<input aria-label="记忆标题" value={title} onChange={event => { setTitle(event.target.value); mark(); }} className={`${memoryControlClass} w-full`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>关键词<input aria-label="记忆关键词" value={keywords} onChange={event => { setKeywords(event.target.value); mark(); }} placeholder="用逗号分隔" className={`${memoryControlClass} w-full`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>撰写日期 YYYYMMDD<input aria-label="撰写日期" inputMode="numeric" maxLength={8} value={writtenAt} onChange={event => { setWrittenAt(digits(event.target.value)); mark(); }} className={`${memoryControlClass} w-full`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    <label className="block space-y-1 text-xs" style={{ color: theme.textMuted }}>正文内容<textarea aria-label="记忆内容" autoFocus rows={destination === 'about-me' ? 3 : destination === 'events' ? 4 : 6} value={content} onChange={event => { setContent(event.target.value); mark(); }} className={`${memoryControlClass} w-full resize-y leading-7`} style={{ backgroundColor: theme.inputBg, color: theme.textPrimary }} /></label>
    {destination === 'events' && <div className="space-y-4 border-t pt-4" style={{ borderColor: theme.panelBorder }}>
      <CustomSelect ariaLabel="事件状态" label="事件状态" value={eventStatus} options={[{ value: 'active', label: '活跃' }, { value: 'paused', label: '搁置' }, { value: 'ended', label: '结束' }]} onChange={value => { setEventStatus(value as MemoryEventStatus); mark(); }} />
      <div className="flex items-center justify-between"><span className="text-sm">时间线</span><button type="button" className="text-xs" onClick={() => { setTimeline(current => [...current, { date: writtenAt, endDate: '', description: '' }]); mark(); }}>添加时间点</button></div>
      {timeline.map((point, index) => <div key={index} className="grid grid-cols-2 gap-2 border-b pb-3" style={{ borderColor: theme.panelBorder }}>
        <input aria-label={`时间点${index + 1}日期`} inputMode="numeric" maxLength={8} placeholder="开始 YYYYMMDD" value={point.date} onChange={event => updatePoint(index, { date: digits(event.target.value) })} className={memoryControlClass} />
        <input aria-label={`时间点${index + 1}结束日期`} inputMode="numeric" maxLength={8} placeholder="结束 YYYYMMDD" value={point.endDate} onChange={event => updatePoint(index, { endDate: digits(event.target.value) })} className={memoryControlClass} />
        <textarea aria-label={`时间点${index + 1}描述`} placeholder="当时的状态" rows={2} value={point.description} onChange={event => updatePoint(index, { description: event.target.value })} className={`${memoryControlClass} col-span-2`} />
        <button type="button" className="col-span-2 justify-self-end text-xs" onClick={() => { setTimeline(current => current.filter((_, position) => position !== index)); mark(); }}>删除时间点</button>
      </div>)}
    </div>}
    {error && <p role="alert" className="text-sm" style={{ color: theme.dangerText }}>{error}</p>}
    <div className="flex justify-end gap-2"><button type="button" className={memoryControlClass} onClick={onCancel}>取消</button><button type="submit" className={memoryControlClass} disabled={!content.trim() || !title.trim()}>保存</button></div>
  </form>;
}

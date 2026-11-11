/**
 * @file AIBackfillChatActiveReminders.tsx
 * @input Reminder queue, composer drafts and existing write handlers
 * @output Inline reminder management within AI call settings
 * @updated 2026-11-11: Removes the extra reminder page from the call workflow.
 */
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AssistantReminder } from '../../types/assistant';
import { parseAssistantDateTime } from '../../utils/assistantTime';
import type { AssistantReminderDeleteTarget, AssistantReminderDrafts } from './AIBackfillChatShared';

interface ReminderTheme {
  inputBg: string;
  panelBorder: string;
  textMuted: string;
  textPrimary: string;
  textSecondary: string;
  dangerText?: string;
}

interface Props {
  reminders: AssistantReminder[];
  drafts: AssistantReminderDrafts;
  composerOpen: boolean;
  deleteTarget: AssistantReminderDeleteTarget | null;
  theme: ReminderTheme;
  onOpenComposer: () => void;
  onUpdateDraft: (key: keyof AssistantReminderDrafts, value: string) => void;
  onCancelComposer: () => void;
  onSave: () => void;
  onToggleDelete: (id: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (id: string) => void;
}

const inputClass = 'w-full min-w-0 border-b bg-transparent py-2 text-sm outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-400';
const formatDueAt = (value: string) => {
  const timestamp = parseAssistantDateTime(value);
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    : value;
};

export function AIBackfillChatActiveReminders({ reminders, drafts, composerOpen, deleteTarget, theme,
  onOpenComposer, onUpdateDraft, onCancelComposer, onSave, onToggleDelete, onCancelDelete, onConfirmDelete }: Props) {
  const active = reminders.filter(reminder => reminder.status === 'pending');
  return <section id="assistant-active-reminders" className="scroll-mt-5 border-t pt-5" style={{ borderColor: theme.panelBorder }}>
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold" style={{ color: theme.textPrimary }}>活跃提醒 <span className="ml-1 text-xs font-normal" style={{ color: theme.textMuted }}>{active.length}</span></h3>
      <button type="button" aria-label="新增提醒" onClick={onOpenComposer} className="rounded p-2 focus-visible:outline-2 focus-visible:outline-stone-400" style={{ color: theme.textSecondary }}><Plus size={17} /></button>
    </div>
    {composerOpen && <div className="space-y-3 border-b py-4" style={{ borderColor: theme.panelBorder }}>
      <textarea aria-label="提醒内容" rows={2} value={drafts.text} onChange={event => onUpdateDraft('text', event.target.value)} placeholder="提醒内容" className={`${inputClass} resize-y`} style={{ borderColor: theme.panelBorder, backgroundColor: theme.inputBg, color: theme.textPrimary }} />
      <div className="grid grid-cols-2 gap-4">
        <label className="min-w-0 text-xs" style={{ color: theme.textMuted }}>日期 YYYYMMDD<input aria-label="提醒日期" inputMode="numeric" maxLength={8} value={drafts.date} onChange={event => onUpdateDraft('date', event.target.value.replace(/\D/g, '').slice(0, 8))} className={inputClass} style={{ borderColor: theme.panelBorder, color: theme.textPrimary }} /></label>
        <label className="min-w-0 text-xs" style={{ color: theme.textMuted }}>时间 HHMM<input aria-label="提醒时间" inputMode="numeric" maxLength={4} value={drafts.hour} onChange={event => onUpdateDraft('hour', event.target.value.replace(/\D/g, '').slice(0, 4))} className={inputClass} style={{ borderColor: theme.panelBorder, color: theme.textPrimary }} /></label>
      </div>
      <div className="flex justify-end gap-4 text-xs"><button type="button" onClick={onCancelComposer} style={{ color: theme.textMuted }}>取消</button><button type="button" onClick={onSave} style={{ color: theme.textPrimary }}>保存提醒</button></div>
    </div>}
    <div className="divide-y" style={{ borderColor: theme.panelBorder }}>
      {active.length === 0 && !composerOpen && <p className="py-5 text-sm" style={{ color: theme.textMuted }}>暂无活跃提醒</p>}
      {active.map(reminder => <div key={reminder.id} className="py-4">
        <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-sm leading-6" style={{ color: theme.textPrimary }}>{reminder.text}</p><p className="mt-1 text-xs" style={{ color: theme.textMuted }}>{formatDueAt(reminder.dueAt)}</p></div><button type="button" aria-label="删除提醒" onClick={() => onToggleDelete(reminder.id)} className="rounded p-2 focus-visible:outline-2 focus-visible:outline-stone-400" style={{ color: theme.textMuted }}><Trash2 size={15} /></button></div>
        {deleteTarget?.id === reminder.id && <div className="mt-3 flex items-center justify-end gap-4 text-xs"><span className="mr-auto" style={{ color: theme.dangerText || theme.textMuted }}>删除这条提醒？</span><button type="button" onClick={onCancelDelete} style={{ color: theme.textMuted }}>取消</button><button type="button" onClick={() => onConfirmDelete(reminder.id)} style={{ color: theme.dangerText || theme.textPrimary }}>确认删除</button></div>}
      </div>)}
    </div>
  </section>;
}

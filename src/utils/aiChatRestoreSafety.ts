/**
 * @file aiChatRestoreSafety.ts
 * @input Existing and incoming AI backup snapshots
 * @output Malformed-data errors and chat-reset risks shared by sync and backup restore
 * @pos Utility (AI Backup Safety)
 * @updated 2026-11-15: Distinguishes invalid snapshots, ordinary edits and resets requiring an explicit replacement.
 * @updated 2026-11-19: Shares content-free snapshot counts for restore diagnostics.
 */

import { asChatRecord as record, getChatCounts } from './aiChatDiagnostics';

type ChatRestoreIssue = 'invalid_chat' | 'history_reset' | 'persona_reset';

const hasId = (value: unknown): boolean => {
  const item = record(value);
  return typeof item?.id === 'string' && item.id.trim().length > 0;
};

const isSession = (value: unknown): boolean => {
  const session = record(value);
  return hasId(value) && Array.isArray(session?.messages) && session.messages.every((value) => {
    const message = record(value);
    return hasId(value) && (message?.role === 'user' || message?.role === 'assistant')
      && typeof message.content === 'string' && typeof message.createdAt === 'number'
      && (!message.tone || ['normal', 'system', 'error', 'pending'].includes(String(message.tone)));
  });
};

const isPersona = (value: unknown): boolean => {
  const persona = record(value);
  return hasId(value) && typeof persona?.name === 'string'
    && (persona.isBuiltIn === undefined || typeof persona.isBuiltIn === 'boolean');
};

export const getBackupChatCounts = (value: unknown) => getChatCounts(record(record(value)?.chat)?.sessions);

const hasCustomPersonas = (value: unknown): boolean => (
  Array.isArray(value) && value.some((value) => {
    const persona = record(value);
    return typeof persona?.id === 'string' && !persona.id.startsWith('builtin-') && persona.isBuiltIn !== true;
  })
);

export const getAIChatRestoreIssue = (local: unknown, incoming: unknown): ChatRestoreIssue | null => {
  const payload = record(incoming);
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, 'chat')) return null;
  const chat = record(payload.chat);
  if (!chat) return 'invalid_chat';

  for (const [key, isItem] of [['sessions', isSession], ['personas', isPersona]] as const) {
    const items = chat[key];
    if (Object.prototype.hasOwnProperty.call(chat, key)
      && (!Array.isArray(items) || !items.every(isItem))) return 'invalid_chat';
  }

  const previous = record(record(local)?.chat);
  if (previous?.chatSyncEnabled !== false && chat.chatSyncEnabled !== false
    && Array.isArray(chat.sessions) && getChatCounts(previous?.sessions).messages > 0
    && getChatCounts(chat.sessions).messages === 0) {
    return 'history_reset';
  }
  if (Array.isArray(chat.personas) && hasCustomPersonas(previous?.personas) && !hasCustomPersonas(chat.personas)) {
    return 'persona_reset';
  }
  return null;
};

export class AIChatRestoreError extends Error {
  constructor(readonly issue: ChatRestoreIssue) {
    super(issue === 'invalid_chat'
      ? '备份中的 AI 聊天或人物数据格式无效，已停止覆盖本地数据。'
      : '本次恢复会清空 AI 聊天记录或自定义人物，已保留本地数据。请在同步冲突中确认要保留的数据。');
    this.name = 'AIChatRestoreError';
  }
}

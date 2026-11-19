/**
 * @file aiChatDiagnostics.ts
 * @input AI chat snapshot counts and fixed diagnostic reasons
 * @output Console warnings and the latest locally retained chat diagnostic
 * @pos Utility (AI Chat Diagnostics)
 */

const DIAGNOSTIC_KEY = 'lumostime_diagnostics_ai_chat';

const messages = {
  invalid_chat: 'AI 聊天或人物快照格式无效。',
  history_reset: '检测到 AI 聊天记录清空。',
  persona_reset: '这次操作会清空 AI 自定义人物。',
  sessions_reduced: 'AI 聊天会话或消息减少。',
  invalid_local_snapshot: '本机 AI 聊天存储无法解析。',
  missing_saved_history: '本机存储未读到之前保存的 AI 聊天记录。'
};

export type AIChatDiagnosticReason = keyof typeof messages;
const sources = ['cloud_upload', 'cloud_restore', 'backup_restore', 'chat_write',
  'session_normalization', 'indexed_db', 'local_storage', 'storage_refresh'] as const;
type Source = typeof sources[number];

export const asChatRecord = (value: unknown): Record<string, unknown> | undefined => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
);

export const getChatCounts = (sessions: unknown) => {
  const counts = { sessions: 0, messages: 0 };
  if (!Array.isArray(sessions)) return counts;
  counts.sessions = sessions.length;
  for (const session of sessions) {
    const entries = asChatRecord(session)?.messages;
    if (Array.isArray(entries)) counts.messages += entries.length;
  }
  return counts;
};

type ChatCounts = ReturnType<typeof getChatCounts>;
interface ChatDiagnostic {
  source: Source;
  reason: AIChatDiagnosticReason;
  outcome: 'blocked' | 'confirmed' | 'observed';
  before?: ChatCounts;
  after?: ChatCounts;
}

let latestDiagnostic: (ChatDiagnostic & { timestamp: string }) | undefined;

export const logAIChatDiagnostic = (diagnostic: ChatDiagnostic): void => {
  const entry = { ...diagnostic, timestamp: new Date().toISOString() };
  console.warn('[AIChatHistory]', messages[entry.reason], entry);
  latestDiagnostic = entry;
  try {
    localStorage.setItem(DIAGNOSTIC_KEY, JSON.stringify(entry));
  } catch {
    // Keep console and same-run reporting available when storage is full.
  }
};

export const logAIChatReduction = (
  source: Source, previous: unknown, next: unknown, outcome: 'observed' | 'confirmed' = 'observed'
): void => {
  const before = getChatCounts(previous);
  const after = getChatCounts(next);
  if (before.messages === 0 || (after.sessions >= before.sessions && after.messages >= before.messages)) return;
  logAIChatDiagnostic({
    source, reason: after.messages === 0 ? 'history_reset' : 'sessions_reduced',
    outcome, before, after
  });
};

const readCounts = (value: unknown): ChatCounts | undefined => {
  const counts = asChatRecord(value);
  if (typeof counts?.sessions === 'number' && Number.isSafeInteger(counts.sessions) && counts.sessions >= 0
    && typeof counts.messages === 'number' && Number.isSafeInteger(counts.messages) && counts.messages >= 0) {
    return { sessions: counts.sessions, messages: counts.messages };
  }
};

export const getLatestAIChatDiagnostic = () => {
  try {
    const stored = localStorage.getItem(DIAGNOSTIC_KEY);
    const entry = stored ? asChatRecord(JSON.parse(stored)) : undefined;
    const source = sources.find((source) => source === entry?.source);
    const reason = Object.keys(messages).find((reason) => reason === entry?.reason);
    const outcome = entry?.outcome;
    const timestamp = entry?.timestamp;
    if (source && reason && (outcome === 'blocked' || outcome === 'confirmed' || outcome === 'observed')
      && typeof timestamp === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp)
      && (!latestDiagnostic || timestamp >= latestDiagnostic.timestamp)) {
      return { source, reason, outcome, timestamp, before: readCounts(entry.before), after: readCounts(entry.after) };
    }
  } catch {}
  return latestDiagnostic;
};

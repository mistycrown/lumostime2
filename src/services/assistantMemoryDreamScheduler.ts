/** @file assistantMemoryDreamScheduler.ts @input Local clock/config @output Due organization with visible foreground-style chat progress @updated 2026-11-12 @updated 2026-11-22: Uses the shared capture preference for automatic organization and recalculates cadence when the setting changes. */
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { aiChatStorageService } from './aiChatStorageService';
import { buildMemoryChangeSections } from '../utils/assistantMemoryDisplay';
import { notifyAIBackupDataChanged } from '../utils/aiBackupChange';
import { isAIDebugEnabled } from '../utils/aiDebugMode';
const KEY = '{{SECRET_ucjwoojk}}';
const ACTIVE_SESSION_KEY = 'lumostime_ai_chat_active_session_v1';
let scheduledRunActive = false;
export interface DreamRuntime { nextDueAt: number; retryAt?: number; failures: number; failureDay?: string; intervalHours: number }
export const assistantMemoryDreamScheduler = {
  getRuntime(now = Date.now()): DreamRuntime {
    const config = assistantMemoryConfigService.getConfig();
    const stored = localStorage.getItem(KEY);
    const parsed = stored ? JSON.parse(stored) as Partial<DreamRuntime> : undefined;
    const latestCompleted = assistantMemoryDreamService.listRuns().find(run => run.status === 'completed' && run.completedAt)?.completedAt;
    const lastCompletedAt = latestCompleted ? Date.parse(latestCompleted) : Number.NaN;
    const cadenceChanged = parsed?.intervalHours !== config.dreamIntervalHours;
    const nextDueAt = cadenceChanged
      ? (Number.isFinite(lastCompletedAt) ? lastCompletedAt : now) + config.dreamIntervalHours * 3600000
      : parsed?.nextDueAt;
    if (parsed && typeof nextDueAt === 'number' && Number.isFinite(nextDueAt)) {
      const runtime: DreamRuntime = { nextDueAt, failures: parsed.failures || 0, intervalHours: config.dreamIntervalHours,
        ...(parsed.retryAt ? { retryAt: parsed.retryAt } : {}), ...(parsed.failureDay ? { failureDay: parsed.failureDay } : {}) };
      if (cadenceChanged) localStorage.setItem(KEY, JSON.stringify(runtime));
      return runtime;
    }
    const runtime: DreamRuntime = { nextDueAt: now + config.dreamIntervalHours * 3600000, failures: 0, intervalHours: config.dreamIntervalHours };
    localStorage.setItem(KEY, JSON.stringify(runtime));
    return runtime;
  },
  async runDueDream(now = Date.now(), signal?: AbortSignal): Promise<string> {
    const config = assistantMemoryConfigService.getConfig();
    const runtime = this.getRuntime(now);
    if (!assistantMemoryConfigService.isEnabled() || !config.autoDreamEnabled) return 'disabled';
    if ((runtime.retryAt || runtime.nextDueAt) > now) return 'not_due';
    if (scheduledRunActive) return 'busy';
    scheduledRunActive = true;
    try {
      await aiChatStorageService.initialize();
      let rawSessions = aiChatStorageService.getSessions() as Array<{ id?: string; updatedAt?: number; templateMeta?: unknown; messages?: Array<Record<string, unknown>> }>;
      const activeId = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_SESSION_KEY) : null;
      const ordinarySessions = rawSessions.filter(session => !session.templateMeta);
      if (ordinarySessions.some(session => session.messages?.some(message => message.tone === 'pending'))) return 'busy';
      let target = ordinarySessions.find(session => session.id === activeId)
        || [...ordinarySessions].sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0))[0];
      if (!target) {
        const fallback = { id: crypto.randomUUID(), title: '记忆整理', personaId: 'builtin-default', contextCacheEnabled: true, createdAt: now, updatedAt: now, messages: [] };
        target = fallback;
        rawSessions = [...rawSessions, fallback];
        aiChatStorageService.setSessions(rawSessions);
      }
      const runId = crypto.randomUUID();
      const debugEnabled = isAIDebugEnabled();
      const pendingMessageId = crypto.randomUUID();
      const updateSession = (update: (messages: Array<Record<string, unknown>>) => Array<Record<string, unknown>>): void => {
        if (!target?.id) return;
        const latestSessions = aiChatStorageService.getSessions() as typeof rawSessions;
        if (latestSessions.length) rawSessions = latestSessions;
        const nextSessions = rawSessions.map(session => session.id === target.id ? { ...session, messages: update(Array.isArray(session.messages) ? session.messages : []) } : session);
        rawSessions = nextSessions;
        aiChatStorageService.setSessions(nextSessions);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lumostime:assistant-chat-updated'));
      };
      updateSession(messages => [
        ...messages,
        { id: runId, role: 'user', content: '自动整理记忆：读取上次整理后新增或修改的材料，继续处理未整理的材料。', createdAt: now },
        { id: pendingMessageId, role: 'assistant', content: '正在读取整理材料。', createdAt: now + 1, tone: 'pending' }
      ]);
      const run = await assistantMemoryDreamService.organizeMemory({
        reason: 'scheduled',
        debugMode: debugEnabled,
        signal,
        // Automatic runs use source-version checkpoints, including edits to old records.
        onProgress: progress => updateSession(messages => messages.map(message => message.id === pendingMessageId ? { ...message, content: progress.message } : message))
      });
      const debugSections = debugEnabled ? (run.debugExchanges || []).map((exchange, index) => ({ label: `自动记忆整理 · 第 ${index + 1} 批模型调用`, exchange })) : [];
      const memoryUpdates = buildMemoryChangeSections({ changes: run.changes || [], conflicts: run.conflicts || [], epoch: run.libraryEpoch || '' });
      updateSession(messages => messages.map(message => message.id === pendingMessageId ? {
        id: pendingMessageId,
        role: 'assistant',
        content: run.status === 'busy' ? '已有整理任务在运行。' : run.status === 'disabled' ? '记忆整理已关闭。' : run.status === 'no_evidence' ? '自动整理完成，没有发现新的材料。' : run.status === 'failed' ? `自动整理失败：${run.error || '未知错误'}` : `自动整理完成，共 ${(run.changes || []).length} 项变更。`,
        createdAt: Date.now(),
        ...(run.status === 'failed' ? { tone: 'error' } : {}),
        ...(memoryUpdates.length ? { memoryUpdates } : {}),
        ...(debugSections.length ? { debugSections } : {})
      } : message));
      notifyAIBackupDataChanged();
      if (run.status === 'busy' || run.status === 'disabled') return run.status;
      const day = new Date(now).toDateString();
      if (runtime.failureDay !== day) { runtime.failures = 0; runtime.failureDay = day; }
      if (run.status === 'failed') {
        runtime.failures++;
        runtime.retryAt = runtime.failures < 3 ? now + 30 * 60000 : undefined;
        if (!runtime.retryAt) runtime.nextDueAt = now + config.dreamIntervalHours * 3600000;
      } else {
        runtime.nextDueAt = now + config.dreamIntervalHours * 3600000;
        runtime.retryAt = undefined; runtime.failures = 0;
      }
      runtime.intervalHours = config.dreamIntervalHours;
      localStorage.setItem(KEY, JSON.stringify(runtime));
      return run.status;
    } finally { scheduledRunActive = false; }
  }
};

/**
 * @file assistantMemoryEvidenceService.ts
 * @input Persisted chat and repository records plus processed source versions
 * @output Stable, bounded evidence batches; edits of old records are reprocessed
 * @updated 2026-11-11: Supports bounded historical date-range reorganization and coverage reporting.
 */
import { aiChatStorageService } from './aiChatStorageService';
import { dataRepository } from '../repositories/dataRepository';
import { memoryFingerprint } from '../utils/assistantMemoryMigration';
import type { MemorySourceRef } from '../types/assistantMemory';
export interface MemoryEvidence extends MemorySourceRef { content: string }
export interface MemoryEvidenceBatch { items: MemoryEvidence[]; hasMore: boolean }
export interface MemoryEvidenceRange { start: string; end: string }
export const evidenceLocalDate = (value: string): string => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
export async function collectAllMemoryEvidence(): Promise<MemoryEvidence[]> {
  await aiChatStorageService.initialize();
  const [data, reviews] = await Promise.all([dataRepository.loadDataContextSnapshot(), dataRepository.loadReviewEntriesSnapshot()]);
  const result: MemoryEvidence[] = [];
  const append = (id: string, content: string, occurredAt: unknown, label: string) => {
    if (!content.trim()) return;
    const date = new Date(typeof occurredAt === 'number' || typeof occurredAt === 'string' ? occurredAt : 0);
    const time = Number.isFinite(date.getTime()) ? date.toISOString() : '1970-01-01T00:00:00.000Z';
    // Split long sources rather than discarding their tail. Every fragment has a version.
    const version = memoryFingerprint(content);
    for (let offset = 0; offset < content.length; offset += 4000) result.push({ id: `${id}:${offset / 4000}`, version,
      occurredAt: time, label, content: content.slice(offset, offset + 4000) });
  };
  for (const session of aiChatStorageService.getSessions() as any[]) {
    for (const message of session.messages || []) {
      if (message.role === 'user' && message.content !== 'dream') append(`chat:${session.id}:${message.id}`, String(message.content || ''), message.createdAt, '用户对话');
    }
  }
  // Repository snapshots supply sample records on a fresh install. Dream must only learn persisted user data.
  if (data.hasStoredLogs !== false) for (const log of data.logs as any[]) if (!log.isPlanned) append(`log:${log.id}`, JSON.stringify({ title: log.title, note: log.note, startTime: log.startTime, endTime: log.endTime, categoryId: log.categoryId, activityId: log.activityId }), log.startTime, '日志');
  if (data.hasStoredTodos !== false) for (const todo of data.todos as any[]) append(`todo:${todo.id}`, JSON.stringify({ title: todo.title, note: todo.note, status: todo.status, isCompleted: todo.isCompleted, completedAt: todo.completedAt, dueDate: todo.dueDate }), todo.updatedAt || todo.createdAt, '待办');
  const actualReviews = [
    ...(reviews.hasStoredDailyReviews === false ? [] : reviews.dailyReviews),
    ...reviews.weeklyReviews,
    ...reviews.monthlyReviews
  ];
  for (const review of actualReviews as any[]) append(`review:${review.id}`, JSON.stringify(review), review.date || review.startDate, '复盘（可能引用同一日志，不能算独立证据）');
  return result.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
}
export const assistantMemoryEvidenceService = {
  async collectMemoryEvidence(processed: Record<string, string>, asOf = Date.now(), maxItems = 200, range?: MemoryEvidenceRange): Promise<MemoryEvidenceBatch> {
    const pending = (await collectAllMemoryEvidence()).filter(item => processed[item.id] !== item.version
      && Date.parse(item.occurredAt) <= asOf && (!range || (evidenceLocalDate(item.occurredAt) >= range.start && evidenceLocalDate(item.occurredAt) <= range.end)));
    const items: MemoryEvidence[] = [];
    let chars = 0;
    for (const item of pending) {
      if (items.length >= maxItems || chars + item.content.length > 20000) break;
      items.push(item); chars += item.content.length;
    }
    return { items, hasMore: items.length < pending.length };
  },
  async validateEvidenceRefs(refs: MemorySourceRef[]): Promise<boolean> {
    const current = new Map((await collectAllMemoryEvidence()).map(item => [item.id, item.version]));
    return refs.every(ref => current.get(ref.id) === ref.version);
  }
};

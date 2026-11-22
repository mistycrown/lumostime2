/**
 * @file DailyNewspaperView.tsx
 * @input Daily Review newspaper payload, real logs, categories, todos, scopes, and the target date
 * @output Full-screen editorial newspaper page for one day
 * @pos View (Review System)
 * @description Renders a dedicated daily AI newspaper page based on lightweight Daily Review storage plus real timeline data resolved by log ID.
 * @updated 2026-11-22: Adopted the reference marginalia layout with a 62/38 two-column record grid, a full-day ruler, and category theme colors for all timing accents.
 * @updated 2026-07-21: Added shared semantic classes for dark-mode newspaper reading surfaces.
 * @updated 2026-06-13: Collapsed newspaper reply inputs behind a comment button and switched assistant labels to the active persona display name.
 * @updated 2026-06-13: Added per-annotation local comment threads with compact editorial reply inputs for AI follow-up discussion.
 * @updated 2026-05-16: Switched per-log metadata to shared timeline-style pills, kept only notes as body text, tightened typography, and rendered all real logs for the target day while preserving orphaned annotations whose source logs were later deleted.
 * @updated 2026-05-16: Added the first dedicated daily newspaper full-screen view inspired by the chronos-ai reference demo.
 */
import React, { useMemo, useState } from 'react';
import type { Category, DailyNewspaperCommentThread, DailyReview, Log, Scope, TodoItem } from '../types';
import { extractColorHex, normalizeHexColor } from '../utils/colorUtils';
import { getLocalDateStr, getLocalTimeStr } from '../utils/dateUtils';
import { formatDuration } from '../utils/reviewStatsUtils';
import { getParentTodo } from '../utils/todoHierarchyUtils';

interface DailyNewspaperViewProps {
  review: DailyReview;
  date: Date;
  logs: Log[];
  categories: Category[];
  todos: TodoItem[];
  scopes: Scope[];
  assistantDisplayName?: string;
  onSubmitAnnotationReply?: (logId: string, content: string) => Promise<void>;
}

interface TimelineRow {
  logId: string;
  log: Log | null;
}

const FALLBACK_TAG_COLORS = ['#4F6C84', '#A47950', '#6C876A', '#AC6B62', '#866F8D', '#5D8684', '#7A8998', '#8A8378'];
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const stableColorIndex = (value: string): number => {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash) + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash) % FALLBACK_TAG_COLORS.length;
};

const resolveCategoryColor = (category?: Category): string => {
  const storedColor = category?.themeColor?.trim();
  if (!storedColor) {
    return FALLBACK_TAG_COLORS[stableColorIndex(category?.id || category?.name || 'unknown')];
  }

  const normalizedHex = normalizeHexColor(storedColor);
  if (normalizedHex) {
    return normalizedHex;
  }

  const prefix = /(?:^|\s)bg-/.test(storedColor) ? 'bg' : 'text';
  const resolved = extractColorHex(storedColor, prefix, false);
  if (HEX_COLOR_PATTERN.test(resolved)) {
    return resolved;
  }

  return FALLBACK_TAG_COLORS[stableColorIndex(category?.id || category?.name || 'unknown')];
};

const getDayOfYear = (date: Date): number => {
  const yearStart = new Date(date.getFullYear(), 0, 1);
  const currentDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((currentDay.getTime() - yearStart.getTime()) / 86400000) + 1;
};

const formatDateLabel = (date: Date): string => {
  const datePart = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(date);
  const weekdayPart = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(date);
  return `${datePart} ${weekdayPart}`;
};

const formatCommentTime = (timestamp: number): string => (
  new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(timestamp))
);

export const DailyNewspaperView: React.FC<DailyNewspaperViewProps> = ({
  review,
  date,
  logs,
  categories,
  todos,
  scopes,
  assistantDisplayName = '小报',
  onSubmitAnnotationReply
}) => {
  const newspaper = review.aiNewspaper;
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [openReplyLogIds, setOpenReplyLogIds] = useState<Record<string, boolean>>({});
  const [collapsedThreadIds, setCollapsedThreadIds] = useState<Record<string, boolean>>({});
  const [submittingLogId, setSubmittingLogId] = useState<string | null>(null);

  const categoryById = useMemo(() => (
    new Map(categories.map((category) => [category.id, category]))
  ), [categories]);

  const activityMap = useMemo(() => (
    new Map(
      categories.flatMap((category) => category.activities.map((activity) => [activity.id, activity] as const))
    )
  ), [categories]);

  const dayStartMs = useMemo(() => {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    return start.getTime();
  }, [date]);

  const timelineRows = useMemo<TimelineRow[]>(() => {
    if (!newspaper) {
      return [];
    }

    const targetDate = getLocalDateStr(date);
    const logMap = new Map(logs.map((log) => [log.id, log]));
    const dayLogs = logs
      .filter((log) => (
        getLocalDateStr(new Date(log.startTime)) === targetDate
        || getLocalDateStr(new Date(log.endTime)) === targetDate
      ))
      .sort((left, right) => left.startTime - right.startTime);
    const renderedLogIds = new Set(dayLogs.map((log) => log.id));
    const orphanedAnnotationRows = newspaper.annotations
      .filter((annotation) => !renderedLogIds.has(annotation.logId))
      .map((annotation) => ({
        logId: annotation.logId,
        log: logMap.get(annotation.logId) || null
      }));

    return [
      ...dayLogs.map((log) => ({ logId: log.id, log })),
      ...orphanedAnnotationRows
    ];
  }, [date, logs, newspaper]);

  const annotationMap = useMemo(() => (
    new Map(
      (newspaper?.annotations || []).map((annotation) => [annotation.logId, annotation.comment])
    )
  ), [newspaper]);

  const commentThreadMap = useMemo(() => (
    new Map(
      (newspaper?.commentThreads || []).map((thread) => [thread.logId, thread])
    )
  ), [newspaper]);

  const dayLogs = useMemo(() => (
    timelineRows.map((row) => row.log).filter((log): log is Log => Boolean(log))
  ), [timelineRows]);

  const issueLabel = useMemo(() => {
    const totalSeconds = dayLogs.reduce((sum, log) => sum + log.duration, 0);
    return `第 ${getDayOfYear(date)} 期 · 记录 ${dayLogs.length} 段 · 共 ${formatDuration(totalSeconds)}`;
  }, [date, dayLogs]);

  const toDayMinute = (timestamp: number): number => (
    Math.max(0, Math.min(1440, (timestamp - dayStartMs) / 60000))
  );

  const handleSubmitReply = async (logId: string) => {
    const draft = (replyDrafts[logId] || '').trim();
    if (!draft || !onSubmitAnnotationReply || submittingLogId) {
      return;
    }

    setSubmittingLogId(logId);
    try {
      await onSubmitAnnotationReply(logId, draft);
      setReplyDrafts((previousDrafts) => ({
        ...previousDrafts,
        [logId]: ''
      }));
      setOpenReplyLogIds((previousOpenIds) => ({
        ...previousOpenIds,
        [logId]: false
      }));
    } finally {
      setSubmittingLogId(null);
    }
  };

  if (!newspaper) {
    return (
      <div className="newspaper-view flex h-full items-center justify-center bg-[#EFECE6] px-6">
        <div className="max-w-md text-center text-sm leading-7 text-stone-500">
          这一天还没有生成 AI 小报。
        </div>
      </div>
    );
  }

  return (
    <div className="newspaper-view h-full overflow-y-auto bg-[#EFECE6]">
      <div className="newspaper-paper mx-auto min-h-full w-full max-w-[760px] bg-[#FFFEFB] px-[22px] pb-9 pt-7 shadow-[0_4px_24px_rgba(35,33,31,0.045)] sm:px-[54px] sm:pb-[56px] sm:pt-[48px]">
        <header>
          <div className="border-t-2 border-[#23211F] pt-[3px]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border-y border-[#23211F] py-2 text-[11.5px] text-[#8A847C]">
              <span>{formatDateLabel(date)}</span>
              <span className="font-mono tabular-nums tracking-[-0.02em]">{issueLabel}</span>
            </div>
          </div>

          <h1 className="mb-[14px] mt-[22px] font-serif text-[24px] font-bold leading-[1.28] tracking-[0.03em] text-[#23211F] sm:text-[31px]">
            {newspaper.title}
          </h1>
          <p className="m-0 text-justify font-serif text-[14px] leading-[1.9] text-[#524E49]">
            {newspaper.overallComment}
          </p>

          <div className="mt-[22px] border-b border-stone-300 pb-4">
            <div className="relative h-[3px] w-full bg-stone-200">
              {timelineRows.map((row) => {
                if (!row.log) {
                  return null;
                }
                const category = categoryById.get(row.log.categoryId);
                const startMinute = toDayMinute(row.log.startTime);
                const endMinute = toDayMinute(row.log.endTime);
                const width = Math.max(0, endMinute - startMinute);
                const activityName = activityMap.get(row.log.activityId)?.name || row.log.title || '未命名记录';

                return (
                  <span
                    key={row.logId}
                    className="absolute top-0 h-full"
                    style={{
                      left: `${(startMinute / 1440) * 100}%`,
                      width: `${(width / 1440) * 100}%`,
                      backgroundColor: resolveCategoryColor(category)
                    }}
                    title={`${activityName} · ${getLocalTimeStr(new Date(row.log.startTime))}–${getLocalTimeStr(new Date(row.log.endTime))} · ${formatDuration(row.log.duration)}`}
                  />
                );
              })}
            </div>
            <div className="mt-[5px] flex justify-between font-mono text-[10px] tabular-nums text-[#B4AEA5]">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>24</span>
            </div>
          </div>
        </header>

        <section className="mt-2">
          {timelineRows.length === 0 ? (
            <div className="py-10 text-sm leading-7 text-stone-500">
              这一天的小报已经存在，但当前没有可渲染的时间轴内容。
            </div>
          ) : (
            timelineRows.map((row) => {
              const log = row.log;
              const comment = annotationMap.get(row.logId) || '';
              const thread: DailyNewspaperCommentThread | undefined = commentThreadMap.get(row.logId);
              const messages = thread?.messages || [];
              const isThreadCollapsed = Boolean(collapsedThreadIds[row.logId]);
              const isComposerOpen = Boolean(openReplyLogIds[row.logId]);
              const isSubmitting = submittingLogId === row.logId;
              const category = log ? categoryById.get(log.categoryId) : undefined;
              const activity = log ? activityMap.get(log.activityId) : undefined;
              const linkedTodo = log?.linkedTodoId
                ? todos.find((item) => item.id === log.linkedTodoId)
                : undefined;
              const parentTodo = linkedTodo ? getParentTodo(todos, linkedTodo) : null;
              const todoLabel = linkedTodo
                ? (parentTodo ? `${linkedTodo.title} @${parentTodo.title}` : linkedTodo.title)
                : null;
              const scopeNames = Array.isArray(log?.scopeIds)
                ? log.scopeIds
                  .map((scopeId) => scopes.find((item) => item.id === scopeId)?.name || '')
                  .filter(Boolean)
                : [];
              const categoryColor = resolveCategoryColor(category);
              const minutes = log ? log.duration / 60 : 0;
              const barHeight = log ? Math.min(60, Math.max(18, Math.round(minutes * 0.34))) : 18;
              const hasAside = Boolean(comment) || messages.length > 0 || isComposerOpen;

              return (
                <div
                  key={row.logId}
                  className="grid grid-cols-1 gap-2.5 border-b border-stone-200 py-4 last:border-b-0 sm:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] sm:gap-7"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-[3px] w-[2.5px] shrink-0 rounded-[1px]"
                      style={{ height: `${barHeight}px`, backgroundColor: categoryColor }}
                    />

                    <div className="min-w-0 flex-1">
                      {log ? (
                        <>
                          <div className="flex flex-wrap items-baseline gap-x-2 text-[11.5px] leading-snug text-[#8A847C]">
                            <span className="font-mono tabular-nums">
                              {getLocalTimeStr(new Date(log.startTime))}–{getLocalTimeStr(new Date(log.endTime))}
                            </span>
                            <span className="font-mono tabular-nums">· {formatDuration(log.duration)}</span>
                            {category && <span>{category.name}</span>}
                          </div>
                          <h2 className="mt-1 font-serif text-[16px] font-semibold leading-snug text-[#23211F]">
                            {activity?.name || log.title || '未命名记录'}
                          </h2>
                          {log.note && (
                            <p className="mb-0 mt-1.5 font-serif text-[13.5px] leading-[1.78] text-[#524E49]">
                              {log.note}
                            </p>
                          )}
                          {(todoLabel || scopeNames.length > 0) && (
                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#A49E94]">
                              {todoLabel && <span className="max-w-full truncate">@{todoLabel}</span>}
                              {scopeNames.length > 0 && (
                                <span className="max-w-full truncate">%{scopeNames.join(' / ')}</span>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="text-[11.5px] leading-snug text-[#8A847C]">原记录已不存在</div>
                          <h2 className="mt-1 font-serif text-[16px] font-semibold leading-snug text-[#23211F]">
                            这条批注对应的时间记录已经被删除
                          </h2>
                        </>
                      )}
                    </div>
                  </div>

                  <aside
                    className={hasAside
                      ? 'ml-3.5 min-w-0 border-l-[1.5px] border-[rgba(74,91,100,0.25)] pl-3 sm:ml-0 sm:border-l sm:border-stone-200 sm:pl-4'
                      : 'hidden min-w-0 sm:block sm:border-l sm:border-transparent sm:pl-4'}
                  >
                    {comment && (
                      <p className="m-0 font-serif text-[13px] leading-[1.75] text-[#4A5B64]">
                        <span className="mr-1 text-[#8E9BA2]">—</span>
                        {comment}
                      </p>
                    )}

                    {messages.length > 0 && !isThreadCollapsed && (
                      <div className="mt-2.5 space-y-1.5 border-t border-black/[0.06] pt-2">
                        {messages.map((message) => (
                          <div
                            key={message.id}
                            className={`text-[12.5px] leading-[1.68] ${
                              message.role === 'user' ? 'text-[#2E2B28]' : 'text-[#4A5B64]'
                            }`}
                          >
                            <span className={`mr-1.5 font-sans text-[10.5px] font-semibold ${
                              message.role === 'user' ? 'text-[#23211F]' : 'text-[#768790]'
                            }`}>
                              {message.role === 'user' ? '我：' : `${assistantDisplayName}：`}
                            </span>
                            {message.content}
                            <span className="ml-1.5 font-mono text-[9.5px] text-[#B8AFA5]">
                              {formatCommentTime(message.createdAt)}
                            </span>
                          </div>
                        ))}
                        {isSubmitting && (
                          <div className="text-[12px] text-[#8B98A0]">{assistantDisplayName} 正在写边注…</div>
                        )}
                      </div>
                    )}

                    {isSubmitting && messages.length === 0 && (
                      <div className="mt-2 text-[12px] text-[#8B98A0]">{assistantDisplayName} 正在写边注…</div>
                    )}

                    {(comment || messages.length > 0) && (
                      <div className="mt-2 flex items-center gap-3.5">
                        {comment && !isComposerOpen && (
                          <button
                            type="button"
                            onClick={() => setOpenReplyLogIds((previousOpenIds) => ({
                              ...previousOpenIds,
                              [row.logId]: true
                            }))}
                            className="font-sans text-[11.5px] text-[#8A847C] transition-colors hover:text-[#23211F]"
                          >
                            回复
                          </button>
                        )}
                        {messages.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCollapsedThreadIds((previousIds) => ({
                              ...previousIds,
                              [row.logId]: !previousIds[row.logId]
                            }))}
                            className="font-sans text-[11.5px] text-[#8A847C] transition-colors hover:text-[#23211F]"
                          >
                            {isThreadCollapsed ? `展开 (${messages.length})` : '收起'}
                          </button>
                        )}
                      </div>
                    )}

                    {isComposerOpen && (
                      <form
                        className="mt-2.5 flex items-end gap-2.5 pb-0.5"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleSubmitReply(row.logId);
                        }}
                      >
                        <input
                          type="text"
                          value={replyDrafts[row.logId] || ''}
                          onChange={(event) => setReplyDrafts((previousDrafts) => ({
                            ...previousDrafts,
                            [row.logId]: event.target.value
                          }))}
                          placeholder="继续聊聊这段记录…"
                          autoComplete="off"
                          disabled={isSubmitting}
                          autoFocus
                          className="min-w-0 flex-1 border-0 border-b border-stone-300 bg-transparent px-0 py-1 font-serif text-[13px] leading-[1.5] text-[#23211F] outline-none transition-colors placeholder:text-[#B4AEA5] focus:border-[#23211F]"
                        />
                        <button
                          type="submit"
                          disabled={!replyDrafts[row.logId]?.trim() || isSubmitting}
                          className="shrink-0 pb-1.5 font-sans text-[12px] font-medium text-[#524E49] transition-colors hover:text-[#23211F] disabled:text-[#C2BCB2]"
                        >
                          发送
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenReplyLogIds((previousOpenIds) => ({
                            ...previousOpenIds,
                            [row.logId]: false
                          }))}
                          className="shrink-0 pb-1.5 font-sans text-[11.5px] text-[#8A847C] transition-colors hover:text-[#23211F]"
                        >
                          取消
                        </button>
                      </form>
                    )}
                  </aside>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
};

export default DailyNewspaperView;

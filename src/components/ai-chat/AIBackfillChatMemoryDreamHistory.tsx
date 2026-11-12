/** @file AIBackfillChatMemoryDreamHistory.tsx @input Actual organizer runs @output Change history and guarded undo @updated 2026-11-12 */
import React from 'react';
import type { MemoryDreamRun } from '../../types/assistantMemory';
import { memoryControlClass } from './AIBackfillChatMemoryEntryEditor';
import { buildMemoryChangeSections } from '../../utils/assistantMemoryDisplay';
export function AIBackfillChatMemoryDreamHistory({ runs, onRevert }: { runs: MemoryDreamRun[]; onRevert: (id: string) => void }) {
  return <details className="border-t border-stone-200 py-4"><summary className="cursor-pointer text-sm">记忆整理记录 · {runs.length}</summary>
    <div className="mt-4 divide-y divide-stone-200">{!runs.length ? <p className="py-3 text-sm opacity-60">暂无整理记录</p> : runs.map(run => <article key={run.id} className="py-4 text-sm">
      <div className="flex items-center justify-between gap-3"><time className="text-xs opacity-60">{new Date(run.startedAt).toLocaleString()}</time><span>{({ completed: '已整理', no_evidence: '暂无新材料', failed: '整理失败', disabled: '记忆已关闭', busy: '整理中' })[run.status]}</span></div>
      {buildMemoryChangeSections({ changes: run.changes, conflicts: [], epoch: run.libraryEpoch || '' }).map(section => <section key={section.label} className="mt-4 border-l border-stone-300 pl-3"><h4 className="font-semibold">{section.label}</h4>{section.items.map((item, i) => <p key={i} className="mt-2 whitespace-pre-wrap break-words leading-6">{item}</p>)}</section>)}
      {run.conflicts.length > 0 && <p className="mt-2 opacity-60">{run.conflicts.join('；')}</p>}
      {run.error && <p role="alert" className="mt-2">{run.error}</p>}
      {run.changes.length > 0 && !run.revertedAt && <button className={`${memoryControlClass} mt-3`} onClick={() => onRevert(run.id)}>撤回本次整理</button>}
      {run.revertedAt && <p className="mt-2 opacity-60">已撤回</p>}
    </article>)}</div>
  </details>;
}

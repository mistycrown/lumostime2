/** @file AIBackfillChatMemoryDreamHistory.tsx @input Actual organizer runs @output Change history and guarded undo @updated 2026-11-10 */
import React from 'react';
import type { MemoryDreamRun } from '../../types/assistantMemory';
import { memoryControlClass } from './AIBackfillChatMemoryEntryEditor';
export function AIBackfillChatMemoryDreamHistory({ runs, onRevert }: { runs: MemoryDreamRun[]; onRevert: (id: string) => void }) {
  return <details className="border-t border-stone-200 py-4"><summary className="cursor-pointer text-sm">整理记录 · {runs.length}</summary>
    <div className="mt-4 divide-y divide-stone-200">{!runs.length ? <p className="py-3 text-sm opacity-60">暂无整理记录</p> : runs.map(run => <article key={run.id} className="py-4 text-sm">
      <div className="flex items-center justify-between gap-3"><time className="text-xs opacity-60">{new Date(run.startedAt).toLocaleString()}</time><span>{({ completed: '已整理', no_evidence: '暂无新材料', failed: '整理失败', disabled: '记忆已关闭', busy: '整理中' })[run.status]}</span></div>
      {run.changes.map((change, i) => <p key={i} className="mt-3 whitespace-pre-wrap break-words leading-6"><span className="mr-2 opacity-60">{change.after.deletedAt ? '删除' : change.before ? '修改' : '新增'}</span>{change.after.content}</p>)}
      {run.conflicts.length > 0 && <p className="mt-2 opacity-60">{run.conflicts.join('；')}</p>}
      {run.error && <p role="alert" className="mt-2">{run.error}</p>}
      {run.changes.length > 0 && !run.revertedAt && <button className={`${memoryControlClass} mt-3`} onClick={() => onRevert(run.id)}>撤回本次整理</button>}
      {run.revertedAt && <p className="mt-2 opacity-60">已撤回</p>}
    </article>)}</div>
  </details>;
}

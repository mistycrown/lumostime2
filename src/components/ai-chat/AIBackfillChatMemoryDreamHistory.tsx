/** @file AIBackfillChatMemoryDreamHistory.tsx @input Actual organizer runs @output Change history and guarded undo @updated 2026-11-12 @updated 2026-11-22: Opens stored organizer requests in the shared debug viewer. */
import React, { useState } from 'react';
import type { MemoryDreamRun } from '../../types/assistantMemory';
import { memoryControlClass } from './AIBackfillChatMemoryEntryEditor';
import { buildMemoryChangeSections } from '../../utils/assistantMemoryDisplay';
import type { DebugViewerState } from './AIBackfillChatShared';
export function AIBackfillChatMemoryDreamHistory({ runs, onRevert, onClear, debugMode = false, onOpenDebug }: { runs: MemoryDreamRun[]; onRevert: (id: string) => void; onClear: () => void; debugMode?: boolean; onOpenDebug?: (viewer: DebugViewerState) => void }) {
  const [clearConfirm, setClearConfirm] = useState(false);
  return <details className="border-t border-stone-200 py-4"><summary className="cursor-pointer text-sm">记忆整理记录 · {runs.length}</summary>
    {runs.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">{clearConfirm ? <><span>清空整理记录？</span><button className={memoryControlClass} onClick={() => { onClear(); setClearConfirm(false); }}>确认清空记录</button><button className={memoryControlClass} onClick={() => setClearConfirm(false)}>取消</button></> : <button className={memoryControlClass} onClick={() => setClearConfirm(true)}>清空记录</button>}</div>}
    <div className="mt-4 divide-y divide-stone-200">{!runs.length ? <p className="py-3 text-sm opacity-60">暂无整理记录</p> : runs.map((run, index) => <details key={run.id} className="py-4 text-sm" data-memory-run={run.id}>
      <summary className="cursor-pointer"><time className="text-xs opacity-60">{new Date(run.startedAt).toLocaleString()}</time><span className="ml-3">{({ completed: '已整理', no_evidence: '暂无新材料', failed: '整理失败', disabled: '记忆已关闭', busy: '整理中' })[run.status]} · {run.changes.length} 项变更</span></summary>
      {buildMemoryChangeSections({ changes: run.changes, conflicts: [], epoch: run.libraryEpoch || '' }).map(section => <section key={section.label} className="mt-4 border-l border-stone-300 pl-3"><h4 className="font-semibold">{section.label}</h4>{section.items.map((item, i) => <p key={i} className="mt-2 whitespace-pre-wrap break-words leading-6">{item}</p>)}</section>)}
      {run.conflicts.length > 0 && <p className="mt-2 opacity-60">{run.conflicts.join('；')}</p>}
      {run.error && <p role="alert" className="mt-2">{run.error}</p>}
      {debugMode && onOpenDebug && Boolean(run.debugExchanges?.length) && <button type="button" className={`${memoryControlClass} mt-3`} onClick={() => onOpenDebug({
        title: '记忆整理调试',
        sections: (run.debugExchanges || []).map((exchange, index) => ({ label: `记忆整理 · 第 ${index + 1} 批模型调用`, exchange }))
      })}>查看调试</button>}
      {index === 0 && run.undoAvailable && !run.revertedAt && <button className={`${memoryControlClass} mt-3`} onClick={() => onRevert(run.id)}>撤回本次整理</button>}
      {run.revertedAt && <p className="mt-2 opacity-60">已撤回</p>}
    </details>)}</div>
  </details>;
}

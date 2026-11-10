/** @file assistantMemoryDisplay.ts @input Actual change result @output User-visible successful changes and conflicts @updated 2026-11-10 */
import type { MemoryApplyResult } from '../types/assistantMemory';
export function buildMemoryChangeSections(result: MemoryApplyResult): { label: string; items: string[] }[] {
  return [
    ...result.changes.map(change => ({ label: change.after.deletedAt ? '删除记忆' : change.before ? '修改记忆' : '新增记忆', items: [change.after.content] })),
    ...(result.conflicts.length ? [{ label: '未应用的记忆修改', items: result.conflicts }] : [])
  ];
}

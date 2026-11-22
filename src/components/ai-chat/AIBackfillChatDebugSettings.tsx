/**
 * @file AIBackfillChatDebugSettings.tsx
 * @input Debug capture preference and cache-clear callback
 * @output Visible capture switch and independent cache cleanup
 * @pos Component Support (AI Diagnostics)
 * @updated 2026-11-22: Confirms cleanup and reports the cleared diagnostic-record count.
 */
import { useState } from 'react';

export function AIBackfillChatDebugSettings({ enabled, onChange, onClear }: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  onClear: () => Promise<number>;
}) {
  const [clearing, setClearing] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  return <section className="space-y-4 border-y border-stone-200 py-4">
    <div className="flex items-center justify-between gap-4 text-sm">
      <span>AI 调试模式</span>
      <button type="button" role="switch" aria-checked={enabled} onClick={() => onChange(!enabled)}
        className="px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400">{enabled ? '已开启' : '已关闭'}</button>
    </div>
    {confirmClear ? <div className="flex flex-wrap items-center gap-3 text-xs">
      <span>清理所有请求调试快照？</span>
      <button type="button" disabled={clearing} className="py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400 disabled:opacity-50"
      onClick={async () => {
        setClearing(true); setNotice(''); setError('');
        try { const count = await onClear(); setNotice(`已清理 ${count} 条调试记录`); }
        catch (error) { setError(error instanceof Error ? error.message : '清理失败'); }
        finally { setClearing(false); setConfirmClear(false); }
      }}>{clearing ? '正在清理' : '确认清理'}</button>
      <button type="button" disabled={clearing} className="py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400 disabled:opacity-50" onClick={() => setConfirmClear(false)}>取消</button>
    </div> : <button type="button" className="py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"
      onClick={() => { setNotice(''); setError(''); setConfirmClear(true); }}>清理调试缓存</button>}
    {notice && <p role="status" className="text-xs">{notice}</p>}
    {error && <p role="alert" className="text-xs">{error}</p>}
  </section>;
}

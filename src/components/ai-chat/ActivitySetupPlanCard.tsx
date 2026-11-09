/**
 * @file ActivitySetupPlanCard.tsx
 * @input A locally persisted plan id and confirmed business commands
 * @output Editorial change preview with explicit confirm/cancel/retry/undo controls
 * @pos Component (Settings Assistant Skills)
 * @updated 2026-11-08: Loads durable plan state and never executes changes from model text.
 */
import { useEffect, useState } from 'react';
import type { createActivitySetupCommands } from '../../services/activitySetupCommands';
import type { ActivitySetupPlan } from '../../types/activitySetup';
import { IconRenderer } from '../IconRenderer';
import { ICON_LABELS, type UIIconType } from '../../services/uiIconService';

export function ActivitySetupPlanCard({ planId, commands }: { planId: string; commands: ReturnType<typeof createActivitySetupCommands> }) {
  const [plan, setPlan] = useState<ActivitySetupPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let current = true;
    commands.load(planId).then((value) => { if (current) { setPlan(value); setError(''); } })
      .catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : '方案读取失败。'); });
    return () => { current = false; };
  }, [commands, planId]);

  const act = async (type: 'confirm' | 'cancel' | 'undo') => {
    if (busy || !plan) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (type === 'cancel') {
        setPlan(await commands.cancel(plan.id)); setNotice('已取消，未修改应用数据。');
      } else {
        const result = await commands[type](plan.id);
        setPlan(result.plan); setNotice(result.message);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '设置失败，请重试。');
    } finally { setBusy(false); }
  };
  if (!plan) return <div role="status" className="mt-3 text-sm text-stone-500">{error || '正在读取方案。'}</div>;
  const buttonClass = 'rounded-md border border-stone-300 px-3 py-2 text-xs text-inherit disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';
  const status = { pending: '待确认', core_saved: '部分保存', applied: '设置完成', cancelled: '已取消', undo_core_saved: '部分撤销', undone: '已撤销' }[plan.status];
  return <section className="mt-4 border-t border-stone-200 pt-4" aria-label="活动与关联方案">
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-semibold">{plan.title}</h3><span role="status" className="shrink-0 text-xs text-stone-500">{status}</span>
    </div>
    <div className="max-h-[50vh] overflow-y-auto divide-y divide-stone-200">
      {plan.summary.map((item, index) => <div key={`${item.label}-${index}`} className="flex items-start gap-2 break-words py-2.5 text-sm">
        <IconRenderer icon={item.icon} uiIcon={item.uiIcon} size={18} className="shrink-0" />
        <div className="min-w-0 flex-1"><span>{item.label}</span><span className="ml-2 text-xs text-stone-500">{item.icon} · {ICON_LABELS[item.uiIcon.slice(3) as UIIconType]}</span>{item.detail && <div className="mt-1 break-words text-xs text-stone-500">{item.detail}</div>}</div>
        <span className="shrink-0 text-xs text-stone-500">{item.action === 'create' ? '新增' : '修改'}</span>
      </div>)}
    </div>
    {(error || notice) && <p role={error ? 'alert' : 'status'} className="my-3 text-sm">{error || notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {plan.status === 'pending' && <><button type="button" disabled={busy} className={buttonClass} onClick={() => void act('confirm')}>{busy ? '正在设置' : '确认并设置'}</button><button type="button" disabled={busy} className={buttonClass} onClick={() => void act('cancel')}>取消方案</button></>}
      {plan.status === 'core_saved' && <button type="button" disabled={busy} className={buttonClass} onClick={() => void act('confirm')}>重试完成设置</button>}
      {['applied', 'core_saved', 'undo_core_saved'].includes(plan.status) && <button type="button" disabled={busy} className={buttonClass} onClick={() => void act('undo')}>{plan.status === 'undo_core_saved' ? '重试完成撤销' : '撤销本方案'}</button>}
    </div>
  </section>;
}

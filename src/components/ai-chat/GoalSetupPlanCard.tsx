/**
 * @file GoalSetupPlanCard.tsx
 * @input Local goal-plan ID and business command adapter
 * @output Full goal hierarchy preview with explicit save/cancel/undo controls
 * @pos Component (Settings Assistant Skills)
 */
import { useEffect, useRef, useState } from 'react';
import type { createGoalSetupCommands } from '../../services/goalSetupCommands';
import type { GoalSetupPlan } from '../../types/goalSetup';
import { GoalSetupSystemPreview } from './GoalSetupSystemPreview';

export function GoalSetupPlanCard({ planId, commands }: { planId: string; commands: ReturnType<typeof createGoalSetupCommands> }) {
  const [plan, setPlan] = useState<GoalSetupPlan | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const lock = useRef(false);
  useEffect(() => {
    let current = true;
    commands.load(planId).then((value) => { if (current) { setPlan(value); setError(''); } })
      .catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : '目标方案读取失败。'); });
    return () => { current = false; };
  }, [commands, planId]);
  const act = async (action: 'confirm' | 'cancel' | 'undo') => {
    if (!plan || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      if (action === 'cancel') { setPlan(await commands.cancel(plan.id)); setNotice('已取消，目标未改变。'); }
      else { const result = await commands[action](plan.id); setPlan(result.plan); setNotice(result.message); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : '目标方案操作失败，请重新核对。'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!plan) return <div role="status" className="mt-3 text-sm text-stone-500">{error || '正在读取目标方案。'}</div>;
  const button = 'rounded-md border border-stone-300 px-3 py-2 text-xs text-inherit disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';
  const status = { pending: '待确认', applied: '目标设置完成', cancelled: '已取消', undone: '目标方案已撤销' }[plan.status];
  return <section className="mt-4 border-t border-stone-200 pt-4" aria-label="目标拆解方案">
    <div className="mb-3 flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold">{plan.title}</h3><span role="status" className="shrink-0 text-xs text-stone-500">{status}</span></div>
    <GoalSetupSystemPreview preview={plan.preview} />
    {(error || notice) && <p role={error ? 'alert' : 'status'} className="my-3 text-sm">{error || notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {plan.status === 'pending' && <><button type="button" disabled={busy} className={button} onClick={() => void act('confirm')}>{busy ? '正在保存' : '确认并设置'}</button><button type="button" disabled={busy} className={button} onClick={() => void act('cancel')}>取消方案</button></>}
      {plan.status === 'applied' && <button type="button" disabled={busy} className={button} onClick={() => void act('undo')}>撤销本方案</button>}
    </div>
  </section>;
}

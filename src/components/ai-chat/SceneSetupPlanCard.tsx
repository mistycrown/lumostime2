/**
 * @file SceneSetupPlanCard.tsx
 * @input Local time-block plan id and explicit scene business commands
 * @output Scene/time/card/switching preview with confirmation, recovery and undo
 * @pos Component (Settings Assistant Skills)
 * @updated 2026-11-09: Renders durable scene operation status without executing model instructions.
 */
import { useEffect, useRef, useState } from 'react';
import type { createSceneSetupCommands } from '../../services/sceneSetupCommands';
import type { SceneSetupPlan } from '../../types/sceneSetup';
import { IconRenderer } from '../IconRenderer';

export function SceneSetupPlanCard({ planId, commands }: { planId: string; commands: ReturnType<typeof createSceneSetupCommands> }) {
  const [plan, setPlan] = useState<SceneSetupPlan | null>(null);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  useEffect(() => {
    let current = true;
    commands.load(planId).then((value) => { if (current) { setPlan(value); setError(''); } }).catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : '场景方案读取失败。'); });
    return () => { current = false; };
  }, [commands, planId]);
  const act = async (type: 'confirm' | 'cancel' | 'undo') => {
    if (lock.current || !plan) return; lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      if (type === 'cancel') { setPlan(await commands.cancel(plan.id)); setNotice('已取消，场景未改变。'); }
      else { const result = await commands[type](plan.id); setPlan(result.plan); setNotice(result.message); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : '场景设置失败，请重试。'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!plan) return <div role="status" className="mt-3 text-sm text-stone-500">{error || '正在读取场景方案。'}</div>;
  const button = 'rounded-md border border-stone-300 px-3 py-2 text-xs text-inherit disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';
  const status = { pending: '待确认', saving: '待完成设置', applied: '场景设置完成', cancelled: '已取消', reverting: '待完成撤销', undone: '场景已撤销' }[plan.status];
  return <section aria-label="时间块场景方案" className="mt-4 border-t border-stone-200 pt-4">
    <div className="mb-3 flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold">{plan.title}</h3><span role="status" className="shrink-0 text-xs text-stone-500">{status}</span></div>
    <div className="max-h-[50vh] overflow-y-auto divide-y divide-stone-200">
      {plan.summary.map((item, index) => <div key={index} className="flex items-start gap-2 py-2.5 text-sm">
        {item.icon && <IconRenderer icon={item.icon} uiIcon={item.uiIcon} size={18} className="shrink-0" />}
        <div className="min-w-0 flex-1 break-words"><div>{item.label}</div><div className="mt-1 text-xs text-stone-500">{item.detail}</div></div>
      </div>)}
    </div>
    {plan.warnings.length > 0 && <ul className="mt-3 space-y-1 text-xs text-stone-500">{plan.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
    {(error || notice) && <p role={error ? 'alert' : 'status'} className="my-3 text-sm">{error || notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {plan.status === 'pending' && <><button type="button" className={button} disabled={busy} onClick={() => void act('confirm')}>{busy ? '正在设置' : '确认场景设置'}</button><button type="button" className={button} disabled={busy} onClick={() => void act('cancel')}>取消场景方案</button></>}
      {plan.status === 'saving' && <button type="button" className={button} disabled={busy} onClick={() => void act('confirm')}>重试场景设置</button>}
      {['saving', 'applied', 'reverting'].includes(plan.status) && <button type="button" className={button} disabled={busy} onClick={() => void act('undo')}>{plan.status === 'reverting' ? '重试场景撤销' : '撤销场景方案'}</button>}
    </div>
  </section>;
}

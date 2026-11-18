/**
 * @file AchievementSetupPlanCard.tsx
 * @updated 2026-11-18: Shows rule changes, removals and experience effects in the preview.
 * @input Local achievement rule plan and confirmed business operations
 * @output Full rule preview, historical recalculation notice and confirmation controls
 * @pos Component (Settings Assistant)
 */
import { useEffect, useRef, useState } from 'react';
import type { createAchievementSetupCommands } from '../../services/achievementSetupCommands';
import type { AchievementSetupPlan } from '../../types/achievementSetup';

const labels = { activity: '活动时长', scope: '领域时长', todoCategory: '待办完成', checkCategory: '日课完成', filterDuration: '筛选时长' } as const;
export function AchievementSetupPlanCard({ planId, commands }: { planId: string; commands: ReturnType<typeof createAchievementSetupCommands> }) {
  const [plan, setPlan] = useState<AchievementSetupPlan | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const lock = useRef(false);
  useEffect(() => { let live = true; commands.load(planId).then((value) => { if (live) setPlan(value); }).catch((reason) => { if (live) setError(reason instanceof Error ? reason.message : '规则方案读取失败。'); }); return () => { live = false; }; }, [commands, planId]);
  const act = async (type: 'confirm' | 'cancel' | 'undo') => {
    if (!plan || lock.current) return; lock.current = true; setBusy(true); setError(''); setNotice('');
    try { if (type === 'cancel') { setPlan(await commands.cancel(plan.id)); setNotice('已取消，规则未改变。'); } else { const result = await commands[type](plan.id); setPlan(result.plan); setNotice(result.message); } }
    catch (reason) { setError(reason instanceof Error ? reason.message : '规则设置失败。'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!plan) return <div role="status" className="mt-3 text-sm text-stone-500">{error || '正在读取成就规则方案。'}</div>;
  const status = { pending: '待确认', applied: '设置完成', cancelled: '已取消', undone: '已撤销' }[plan.status];
  const rules = showAll ? plan.preview : plan.preview.filter((rule) => rule.change);
  const button = 'rounded-md border border-stone-300 px-3 py-2 text-xs text-inherit disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-400';
  return <section aria-label="成就瓶规则方案" className="mt-4 border-t border-stone-200 pt-4">
    <div className="mb-3 flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold">{plan.title}</h3><span role="status" className="text-xs text-stone-500">{status}</span></div>
    <p className="mb-3 text-xs leading-5 text-stone-600">确认后会重新计算当前瓶的历史光点和成长快照，余额可能变化。</p>
    <div className="mb-1 flex items-baseline justify-between text-xs text-stone-500">
      <span>{showAll ? '全部规则' : '规则更改'}</span>
      <button type="button" aria-pressed={showAll} onClick={() => setShowAll(!showAll)} className="px-2 py-1 underline underline-offset-4">{showAll ? '仅看更改' : '展示全部'}</button>
    </div>
    <div className="max-h-[52vh] divide-y divide-stone-200 overflow-y-auto" data-achievement-setup-preview>
      {rules.map((rule) => <div className="py-2.5" key={rule.id}>
        <div className="flex items-baseline gap-2"><span className="min-w-0 flex-1 break-words text-sm">{rule.name}</span>{rule.change && <span className="rounded border border-stone-300 px-1.5 text-[10px]">{{ create: '新增', update: '修改', delete: '删除' }[rule.change]}</span>}</div>
        <div className="mt-1 break-words text-xs leading-5 text-stone-500">{labels[rule.targetType]} · {rule.targets.join('、') || rule.filterExpression || '未选择目标'} · 每 {rule.unitAmount} {['activity', 'scope', 'filterDuration'].includes(rule.targetType) ? '分钟' : '项'} {rule.effectType === 'earn' ? '+' : '−'}{rule.deltaPerUnit} 光点{rule.includeSubtasks ? ' · 包含子任务' : ''}{rule.useCheckStreakMultiplier ? ' · 连续日课加成' : ''}{!rule.enabled ? ' · 已停用' : ''}</div>
        {rule.attributeEffects?.map((effect) => <div className="mt-1 text-xs text-stone-500" key={effect.name}>{effect.name} {effect.direction === 'gain' ? '+' : '−'}{effect.expPerUnit} EXP</div>)}
        {rule.noteChanged && <div className="mt-1 text-xs text-stone-500">备注已调整</div>}
      </div>)}
    </div>
    {(error || notice) && <p role={error ? 'alert' : 'status'} className="my-3 text-sm">{error || notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">{plan.status === 'pending' && <><button type="button" disabled={busy} className={button} onClick={() => void act('confirm')}>确认并设置</button><button type="button" disabled={busy} className={button} onClick={() => void act('cancel')}>取消方案</button></>}{plan.status === 'applied' && <button type="button" disabled={busy} className={button} onClick={() => void act('undo')}>撤销本方案</button>}</div>
  </section>;
}

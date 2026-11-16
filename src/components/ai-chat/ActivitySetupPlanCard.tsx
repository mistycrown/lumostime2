/**
 * @file ActivitySetupPlanCard.tsx
 * @updated 2026-11-16: Requires a manual migration checkbox and previews history/filter impacts.
 * @updated 2026-11-15: Refreshes shared plans after explicit chat confirmation.
 * @updated 2026-11-09: Renders the complete system in four sections while retaining snapshots across action results.
 * @input A locally persisted plan id and confirmed business commands
 * @output Editorial change preview with explicit confirm/cancel/retry/undo controls
 * @pos Component (Settings Assistant Skills)
 * @updated 2026-11-08: Loads durable plan state and never executes changes from model text.
 */
import { useEffect, useState } from 'react';
import type { createActivitySetupCommands } from '../../services/activitySetupCommands';
import { ACTIVITY_SETUP_UPDATED_EVENT } from '../../services/activitySetupCommands';
import type { ActivitySetupPlan } from '../../types/activitySetup';
import { ActivitySetupSystemPreview } from './ActivitySetupSystemPreview';

export function ActivitySetupPlanCard({ planId, commands }: { planId: string; commands: ReturnType<typeof createActivitySetupCommands> }) {
  const [plan, setPlan] = useState<ActivitySetupPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [migrationConfirmed, setMigrationConfirmed] = useState(false);
  useEffect(() => {
    let current = true;
    setMigrationConfirmed(false);
    const refresh = () => { void commands.load(planId).then((value) => { if (current) { setPlan(value); setError(''); } })
      .catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : '方案读取失败。'); });
    };
    refresh();
    window.addEventListener(ACTIVITY_SETUP_UPDATED_EVENT, refresh);
    return () => { current = false; window.removeEventListener(ACTIVITY_SETUP_UPDATED_EVENT, refresh); };
  }, [commands, planId]);

  const act = async (type: 'confirm' | 'cancel' | 'undo') => {
    if (busy || !plan) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (type === 'cancel') {
        const cancelled = await commands.cancel(plan.id);
        setPlan({ ...cancelled, preview: cancelled.preview ?? plan.preview }); setNotice('已取消，未修改应用数据。');
      } else {
        const result = await commands[type](plan.id, { migrationConfirmed });
        setPlan({ ...result.plan, preview: result.plan.preview ?? plan.preview }); setNotice(result.message);
        setMigrationConfirmed(false);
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
    {plan.preview && <ActivitySetupSystemPreview preview={plan.preview} />}
    {plan.migrationReview && <div className="my-3 border-y border-stone-300/60 py-3" data-setup-migration>
      <p className="mb-2 text-sm font-semibold">需要迁移历史引用</p>
      <ul className="space-y-1 text-xs">{plan.migrationReview.operations.map((operation, index) => <li key={index}>{operation}</li>)}</ul>
      <div className="my-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">{plan.migrationReview.impacts.map((impact, index) => <span key={index}>{impact.label} {impact.count} 项</span>)}</div>
      <p className="text-xs text-stone-500">历史记录的内容和起止时间保留。分类及名称筛选会随方案迁移，合并后的统计按目标标签计算。</p>
      {plan.migrationReview.filters.length > 0 && <details className="mt-2 text-xs"><summary className="cursor-pointer">筛选规则变更（{plan.migrationReview.filters.length}）</summary>
        {plan.migrationReview.filters.map((filter, index) => <div key={index} className="mt-2 break-words"><div>{filter.before}</div><div>→ {filter.after}</div></div>)}
      </details>}
      {['pending', 'core_saved', 'applied', 'undo_core_saved'].includes(plan.status) && <label className="mt-3 flex items-start gap-2 text-xs">
        <input type="checkbox" checked={migrationConfirmed} onChange={(event) => setMigrationConfirmed(event.target.checked)} className="mt-0.5 accent-stone-600" />
        <span>{['applied', 'undo_core_saved'].includes(plan.status) ? '我确认撤销本方案及其历史迁移' : '我确认迁移历史记录与关联配置后应用'}</span>
      </label>}
    </div>}
    {(error || notice) && <p role={error ? 'alert' : 'status'} className="my-3 text-sm">{error || notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {plan.status === 'pending' && <><button type="button" disabled={busy || (!!plan.migrationReview && !migrationConfirmed)} className={buttonClass} onClick={() => void act('confirm')}>{busy ? '正在设置' : plan.migrationReview ? '确认迁移并设置' : '确认并设置'}</button><button type="button" disabled={busy} className={buttonClass} onClick={() => void act('cancel')}>取消方案</button></>}
      {plan.status === 'core_saved' && <button type="button" disabled={busy || (!!plan.migrationReview && !migrationConfirmed)} className={buttonClass} onClick={() => void act('confirm')}>重试完成设置</button>}
      {['applied', 'core_saved', 'undo_core_saved'].includes(plan.status) && <button type="button" disabled={busy || (!!plan.migrationReview && !migrationConfirmed)} className={buttonClass} onClick={() => void act('undo')}>{plan.status === 'undo_core_saved' ? '重试完成撤销' : '撤销本方案'}</button>}
    </div>
  </section>;
}

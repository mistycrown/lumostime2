/**
 * @file ScopeGoalList.tsx
 * @updated 2026-12-01: Labels current todo stages with no allocated quota.
 * @updated 2026-11-30: Shows current and archived goals in separate groups on domain details.
 * @input Migrated goal containers, scope ID and the complete evaluation context.
 * @output Responsive goal summaries for the goals overview and scope details.
 * @pos Component (Scope goals)
 * @updated 2026-11-25: Reworks goal summaries into a responsive dashboard with visualizations selected by item type.
 * @updated 2026-11-26: Adds domain-grouped goal titles, removes hover-only treatments, and keeps metric endpoint dots round.
 * @updated 2026-11-26: Replaces daily check-in cells with a compact adherence-rate bar in goal summaries.
 * @updated 2026-11-27: Keeps a single progress bar per goal and a single status for boolean milestones.
 * @updated 2026-11-27: Surfaces the current evaluated stage on goal summaries.
 * @updated 2026-11-27: Shows recent habit check-ins and places current stages after the overall visual.
 * @updated 2026-11-27: Fits recent habit days to each item column's available width.
 * @updated 2026-11-27: Spreads the available habit days across the full row.
 * @updated 2026-11-27: Shows the allocated habit target for the current phase.
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import type { GoalItem, GoalV2 } from '../types';
import { getGoalProgressColor } from '../utils/goalProgressColor';
import { evaluateGoal, type GoalEvaluation, type GoalEvaluationContext, type GoalItemEvaluation } from '../utils/goalEvaluation';
import { FeatureHint } from './FeatureHint';
import { IconRenderer } from './IconRenderer';
import { formatGoalHours, GoalLimitUsage, goalLimitBalance } from './GoalLimitUsage';
import { GOAL_CONTAINER_HINT, GOAL_GUIDE_TITLE } from '../constants/goalHints';

const statusLabels: Record<GoalV2['status'], string> = { active: '进行中', completed: '已达成', failed: '未完全达成', paused: '已暂停', archived: '已归档' };
const valueLabel = (item: GoalItem, value: number): string => {
  if (item.kind === 'log_metric') {
    if (item.metric.startsWith('duration_') || item.metric === 'duration_limit') return (value / 3600).toFixed(1) + ' h';
    const unit = item.metric === 'frequency_days' ? '天' : item.metric === 'record_count' ? '条' : item.attributeConfig?.unit || '';
    return Number(value.toFixed(1)) + unit;
  }
  return Number(value.toFixed(1)).toString();
};

const itemSummary = (item: GoalItem, result: GoalItemEvaluation): string => {
  if (item.kind === 'log_metric' && item.metric === 'duration_limit') {
    if (item.checkpoints?.length) return '综合进度 ' + result.progress.toFixed(1) + '%';
    const limit = result.target ?? item.targetValue;
    return valueLabel(item, result.current) + ' / ' + valueLabel(item, limit);
  }
  if (item.kind === 'log_metric') return valueLabel(item, result.current) + ' / ' + valueLabel(item, result.target ?? item.targetValue);
  if (item.kind === 'todo_project') return result.current + ' / ' + (result.target || 0) + ' 项完成';
  if (item.kind === 'habit_rate') return '累计 ' + result.current + ' / ' + (result.target || 0) + ' 次 · 保持 ' + (result.details.notStarted ? '—' : ((result.details.keepRate || 0) * 100).toFixed(0) + '%');
  return item.inputType === 'stages' ? result.current + ' / ' + (result.target || 0) + ' 个阶段' : item.isCompleted ? '已完成' : '待完成';
};

const MetricTrend: React.FC<{ item: Extract<GoalItem, { kind: 'log_metric' }>; result: GoalItemEvaluation; color: string }> = ({ item, result, color }) => {
  const buckets = result.details.buckets || [];
  if (!buckets.length) return null;
  const values = buckets.map((bucket) => bucket.value).reduce<number[]>((totals, value) => [...totals, value + (totals.at(-1) || 0)], []);
  const target = result.target ?? item.targetValue;
  const max = Math.max(1, target, ...values);
  const min = Math.min(0, ...values);
  const range = Math.max(1, max - min);
  const points = buckets.map((bucket, index) => ({
    x: buckets.length === 1 ? 120 : 4 + index * 232 / (buckets.length - 1),
    y: 34 - ((values[index] - min) / range) * 27
  }));
  const path = points.map((point, index) => (index ? 'L' : 'M') + point.x + ',' + point.y).join(' ');
  const area = path + ' L' + (points.at(-1)?.x || 236) + ',38 L' + (points[0]?.x || 4) + ',38 Z';
  const lastPoint = points.at(-1);
  const baseline = 34 - ((0 - min) / range) * 27;
  const targetY = 34 - ((target - min) / range) * 27;
  const pacePath = 'M4,' + baseline + ' L236,' + targetY;
  return <div className="mt-2">
    <div className="relative mt-1 h-10 w-full">
      <svg viewBox="0 0 240 42" preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible" role="img" aria-label={'周期内 ' + buckets.length + ' 段累计进度与目标节奏'}>
        <path d="M4 38 H236" fill="none" stroke="#e7e5e4" strokeWidth="1" />
        <path d={pacePath} fill="none" stroke="#a8a29e" strokeWidth="1.2" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={area} fill={color} opacity="0.12" />
        <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {lastPoint && <span aria-hidden="true" className="pointer-events-none absolute h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: lastPoint.x / 240 * 100 + '%', top: lastPoint.y / 42 * 100 + '%', backgroundColor: color }} />}
    </div>
    <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums text-stone-400"><span>{buckets[0]?.startDate.slice(5)}</span><span>{buckets.at(-1)?.startDate.slice(5)}</span></div>
  </div>;
};

const StageProgress: React.FC<{ title?: string; summary?: string; children?: React.ReactNode }> = ({ title, summary, children }) => (
  <div className="mt-2 space-y-1.5 text-xs">
    {title === undefined ? <p className="text-stone-600">暂无进行中的阶段</p> : <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="min-w-0 break-words font-medium text-stone-700">当前 · {title}</p>
        <p className="text-stone-600 tabular-nums">{summary}</p>
      </div>
      {children}
    </>}
  </div>
);

const StageBar: React.FC<{ progress: number; color: string }> = ({ progress, color }) => (
  <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-sm bg-stone-200">
    <div className="h-full" style={{ width: progress + '%', backgroundColor: color }} />
  </div>
);

const habitDayLabels = { completed: '已完成', missed: '未完成', unscheduled: '无需打卡' };
const habitCellSize = 18;
const habitCellGap = 4;

const RecentHabitDays: React.FC<{ result: GoalItemEvaluation; color: string }> = ({ result, color }) => {
  const stripRef = useRef<HTMLDivElement>(null);
  const [cellCount, setCellCount] = useState(1);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const update = (width: number) => setCellCount(Math.floor((width + habitCellGap) / (habitCellSize + habitCellGap)));
    update(strip.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => update(entry.contentRect.width));
    observer.observe(strip);
    return () => observer.disconnect();
  }, []);

  const days = result.details.habit?.getRecentDays(cellCount) ?? [];
  const first = days[0];
  const last = days.at(-1);
  return <div ref={stripRef} className={first && last ? 'mt-2 space-y-1.5' : undefined}>
    {first && last && <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs text-stone-600">
        <span>最近 {days.length} 天</span>
        <span className="tabular-nums">{first.date.slice(5)}{days.length > 1 && ' – ' + last.date.slice(5)}</span>
      </div>
      <ul role="list" aria-label="最近的日课完成情况" className="grid"
        style={{ gap: habitCellGap, gridTemplateColumns: 'repeat(' + days.length + ', minmax(0, 1fr))' }}>
        {days.map(({ date, status }) => <li key={date} className={'grid aspect-square max-h-7 w-full place-items-center rounded-sm ' + (status === 'unscheduled' ? 'border border-dashed border-stone-300' : status === 'missed' ? 'bg-stone-200' : '')}
          style={status === 'completed' ? { backgroundColor: color } : undefined}>
          <span className="sr-only">{date} {habitDayLabels[status]}</span>
          {status === 'completed' && <Check aria-hidden="true" className="h-3.5 w-3.5 text-stone-50 dark:text-stone-900" strokeWidth={2} />}
        </li>)}
      </ul>
    </>}
  </div>;
};

const MiniItemVisual: React.FC<{ item: GoalItem; result: GoalItemEvaluation; color: string }> = ({ item, result, color }) => {
  if (item.kind === 'log_metric' && item.metric === 'duration_limit') {
    if (item.checkpoints?.length) {
      const stage = result.details.stages?.find((entry) => entry.isCurrent);
      if (!stage) return <StageProgress />;
      const summary = '已用 ' + formatGoalHours(stage.used) + ' · ' + goalLimitBalance(stage.used, stage.targetValue);
      return <StageProgress title={stage.title} summary={summary}>
        <GoalLimitUsage used={stage.used} limit={stage.targetValue} color={color} />
      </StageProgress>;
    }
    const limit = result.target ?? item.targetValue;
    return <div className="mt-2 space-y-1">
      <GoalLimitUsage used={result.current} limit={limit} color={color} />
      <p className="text-right text-[11px] text-stone-600">{goalLimitBalance(result.current, limit)}</p>
    </div>;
  }
  if (item.kind === 'log_metric' || item.kind === 'todo_project') {
    const hasCheckpoints = item.checkpoints?.length && (item.kind === 'log_metric' || item.mode === 'filter_count');
    if (hasCheckpoints) {
      const stage = result.details.checkpoints?.find((entry) => entry.isCurrent);
      const summary = stage && (item.kind === 'todo_project'
        ? stage.targetValue === 0 ? '已完成 ' + stage.current + ' 项 · 无配额' : stage.current + ' / ' + stage.targetValue + ' 项'
        : valueLabel(item, stage.current) + ' / ' + valueLabel(item, stage.targetValue));
      return <>
        {item.kind === 'log_metric' && <MetricTrend item={item} result={result} color={color} />}
        <StageProgress title={stage?.title} summary={summary}>
          {stage && stage.targetValue !== 0 && <StageBar progress={stage.progress} color={color} />}
        </StageProgress>
      </>;
    }
    if (item.kind === 'log_metric') return <MetricTrend item={item} result={result} color={color} />;
    return <div className="mt-2"><StageBar progress={result.progress} color={color} /></div>;
  }
  if (item.kind === 'habit_rate') {
    const stage = result.details.habit?.phases.find((entry) => entry.status === 'current');
    const actual = stage?.rate == null ? '暂无计划' : '保持 ' + (stage.rate * 100).toFixed(0) + '%';
    const target = stage?.targetRate == null ? '' : ' · 目标 ' + Number((stage.targetRate * 100).toFixed(1)) + '%';
    return <>
      <RecentHabitDays result={result} color={color} />
      {item.phases?.length ? <StageProgress title={stage?.title} summary={actual + target}>
        {stage?.rate != null && <StageBar progress={stage.rate * 100} color={color} />}
      </StageProgress> : null}
    </>;
  }

  if (item.inputType === 'stages') {
    const stages = item.stages || [];
    const next = stages.find((stage) => !stage.isCompleted);
    return <div className="mt-2">
      <div className="flex h-2 gap-1" role="img" aria-label={item.title + '按权重划分的里程碑阶段'}>
        {stages.map((stage) => <span key={stage.id} className={'min-w-0 rounded-full' + (stage.isCompleted ? '' : ' bg-stone-100')} style={{ flex: stage.weight, backgroundColor: stage.isCompleted ? color : undefined }} />)}
      </div>
      {next && <p className="mt-1 break-words text-xs text-stone-700">下一步 · {next.title}</p>}
    </div>;
  }
  return null;
};

const goalStatus = (goal: GoalV2, evaluation: GoalEvaluation): string => goal.status === 'archived' && goal.outcomeBeforeArchive
  ? { completed: '已达成', failed: '未完全达成', abandoned: '主动放弃' }[goal.outcomeBeforeArchive]
  : statusLabels[evaluation.status];

const GoalSummary: React.FC<{ goal: GoalV2; evaluation: GoalEvaluation; onOpenGoal?: (goal: GoalV2) => void }> = ({ goal, evaluation, onOpenGoal }) => {
  const color = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
  const status = goalStatus(goal, evaluation);
  return <article className="min-w-0 border-t border-stone-200 bg-transparent px-3 py-3 sm:px-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><button type="button" onClick={() => onOpenGoal?.(goal)} className="flex min-w-0 items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-400"><span aria-hidden="true" className="w-[17px] shrink-0">◌</span><span className="truncate text-[15px] font-semibold tracking-tight text-stone-800">{goal.title}</span></button><p className="ml-[25px] mt-1 text-[10px] text-stone-400">{goal.endDate} <span className="mx-1">·</span>{status}</p></div>
      <div className="shrink-0 text-right"><p className="font-mono text-sm font-medium tabular-nums text-stone-700"><span className="sr-only">目标进度 </span>{evaluation.progress.toFixed(1)}%</p><p className="mt-0.5 text-[9px] text-stone-400">{goal.items.length} 项</p></div>
    </div>
    <div className="ml-[25px] mt-2 h-[3px] overflow-hidden rounded-full bg-stone-100" aria-hidden="true"><div className="h-full rounded-full" style={{ width: Math.min(100, evaluation.progress) + '%', backgroundColor: color }} /></div>
    <div className="ml-[25px] mt-2 divide-y divide-stone-100">{evaluation.items.map((result) => {
      const item = goal.items.find((candidate) => candidate.id === result.itemId);
      if (!item) return null;
      return <div key={result.itemId} className="py-2 first:pt-0 last:pb-0"><div className="flex items-baseline justify-between gap-3">{item.title !== goal.title && <span className="min-w-0 truncate text-[11px] text-stone-500">{item.title}</span>}<span className={'shrink-0 font-mono text-[10px] tabular-nums text-stone-500 ' + (item.title === goal.title ? 'ml-auto' : '')}>{itemSummary(item, result)}</span></div><MiniItemVisual item={item} result={result} color={color} /></div>;
    })}</div>
    {!goal.items.length && <p className="ml-[23px] mt-3 text-[11px] italic text-stone-400">尚未添加推进项</p>}
  </article>;
};

export const ScopeGoalList = ({ goals, scopeId, context, onOpenGoal, includeArchived = false }: {
  goals: GoalV2[];
  scopeId?: string;
  context: GoalEvaluationContext;
  onOpenGoal?: (goal: GoalV2) => void;
  includeArchived?: boolean;
}) => {
  const scopedGoals = goals.filter((goal) => (!scopeId || goal.scopeId === scopeId) && !goal.deletedAt).sort((left, right) => left.order - right.order);
  const currentGoals = scopedGoals.filter((goal) => goal.status !== 'archived');
  const now = new Date();
  const renderGoals = (entries: GoalV2[]) => entries.map((goal) => <GoalSummary key={goal.id} goal={goal} evaluation={evaluateGoal(goal, context, now)} onOpenGoal={onOpenGoal} />);

  if (!includeArchived) return currentGoals.length ? <div className="goal-summary-grid mt-4" aria-label="目标">{renderGoals(currentGoals)}</div> : null;
  if (!scopedGoals.length) return <p className="py-12 text-center text-sm text-stone-400">还没有设置目标</p>;

  const archivedGoals = scopedGoals.filter((goal) => goal.status === 'archived');
  return <div className="space-y-7">
    <section aria-label="现存目标">
      <h3 className="mb-2 font-serif text-sm font-semibold text-stone-800">现存目标</h3>
      {currentGoals.length ? <div className="goal-summary-grid">{renderGoals(currentGoals)}</div> : <p className="py-3 text-sm text-stone-500">暂无现存目标</p>}
    </section>
    {archivedGoals.length > 0 && <section aria-label="已归档目标">
      <h3 className="mb-2 font-serif text-sm font-semibold text-stone-800">已归档目标</h3>
      <div className="goal-summary-grid">{renderGoals(archivedGoals)}</div>
    </section>}
  </div>;
};

export const GoalOverviewGroups = ({ groups, onOpenGoal }: {
  groups: { id: string; name: string; icon?: string; uiIcon?: string; rows: { goal: GoalV2; evaluation: GoalEvaluation }[] }[];
  onOpenGoal: (goal: GoalV2) => void;
}) => {
  if (!groups.length) return <p className="py-20 text-center text-sm text-stone-600">暂无目标</p>;

  return <div className="space-y-9 pb-4 pt-3">
    {groups.map(({ id, name, icon, uiIcon, rows }, groupIndex) => <section key={id} aria-label={name}>
      <h2 className="flex items-center gap-2 border-b border-stone-300 pb-2.5 font-serif text-lg font-semibold text-stone-900">
        {(icon || uiIcon) && <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center"><IconRenderer icon={icon || ''} uiIcon={uiIcon} size={18} /></span>}
        <span className="min-w-0 break-words">{name}</span><span className="shrink-0 text-xs font-normal tabular-nums text-stone-600">{rows.length} 个目标</span>
      </h2>
      <div className="grid items-start gap-x-10 lg:grid-cols-2">
        {rows.map(({ goal, evaluation }, index) => {
          const color = getGoalProgressColor(goal) || 'var(--goal-default-ink)';
          return <article key={goal.id} className="min-w-0 border-b border-stone-200 py-4 last:border-b-0">
            <div className="flex items-start gap-2">
              <h3 className="min-w-0 flex-1">
                <button type="button" onClick={() => onOpenGoal(goal)} className="group flex min-h-11 w-full items-center gap-2 rounded-sm text-left font-serif text-base font-semibold text-stone-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500">
                  <span className="shrink-0 font-normal" aria-hidden="true">◌</span><span className="min-w-0 break-words">{goal.title}</span><ChevronRight aria-hidden="true" size={16} className="shrink-0 text-stone-600" />
                </button>
              </h3>
              {groupIndex === 0 && index === 0 && <FeatureHint hintId="goal-overview" title={GOAL_GUIDE_TITLE} message={GOAL_CONTAINER_HINT} className="mt-2 shrink-0 p-1" />}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-stone-600">
                <span className="font-medium text-stone-700">{goalStatus(goal, evaluation)}</span><time dateTime={goal.endDate} className="tabular-nums">{goal.endDate} 截止</time>
              </p>
              <p className="font-mono text-xl leading-none tabular-nums text-stone-900"><span className="sr-only">目标进度 </span>{evaluation.progress.toFixed(1)}<span className="text-xs">%</span></p>
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-sm bg-stone-200">
              <div className="h-full" style={{ width: evaluation.progress + '%', backgroundColor: color }} />
            </div>
            <div className="mt-3 divide-y divide-stone-200">
              {evaluation.items.map((result) => {
                const item = goal.items.find((candidate) => candidate.id === result.itemId);
                if (!item) return null;
                return <div key={item.id} className="min-w-0 py-2.5 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="min-w-0 break-words font-medium text-stone-700">{item.title}</span><span className="max-w-full break-words tabular-nums text-stone-600">{itemSummary(item, result)}</span>
                  </div>
                  <MiniItemVisual item={item} result={result} color={color} />
                </div>;
              })}
            </div>
            {!goal.items.length && <p className="mt-3 text-xs text-stone-600">尚未添加推进项</p>}
          </article>;
        })}
      </div>
    </section>)}
  </div>;
};

/**
 * @file PieChartView.tsx
 * @updated 2026-10-17: Opens category/activity log details across day/week/month/year ranges.
 * @updated 2026-10-17: Adds the same drilldown to todo categories, individual tasks and scopes, including yearly tasks.
 * @updated 2026-09-09: Added category/activity color modes for the tags chart and its progress bars.
 * @updated 2026-11-10: Adds semantic desktop layout hooks for side-by-side donut charts and details.
 * @input stats, todoStats, scopeStats, pieRange, categories, excludedCategoryIds, optional logDetails
 * @output UI (Pie Charts, hierarchical log dialog), Events (toggleExclusion, onExport)
 * @pos Component (Statistics - Pie Chart)
 * @description 环形图统计视图 - 显示活动/待办/领域的时长分布
 * 
 * 包含三个独立的饼图：
 * 1. Tags (活动分类统计)
 * 2. Todos (待办分类统计)
 * 3. Scopes (领域统计)
 * 
 * ⚠️ Once I am updated, be sure to update my header comment and the folder's md.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { Category, Log, Scope, TodoCategory, TodoItem } from '../../types';
import { TrendingUp, TrendingDown, Share, Image, ChevronRight } from 'lucide-react';
import { IconRenderer } from '../IconRenderer';
import { StatsLogsModal, type StatsLogSelection } from './StatsLogsModal';
import { 
  getHexColor, 
  formatDuration, 
  secondsToHoursMinutes 
} from '../../utils/chartUtils';
import { 
  StatsData, 
  PreviousStatsData 
} from '../../hooks/useStatsCalculation';
import { 
  TodoStatsData, 
  PreviousTodoStatsData 
} from '../../hooks/useTodoStats';
import { 
  ScopeStatsData, 
  PreviousScopeStatsData 
} from '../../hooks/useScopeStats';

export interface PieChartViewProps {
  stats: StatsData;
  previousStats: PreviousStatsData | null;
  todoStats: TodoStatsData;
  previousTodoStats: PreviousTodoStatsData | null;
  scopeStats: ScopeStatsData;
  previousScopeStats: PreviousScopeStatsData | null;
  pieRange: 'day' | 'week' | 'month' | 'year';
  categories: Category[];
  todos?: TodoItem[];
  todoCategories?: TodoCategory[];
  scopes?: Scope[];
  excludedCategoryIds: string[];
  onToggleExclusion: (id: string) => void;
  onExport?: () => void;
  onExportImage?: () => void;
  isFullScreen?: boolean;
  logDetails?: { logs: Log[]; relatedLogs?: Log[]; date: Date; isPrivacyMode: boolean };
}

type TagsColorMode = 'category' | 'activity';

export const PieChartView: React.FC<PieChartViewProps> = ({
  stats,
  previousStats,
  todoStats,
  previousTodoStats,
  scopeStats,
  previousScopeStats,
  pieRange,
  categories,
  todos,
  todoCategories,
  scopes,
  excludedCategoryIds,
  onToggleExclusion,
  onExport,
  onExportImage,
  isFullScreen = false,
  logDetails
}) => {
  const [tagsColorMode, setTagsColorMode] = useState<TagsColorMode>('category');
  const [selectedLogs, setSelectedLogs] = useState<StatsLogSelection | null>(null);
  const closeLogDetails = useCallback(() => setSelectedLogs(null), []);
  const StatRow = logDetails ? 'button' : 'div';
  const logDate = logDetails?.date.getTime();
  const logPeriodLabel = { day: '当日', week: '本周', month: '本月', year: '本年' }[pieRange];

  useEffect(() => setSelectedLogs(null), [logDate, pieRange]);

  const activityStats = useMemo(() => (
    stats.categoryStats.flatMap(category => category.items.map(activity => ({
      ...activity,
      categoryId: category.id,
      categoryName: category.name,
      percentage: stats.totalDuration > 0 ? (activity.duration / stats.totalDuration) * 100 : 0,
    })))
  ), [stats]);
  
  // 生成 Tags 图表配置
  const tagsChartOption = useMemo(() => {
    const data = tagsColorMode === 'category'
      ? stats.categoryStats.map(cat => ({
          value: cat.duration,
          name: cat.name,
          itemStyle: { color: getHexColor(cat.themeColor) }
        }))
      : activityStats.map(activity => ({
          value: activity.duration,
          name: activity.name,
          itemStyle: { color: getHexColor(activity.color) }
        }));

    return {
      legend: {
        show: false
      },
      series: [{
        name: 'Tags',
        type: 'pie',
        radius: ['60%', '100%'],
        avoidLabelOverlap: false,
        padAngle: 2,
        itemStyle: {
          borderRadius: 10,
          borderColor: 'transparent',
          borderWidth: 0
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          scale: false,
          scaleSize: 0
        },
        labelLine: {
          show: false
        },
        data
      }]
    };
  }, [activityStats, stats, tagsColorMode]);

  // 生成 Todos 图表配置
  const todosChartOption = useMemo(() => {
    const data = todoStats.categoryStats.map(cat => ({
      value: cat.duration,
      name: cat.name,
      itemStyle: {
        color: cat.assignedColor
      }
    }));

    return {
      legend: {
        show: false
      },
      series: [{
        name: 'Todos',
        type: 'pie',
        radius: ['60%', '100%'],
        avoidLabelOverlap: false,
        padAngle: 2,
        itemStyle: {
          borderRadius: 10,
          borderColor: 'transparent',
          borderWidth: 0
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          scale: false,
          scaleSize: 0
        },
        labelLine: {
          show: false
        },
        data
      }]
    };
  }, [todoStats]);

  // 生成 Scopes 图表配置
  const scopesChartOption = useMemo(() => {
    const data = scopeStats.categoryStats.map(scope => ({
      value: scope.duration,
      name: scope.name,
      itemStyle: {
        color: getHexColor(scope.themeColor)
      }
    }));

    return {
      legend: {
        show: false
      },
      series: [{
        name: 'Scopes',
        type: 'pie',
        radius: ['60%', '100%'],
        avoidLabelOverlap: false,
        padAngle: 2,
        itemStyle: {
          borderRadius: 10,
          borderColor: 'transparent',
          borderWidth: 0
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          scale: false,
          scaleSize: 0
        },
        labelLine: {
          show: false
        },
        data
      }]
    };
  }, [scopeStats]);

  // 增长/下降指示器
  const renderGrowth = (current: number, previous: number) => {
    if (current < 0.1 && (!previous || previous < 0.1)) return null;
    if (!previous || previous < 0.1) return null;

    const delta = current - previous;
    const percentage = Math.round((delta / previous) * 100);
    if (percentage === 0) return null;
    const isPositive = percentage > 0;

    return (
      <span className={`flex items-center gap-0.5 text-[10px] font-medium ml-1.5 ${
        isPositive ? 'text-emerald-500' : 'text-red-400'
      }`}>
        {isPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
        <span>{Math.abs(percentage)}%</span>
      </span>
    );
  };

  const { h: totalH, m: totalM } = secondsToHoursMinutes(stats.totalDuration);
  const { h: totalTodoH, m: totalTodoM } = secondsToHoursMinutes(todoStats.totalDuration);
  const { h: totalScopeH, m: totalScopeM } = secondsToHoursMinutes(scopeStats.totalDuration);

  return (
    <div className="desktop-pie-stats space-y-6 animate-in fade-in zoom-in-95 duration-300">
      {/* Tags Chart */}
      <div className="desktop-pie-section flex flex-col items-center">
        <div className="desktop-pie-chart-wrap relative mt-2 mb-8 w-full">
          <div className="absolute right-0 top-0 z-10 flex w-fit rounded-lg bg-stone-100/50 p-0.5">
            <button
              type="button"
              onClick={() => setTagsColorMode('category')}
              aria-pressed={tagsColorMode === 'category'}
              aria-label="按一级分类显示标签颜色"
              className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-all ${tagsColorMode === 'category' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400 hover:text-stone-600'}`}
            >
              一级
            </button>
            <button
              type="button"
              onClick={() => setTagsColorMode('activity')}
              aria-pressed={tagsColorMode === 'activity'}
              aria-label="按二级标签显示标签颜色"
              className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-all ${tagsColorMode === 'activity' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400 hover:text-stone-600'}`}
            >
              二级
            </button>
          </div>
          <div className="desktop-pie-chart relative mx-auto h-56 w-56">
            <ReactECharts
              option={tagsChartOption}
              style={{ height: '100%', width: '100%' }}
              opts={{ renderer: 'svg' }}
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs font-bold uppercase text-stone-300">Tags</span>
              <div className="flex items-baseline gap-0.5 text-stone-800">
                <span className="font-mono text-3xl font-bold">{totalH}</span>
                <span className="text-xs text-stone-400">h</span>
                <span className="font-mono text-xl font-bold">{totalM}</span>
                <span className="text-xs text-stone-400">m</span>
              </div>
            </div>
          </div>
        </div>

        <div className="desktop-pie-details w-full space-y-4">
          {stats.categoryStats.map(cat => (
            <div key={cat.id} className="group">
              <StatRow
                type={logDetails ? 'button' : undefined}
                onClick={logDetails ? () => setSelectedLogs({ categoryId: cat.id }) : undefined}
                aria-label={logDetails ? `查看${cat.name}分类的${logPeriodLabel}记录` : undefined}
                aria-haspopup={logDetails ? 'dialog' : undefined}
                className={`block w-full rounded-lg text-left ${logDetails ? 'cursor-pointer transition-colors hover:bg-stone-100/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-300' : ''}`}
              >
                <span className="mb-1.5 flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <IconRenderer icon={cat.icon} uiIcon={cat.uiIcon} size={14} />
                    <span className="min-w-0 break-words font-bold text-stone-700 text-[13px]">{cat.name}</span>
                    {previousStats && renderGrowth(
                      cat.duration,
                      previousStats.catDurations.get(cat.id) || 0
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-mono text-stone-400">
                      {formatDuration(cat.duration)}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-stone-100 rounded text-stone-500">
                      {cat.percentage.toFixed(0)}%
                    </span>
                    {logDetails && <ChevronRight size={12} className="text-stone-300" />}
                  </span>
                </span>
                {tagsColorMode === 'category' && (
                  <span className="mb-2 block h-1.5 w-full overflow-hidden rounded-full bg-stone-50">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: getHexColor(cat.themeColor)
                      }}
                    />
                  </span>
                )}
              </StatRow>
              <div className="space-y-1 pl-6">
                {cat.items.map(act => (
                  <StatRow
                    key={act.id}
                    type={logDetails ? 'button' : undefined}
                    onClick={logDetails ? () => setSelectedLogs({ categoryId: cat.id, activityId: act.id }) : undefined}
                    aria-label={logDetails ? `查看${act.name}标签的${logPeriodLabel}记录` : undefined}
                    aria-haspopup={logDetails ? 'dialog' : undefined}
                    className="block w-full rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-300"
                  >
                    <span className="-ml-2 flex items-center justify-between gap-3 rounded px-2 py-0.5 text-[11px] text-stone-500 transition-colors hover:bg-stone-50">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <IconRenderer icon={act.icon} uiIcon={act.uiIcon} className="text-xs" />
                        <span className="min-w-0 break-words">{act.name}</span>
                        {previousStats && renderGrowth(
                          act.duration,
                          previousStats.actDurations.get(act.id) || 0
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-2"><span className="font-mono opacity-60">{formatDuration(act.duration)}</span>{logDetails && <ChevronRight size={11} className="text-stone-300" />}</span>
                    </span>
                    {tagsColorMode === 'activity' && (
                      <span className="my-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-stone-50">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${stats.totalDuration > 0 ? (act.duration / stats.totalDuration) * 100 : 0}%`,
                            backgroundColor: getHexColor(act.color)
                          }}
                        />
                      </span>
                    )}
                  </StatRow>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex flex-wrap gap-2 justify-center pt-2 pb-4">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => onToggleExclusion(cat.id)}
            className={`px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1 transition-all ${
              excludedCategoryIds.includes(cat.id)
                ? 'bg-stone-50 text-stone-300 grayscale'
                : 'bg-white border border-stone-200 text-stone-600'
            }`}
          >
            <IconRenderer icon={cat.icon} uiIcon={cat.uiIcon} size={14} />
            <span>{cat.name}</span>
          </button>
        ))}
      </div>

      {/* Todo Stats Chart */}
      {todoStats.totalDuration > 0 && (
        <div className="desktop-pie-section flex flex-col items-center pt-8 border-t border-stone-100 mt-8">
          <div className="desktop-pie-chart-wrap relative w-56 h-56 mb-8 mt-2">
            <div className="desktop-pie-chart relative mx-auto h-56 w-56">
              <ReactECharts
                option={todosChartOption}
                style={{ height: '100%', width: '100%' }}
                opts={{ renderer: 'svg' }}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs font-bold text-stone-300 uppercase">Todos</span>
                <div className="flex items-baseline gap-0.5 text-stone-800">
                  <span className="text-3xl font-bold font-mono">{totalTodoH}</span>
                  <span className="text-xs text-stone-400">h</span>
                  <span className="text-xl font-bold font-mono">{totalTodoM}</span>
                  <span className="text-xs text-stone-400">m</span>
                </div>
              </div>
            </div>
          </div>

          <div className="desktop-pie-details w-full space-y-4">
            {todoStats.categoryStats.map(cat => (
              <div key={cat.id} className="group">
                <StatRow
                  type={logDetails ? 'button' : undefined}
                  onClick={logDetails ? () => setSelectedLogs({ type: 'todoCategory', categoryId: cat.id, color: cat.assignedColor }) : undefined}
                  aria-label={logDetails ? `查看${cat.name}待办分类的${logPeriodLabel}记录` : undefined}
                  aria-haspopup={logDetails ? 'dialog' : undefined}
                  className={`block w-full rounded-lg text-left ${logDetails ? 'cursor-pointer transition-colors hover:bg-stone-100/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-300' : ''}`}
                >
                  <span className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <IconRenderer icon={cat.icon} uiIcon={cat.uiIcon} size={14} />
                      <span className="min-w-0 break-words font-bold text-stone-700 text-[13px]">{cat.name}</span>
                      {previousTodoStats && renderGrowth(
                        cat.duration,
                        previousTodoStats.categoryDurations?.get(cat.id) || 0
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs font-mono text-stone-400">
                        {formatDuration(cat.duration)}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-stone-100 rounded text-stone-500">
                        {cat.percentage.toFixed(0)}%
                      </span>
                      {logDetails && <ChevronRight size={12} className="text-stone-300" />}
                    </span>
                  </span>
                  <span className="mb-2 block h-1.5 w-full overflow-hidden rounded-full bg-stone-50">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: cat.assignedColor
                      }}
                    />
                  </span>
                </StatRow>
                <div className="pl-6 space-y-1">
                  {cat.items.map(item => (
                    <StatRow
                      key={item.id}
                      type={logDetails ? 'button' : undefined}
                      onClick={logDetails ? () => setSelectedLogs({ type: 'todo', todoId: item.id, color: cat.assignedColor }) : undefined}
                      aria-label={logDetails ? `查看${item.name}待办的${logPeriodLabel}记录` : undefined}
                      aria-haspopup={logDetails ? 'dialog' : undefined}
                      className="-ml-2 flex w-full items-center justify-between gap-3 rounded px-2 py-0.5 text-left text-[11px] text-stone-500 transition-colors hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-300"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-1 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.assignedColor }}
                        />
                        <span className="min-w-0 break-words">{item.name}</span>
                        {previousTodoStats && renderGrowth(
                          item.duration,
                          previousTodoStats.todoDurations.get(item.id) || 0
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-2"><span className="font-mono opacity-60">{formatDuration(item.duration)}</span>{logDetails && <ChevronRight size={11} className="text-stone-300" />}</span>
                    </StatRow>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scope Stats Chart */}
      {scopeStats.totalDuration > 0 && (
        <div className="desktop-pie-section flex flex-col items-center pt-8 border-t border-stone-100 mt-8">
          <div className="desktop-pie-chart-wrap relative w-56 h-56 mb-8 mt-2">
            <div className="desktop-pie-chart relative mx-auto h-56 w-56">
              <ReactECharts
                option={scopesChartOption}
                style={{ height: '100%', width: '100%' }}
                opts={{ renderer: 'svg' }}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs font-bold text-stone-300 uppercase">Scopes</span>
                <div className="flex items-baseline gap-0.5 text-stone-800">
                  <span className="text-3xl font-bold font-mono">{totalScopeH}</span>
                  <span className="text-xs text-stone-400">h</span>
                  <span className="text-xl font-bold font-mono">{totalScopeM}</span>
                  <span className="text-xs text-stone-400">m</span>
                </div>
              </div>
            </div>
          </div>

          <div className="desktop-pie-details w-full space-y-4">
            {scopeStats.categoryStats.map(scope => (
              <div key={scope.id} className="group">
                <StatRow
                  type={logDetails ? 'button' : undefined}
                  onClick={logDetails ? () => setSelectedLogs({ type: 'scope', scopeId: scope.id }) : undefined}
                  aria-label={logDetails ? `查看${scope.name}领域的${logPeriodLabel}记录` : undefined}
                  aria-haspopup={logDetails ? 'dialog' : undefined}
                  className={`block w-full rounded-lg text-left ${logDetails ? 'cursor-pointer transition-colors hover:bg-stone-100/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stone-300' : ''}`}
                >
                  <span className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <IconRenderer icon={scope.icon} uiIcon={scope.uiIcon} size={14} />
                      <span className="min-w-0 break-words font-bold text-stone-700 text-[13px]">{scope.name}</span>
                      {previousScopeStats && renderGrowth(
                        scope.duration,
                        previousScopeStats.scopeDurations.get(scope.id) || 0
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs font-mono text-stone-400">
                        {formatDuration(scope.duration)}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-stone-100 rounded text-stone-500">
                        {scope.percentage.toFixed(0)}%
                      </span>
                      {logDetails && <ChevronRight size={12} className="text-stone-300" />}
                    </span>
                  </span>
                  <span className="mb-2 block h-1.5 w-full overflow-hidden rounded-full bg-stone-50">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${scope.percentage}%`,
                        backgroundColor: getHexColor(scope.themeColor)
                      }}
                    />
                  </span>
                </StatRow>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Period log details */}
      {logDetails && selectedLogs && (
        <StatsLogsModal
          selection={selectedLogs}
          logs={selectedLogs.type && selectedLogs.type !== 'tag' ? (logDetails.relatedLogs || logDetails.logs) : logDetails.logs}
          date={logDetails.date}
          range={pieRange}
          categories={categories}
          todos={todos}
          todoCategories={todoCategories}
          scopes={scopes}
          isPrivacyMode={logDetails.isPrivacyMode}
          onClose={closeLogDetails}
        />
      )}
      {/* Export Buttons */}
      {!isFullScreen && onExport && (
        <div className="flex flex-col items-center gap-3 pt-8 mt-4 mb-4">
          <button
            onClick={onExport}
            className="flex items-center gap-1 text-stone-400 hover:text-stone-600 transition-colors text-xs font-medium"
          >
            <Share size={12} />
            <span>导出统计文本</span>
          </button>
          {onExportImage && (
            <button
              onClick={onExportImage}
              className="flex items-center gap-1 text-stone-400 hover:text-stone-600 transition-colors text-xs font-medium"
            >
              <Image size={12} />
              <span>导出统计图片</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * @file goalExamples.ts
 * @input Reference date for a four-week example cycle
 * @output Editable v2 examples covering every progress source and milestone shape
 * @pos Constants (Goal Examples)
 * @updated 2026-11-24: Shows multi-source data with boolean and staged milestones only.
 * @updated 2026-11-27: Removes the retired milestone stage note from the sample.
 */
import type { GoalV2 } from '../types';

export function createGoalExamples(now = new Date()): GoalV2[] {
  const day = (offset: number) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 17 + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const base = { startDate: day(0), endDate: day(27), status: 'active' as const, createdAt: now.toISOString(), updatedAt: now.toISOString(), schemaVersion: 2 as const };
  return [
    {
      ...base, id: 'example-goal-project-v2', title: '完成论文初稿', scopeId: 's2', order: 0,
      motivation: '这个月集中完成第三章分析，累计投入 20 小时，按提纲、初稿、修改提交三个节点推进。每周与导师核对一次进展。',
      items: [
        { id: 'example-writing', title: '写作投入 20 小时', kind: 'log_metric', metric: 'duration_raw', targetValue: 72000, filterExpression: '#论文写作', weight: 2, order: 0,
          checkpoints: [0, 1, 2, 3].map((index) => ({ id: `example-writing-week-${index}`, title: `第 ${index + 1} 周`, startDate: day(index * 7), endDate: day(index * 7 + 6), targetValue: 18000, motivation: '周末整理本周分析笔记。' })) },
        { id: 'example-project', title: '推进第三章项目清单', kind: 'todo_project', mode: 'bound_parent_todo', parentTodoId: 't_thesis_1', weight: 1, order: 1 },
        { id: 'example-habit', title: '学习日课保持 80%', kind: 'habit_rate', habitId: 'i5', targetRate: 0.8, weight: 1, order: 2 },
        { id: 'example-stages', title: '初稿结果节点', kind: 'manual_milestone', inputType: 'stages', weight: 1, order: 3,
          stages: [
            { id: 'example-outline', title: '确认提纲', weight: 1, isCompleted: true, completedAt: now.toISOString() },
            { id: 'example-draft', title: '完成初稿', weight: 1, isCompleted: true, completedAt: now.toISOString() },
            { id: 'example-revision', title: '完成修改并提交', weight: 2, isCompleted: false }
          ] }
      ]
    },
    {
      ...base, id: 'example-goal-reading-v2', title: '建立阅读积累', scopeId: 's1', order: 1,
      motivation: '读完近期研究方向的核心文献，累计阅读 300 页，保留 20 次阅读笔记，让专业输入逐步形成稳定节奏。',
      items: [
        { id: 'example-effective', title: '有效阅读 10 小时', kind: 'log_metric', metric: 'duration_weighted', targetValue: 36000, filterExpression: '#书籍文献', weight: 1, order: 0 },
        { id: 'example-days', title: '在 15 个不同日期阅读', kind: 'log_metric', metric: 'frequency_days', targetValue: 15, filterExpression: '#书籍文献', weight: 1, order: 1 },
        { id: 'example-records', title: '累计 20 条阅读记录', kind: 'log_metric', metric: 'record_count', targetValue: 20, filterExpression: '#书籍文献', weight: 1, order: 2 },
        { id: 'example-pages', title: '阅读 300 页', kind: 'log_metric', metric: 'attribute_sum', targetValue: 300, attributeConfig: { activityId: 'reading', attributeId: 'reading-pages', unit: '页' }, startDate: day(0), endDate: day(27), weight: 1, order: 3 },
        { id: 'example-compat', title: '完成 3 项阅读待办', kind: 'todo_project', mode: 'filter_count', targetValue: 3, filterExpression: '@毕业论文', startDate: day(0), endDate: day(27), weight: 1, order: 4 }
      ]
    },
    {
      ...base, id: 'example-goal-balance-v2', title: '留出专注生活的空间', scopeId: 's4', order: 2,
      motivation: '减少无目的上网，把空闲时间留给学习和工具实践。每周上网休闲控制在 5 小时内，月底整理一份学习笔记集并完成一次复盘。',
      items: [
        { id: 'example-limit', title: '每周上网休闲不超过 5 小时', kind: 'log_metric', metric: 'duration_limit', targetValue: 72000, filterExpression: '#网上冲浪', weight: 1, order: 0,
          checkpoints: [0, 1, 2, 3].map((index) => ({ id: `example-limit-week-${index}`, title: `第 ${index + 1} 周`, startDate: day(index * 7), endDate: day(index * 7 + 6), targetValue: 18000, weight: 1 })) },
        { id: 'example-notes', title: '整理学习笔记集', kind: 'manual_milestone', inputType: 'stages', weight: 1, order: 1,
          stages: [
            { id: 'example-notes-topics', title: '确定笔记选题', weight: 1, isCompleted: true, completedAt: now.toISOString() },
            { id: 'example-notes-sort', title: '整理已有素材', weight: 1, isCompleted: true, completedAt: now.toISOString() },
            { id: 'example-notes-write', title: '完成笔记写作', weight: 2, isCompleted: false },
            { id: 'example-notes-publish', title: '校对并汇总成集', weight: 1, isCompleted: false }
          ] },
        { id: 'example-confirm', title: '完成月末复盘', kind: 'manual_milestone', inputType: 'boolean', isCompleted: false, weight: 1, order: 2 }
      ]
    }
  ];
}

export const isUnmodifiedGoalExample = (goal: GoalV2): boolean => {
  const date = new Date(goal.createdAt);
  if (!Number.isFinite(date.getTime())) return false;
  const example = createGoalExamples(date).find((item) => item.id === goal.id);
  return example !== undefined && JSON.stringify(example) === JSON.stringify(goal);
};

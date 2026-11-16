/**
 * @file activitySetupDiscussion.ts
 * @updated 2026-11-16: Adds reviewed migration impact and preserves moved activities in the final hierarchy.
 * @updated 2026-11-15: Distinguishes personal-only onboarding previews from deletion of local examples.
 * @input A validated read-only plan containing the complete proposed structure
 * @output Human-readable discussion bound to exactly the plan awaiting confirmation
 * @pos Service (Settings Assistant Presentation)
 * @updated 2026-11-15: Presents the whole system and explicit deletions before any write command.
 */
import type { ActivitySetupPlan, ActivitySetupPreviewEntity } from '../types/activitySetup';

const escape = (value: string) => value.replace(/[\r\n]+/g, ' ').replace(/[\\`*_{}\[\]()<>#!|]/g, '\\$&');
const name = (item: ActivitySetupPreviewEntity) => `${item.icon} ${escape(item.name)}${item.change === 'create' ? '（新增）' : item.change === 'update' ? '（修改）' : ''}`.trim();

export function formatActivitySetupDiscussion(plan: ActivitySetupPlan): string | undefined {
  const preview = plan.preview;
  if (!preview) return undefined;
  const sections = [
    preview.initialDefaultsOmitted
      ? '下面是根据你的需求拟定的个人体系，内置示例已省略，目前还没有修改配置。未列出的内置项暂时保留，本方案不会自动删除它们。'
      : '我建议按下面这套体系整理，先请你核对；目前还没有修改配置。',
    `**${escape(plan.title)}**`,
    '**一、活动标签**\n' + (preview.categories.map((category) => `- ${name(category)}\n${category.activities.map((activity) => `  - ${name(activity)}`).join('\n')}`).join('\n') || '暂无活动分类。'),
    '**二、领域**\n' + (preview.scopes.map((scope) => `- ${name(scope)}`).join('\n') || '暂无领域。'),
    '**三、待办**\n' + (preview.todoCategories.map((category) => `- ${name(category)}\n${category.todos.map((todo) => `${'  '.repeat(Math.min(todo.depth + 1, 7))}- ${name(todo)}${todo.isCompleted ? '（已完成）' : ''}${todo.activity ? `；活动：${escape(todo.activity.name)}` : ''}${todo.scopes.length ? `；领域：${todo.scopes.map((scope) => escape(scope.name)).join('、')}` : ''}`).join('\n')}`).join('\n') || '暂无待办。'),
    '**四、活动与领域自动关联**\n' + (preview.links.map((link) => `- ${name(link.activity)} → ${link.scopes.map(name).join('、')}`).join('\n') || '暂无自动关联。')
  ];
  if (preview.removed?.length) sections.push('**拟删除的标签**\n' + preview.removed.map((item) => `- ${item.kind === 'category' ? '分类' : '活动'}：${name(item)}`).join('\n')
    + (plan.migrationReview ? '\n已引用的活动及关联按下方方案迁移，历史记录本身保留。' : '\n对应活动的自动关联也会移除。历史记录和其他配置不做迁移；发现引用时会停止删除。'));
  if (plan.migrationReview) sections.push('**历史迁移提醒**\n' + plan.migrationReview.operations.map((item) => `- ${escape(item)}`).join('\n')
    + '\n' + plan.migrationReview.impacts.map((item) => `${item.label} ${item.count} 项`).join('；')
    + '\n记录内容和起止时间保留；分类、关联及名称筛选随方案迁移，合并后统计按目标标签计算。请在下方预览勾选确认迁移，再手动应用。');
  else sections.push('确认这份完整方案后，可以回复“确认执行”或点击“确认并设置”；需要调整的部分直接告诉我。');
  return sections.join('\n\n');
}

/**
 * @file sceneCardTargets.ts
 * @input Current daily check/review templates and principle library storage
 * @output Safe target choices for scene card proposals, without answers or principle bodies
 * @pos Service (Settings Assistant Scene Cards)
 * @updated 2026-11-18: Shares supported app destinations and validates linked card targets.
 */
import type { CheckTemplate, ReviewTemplate } from '../types';
import type { SceneCardTarget, SceneReviewSource } from '../types/sceneSetup';
import { isCheckTemplateItemEnabled } from '../utils/dailyCheckUtils';
import { loadGroupedPrinciples, loadPrincipleGroups, UNGROUPED_PRINCIPLES } from '../utils/principleGroupUtils';

export const SCENE_NAVIGATION_TARGETS = {
  'daily-review-today': '今日回顾',
  'daily-review-yesterday': '昨日回顾',
  'weekly-review': '本周回顾',
  'monthly-review': '本月回顾',
  'stats-today': '今日统计',
  'stats-week': '本周统计'
} as const;

export const SCENE_REVIEW_OFFSETS = {
  dailyReview: ['today', 'yesterday'],
  weeklyReview: ['thisWeek', 'lastWeek'],
  monthlyReview: ['thisMonth', 'lastMonth']
} as const;

export const SCENE_REVIEW_OFFSET_LABELS = {
  today: '今日回顾', yesterday: '昨日回顾', thisWeek: '本周回顾', lastWeek: '上周回顾',
  thisMonth: '本月回顾', lastMonth: '上月回顾'
} as const;

export function readSceneCardTargets(
  { checkTemplates = [], reviewTemplates = [] }: { checkTemplates?: CheckTemplate[]; reviewTemplates?: ReviewTemplate[] },
  storage: Pick<Storage, 'getItem'> = localStorage
): SceneCardTarget[] {
  const targets: SceneCardTarget[] = [];
  for (const template of checkTemplates) {
    if (!template.enabled || !template.isDaily) continue;
    for (const item of template.items) {
      if (item.type === 'auto' || !isCheckTemplateItemEnabled(item)) continue;
      targets.push({ kind: 'manualCheck', id: item.id, name: item.content, groupName: template.title, manualMode: item.manualMode ?? 'binary' });
    }
  }
  for (const template of reviewTemplates) {
    const sources: SceneReviewSource[] = [];
    if (template.isDailyTemplate) sources.push('dailyReview');
    if (template.isWeeklyTemplate) sources.push('weeklyReview');
    if (template.isMonthlyTemplate) sources.push('monthlyReview');
    for (const sourceType of sources) for (const question of template.questions) {
      targets.push({ kind: 'reviewQuestion', id: question.id, name: question.question, groupName: template.title, sourceType });
    }
  }
  targets.push({ kind: 'principleGroup', id: UNGROUPED_PRINCIPLES, name: '未分组' });
  for (const group of loadPrincipleGroups(storage)) targets.push({ kind: 'principleGroup', ...group });
  for (const item of loadGroupedPrinciples(storage)) {
    targets.push({ kind: 'principle', id: item.id, name: item.title, ...(item.groupId ? { groupId: item.groupId } : {}) });
  }
  return targets;
}

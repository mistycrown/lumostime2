/**
 * @file activitySetupProfile.ts
 * @input Current categories and optional aggregate usage counts
 * @output Deterministic default-tag detection without exposing historical records
 * @pos Service (Settings Assistant Context)
 * @updated 2026-11-15: Separates default structure from evidence of first-time use.
 */
import { CATEGORIES } from '../constants';
import type { Category } from '../types';

const structure = (categories: Category[]) => categories.map((category) => ({
  id: category.id, name: category.name, archived: category.isArchived === true,
  activities: category.activities.map((activity) => ({
    id: activity.id, name: activity.name, archived: activity.isArchived === true, attributes: activity.attributes ?? []
  })).sort((a, b) => a.id.localeCompare(b.id))
})).sort((a, b) => a.id.localeCompare(b.id));

export function getActivitySetupProfile(categories: Category[], usage: { timeRecordCount?: number; activeTimerCount?: number } = {}) {
  const isDefaultTagSystem = JSON.stringify(structure(categories)) === JSON.stringify(structure(CATEGORIES));
  return {
    isDefaultTagSystem,
    onboardingCandidate: isDefaultTagSystem && usage.timeRecordCount === 0 && usage.activeTimerCount === 0,
    usage,
    basis: '内置分类及活动的ID、名称、归属、归档状态和属性；忽略排序、颜色与图标差异。默认体系不等于从未使用。',
    guidance: isDefaultTagSystem
      ? '可根据用户需求重新拟定体系，不必保留所有内置标签。先完整说明保留、新增、修改和删除；无引用的标签经用户确认可删除，有引用的标签需先处理关联。'
      : '当前标签体系已定制。根据用户要求讨论调整，不能默认重置。'
  };
}

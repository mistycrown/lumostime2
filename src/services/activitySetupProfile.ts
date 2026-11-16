/**
 * @file activitySetupProfile.ts
 * @updated 2026-11-16: Treats retained defaults as current model context instead of omitting them.
 * @updated 2026-11-16: Directs referenced-tag changes into reviewed migration proposals.
 * @updated 2026-11-15: Recognizes new users with empty or verified initial logs.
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

export interface ActivitySetupUsage {
  timeRecordCount?: number;
  activeTimerCount?: number;
  timeRecordState?: 'empty' | 'initial' | 'personal';
}

export function getActivitySetupProfile(categories: Category[], usage: ActivitySetupUsage = {}) {
  const isDefaultTagSystem = JSON.stringify(structure(categories)) === JSON.stringify(structure(CATEGORIES));
  const recordState = usage.timeRecordState ?? (usage.timeRecordCount === 0 ? 'empty' : 'unknown');
  const isNewUser = isDefaultTagSystem && ['empty', 'initial'].includes(recordState) && usage.activeTimerCount === 0;
  return {
    isDefaultTagSystem,
    isNewUser,
    onboardingCandidate: isNewUser,
    usage: { timeRecordCount: recordState === 'initial' ? 0 : usage.timeRecordCount,
      activeTimerCount: usage.activeTimerCount, timeRecordState: usage.timeRecordState },
    basis: '程序核对内置标签结构及日志是否为空或完整初始示例，并检查是否存在进行中的计时。仅匹配日志ID不足以判定初始数据。',
    guidance: isNewUser
      ? '用户仍保留内置标签、初始日志、领域、待办和目标。这些是用户选择保留的当前应用配置，不是对其职业或生活的推断；结合用户描述调整现有体系，程序会在本地处理默认同名项的复用。'
      : isDefaultTagSystem
      ? '可根据用户需求重新拟定体系，不必保留所有内置标签。先说明保留、新增、修改和删除；有引用的标签可提出明确移动/合并目标，手动确认后由应用迁移。'
      : '当前标签体系已定制。根据用户要求讨论调整，不能默认重置。'
  };
}

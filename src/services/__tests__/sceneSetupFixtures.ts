/**
 * @file sceneSetupFixtures.ts
 * @input Synthetic time blocks and stable activity ids
 * @output Shared scene onboarding fixtures without account data
 * @pos Test Support
 * @updated 2026-11-09: Supplies real-reference, rest-buffer and overnight examples.
 */
import type { SceneGroupState } from '../../types';
import type { ActivitySetupState } from '../../types/activitySetup';
import type { SceneSetupProposal } from '../../types/sceneSetup';

export const sceneSetupState = (): SceneGroupState => ({ version: 1, switchMode: 'manual', activeGroupId: 'base', groups: [{ id: 'base', name: '原有空组', timeSlots: [], autoSwitch: { mode: 'disabled' } }] });
export const sceneSetupStructure = (): ActivitySetupState => ({
  categories: [{ id: 'cat', name: '学习', icon: '🎓', themeColor: '#78716c', activities: [{ id: 'reading', name: '阅读', icon: '📖', color: 'bg-stone-100' }] }],
  scopes: [{ id: 'growth', name: '个人成长', icon: '🌱', order: 0, isArchived: false, themeColor: '#78716c' }],
  todoCategories: [{ id: 'books', name: '阅读计划', icon: '📚' }],
  todos: [{ id: 'read-book', title: '读完当前书籍', categoryId: 'books', linkedActivityId: 'reading', linkedCategoryId: 'cat', defaultScopeIds: ['growth'], isCompleted: false, createdAt: 1 }],
  autoLinkRules: [{ id: 'link', activityId: 'reading', scopeId: 'growth' }]
});
export const sceneSetupExample = (activityId = 'reading', todoId = 'read-book'): SceneSetupProposal => ({
  title: '工作日时间块', switchMode: 'auto', activeGroupRef: 'day', groups: [{
    ref: 'day', name: '工作日', autoSwitch: { mode: 'weekday' }, timeSlots: [
      { ref: 'morning', name: '上午专注', icon: '📖', uiIcon: 'ui:book', startTime: '0900', endTime: '1100', cards: [
        { ref: 'read', type: 'timer', title: '阅读', icon: '📖', uiIcon: 'ui:book', activityId },
        { ref: 'task', type: 'todo', title: '继续阅读计划', icon: '📚', uiIcon: 'ui:book', todoId }
      ] },
      { ref: 'break', name: '休息缓冲', icon: '☕', uiIcon: 'ui:coffee', startTime: '1100', endTime: '1130', cards: [
        { ref: 'rest', type: 'principle', title: '走动与喝水', icon: '☕', uiIcon: 'ui:coffee', frontText: '留一些余量，不必把一天塞满' }
      ] },
      { ref: 'night', name: '睡眠', icon: '💤', uiIcon: 'ui:sleep', startTime: '2300', endTime: '0700', cards: [
        { ref: 'sleep', type: 'principle', title: '准备休息', icon: '💤', uiIcon: 'ui:sleep', frontText: '今晚早点休息' }
      ] }
    ]
  }]
});

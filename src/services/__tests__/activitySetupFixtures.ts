/**
 * @file activitySetupFixtures.ts
 * @updated 2026-11-16: Adds a referenced 学习与运动 → 运动 move for offline interaction tests.
 * @updated 2026-11-09: Includes real shipped defaults with legal study/dev IDs shared across object types.
 * @input Synthetic onboarding examples without real user data
 * @output Shared activity-system state and proposal fixtures
 * @pos Test Support
 * @updated 2026-11-09: Supplies linked dual-icon examples for unit and renderer verification.
 */
import type { ActivitySetupProposal, ActivitySetupState } from '../../types/activitySetup';
import { CATEGORIES, SCOPES, MOCK_TODO_CATEGORIES, INITIAL_TODOS } from '../../constants';

export const defaultActivitySetupState = (): ActivitySetupState => structuredClone({
  categories: CATEGORIES, scopes: SCOPES, todoCategories: MOCK_TODO_CATEGORIES, todos: INITIAL_TODOS, autoLinkRules: []
});

export const sharedIdActivitySetupExample = (): ActivitySetupProposal => ({
  title: '调整学习与开发入口',
  categories: [
    { ref: 'study', id: 'study', name: '学习', icon: '📚', uiIcon: 'ui:study', activities: [] },
    { ref: 'self', id: 'self', name: '与自己', icon: '🌱', uiIcon: 'ui:wisdom', activities: [
      { ref: 'dev', id: 'dev', name: '工具开发', icon: '⚙️', uiIcon: 'ui:tags' }
    ] }
  ],
  scopes: [],
  todoCategories: [
    { ref: 'study_tasks', id: 'study', name: '学习计划', icon: '📚', uiIcon: 'ui:study' },
    { ref: 'dev_tasks', id: 'dev', name: '开发任务', icon: '⚙️', uiIcon: 'ui:tags' }
  ],
  todos: [{ ref: 'portfolio', name: '整理设计作品集', icon: '📖', uiIcon: 'ui:book', categoryRef: 'study', activityRef: 'dev', scopeRefs: ['s1'] }],
  links: [{ activityRef: 'dev', scopeRef: 's1' }]
});

export const emptyActivitySetupState = (): ActivitySetupState => ({ categories: [], scopes: [], todoCategories: [], todos: [], autoLinkRules: [] });
export const activitySetupExample = (): ActivitySetupProposal => ({
  title: '我的阅读与学习体系',
  categories: [{ ref: 'learning', name: '学习', icon: '🎓', uiIcon: 'ui:study', activities: [{ ref: 'reading', name: '阅读', icon: '📖', uiIcon: 'ui:book' }] }],
  scopes: [{ ref: 'growth', name: '个人成长', icon: '🌱', uiIcon: 'ui:wisdom' }],
  todoCategories: [{ ref: 'books', name: '阅读计划', icon: '📚', uiIcon: 'ui:book' }],
  todos: [{ ref: 'finish', name: '读完当前书籍', icon: '📖', uiIcon: 'ui:book', categoryRef: 'books', activityRef: 'reading', scopeRefs: ['growth'] }],
  links: [{ activityRef: 'reading', scopeRef: 'growth' }]
});

export const migrationActivitySetupState = (): ActivitySetupState => ({
  categories: [
    { id: 'mixed', name: '学习与运动', icon: '📚', uiIcon: 'ui:study', themeColor: '#78716c', activities: [{ id: 'run', name: '跑步', icon: '🏃', uiIcon: 'ui:workout', color: 'bg-stone-100' }] },
    { id: 'sport', name: '运动', icon: '🏃', uiIcon: 'ui:workout', themeColor: '#78716c', activities: [{ id: 'walk', name: '散步', icon: '🚶', uiIcon: 'ui:walk', color: 'bg-stone-100' }] }
  ], scopes: [], todoCategories: [{ id: 'mixed', name: '项目', icon: '📋' }],
  todos: [{ id: 'running-task', title: '周末跑步', categoryId: 'mixed', linkedCategoryId: 'mixed', linkedActivityId: 'run', isCompleted: false }], autoLinkRules: []
});
export const migrationActivitySetupExample = () => ({ title: '迁移跑步并清理旧分类', categories: [
  { ref: 'sport', id: 'sport', name: '运动', icon: '🏃', uiIcon: 'ui:workout', activities: [{ ref: 'run', id: 'run', name: '跑步', icon: '🏃', uiIcon: 'ui:workout' }] }
], deletions: [{ kind: 'category', id: 'mixed' }] });

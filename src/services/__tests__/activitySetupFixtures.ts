/**
 * @file activitySetupFixtures.ts
 * @input Synthetic onboarding examples without real user data
 * @output Shared activity-system state and proposal fixtures
 * @pos Test Support
 * @updated 2026-11-09: Supplies linked dual-icon examples for unit and renderer verification.
 */
import type { ActivitySetupProposal, ActivitySetupState } from '../../types/activitySetup';

export const emptyActivitySetupState = (): ActivitySetupState => ({ categories: [], scopes: [], todoCategories: [], todos: [], autoLinkRules: [] });
export const activitySetupExample = (): ActivitySetupProposal => ({
  title: '我的阅读与学习体系',
  categories: [{ ref: 'learning', name: '学习', icon: '🎓', uiIcon: 'ui:study', activities: [{ ref: 'reading', name: '阅读', icon: '📖', uiIcon: 'ui:book' }] }],
  scopes: [{ ref: 'growth', name: '个人成长', icon: '🌱', uiIcon: 'ui:wisdom' }],
  todoCategories: [{ ref: 'books', name: '阅读计划', icon: '📚', uiIcon: 'ui:book' }],
  todos: [{ ref: 'finish', name: '读完当前书籍', icon: '📖', uiIcon: 'ui:book', categoryRef: 'books', activityRef: 'reading', scopeRefs: ['growth'] }],
  links: [{ activityRef: 'reading', scopeRef: 'growth' }]
});

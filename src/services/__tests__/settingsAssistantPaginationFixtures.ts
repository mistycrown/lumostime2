/**
 * @file settingsAssistantPaginationFixtures.ts
 * @input Synthetic activity-system counts matching the reported pagination failure
 * @output Six categories, seventy activities, four scopes and independent task records
 * @pos Test Support
 * @updated 2026-11-09: Reproduces later tasks being hidden behind earlier activity pages.
 */
import type { SettingsAssistantSnapshot } from '../../types/settingsAssistant';

export function settingsAssistantPaginationFixture(): SettingsAssistantSnapshot {
  return {
    ready: true, settings: { apiKey: 'PRIVATE_KEY' }, goals: [],
    categories: Array.from({ length: 6 }, (_, i) => ({ id: `cat-${i}`, name: `分类${i}`, icon: '📖', uiIcon: 'ui:book', themeColor: '#78716c',
      activities: Array.from({ length: i < 4 ? 12 : 11 }, (_, j) => ({ id: `act-${i}-${j}`, name: `活动${i}-${j}`, icon: '📖', uiIcon: 'ui:book', color: 'bg-stone-100' })) })),
    scopes: Array.from({ length: 4 }, (_, i) => ({ id: `scope-${i}`, name: `领域${i}`, icon: '🌱', themeColor: '#78716c', order: i, isArchived: false })),
    todoCategories: Array.from({ length: 3 }, (_, i) => ({ id: `todos-${i}`, name: `待办分类${i}`, icon: '📚' })),
    todos: Array.from({ length: 2 }, (_, i) => ({ id: `todo-${i}`, categoryId: `todos-${i}`, title: `后页待办${i}`, isCompleted: false, note: 'PRIVATE_NOTE' })),
    autoLinkRules: []
  };
}

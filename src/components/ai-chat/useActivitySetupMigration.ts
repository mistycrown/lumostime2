/**
 * @file useActivitySetupMigration.ts
 * @input Hydrated app state and read-only local scene/widget/filter storage
 * @output Live migration snapshots, React refresh and retryable native synchronization
 * @pos Hook (Settings Assistant Migration)
 * @updated 2026-11-15: Bridges confirmed historical migrations to the same application state used by manual tag editing.
 * @updated 2026-11-16: Migrates tag-sticker bindings and upserts native app rules without a delete/save gap.
 */
import { useMemo, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { useData } from '../../contexts/DataContext';
import { useReview } from '../../contexts/ReviewContext';
import { useSession } from '../../contexts/SessionContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useAchievement } from '../../contexts/AchievementContext';
import { useCategoryScope } from '../../contexts/CategoryScopeContext';
import { REVIEW_KEYS, SETTINGS_KEYS, TIMEPAL_KEYS, USER_DATA_KEYS } from '../../constants/storageKeys';
import { readWidgetReferenceStorageEntries, type WidgetTemplate } from '../../services/widgetService';
import type { ActivitySetupMigration, ActivitySetupMigrationAdapter, ActivitySetupMigrationEntry } from '../../types/activitySetup';
import AppUsage from '../../plugins/AppUsagePlugin';
import WidgetBridge from '../../plugins/WidgetBridgePlugin';

const get = <T,>(entries: ActivitySetupMigrationEntry[], key: string, fallback: T): T => {
  const entry = entries.find((item) => item.key === key);
  return entry ? entry.value as T : fallback;
};

export function useActivitySetupMigration(): ActivitySetupMigrationAdapter {
  const data = useData(); const review = useReview(); const session = useSession(); const settings = useSettings();
  const achievement = useAchievement(); const tags = useCategoryScope();
  const ref = useRef({ data, review, session, settings, achievement, tags });
  const nativeAppRules = useRef<Record<string, string> | null>(null);
  ref.current = { data, review, session, settings, achievement, tags };
  return useMemo(() => ({
    refresh: async () => {
      if (Capacitor.isNativePlatform()) nativeAppRules.current = (await AppUsage.getAppRules()).rules;
    },
    snapshot: () => {
      const { data, review, session, settings, achievement, tags } = ref.current;
      const entries: ActivitySetupMigrationEntry[] = [];
      const add = (kind: ActivitySetupMigrationEntry['kind'], key: string, label: string, value: unknown) => entries.push({ kind, key, label, value,
        ...(kind === 'local' ? { stored: localStorage.getItem(key) } : {}) });
      add('data', 'logs', '历史记录', data.logs);
      add('data', 'goals', '目标', tags.goals); add('data', 'majorGoals', '目标系列', tags.majorGoals);
      add('data', 'achievementRules', '成就规则', achievement.rules);
      add('data', 'dailyReviews', '每日回顾', review.dailyReviews); add('data', 'weeklyReviews', '每周回顾', review.weeklyReviews);
      add('data', 'monthlyReviews', '每月回顾', review.monthlyReviews); add('data', 'onThisDayEntries', '往年今日', review.onThisDayEntries);
      add('data', 'dataCollectionEntries', '集合条目', data.collectionEntries); add('data', 'dataCollections', '集合定义', data.collections);
      add('runtime', 'appRules', '应用计时规则', nativeAppRules.current ?? settings.appRules);
      add('local', USER_DATA_KEYS.ACTIVE_SESSIONS, '正在计时', session.activeSessions);
      add('local', 'lumostime_autoLinkRules', '自动关联', settings.autoLinkRules);
      add('local', 'lumostime_filters', '筛选规则', settings.filters);
      add('local', 'lumostime_memoir_filter_config', '回忆录筛选', settings.memoirFilterConfig);
      add('local', 'lumostime_custom_sticker_sets_v2', '标签贴纸集', settings.customStickerSets);
      add('local', 'lumostime_custom_sticker_sets', '旧版标签贴纸集', settings.customStickerSets);
      add('local', SETTINGS_KEYS.APP_AWARENESS_TEMPLATES, '应用感知模板', settings.appAwarenessTemplates);
      add('local', SETTINGS_KEYS.APP_AWARENESS_ACTIVE_RUN, '应用感知运行状态', settings.appAwarenessActiveRun);
      add('local', REVIEW_KEYS.REVIEW_TEMPLATES, '回顾模板', review.reviewTemplates);
      add('local', REVIEW_KEYS.CHECK_TEMPLATES, '日课模板', review.checkTemplates);
      for (const [key, label] of [
        ['sceneGroupState', '场景'], ['sceneTimeSlots', '旧场景'], [USER_DATA_KEYS.ROUTINES, '连续计时'], [USER_DATA_KEYS.ACTIVE_ROUTINE_RUN, '当前连续计时'],
        [TIMEPAL_KEYS.FILTER_ACTIVITIES, '时间伙伴筛选'], ['todoMonthViewDisplayFilterPresets', '月视图筛选']
      ]) { const raw = localStorage.getItem(key); add('local', key, label, raw ? JSON.parse(raw) : null); }
      add('local', 'todoMonthViewHiddenFilterExpression', '月视图隐藏筛选', localStorage.getItem('todoMonthViewHiddenFilterExpression') ?? '');
      for (const entry of readWidgetReferenceStorageEntries()) add('local', entry.key, '小组件', entry.stored ? JSON.parse(entry.stored) : null);
      return structuredClone(entries);
    },
    apply: (entries) => {
      const { data, review, session, settings, achievement, tags } = ref.current;
      data.setLogs(get(entries, 'logs', data.logs));
      data.setCollections(get(entries, 'dataCollections', data.collections)); data.setCollectionEntries(get(entries, 'dataCollectionEntries', data.collectionEntries));
      tags.setGoals(get(entries, 'goals', tags.goals)); tags.setMajorGoals(get(entries, 'majorGoals', tags.majorGoals));
      review.setDailyReviews(get(entries, 'dailyReviews', review.dailyReviews)); review.setWeeklyReviews(get(entries, 'weeklyReviews', review.weeklyReviews));
      review.setMonthlyReviews(get(entries, 'monthlyReviews', review.monthlyReviews)); review.setOnThisDayEntries(get(entries, 'onThisDayEntries', review.onThisDayEntries));
      review.setReviewTemplates(get(entries, REVIEW_KEYS.REVIEW_TEMPLATES, review.reviewTemplates)); review.setCheckTemplates(get(entries, REVIEW_KEYS.CHECK_TEMPLATES, review.checkTemplates));
      session.setActiveSessions(get(entries, USER_DATA_KEYS.ACTIVE_SESSIONS, session.activeSessions));
      settings.setFilters(get(entries, 'lumostime_filters', settings.filters)); settings.setMemoirFilterConfig(get(entries, 'lumostime_memoir_filter_config', settings.memoirFilterConfig));
      settings.setCustomStickerSets(get(entries, 'lumostime_custom_sticker_sets_v2', settings.customStickerSets));
      settings.setAppRules(get(entries, 'appRules', settings.appRules));
      settings.setAppAwarenessTemplates(get(entries, SETTINGS_KEYS.APP_AWARENESS_TEMPLATES, settings.appAwarenessTemplates));
      settings.setAppAwarenessActiveRun(get(entries, SETTINGS_KEYS.APP_AWARENESS_ACTIVE_RUN, settings.appAwarenessActiveRun));
      const rules = get(entries, 'achievementRules', achievement.rules);
      if (JSON.stringify(rules) !== JSON.stringify(achievement.rules)) achievement.replaceRules(rules);
      for (const name of ['sceneGroupsUpdated', 'sceneTimeSlotsUpdated', 'widgetTemplatesUpdated', 'timepal-filter-changed', 'routinesUpdated']) window.dispatchEvent(new Event(name));
    },
    syncNative: async (entries: ActivitySetupMigrationEntry[], changed: ActivitySetupMigrationEntry[] = [], migrations: ActivitySetupMigration[] = []) => {
      if (!Capacitor.isNativePlatform()) return;
      const rules = get<Record<string, string>>(entries, 'appRules', {});
      const categories = get(entries, 'categories', ref.current.tags.categories);
      for (const [packageName, activityId] of Object.entries(rules)) {
        if ((nativeAppRules.current ?? ref.current.settings.appRules)[packageName] === activityId
          && !migrations.some((item) => item.targetActivityId === activityId && item.sourceName !== item.targetName)) continue;
        const activity = categories.flatMap((category) => category.activities).find((item) => item.id === activityId);
        if (!activity) continue;
        // The native method replaces both ID and name in one SharedPreferences edit.
        await AppUsage.saveAppRule({ packageName, activityId, activityName: activity.name });
      }
      if (changed.some((entry) => entry.key === SETTINGS_KEYS.APP_AWARENESS_TEMPLATES)) await AppUsage.syncAppAwarenessTemplates({ templates: get(entries, SETTINGS_KEYS.APP_AWARENESS_TEMPLATES, ref.current.settings.appAwarenessTemplates) });
      const widgetKey = readWidgetReferenceStorageEntries()[0].key;
      const templates = get<WidgetTemplate[] | null>(entries, widgetKey, null);
      if (Array.isArray(templates) && changed.some((entry) => entry.key === widgetKey)) await WidgetBridge.saveTemplates({ templates });
      nativeAppRules.current = rules;
    }
  }), []);
}

/**
 * @file dataValidation.ts
 * @updated 2026-11-16: Validates optional self-belief group arrays in backups.
 * @updated 2026-10-18: Validates optional principle group arrays in backups.
 * @updated 2026-10-07: Validates optional node category datasets and node category identifiers.
 * @updated 2026-10-06: Validates optional node metadata while accepting older backups.
 * @description Data validation helpers for backup, import, and cloud sync payloads.
 * @updated 2026-07-06: Added validation support for self-belief library arrays so AI-created identity descriptions can sync with the main backup payload.
 * @updated 2026-06-13: Added validation support for data collections and collection entries in user backup payloads while preserving old backups that omit those fields.
 * @updated 2026-05-18: Added validation support for the nested `achievementData` backup block so achievement bottle progress can travel with user-data exports and sync restores.
 * @updated 2026-05-18: Added validation support for the nested `customColorGroup` backup block so custom palette swatches can travel with user-data exports and sync restores.
 * @updated 2026-05-17: Added unified-backup validation support for the nested `aiData` object so AI chat, prompt, and assistant-state payloads can travel with the main app JSON without tripping import guards.
 * @updated 2026-08-10: Added optional Android widget template array validation while preserving compatibility with backups created before widget templates were exported.
 * @updated 2026-08-10: Added optional appearance backup validation for theme and TimePal restore data.
 * @updated 2026-08-11: Keeps missing or invalid legacy timestamps neutral instead of manufacturing a current timestamp during import or restore.
 * @updated 2026-08-26: Validates optional Routine configuration arrays in backup payloads.
 * @updated 2026-09-22: Validates optional preference and Memoir filter backup blocks.
 *
 * Once I am updated, be sure to update my header comment and the folder's md.
 */
import {
  CATEGORIES,
  DEFAULT_CHECK_TEMPLATES,
  DEFAULT_REVIEW_TEMPLATES,
  INITIAL_GOALS,
  MOCK_TODO_CATEGORIES,
  SCOPES
} from '../constants';
import { isValidNodeName, parseNodeLinks } from './nodeUtils';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateLocalData(data: any): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== 'object') {
    errors.push('Data object is missing or invalid');
    return { isValid: false, errors, warnings };
  }

  const requiredFields = ['logs', 'todos', 'categories'];
  for (const field of requiredFields) {
    if (data[field] === undefined) {
      errors.push(`Missing required field: ${field}`);
    } else if (data[field] === null) {
      warnings.push(`Field ${field} is null and will be treated as an empty array`);
    }
  }

  const arrayFields = [
    'logs',
    'todos',
    'categories',
    'todoCategories',
    'collections',
    'collectionEntries',
    'nodes',
    'nodeCategories',
    'scopes',
    'goals',
    'majorGoals',
    'autoLinkRules',
    'reviewTemplates',
    'checkTemplates',
    'dailyReviews',
    'weeklyReviews',
    'monthlyReviews',
    'onThisDayEntries',
    'customNarrativeTemplates',
    'filters',
    'principles',
    'principleGroups',
    'selfBeliefs',
    'selfBeliefGroups',
    'widgetTemplates',
    'routines'
  ];

  for (const field of arrayFields) {
    if (data[field] !== undefined && data[field] !== null && !Array.isArray(data[field])) {
      errors.push(`Field ${field} must be an array`);
    }
  }

  if (Array.isArray(data.nodes)) {
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const node of data.nodes) {
      if (!node || typeof node.id !== 'string' || !node.id || typeof node.name !== 'string'
        || (!isValidNodeName(node.name) && !parseNodeLinks(`[[${node.name}]]`)[0]?.label) || node.name !== node.name.trim()
        || !Array.isArray(node.aliases) || node.aliases.some((alias: unknown) => typeof alias !== 'string')
        || typeof node.description !== 'string' || !Number.isFinite(node.createdAt) || !Number.isFinite(node.updatedAt)
        || (node.categoryId !== undefined && typeof node.categoryId !== 'string')) {
        errors.push('Invalid node metadata');
        continue;
      }
      if (names.has(node.name) || ids.has(node.id)) errors.push('Duplicate node name or id');
      names.add(node.name);
      ids.add(node.id);
    }
  }

  if (Array.isArray(data.nodeCategories)) {
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const category of data.nodeCategories) {
      if (!category || typeof category.id !== 'string' || !category.id || typeof category.name !== 'string'
        || !category.name.trim() || category.name !== category.name.trim() || /[\r\n]/.test(category.name)
        || category.name === '未分类' || category.name === '全部'
        || !Number.isFinite(category.createdAt) || !Number.isFinite(category.updatedAt)) {
        errors.push('Invalid node category metadata');
        continue;
      }
      if (names.has(category.name) || ids.has(category.id)) errors.push('Duplicate node category name or id');
      names.add(category.name);
      ids.add(category.id);
    }
  }

  if (data.sceneGroupState !== undefined && data.sceneGroupState !== null && typeof data.sceneGroupState !== 'object') {
    errors.push('Field sceneGroupState must be an object');
  }

  if (data.customColorGroup !== undefined && data.customColorGroup !== null && typeof data.customColorGroup !== 'object') {
    errors.push('Field customColorGroup must be an object');
  }

  if (data.achievementData !== undefined && data.achievementData !== null && typeof data.achievementData !== 'object') {
    errors.push('Field achievementData must be an object');
  }

  if (data.aiData !== undefined && data.aiData !== null && typeof data.aiData !== 'object') {
    errors.push('Field aiData must be an object');
  }

  if (data.appearanceData !== undefined && data.appearanceData !== null && typeof data.appearanceData !== 'object') {
    errors.push('Field appearanceData must be an object');
  }

  if (data.appearanceData?.storage !== undefined && data.appearanceData.storage !== null && typeof data.appearanceData.storage !== 'object') {
    errors.push('Field appearanceData.storage must be an object');
  }

  if (data.preferencesData !== undefined && data.preferencesData !== null && typeof data.preferencesData !== 'object') {
    errors.push('Field preferencesData must be an object');
  }

  if (data.preferencesData?.storage !== undefined && data.preferencesData.storage !== null && typeof data.preferencesData.storage !== 'object') {
    errors.push('Field preferencesData.storage must be an object');
  }

  if (data.memoirFilterConfig !== undefined && data.memoirFilterConfig !== null && typeof data.memoirFilterConfig !== 'object') {
    errors.push('Field memoirFilterConfig must be an object');
  }

  if (!data.version) {
    warnings.push('Missing version information');
  }

  if (data.timestamp === undefined || data.timestamp === null) {
    warnings.push('Missing timestamp');
  } else if (
    typeof data.timestamp !== 'number'
    || !Number.isFinite(data.timestamp)
    || data.timestamp < 0
  ) {
    warnings.push('Timestamp must be a number');
  }

  if (Array.isArray(data.logs)) {
    if (data.logs.length === 0) {
      warnings.push('Log data is empty');
    } else if (data.logs.length > 100000) {
      warnings.push(`Log count is very large (${data.logs.length}) and may impact performance`);
    }
  }

  if (Array.isArray(data.todos) && data.todos.length > 10000) {
    warnings.push(`Todo count is very large (${data.todos.length}) and may impact performance`);
  }

  if (Array.isArray(data.categories) && data.categories.length === 0) {
    errors.push('Category data is empty and cannot be restored safely');
  }

  if (Array.isArray(data.todoCategories) && data.todoCategories.length === 0) {
    errors.push('Todo category data is empty and cannot be restored safely');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

export function validateAndFixData(data: any): { data: any; result: ValidationResult } {
  const result = validateLocalData(data);

  if (!result.isValid || result.warnings.length > 0) {
    const fixedData = { ...data };

    if (!fixedData.logs) fixedData.logs = [];
    if (!fixedData.todos) fixedData.todos = [];
    if (!fixedData.categories) fixedData.categories = CATEGORIES;

    if (!fixedData.todoCategories) fixedData.todoCategories = MOCK_TODO_CATEGORIES;
    if (!fixedData.scopes) fixedData.scopes = SCOPES;
    if (!fixedData.goals) fixedData.goals = INITIAL_GOALS;
    if (!fixedData.majorGoals) fixedData.majorGoals = [];
    if (!fixedData.autoLinkRules) fixedData.autoLinkRules = [];
    if (!fixedData.reviewTemplates) fixedData.reviewTemplates = DEFAULT_REVIEW_TEMPLATES;
    if (!fixedData.checkTemplates) fixedData.checkTemplates = DEFAULT_CHECK_TEMPLATES;
    if (!fixedData.dailyReviews) fixedData.dailyReviews = [];
    if (!fixedData.weeklyReviews) fixedData.weeklyReviews = [];
    if (!fixedData.monthlyReviews) fixedData.monthlyReviews = [];
    if (!fixedData.onThisDayEntries) fixedData.onThisDayEntries = [];
    if (!fixedData.customNarrativeTemplates) fixedData.customNarrativeTemplates = [];
    if (!fixedData.filters) fixedData.filters = [];
    if (!fixedData.principles) fixedData.principles = [];
    if (!fixedData.selfBeliefs) fixedData.selfBeliefs = [];

    if (!fixedData.version) fixedData.version = '1.0.0';
    if (
      typeof fixedData.timestamp !== 'number'
      || !Number.isFinite(fixedData.timestamp)
      || fixedData.timestamp < 0
    ) {
      fixedData.timestamp = 0;
    }

    return { data: fixedData, result: validateLocalData(fixedData) };
  }

  return { data, result };
}

export function compareDataVersions(localData: any, cloudData: any): {
  isLocalNewer: boolean;
  isCloudNewer: boolean;
  isSame: boolean;
  localTimestamp: number;
  cloudTimestamp: number;
} {
  const localTimestamp = localData?.timestamp || 0;
  const cloudTimestamp = cloudData?.timestamp || 0;

  return {
    isLocalNewer: localTimestamp > cloudTimestamp,
    isCloudNewer: cloudTimestamp > localTimestamp,
    isSame: localTimestamp === cloudTimestamp,
    localTimestamp,
    cloudTimestamp
  };
}

export function getDataStats(data: any): {
  logsCount: number;
  todosCount: number;
  categoriesCount: number;
  scopesCount: number;
  reviewsCount: number;
  totalSize: string;
} {
  const stats = {
    logsCount: Array.isArray(data?.logs) ? data.logs.length : 0,
    todosCount: Array.isArray(data?.todos) ? data.todos.length : 0,
    categoriesCount: Array.isArray(data?.categories) ? data.categories.length : 0,
    scopesCount: Array.isArray(data?.scopes) ? data.scopes.length : 0,
    reviewsCount: (
      (Array.isArray(data?.dailyReviews) ? data.dailyReviews.length : 0) +
      (Array.isArray(data?.weeklyReviews) ? data.weeklyReviews.length : 0) +
      (Array.isArray(data?.monthlyReviews) ? data.monthlyReviews.length : 0)
    ),
    totalSize: '0 KB'
  };

  try {
    const jsonStr = JSON.stringify(data);
    const sizeInBytes = new Blob([jsonStr]).size;
    const sizeInKB = (sizeInBytes / 1024).toFixed(2);
    const sizeInMB = (sizeInBytes / (1024 * 1024)).toFixed(2);

    stats.totalSize = sizeInBytes > 1024 * 1024
      ? `${sizeInMB} MB`
      : `${sizeInKB} KB`;
  } catch (error) {
    console.error('[dataValidation] Failed to calculate data size:', error);
  }

  return stats;
}

export function canSafelyUpload(data: any): { canUpload: boolean; reason?: string } {
  const validation = validateLocalData(data);

  if (!validation.isValid) {
    return {
      canUpload: false,
      reason: validation.errors.join('; ')
    };
  }

  if (!data.logs || data.logs.length === 0) {
    return {
      canUpload: false,
      reason: 'Log data is empty and cannot be uploaded'
    };
  }

  return { canUpload: true };
}

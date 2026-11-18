/**
 * @file principleGroupUtils.ts
 * @updated 2026-11-18: Lets the settings assistant project the same principle library from read-only storage.
 * @updated 2026-11-16: Reuses the shared library group helpers so self-belief groups share the same behavior.
 * @updated 2026-11-08: Expires historical random-choice caches and keeps quota failures out of rendering.
 * @updated 2026-10-18: Adds immutable batch grouping and relative ordering helpers.
 * @input Persisted principle groups, principles, and scene card selections
 * @output Group normalization, filtering, and daily random principle resolution
 * @updated 2026-10-18: Adds stable principle groups and group-scoped daily selection.
 */
import type { SceneCardData } from '../types';
import {
  filterItemsByGroup,
  loadLibraryGroups,
  normalizeLibraryGroups,
  UNGROUPED_LIBRARY_ITEMS,
  type LibraryGroup
} from './libraryGroupUtils';

export type PrincipleGroup = LibraryGroup;

export interface GroupedPrinciple {
  id: string;
  title: string;
  frontText: string;
  backText: string;
  groupId?: string;
}

export const PRINCIPLE_GROUPS_STORAGE_KEY = 'lumostime_principle_groups';
export const UNGROUPED_PRINCIPLES = UNGROUPED_LIBRARY_ITEMS;

export const movePrinciplesToGroup = <T extends { id: string; groupId?: string }>(
  principles: T[], ids: string[], groupId?: string, targetId?: string, after = false
): T[] => {
  const selected = new Set(ids);
  const moving = principles.filter((item) => selected.has(item.id));
  if (!moving.length || (targetId && selected.has(targetId))) return principles;
  const remaining = principles.filter((item) => !selected.has(item.id));
  let index = targetId ? remaining.findIndex((item) => item.id === targetId) : -1;
  if (index >= 0) {
    if (after) index++;
  } else {
    index = remaining.length;
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (remaining[i].groupId === groupId) { index = i + 1; break; }
    }
  }
  return [...remaining.slice(0, index), ...moving.map((item) => ({ ...item, groupId })), ...remaining.slice(index)];
};

export const reorderPrincipleGroups = (groups: PrincipleGroup[], id: string, targetId: string, after = false): PrincipleGroup[] => {
  const source = groups.find((group) => group.id === id);
  if (!source || id === targetId || !groups.some((group) => group.id === targetId)) return groups;
  const remaining = groups.filter((group) => group.id !== id);
  const index = remaining.findIndex((group) => group.id === targetId) + (after ? 1 : 0);
  return [...remaining.slice(0, index), source, ...remaining.slice(index)];
};

export const normalizePrincipleGroups = normalizeLibraryGroups;

export const loadPrincipleGroups = (storage: Pick<Storage, 'getItem'> = localStorage): PrincipleGroup[] =>
  loadLibraryGroups(PRINCIPLE_GROUPS_STORAGE_KEY, storage);

export const loadGroupedPrinciples = (storage: Pick<Storage, 'getItem'> = localStorage): GroupedPrinciple[] => {
  try {
    const value = JSON.parse(storage.getItem('lumostime_principles') || '[]');
    return Array.isArray(value) ? value.filter((item) => item && typeof item.id === 'string'
      && typeof item.title === 'string' && typeof item.frontText === 'string') : [];
  } catch {
    return [];
  }
};

export const filterPrinciplesByGroup = filterItemsByGroup;

export const resolvePrincipleCard = (data: SceneCardData, date = new Date()): SceneCardData => {
  if (data.type !== 'principle' || !['random', 'library'].includes(data.principleSource || '')) return data;
  const principles = loadGroupedPrinciples();
  if (data.principleSource === 'library') {
    const principle = principles.find((item) => item.id === data.principleId);
    return principle
      ? { ...data, title: principle.title, frontText: principle.frontText, backText: principle.backText }
      : { ...data, title: data.title || '原则', frontText: '原则不存在', backText: '请重新选择原则' };
  }
  const groups = loadPrincipleGroups();
  const candidates = filterPrinciplesByGroup(principles, data.principleGroupId, groups);
  if (!candidates.length) {
    const missingGroup = data.principleGroupId && data.principleGroupId !== UNGROUPED_PRINCIPLES
      && !groups.some((group) => group.id === data.principleGroupId);
    return {
      ...data,
      title: '随机原则',
      frontText: missingGroup ? '原则分组已删除' : data.principleGroupId ? '该分组暂无原则' : '原则库为空，请先添加原则',
      backText: missingGroup ? '请重新选择原则分组' : '请在设置中添加原则'
    };
  }
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  // Daily choices are disposable UI state; never accumulate a new set forever.
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      const cachedDate = key?.match(/^principle_random_.*_(\d{4}-\d{2}-\d{2})(?:_|$)/)?.[1];
      if (key && cachedDate && cachedDate < today) localStorage.removeItem(key);
    }
  } catch (error) {
    console.warn('[principleGroupUtils] Failed to expire daily choices:', error);
  }
  // Preserve the existing all-library cache and isolate each group's daily selection.
  const cacheKey = `principle_random_${data.id}_${today}${data.principleGroupId ? `_${data.principleGroupId}` : ''}`;
  const cachedId = localStorage.getItem(cacheKey);
  const selected = candidates.find((item) => item.id === cachedId)
    || candidates[Math.floor(Math.random() * candidates.length)];
  if (selected.id !== cachedId) {
    try {
      localStorage.setItem(cacheKey, selected.id);
    } catch (error) {
      console.warn('[principleGroupUtils] Could not cache the daily choice:', error);
    }
  }
  return { ...data, title: selected.title, frontText: selected.frontText, backText: selected.backText };
};

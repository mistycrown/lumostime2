/**
 * @file selfBeliefGroupUtils.ts
 * @input Persisted self-belief groups and self-belief items
 * @output Self-belief group normalization, loading, and filtering
 * @pos Utility (Settings)
 * @description Mirrors principle grouping so self-beliefs can be categorized without changing the principle library format.
 */
import {
  filterItemsByGroup,
  loadLibraryGroups,
  normalizeLibraryGroups,
  UNGROUPED_LIBRARY_ITEMS,
  type LibraryGroup
} from './libraryGroupUtils';

export type SelfBeliefGroup = LibraryGroup;

export const SELF_BELIEF_GROUPS_STORAGE_KEY = 'lumostime_self_belief_groups';
export const UNGROUPED_SELF_BELIEFS = UNGROUPED_LIBRARY_ITEMS;

export const normalizeSelfBeliefGroups = normalizeLibraryGroups;

export const loadSelfBeliefGroups = (): SelfBeliefGroup[] => (
  loadLibraryGroups(SELF_BELIEF_GROUPS_STORAGE_KEY)
);

export const filterSelfBeliefsByGroup = filterItemsByGroup;

/**
 * @file libraryGroupUtils.ts
 * @updated 2026-11-18: Supports read-only storage adapters for group lookups.
 * @input Persisted library groups and group-aware items
 * @output Shared group normalization, storage loading, and filtering helpers
 * @pos Utility (Settings)
 * @description Keeps principle and self-belief group behavior identical while allowing each library to use its own storage key.
 */

export interface LibraryGroup {
  id: string;
  name: string;
}

export const UNGROUPED_LIBRARY_ITEMS = '__ungrouped__';

export const normalizeLibraryGroups = (value: unknown): LibraryGroup[] => {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((item) => {
    if (!item || typeof item.id !== 'string' || !item.id.trim()
      || typeof item.name !== 'string' || !item.name.trim() || ids.has(item.id.trim())) return [];
    ids.add(item.id.trim());
    return [{ id: item.id.trim(), name: item.name.trim() }];
  });
};

export const loadLibraryGroups = (storageKey: string, storage: Pick<Storage, 'getItem'> = localStorage): LibraryGroup[] => {
  try {
    return normalizeLibraryGroups(JSON.parse(storage.getItem(storageKey) || '[]'));
  } catch {
    return [];
  }
};

export const filterItemsByGroup = <T extends { groupId?: string }>(
  items: T[], groupId?: string, groups: LibraryGroup[] = []
): T[] => {
  if (!groupId) return items;
  if (groupId === UNGROUPED_LIBRARY_ITEMS) {
    return items.filter((item) => !item.groupId || !groups.some((group) => group.id === item.groupId));
  }
  return groups.some((group) => group.id === groupId)
    ? items.filter((item) => item.groupId === groupId)
    : [];
};

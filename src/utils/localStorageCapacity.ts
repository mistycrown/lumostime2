/**
 * @file localStorageCapacity.ts
 * @updated 2026-11-08: Separates scenes, disposable caches and repository fallback copies in quota diagnostics.
 * @input Optional browser localStorage inventory
 * @output Estimated UTF-16 sizes grouped by fixed diagnostic categories, without keys or values
 * @pos Utility (Storage Diagnostics)
 * @updated 2026-11-04: Adds privacy-preserving capacity evidence for quota failures.
 */
const classifyStorageKey = (key: string): string => {
  if (/chat.*session|assistant.*(?:history|background)|background.*(?:call|history)/i.test(key)) return 'ai_history';
  if (/assistant.*memory/i.test(key)) return 'ai_memory';
  if (/assistant.*reminder/i.test(key)) return 'ai_reminders';
  if (/assistant.*letter|dream_state/i.test(key)) return 'ai_other_records';
  if (/^sceneGroupState$|^sceneTimeSlots$/.test(key)) return 'scenes';
  if (/^principle_random_|^scene_card(?:s)?_/.test(key)) return 'runtime_caches';
  if (/^lumostime_repo:/.test(key)) return 'repository_fallback';
  if (/preset|theme/i.test(key)) return 'appearance_presets';
  if (/background|sticker|icon|decoration/i.test(key)) return 'appearance_assets';
  if (/sync.*checkpoint/i.test(key)) return 'sync_checkpoints';
  if (/repo:|lumostime_(?:logs|todos|dailyReviews|weeklyReviews|monthlyReviews)/i.test(key)) return 'user_records';
  return 'other';
};

export const getLocalStorageCapacitySummary = (): Record<string, unknown> => {
  const groups: Record<string, { estimated_bytes: number; key_count: number; largest_entry_estimated_bytes: number }> = {};
  let estimatedBytes = 0;
  let keyCount = 0;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key === null) continue;
      const value = localStorage.getItem(key);
      const bytes = (key.length + (value?.length || 0)) * 2;
      const group = classifyStorageKey(key);
      groups[group] ||= { estimated_bytes: 0, key_count: 0, largest_entry_estimated_bytes: 0 };
      groups[group].estimated_bytes += bytes;
      groups[group].key_count += 1;
      groups[group].largest_entry_estimated_bytes = Math.max(groups[group].largest_entry_estimated_bytes, bytes);
      estimatedBytes += bytes;
      keyCount += 1;
    }
    return { available: true, estimated_bytes: estimatedBytes, key_count: keyCount, groups };
  } catch {
    return { available: false };
  }
};

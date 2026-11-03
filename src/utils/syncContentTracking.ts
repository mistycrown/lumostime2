/**
 * @file syncContentTracking.ts
 * @input Local storage values and content-change notifications
 * @output Lightweight legacy-write detection and bounded, coalesced content checks
 * @pos Utility (Cloud Sync)
 * @updated 2026-11-03: Avoids rebuilding the complete backup during unchanged idle audits and notification bursts.
 */
export const createStorageChangeDetector = (storage: Pick<Storage, 'length' | 'key' | 'getItem'>) => {
  let previous: Map<string, string | null> | undefined;
  return () => {
    const next = new Map<string, string | null>();
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null) next.set(key, storage.getItem(key));
    }
    const changed = previous !== undefined && (next.size !== previous.size
      || [...next].some(([key, value]) => !previous!.has(key) || previous!.get(key) !== value));
    previous = next;
    return changed;
  };
};

export const createCoalescedSyncCheck = (
  check: () => void,
  { delayMs = 200, maxWaitMs = 2000 } = {}
) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstAt: number | undefined;
  let disposed = false;
  const flush = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    firstAt = undefined;
    if (!disposed) check();
  };
  return {
    request() {
      if (disposed) return;
      firstAt ??= Date.now();
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(flush, Math.max(0, Math.min(delayMs, firstAt + maxWaitMs - Date.now())));
    },
    flush,
    dispose() {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
    }
  };
};

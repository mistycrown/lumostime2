/**
 * @file aiStorageDebugBudget.ts
 * @input Persisted chat sessions or assistant call history records
 * @output Records with bounded optional diagnostic payloads and unchanged user content
 * @pos Utility (AI Storage)
 * @updated 2026-11-04: Limits redundant debug payloads while retaining conversation and rollback data.
 */
export const AI_STORAGE_DEBUG_BUDGET_BYTES = 256 * 1024;

type DebugRecord = Record<string, unknown>;

const asRecord = (value: unknown): DebugRecord | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as DebugRecord : null
);

export const boundAIStorageDebugData = (records: unknown[], kind: 'sessions' | 'history'): unknown[] => {
  const candidates: { record: DebugRecord; key: string; bytes: number; at: number }[] = [];
  const collect = (value: unknown) => {
    const record = asRecord(value);
    if (!record) return;
    for (const key of ['debugSections', 'debugExchange']) {
      if (record[key] === undefined) continue;
      const at = typeof record.createdAt === 'number' ? record.createdAt
        : Date.parse(String(record.completedAt || record.requestedAt || '')) || 0;
      let bytes = Infinity;
      try { bytes = (JSON.stringify(record[key])?.length || 0) * 2; } catch {}
      candidates.push({ record, key, bytes, at });
    }
  };
  records.forEach((value) => {
    const record = asRecord(value);
    if (kind === 'sessions' && Array.isArray(record?.messages)) record.messages.forEach(collect);
    else collect(value);
  });
  let remaining = AI_STORAGE_DEBUG_BUDGET_BYTES;
  const omitted = new Map<DebugRecord, Set<string>>();
  candidates.sort((left, right) => right.at - left.at).forEach(({ record, key, bytes }) => {
    if (bytes <= remaining) remaining -= bytes;
    else {
      const keys = omitted.get(record) || new Set<string>();
      keys.add(key);
      omitted.set(record, keys);
    }
  });
  if (omitted.size === 0) return records;
  const trim = (value: unknown): unknown => {
    const record = asRecord(value);
    const keys = record && omitted.get(record);
    if (!record || !keys) return value;
    return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.has(key)));
  };
  return records.map((value) => {
    const record = asRecord(value);
    if (kind === 'sessions' && Array.isArray(record?.messages)) {
      const originalMessages = record.messages;
      const messages = originalMessages.map(trim);
      return messages.some((message, index) => message !== originalMessages[index]) ? { ...record, messages } : value;
    }
    return trim(value);
  });
};

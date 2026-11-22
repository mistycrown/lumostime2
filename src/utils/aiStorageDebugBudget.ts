/**
 * @file aiStorageDebugBudget.ts
 * @updated 2026-11-22: Bounds organizer snapshots and preserves summaries of oversized newest requests.
 * @input Persisted chat sessions or assistant call history records
 * @output Records with bounded optional diagnostic payloads and unchanged user content
 * @pos Utility (AI Storage)
 * @updated 2026-11-04: Limits redundant debug payloads while retaining conversation and rollback data.
 */
export const AI_STORAGE_DEBUG_BUDGET_BYTES = 256 * 1024;

type DebugRecord = Record<string, unknown>;
type DebugStorageKind = 'sessions' | 'history' | 'runs';
const DEBUG_KEYS = ['debugSections', 'debugExchange', 'debugExchanges'];

const asRecord = (value: unknown): DebugRecord | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as DebugRecord : null
);

export const stripAIStorageDebugData = <T>(records: T[], kind: DebugStorageKind): T[] => records.map(value => {
  const record = asRecord(value);
  if (!record) return value;
  if (kind === 'sessions' && Array.isArray(record.messages)) {
    return { ...record, messages: stripAIStorageDebugData(record.messages, 'history') } as T;
  }
  return Object.fromEntries(Object.entries(record).filter(([key]) => !DEBUG_KEYS.includes(key))) as T;
});

const compactDebugValue = (value: unknown, key: string): unknown => {
  const notice = '调试快照超过缓存限额，已保留截断摘要。';
  const preview = (body: unknown) => ({ storageNotice: notice, preview: (JSON.stringify(body) || '').slice(0, 16000) });
  const compactExchange = (value: unknown) => {
    const exchange = asRecord(value);
    if (!exchange) return value;
    const request = asRecord(exchange.request);
    const response = asRecord(exchange.response);
    return { ...exchange,
      ...(request ? { request: { ...request, body: preview(request.body) } } : {}),
      ...(response ? { response: { ...response, body: preview(response.body) } } : {})
    };
  };
  if (key === 'debugExchange') return compactExchange(value);
  if (!Array.isArray(value)) return value;
  if (key === 'debugExchanges') return value.slice(-2).map(compactExchange);
  return [{ label: '缓存状态', blocks: [{ label: '快照摘要', content: notice }] }, ...value.slice(-2).map(section => {
    const record = asRecord(section);
    if (!record) return section;
    return { ...record,
      ...(record.exchange ? { exchange: compactExchange(record.exchange) } : {}),
      ...(Array.isArray(record.blocks) ? { blocks: record.blocks.slice(-2).map(block => {
        const record = asRecord(block);
        return record ? { ...record, content: String(record.content || '').slice(0, 8000) } : block;
      }) } : {})
    };
  })];
};

export const boundAIStorageDebugData = <T>(records: T[], kind: DebugStorageKind): T[] => {
  const candidates: { record: DebugRecord; key: string; bytes: number; at: number }[] = [];
  const collect = (value: unknown) => {
    const record = asRecord(value);
    if (!record) return;
    for (const key of DEBUG_KEYS) {
      if (record[key] === undefined) continue;
      const at = typeof record.createdAt === 'number' ? record.createdAt
        : Date.parse(String(record.completedAt || record.requestedAt || record.startedAt || '')) || 0;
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
  const compacted = new Map<DebugRecord, { key: string; value: unknown }>();
  candidates.sort((left, right) => right.at - left.at).forEach(({ record, key, bytes }) => {
    if (bytes > AI_STORAGE_DEBUG_BUDGET_BYTES && Number.isFinite(bytes) && remaining === AI_STORAGE_DEBUG_BUDGET_BYTES) {
      const value = compactDebugValue(record[key], key);
      const compactBytes = JSON.stringify(value).length * 2;
      if (compactBytes <= remaining) {
        remaining -= compactBytes;
        compacted.set(record, { key, value });
        return;
      }
    }
    if (bytes <= remaining) remaining -= bytes;
    else {
      const keys = omitted.get(record) || new Set<string>();
      keys.add(key);
      omitted.set(record, keys);
    }
  });
  if (omitted.size === 0 && compacted.size === 0) return records;
  const trim = (value: unknown): unknown => {
    const record = asRecord(value);
    const compact = record && compacted.get(record);
    if (record && compact) return { ...record, [compact.key]: compact.value };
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
  }) as T[];
};

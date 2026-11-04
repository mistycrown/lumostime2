/**
 * @file aiErrorReporting.ts
 * @updated 2026-11-04: Avoids duplicate request reports for already diagnosed chat persistence failures.
 * @input AI configuration, request failure and transport metadata
 * @output Deduplicated diagnostics containing only allowlisted request metadata
 * @pos Service (AI Diagnostics)
 * @updated 2026-11-04: Reports AI failures without prompts, response bodies or credentials.
 */
import type { AIConfig, AIDebugExchange } from './aiService';
import { reportDiagnostic } from './errorReporting';

interface AIErrorMetadata {
  operation: string;
  transport?: AIDebugExchange['transport'];
  status?: number;
  startedAt?: number;
  signal?: AbortSignal;
}

const reportedErrors = new WeakMap<object, string>();
const storageReports = new Map<string, { at: number; eventId: string }>();

export const reportAIStorageFailure = (error: unknown, operation: string): string | null => {
  try {
    const category = /quota/i.test(String((error as Error)?.name || '')) ? 'storage_quota' : 'storage_error';
    const key = `${operation}:${category}`;
    const previous = storageReports.get(key);
    if (previous && Date.now() - previous.at < 60_000) return previous.eventId;
    const eventId = reportDiagnostic('ai_storage_failed', {
      feature: 'ai', operation, category
    });
    if (eventId) storageReports.set(key, { at: Date.now(), eventId });
    return eventId;
  } catch {
    return null;
  }
};

export const reportAIRequestFailure = (
  config: Pick<AIConfig, 'provider' | 'baseUrl' | 'modelName'>,
  error: unknown,
  metadata: AIErrorMetadata
): string | null => {
  try {
    if (metadata.signal?.aborted || (error instanceof Error
      && ['AbortError', 'AssistantMemoryStorageError', 'AssistantReminderStorageError', 'AIChatStorageError'].includes(error.name))) return null;
    if (error && typeof error === 'object' && reportedErrors.has(error)) return reportedErrors.get(error)!;
    const candidate = error as { message?: unknown; error?: unknown; status?: unknown; debug?: AIDebugExchange } | null;
    const status = metadata.status || Number(candidate?.status) || candidate?.debug?.response?.status || 0;
    const message = String(candidate?.message || candidate?.error || '');
    const category = status === -4 || /timeout|timed out/i.test(message) ? 'timeout'
      : status === -8 ? 'unexpected_abort'
      : status === 401 || status === 403 ? 'authentication'
      : status === 429 ? 'rate_limit'
      : status >= 400 ? 'http_error'
      : status < 0 || /unexpected end of stream|connection reset|connection closed|socket/i.test(message) ? 'network'
      : error instanceof SyntaxError ? 'invalid_json'
      : /quota/i.test(String((error as Error)?.name || '')) ? 'storage_quota'
      : /fetch|network|connection|socket/i.test(message) || status < 0 ? 'network'
      : 'invalid_result';
    let endpointOrigin = 'invalid';
    try {
      endpointOrigin = new URL(config.baseUrl || (config.provider === 'gemini'
        ? 'https://generativelanguage.googleapis.com' : 'https://api.openai.com')).origin;
    } catch {}
    const eventId = reportDiagnostic(`ai_request_failed:${category}`, {
      feature: 'ai',
      operation: metadata.operation,
      provider: config.provider,
      model: config.modelName.slice(0, 120),
      endpoint_origin: endpointOrigin,
      transport: metadata.transport || candidate?.debug?.transport || 'unknown',
      status,
      category,
      ...(metadata.startedAt !== undefined ? { duration_ms: Math.max(0, Date.now() - metadata.startedAt) } : {})
    });
    if (eventId && error && typeof error === 'object') reportedErrors.set(error, eventId);
    return eventId;
  } catch {
    return null;
  }
};

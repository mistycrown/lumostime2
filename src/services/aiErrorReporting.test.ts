/**
 * @file aiErrorReporting.test.ts
 * @updated 2026-11-04: Blocks provider requests when chat persistence cannot be made durable.
 * @input Mock AI transports, provider failures and diagnostic capture
 * @output Regression coverage for safe metadata, cancellation and request failure delivery
 * @pos Service test
 * @updated 2026-11-04: Covers shared AI failure reporting without live telemetry.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportDiagnostic } from './errorReporting';
import { reportAIRequestFailure } from './aiErrorReporting';
import { aiService, normalizeNativeFetchError } from './aiService';
import { aiChatStorageService } from './aiChatStorageService';
import { getRetryableAIErrorMessage } from '../components/ai-chat/AIBackfillChatHelpers';

vi.mock('./errorReporting', () => ({ reportDiagnostic: vi.fn(() => 'ai-event') }));

const config = { provider: 'openai' as const, apiKey: 'private-key',
  baseUrl: 'https://user:password@example.test/private/path?token=private-token', modelName: 'test-model' };

describe('AI failure diagnostics', () => {
  beforeEach(() => {
    vi.mocked(reportDiagnostic).mockClear();
    vi.spyOn(aiService, 'getConfig').mockReturnValue(config);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    [-4, 'timeout'], [-8, 'unexpected_abort'], [401, 'authentication'], [403, 'authentication'],
    [429, 'rate_limit'], [503, 'http_error'], [-6, 'network']
  ])('classifies native/HTTP status %s as %s', (status, category) => {
    reportAIRequestFailure(config, { status, error: 'private response and private-key' }, {
      operation: 'assistant_foreground', transport: 'native-http', startedAt: Date.now() - 500
    });
    expect(reportDiagnostic).toHaveBeenCalledWith(`ai_request_failed:${category}`, expect.objectContaining({
      category, status, provider: 'openai', model: 'test-model', endpoint_origin: 'https://example.test',
      transport: 'native-http', duration_ms: expect.any(Number)
    }));
    expect(JSON.stringify(vi.mocked(reportDiagnostic).mock.calls)).not.toMatch(/password|private|user:/);
  });

  it('ignores explicit cancellations but reports an unexpected native abort', () => {
    const controller = new AbortController();
    controller.abort();
    reportAIRequestFailure(config, new Error('aborted'), { operation: 'chat', signal: controller.signal });
    reportAIRequestFailure(config, new DOMException('stopped', 'AbortError'), { operation: 'chat' });
    expect(reportDiagnostic).not.toHaveBeenCalled();
    reportAIRequestFailure(config, { status: -8, error: 'Request was aborted' }, { operation: 'chat' });
    expect(reportDiagnostic).toHaveBeenCalledOnce();
  });

  it.each(['openai', 'gemini'] as const)('reports %s HTTP failures once across service and UI catches', async (provider) => {
    vi.mocked(aiService.getConfig).mockReturnValue({ ...config, provider });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429,
      text: async () => JSON.stringify({ error: { message: 'private response and private-key' } }) }));
    let failure: unknown;
    try {
      await aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground',
        systemPrompt: 'private system prompt', userPrompt: 'private user prompt' });
    } catch (error) {
      failure = error;
      getRetryableAIErrorMessage(error);
    }
    expect(failure).toBeInstanceOf(Error);
    expect(reportDiagnostic).toHaveBeenCalledOnce();
    expect(reportDiagnostic).toHaveBeenCalledWith('ai_request_failed:rate_limit', expect.objectContaining({
      provider, operation: 'assistant_foreground', status: 429
    }));
    expect(JSON.stringify(vi.mocked(reportDiagnostic).mock.calls)).not.toMatch(/private|password/);
  });

  it('reports a non-JSON HTTP response using its real status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502,
      text: async () => '<html>private gateway response</html>' }));
    await expect(aiService.requestStructuredJsonWithDebug({ systemPrompt: 'system', userPrompt: 'user',
      normalizeResult: (value) => value })).rejects.toBeInstanceOf(SyntaxError);
    expect(reportDiagnostic).toHaveBeenCalledWith('ai_request_failed:http_error', expect.objectContaining({ status: 502 }));
  });

  it('rejects a failed HTTP response even when its JSON has no error property', async () => {
    const normalizeResult = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503, text: async () => '{}' }));
    await expect(aiService.requestStructuredJsonWithDebug({ systemPrompt: 'system', userPrompt: 'user', normalizeResult }))
      .rejects.toThrow('HTTP 503');
    expect(normalizeResult).not.toHaveBeenCalled();
  });

  it('records normalization failures and leaves successful requests unreported', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: '{}' } }] }) }));
    await expect(aiService.requestAssistantUnifiedTurnWithDebug({ mode: 'foreground', systemPrompt: 'system', userPrompt: 'user' }))
      .rejects.toThrow('no assistant decision');
    expect(reportDiagnostic).toHaveBeenCalledWith('ai_request_failed:invalid_result', expect.any(Object));
    vi.mocked(reportDiagnostic).mockClear();
    await aiService.requestStructuredJsonWithDebug({ systemPrompt: 'system', userPrompt: 'user', normalizeResult: (value) => value });
    expect(reportDiagnostic).not.toHaveBeenCalled();
  });

  it('does not replace a request failure if diagnostics are unavailable', () => {
    vi.mocked(reportDiagnostic).mockImplementationOnce(() => { throw new Error('storage unavailable'); });
    expect(reportAIRequestFailure(config, new Error('failed'), { operation: 'chat' })).toBeNull();
  });

  it('treats the reported Android end-of-stream failure as a transport error instead of invalid JSON', () => {
    let failure: unknown;
    try {
      normalizeNativeFetchError({ status: -1,
        error: 'There was an error with the request: unexpected end of stream on com.android.okhttp.Address@b4694465' });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
    expect(failure).toMatchObject({ status: -1 });
    expect(getRetryableAIErrorMessage(failure)).toContain('网络连接失败');
    expect(reportDiagnostic).toHaveBeenCalledWith('ai_request_failed:network', expect.objectContaining({ status: -1 }));
  });

  it('keeps native timeout codes instead of exposing a misleading JSON parse error', () => {
    expect(() => normalizeNativeFetchError({ status: -4, error: 'Request timed out' })).toThrow('Request timed out');
  });

  it('does not call the AI provider when chat persistence fails', async () => {
    vi.spyOn(aiChatStorageService, 'flush').mockRejectedValueOnce(new Error('unsaved chat'));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(aiService.requestStructuredJsonWithDebug({ systemPrompt: 'system', userPrompt: 'user',
      normalizeResult: (value) => value })).rejects.toThrow('unsaved chat');
    expect(fetch).not.toHaveBeenCalled();
  });
});

/**
 * @file errorReporting.integration.test.ts
 * @updated 2026-11-19: Covers reset diagnostics after restart even when the console and optional sponsorship lookup fail.
 * @updated 2026-11-09: Covers manual receipts with an empty console buffer and content-free AI storage state.
 * @updated 2026-11-08: Verifies capacity diagnostics in manually submitted console reports.
 * @updated 2026-11-04: Verifies aggregate quota evidence remains free of storage contents and custom keys.
 * @updated 2026-11-04: Verifies normalized long-log contexts, attachments and AI content isolation.
 * @input Real Sentry SDK with isolated transport responses and local diagnostic identity
 * @output Regression coverage for repeated imports, delivery failures and manual report receipts
 * @pos Test
 * @updated 2026-10-25: Verifies receipt IDs survive SDK processing without sending real telemetry.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Sentry from '@sentry/react';
import { DIAGNOSTICS_KEYS } from '../constants/storageKeys';

const transport = vi.hoisted(() => ({ statusCode: 200, offline: false, events: [] as Sentry.ErrorEvent[], attachments: [] as Uint8Array[] }));
const sponsorshipLookup = vi.hoisted(() => vi.fn(async () => false));

vi.mock('@sentry/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/react')>();
  return {
    ...actual,
    init: (options: Parameters<typeof actual.init>[0]) => actual.init({
      ...options,
      sendClientReports: false,
      transport: () => ({
        send: async (envelope) => {
          if (transport.offline) throw new Error('offline');
          for (const [header, event] of envelope[1]) {
            if (header.type === 'event') transport.events.push(event as Sentry.ErrorEvent);
            if (header.type === 'attachment') transport.attachments.push(event as Uint8Array);
          }
          return { statusCode: transport.statusCode };
        },
        flush: async () => true
      })
    })
  };
});

vi.mock('./redemptionService', () => ({ RedemptionService: class { isVerified = sponsorshipLookup; } }));

import { getRecentConsoleEntries, initializeErrorReporting, reportDiagnostic, reportException, reportRecentConsoleErrors, retryErrorReport, waitForErrorReport } from './errorReporting';

const backupError = () => {
  const error = new SyntaxError('Unterminated string in JSON at position 70357 (line 2158 column 36)');
  error.stack = `${error.name}: ${error.message}\n    at JSON.parse (<anonymous>)\n    at reader.onload (https://localhost/assets/app.js:11251:42662)`;
  return error;
};

describe('real Sentry error report delivery', () => {
  beforeAll(() => {
    const values = new Map<string, string>([[DIAGNOSTICS_KEYS.USER_ID, '1234567890123456']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      get length() { return values.size; },
      key: (index: number) => [...values.keys()][index] ?? null
    });
    vi.stubGlobal('window', { addEventListener: () => {} });
    vi.stubEnv('VITE_SENTRY_DSN', 'https://public@example.invalid/1');
  });

  beforeEach(() => {
    transport.events.length = 0;
    transport.attachments.length = 0;
    transport.statusCode = 200;
    transport.offline = false;
    initializeErrorReporting();
  });

  afterEach(async () => { await Sentry.close(1000); });

  it('sends a storage diagnostic receipt even when no console error was captured', async () => {
    expect(getRecentConsoleEntries()).toEqual([]);
    const diagnostic = {
      reason: 'history_reset', outcome: 'blocked', source: 'cloud_restore',
      before: { sessions: 2, messages: 21 }, after: { sessions: 1, messages: 0 },
      timestamp: '2026-11-19T00:00:00.000Z'
    };
    const key = 'lumostime_diagnostics_ai_chat';
    localStorage.setItem(key, JSON.stringify({ ...diagnostic, conversation: 'private chat canary' }));
    sponsorshipLookup.mockRejectedValueOnce(new Error('Sponsorship lookup unavailable'));
    const result = await reportRecentConsoleErrors();
    localStorage.removeItem(key);
    expect(result).toMatchObject({ status: 'sent', userId: '1234567890123456' });
    expect(transport.events).toHaveLength(1);
    expect(transport.events[0].level).toBe('info');
    expect(transport.events[0].contexts?.recent_console_errors).toMatchObject({ count: 0, entries: [] });
    expect(transport.events[0].contexts?.local_storage_capacity?.available).toBe(true);
    expect(transport.events[0].contexts?.diagnostic?.ai_storage).toMatchObject({
      cached_session_count: 0, cached_background_history_count: 0, indexed_db_ready: false
    });
    expect(transport.events[0].contexts?.diagnostic?.ai_chat_history).toEqual(diagnostic);
    expect(JSON.stringify(transport.events[0])).not.toContain('private chat canary');
  });

  it('delivers both repeated import IDs with user identity and console context', async () => {
    const firstId = reportException(backupError(), { operation: 'import_json_backup' })!;
    await expect(waitForErrorReport(firstId)).resolves.toMatchObject({ status: 'sent', eventId: firstId });
    const secondId = reportException(backupError(), { operation: 'import_json_backup' })!;
    await expect(waitForErrorReport(secondId)).resolves.toEqual({ status: 'sent', eventId: secondId, userId: '1234567890123456' });
    expect(secondId).not.toBe(firstId);
    expect(transport.events.map((event) => event.event_id)).toEqual([firstId, secondId]);
    expect(transport.events[1].user).toEqual({ id: '1234567890123456', username: '1234567890123456' });
    expect(transport.events[1].contexts?.recent_console_errors).toHaveProperty('entries');
  });

  it('reuses one delivered receipt when the same exception reaches two catch handlers', async () => {
    const error = backupError();
    const firstId = reportException(error)!;
    expect(reportException(error)).toBe(firstId);
    await waitForErrorReport(firstId);
    expect(reportException(error)).toBe(firstId);
    expect(transport.events).toHaveLength(1);
  });

  it('can report an exception already captured by an automatic handler', async () => {
    const error = backupError();
    Sentry.captureException(error);
    await Sentry.flush(1000);
    const reference = reportException(error)!;
    await expect(waitForErrorReport(reference)).resolves.toMatchObject({ status: 'sent', eventId: reference });
    expect(transport.events).toHaveLength(2);
  });

  it('retains SDK deduplication for automatic events without a receipt', async () => {
    Sentry.captureException(backupError());
    await Sentry.flush(1000);
    Sentry.captureException(backupError());
    await Sentry.flush(1000);
    expect(transport.events).toHaveLength(1);
  });

  it('does not report success on HTTP 429 even when flush succeeds', async () => {
    transport.statusCode = 429;
    const id = reportException(backupError())!;
    await expect(waitForErrorReport(id)).resolves.toEqual({ status: 'failed' });
    await expect(Sentry.flush(1000)).resolves.toBe(true);
  });

  it('retries a network failure with a fresh delivered reference', async () => {
    transport.offline = true;
    const id = reportException(backupError())!;
    await expect(waitForErrorReport(id)).resolves.toEqual({ status: 'failed' });
    transport.offline = false;
    const result = await retryErrorReport(id);
    expect(result.status).toBe('sent');
    if (result.status !== 'sent') throw new Error('Missing receipt');
    expect(result.eventId).not.toBe(id);
    expect(result.eventId).toBe(transport.events[0].event_id);
    expect(result.userId).toBe(transport.events[0].user?.id);
  });

  it('delivers repeated manual reports instead of deduplicating their fixed message', async () => {
    console.warn('Import diagnostics available');
    expect((await reportRecentConsoleErrors()).status).toBe('sent');
    expect((await reportRecentConsoleErrors()).status).toBe('sent');
    expect(transport.events).toHaveLength(2);
    expect(transport.events[0].event_id).not.toBe(transport.events[1].event_id);
  });

  it('preserves Chinese and escaped log entries through real SDK normalization', async () => {
    for (let index = 0; index < 30; index += 1) console.warn(`日志-${index}: ${'中文\\\"'.repeat(600)}`);
    await reportRecentConsoleErrors();
    const summary = transport.events[0].contexts?.recent_console_errors!;
    const entries = summary.entries as { message: string }[];
    expect(entries).toHaveLength(30);
    expect(entries[29].message).toContain('日志-29');
    expect(entries[29].message).not.toBe('[Object]');
    const attachment = JSON.parse(new TextDecoder().decode(transport.attachments[0]));
    expect(attachment.entries).toHaveLength(30);
    expect(attachment.entries[29].message.length).toBeGreaterThan(entries[29].message.length);
  });

  it('excludes console context, attachments and breadcrumbs from AI reports', async () => {
    console.error('private prompt and provider body');
    Sentry.addBreadcrumb({ message: 'private user content', category: 'console' });
    const eventId = reportDiagnostic('ai_request_failed:timeout', { feature: 'ai', status: -4 })!;
    await waitForErrorReport(eventId);
    expect(transport.events[0].contexts?.recent_console_errors).toBeUndefined();
    expect(transport.events[0].breadcrumbs || []).toEqual([]);
    expect(transport.attachments).toEqual([]);
    expect(JSON.stringify(transport.events[0])).not.toContain('private');
  });

  it('attaches useful capacity evidence without exposing custom storage keys or values', async () => {
    localStorage.setItem('private-capacity-canary-key', 'private-capacity-canary-content');
    try {
      const eventId = reportDiagnostic('ai_storage_failed', { feature: 'ai', category: 'storage_quota' })!;
      await waitForErrorReport(eventId);
      const summary = transport.events[0].contexts?.local_storage_capacity!;
      expect(summary.available).toBe(true);
      expect(summary.estimated_bytes).toBeGreaterThan(0);
      expect(JSON.stringify(transport.events[0])).not.toContain('private-capacity-canary');
    } finally {
      localStorage.removeItem('private-capacity-canary-key');
    }
  });

  it('includes capacity evidence in manual console receipts even without a quota exception', async () => {
    console.warn('storage migration warning');
    await reportRecentConsoleErrors();
    expect(transport.events[0].contexts?.local_storage_capacity?.available).toBe(true);
  });
});

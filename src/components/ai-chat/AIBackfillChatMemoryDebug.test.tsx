/**
 * @file AIBackfillChatMemoryDebug.test.tsx
 * @updated 2026-11-22: Verifies the shared debug viewer entry for automatic organizer runs.
 * @input Organizer history with stored request snapshots
 * @output Render coverage for the shared debug viewer entry
 * @pos Test (AI Memory Diagnostics)
 * @updated 2026-11-22: Covers enabled/disabled debug entries in memory history.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AIBackfillChatMemoryDreamHistory } from './AIBackfillChatMemoryDreamHistory';
import type { MemoryDreamRun } from '../../types/assistantMemory';

it('renders a debug entry for captured automatic runs only when debug mode is enabled', () => {
  const run: MemoryDreamRun = {
    id: 'run', status: 'completed', startedAt: '2026-11-22T01:00:00Z', changes: [], conflicts: [],
    debugExchanges: [{ provider: 'openai', requestedAt: '', completedAt: '',
      request: { url: '', method: 'POST', headers: {}, body: {} }, response: { status: 200, ok: true, body: {} } }]
  };
  const props = { runs: [run], onRevert: vi.fn(), onClear: vi.fn(), onOpenDebug: vi.fn() };
  expect(renderToStaticMarkup(<AIBackfillChatMemoryDreamHistory {...props} debugMode />)).toContain('查看调试');
  expect(renderToStaticMarkup(<AIBackfillChatMemoryDreamHistory {...props} debugMode={false} />)).not.toContain('查看调试');
  expect(renderToStaticMarkup(<AIBackfillChatMemoryDreamHistory {...props} runs={[{ ...run, debugExchanges: [] }]} debugMode />)).not.toContain('查看调试');
});

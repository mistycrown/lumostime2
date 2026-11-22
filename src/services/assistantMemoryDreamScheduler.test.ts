/** @file assistantMemoryDreamScheduler.test.ts @input Clock/config and organizer results @output Cadence, migration, off-switch and bounded retry regressions @updated 2026-11-10 @updated 2026-11-22 */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./assistantMemoryDreamService', () => ({ assistantMemoryDreamService: { organizeMemory: vi.fn(async () => ({ status: 'completed' })), listRuns: vi.fn(() => []) } }));
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { assistantMemoryDreamScheduler as service } from './assistantMemoryDreamScheduler';
import { assistantMemoryConfigService as config } from './assistantMemoryConfigService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { aiChatStorageService } from './aiChatStorageService';
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true }); });
it('persists automatic organization as a user command with progress and an assistant result', async () => {
  const now = Date.now(); config.saveConfig({ dreamIntervalHours: 72 }); service.getRuntime(now);
  await service.runDueDream(now + 72 * 3600000);
  const sessions = aiChatStorageService.getSessions() as any[];
  expect(sessions[0].messages[0]).toMatchObject({ role: 'user', content: expect.stringContaining('自动整理记忆') });
  expect(sessions[0].messages[1]).toMatchObject({ role: 'assistant', content: expect.stringContaining('自动整理完成') });
  expect(sessions[0].messages[1].tone).not.toBe('pending');
});
it.each([24, 72, 168, 336] as const)('starts after the configured %s hour cadence', async hours => {
  const now = Date.now(); config.saveConfig({ dreamIntervalHours: hours });
  expect(await service.runDueDream(now)).toBe('not_due');
  expect(await service.runDueDream(now + hours * 3600000 - 1)).toBe('not_due');
  expect(await service.runDueDream(now + hours * 3600000)).toBe('completed');
  expect(service.getRuntime().nextDueAt).toBe(now + 2 * hours * 3600000);
});
it('migrates an existing runtime to the selected cadence from the last completed run', () => {
  const completedAt = '2026-11-19T22:03:28.000Z';
  vi.mocked(assistantMemoryDreamService.listRuns).mockReturnValue([{ status: 'completed', completedAt } as any]);
  config.saveConfig({ dreamIntervalHours: 72 });
  localStorage.setItem('{{SECRET_ucjwoojk}}', JSON.stringify({ nextDueAt: 123, failures: 0 }));
  const runtime = service.getRuntime(Date.parse('2026-11-22T07:21:00.000Z'));
  expect(runtime.nextDueAt).toBe(Date.parse(completedAt) + 72 * 3600000);
});
it('does not depend on background-agent enablement, and respects separate memory/auto switches', async () => {
  const now = Date.now(); config.saveConfig({ dreamIntervalHours: 24 }); service.getRuntime(now);
  assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), enabled: false });
  expect(await service.runDueDream(now + 24 * 3600000)).toBe('completed');
  config.saveConfig({ autoDreamEnabled: false });
  expect(await service.runDueDream(now + 7 * 86400000)).toBe('disabled');
  config.saveConfig({ autoDreamEnabled: true });
  assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: false });
  expect(await service.runDueDream(now + 7 * 86400000)).toBe('disabled');
});
it('retries after 30 minutes and stops after three failures', async () => {
  vi.mocked(assistantMemoryDreamService.organizeMemory).mockResolvedValue({ status: 'failed' } as any);
  const now = Date.now(); config.saveConfig({ dreamIntervalHours: 24 }); service.getRuntime(now); const due = now + 86400000;
  await service.runDueDream(due); expect(service.getRuntime().retryAt).toBe(due + 1800000);
  expect(await service.runDueDream(due + 1)).toBe('not_due');
  await service.runDueDream(due + 1800000); await service.runDueDream(due + 3600000);
  expect(service.getRuntime().retryAt).toBeUndefined();
  expect(service.getRuntime().nextDueAt).toBeGreaterThan(due + 3600000);
});

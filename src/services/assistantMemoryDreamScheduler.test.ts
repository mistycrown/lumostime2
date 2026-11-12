/** @file assistantMemoryDreamScheduler.test.ts @input Clock/config and organizer results @output Cadence, off-switch and bounded retry regressions @updated 2026-11-10 */
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./assistantMemoryDreamService', () => ({ assistantMemoryDreamService: { organizeMemory: vi.fn(async () => ({ status: 'completed' })) } }));
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
import { assistantMemoryDreamScheduler as service } from './assistantMemoryDreamScheduler';
import { assistantMemoryConfigService as config } from './assistantMemoryConfigService';
import { assistantAgentConfigService } from './assistantAgentConfigService';
import { aiChatStorageService } from './aiChatStorageService';
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); assistantAgentConfigService.saveConfig({ ...assistantAgentConfigService.getConfig(), longTermMemoryEnabled: true }); });
it('persists automatic organization as a user command with progress and an assistant result', async () => {
  const now = Date.now(); service.getRuntime(now);
  await service.runDueDream(now + 86400000);
  const sessions = aiChatStorageService.getSessions() as any[];
  expect(sessions[0].messages[0]).toMatchObject({ role: 'user', content: expect.stringContaining('自动整理记忆') });
  expect(sessions[0].messages[1]).toMatchObject({ role: 'assistant', content: expect.stringContaining('自动整理完成') });
  expect(sessions[0].messages[1].tone).not.toBe('pending');
});
it.each([24, 72, 168, 336] as const)('starts after 24h, then follows %s hour cadence', async hours => {
  const now = Date.now(); config.saveConfig({ dreamIntervalHours: hours });
  expect(await service.runDueDream(now)).toBe('not_due');
  expect(await service.runDueDream(now + 24 * 3600000 - 1)).toBe('not_due');
  expect(await service.runDueDream(now + 24 * 3600000)).toBe('completed');
  expect(service.getRuntime().nextDueAt).toBe(now + (24 + hours) * 3600000);
});
it('does not depend on background-agent enablement, and respects separate memory/auto switches', async () => {
  const now = Date.now(); service.getRuntime(now);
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
  const now = Date.now(); service.getRuntime(now); const due = now + 86400000;
  await service.runDueDream(due); expect(service.getRuntime().retryAt).toBe(due + 1800000);
  expect(await service.runDueDream(due + 1)).toBe('not_due');
  await service.runDueDream(due + 1800000); await service.runDueDream(due + 3600000);
  expect(service.getRuntime().retryAt).toBeUndefined();
  expect(service.getRuntime().nextDueAt).toBeGreaterThan(due + 3600000);
});

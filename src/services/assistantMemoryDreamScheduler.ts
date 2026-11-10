/** @file assistantMemoryDreamScheduler.ts @input Local clock/config @output Due organization with bounded retry @updated 2026-11-10 */
import { assistantMemoryConfigService } from './assistantMemoryConfigService';
import { assistantMemoryDreamService } from './assistantMemoryDreamService';
const KEY = '{{SECRET_ucjwoojk}}';
interface DreamRuntime { nextDueAt: number; retryAt?: number; failures: number; failureDay?: string }
export const assistantMemoryDreamScheduler = {
  getRuntime(now = Date.now()): DreamRuntime {
    const stored = localStorage.getItem(KEY);
    if (stored) return JSON.parse(stored);
    const runtime = { nextDueAt: now + 24 * 3600000, failures: 0 };
    localStorage.setItem(KEY, JSON.stringify(runtime));
    return runtime;
  },
  async runDueDream(now = Date.now(), signal?: AbortSignal): Promise<string> {
    const config = assistantMemoryConfigService.getConfig();
    const runtime = this.getRuntime(now);
    if (!assistantMemoryConfigService.isEnabled() || !config.autoDreamEnabled) return 'disabled';
    if ((runtime.retryAt || runtime.nextDueAt) > now) return 'not_due';
    const run = await assistantMemoryDreamService.organizeMemory({ reason: 'scheduled', signal });
    if (run.status === 'busy' || run.status === 'disabled') return run.status;
    const day = new Date(now).toDateString();
    if (runtime.failureDay !== day) { runtime.failures = 0; runtime.failureDay = day; }
    if (run.status === 'failed') {
      runtime.failures++;
      runtime.retryAt = runtime.failures < 3 ? now + 30 * 60000 : undefined;
      if (!runtime.retryAt) runtime.nextDueAt = now + config.dreamIntervalHours * 3600000;
    } else {
      runtime.nextDueAt = now + config.dreamIntervalHours * 3600000;
      runtime.retryAt = undefined; runtime.failures = 0;
    }
    localStorage.setItem(KEY, JSON.stringify(runtime));
    return run.status;
  }
};

/** @file assistantMemoryConfigService.ts @input Device settings @output Local maintenance and optional embedding config @updated 2026-11-10 */
import { assistantAgentConfigService } from './assistantAgentConfigService';
export interface MemoryConfig {
  autoDreamEnabled: boolean;
  dreamIntervalHours: 24 | 72 | 168;
  embedding: { enabled: boolean; baseUrl: string; model: string; apiKey: string };
}
const KEY = 'lumostime_memory_settings_v2';
export const MEMORY_CONFIG_CHANGED = 'lumostime:memory-config-changed';
export const assistantMemoryConfigService = {
  isEnabled: () => assistantAgentConfigService.getConfig().longTermMemoryEnabled,
  getConfig(): MemoryConfig {
    let stored: Partial<MemoryConfig> = {};
    try { stored = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* Preserve unreadable raw configuration until an explicit save. */ }
    return { autoDreamEnabled: stored.autoDreamEnabled !== false,
      dreamIntervalHours: [24, 72, 168].includes(stored.dreamIntervalHours) ? stored.dreamIntervalHours : 24,
      embedding: { enabled: false, baseUrl: '', model: '', apiKey: '', ...stored.embedding } };
  },
  saveConfig(patch: Partial<MemoryConfig>): MemoryConfig {
    const next = { ...this.getConfig(), ...patch };
    localStorage.setItem(KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(MEMORY_CONFIG_CHANGED));
    return next;
  }
};

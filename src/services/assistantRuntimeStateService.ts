/** @file assistantRuntimeStateService.ts @input New observed state @output Expiring device-only state @updated 2026-11-10 */
const KEY = 'lumostime_assistant_runtime_state_v2';
export interface AssistantRuntimeState { text: string; observedAt: string; expiresAt: string }
export const assistantRuntimeStateService = {
  getActive(now = Date.now()): AssistantRuntimeState | undefined {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && Date.parse(value.expiresAt) > now ? value : undefined;
  },
  setState(patch: { text: string; observedAt?: string; expiresAt?: string }, now = Date.now()): void {
    const observedAt = patch.observedAt && Number.isFinite(Date.parse(patch.observedAt)) ? patch.observedAt : new Date(now).toISOString();
    const expires = Math.min(Date.parse(observedAt) + 6 * 3600000, patch.expiresAt ? Date.parse(patch.expiresAt) : Infinity);
    if (!patch.text.trim() || !Number.isFinite(expires) || expires <= now) return;
    localStorage.setItem(KEY, JSON.stringify({ text: patch.text, observedAt, expiresAt: new Date(expires).toISOString() }));
  },
  clear(): void { localStorage.removeItem(KEY); }
};

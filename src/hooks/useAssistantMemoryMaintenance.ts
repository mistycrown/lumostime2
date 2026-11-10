/** @file useAssistantMemoryMaintenance.ts @input App readiness @output App-level timer/startup/resume organization @updated 2026-11-10 */
import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { assistantMemoryDreamScheduler } from '../services/assistantMemoryDreamScheduler';
import { MEMORY_CONFIG_CHANGED } from '../services/assistantMemoryConfigService';
export function useAssistantMemoryMaintenance(ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    let controller = new AbortController();
    const check = () => { void assistantMemoryDreamScheduler.runDueDream(Date.now(), controller.signal).catch(error => console.error('[memory maintenance]', error)); };
    const changed = () => { controller.abort(); controller = new AbortController(); check(); };
    const resume = () => { if (document.visibilityState === 'visible') check(); };
    const timer = setInterval(check, 60000);
    window.addEventListener(MEMORY_CONFIG_CHANGED, changed);
    document.addEventListener('visibilitychange', resume);
    const listener = Capacitor.isNativePlatform() ? App.addListener('appStateChange', ({ isActive }) => { if (isActive) check(); }) : undefined;
    check();
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener(MEMORY_CONFIG_CHANGED, changed); document.removeEventListener('visibilitychange', resume); void listener?.then(handle => handle.remove()); };
  }, [ready]);
}

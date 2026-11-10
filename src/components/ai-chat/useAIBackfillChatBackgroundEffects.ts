/**
 * @file useAIBackfillChatBackgroundEffects.ts
 * @updated 2026-11-10: Integrates unified folder memory, bounded recall and independent maintenance.
 * @input Assistant agent lifecycle callbacks and background synchronization state
 * @output Background agent lifecycle effects
 * @pos Component Support (AI Integration)
 * @description Keeps native assistant listeners and background catch-up effects out of the modal coordinator.
 * @updated 2026-11-06: Reloads completed native replies on foreground recovery even when new background execution is disabled.
 * @updated 2026-11-03: Separates subscriptions from render callbacks, cleans up late listener handles, and avoids duplicate startup hydration/snapshot builds.
 * @updated 2026-09-22: Extracted background assistant lifecycle effects.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { AssistantSystemTrigger } from '../../types/assistant';

export function useAIBackfillChatBackgroundEffects(options: Record<string, any>): void {
  const {
    AssistantAgent,
    CapacitorApp,
    aiService,
    assistantAgentConfig,
    assistantMemorySnapshot,
    assistantReminderSnapshot,
    conversationHistoryCache,
    isAssistantBackgroundContextReady,
    syncNativeBackgroundExecutionSnapshot
  } = options;
  // Native subscriptions and timers keep their lifetime while using the latest
  // committed session/context callbacks, including after a conversation changes.
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });

  useEffect(() => {
    let cancelled = false;
    const listeners: { remove: () => Promise<void> }[] = [];
    const recover = async () => {
      if (cancelled) return;
      try {
        // Native completion events can be missed while the WebView is suspended.
        // Delivered replies must be recovered independently of new-trigger settings.
        await latest.current.refreshAssistantNativeDiagnostics();
        if (cancelled || !latest.current.assistantAgentConfig.enabled
          || !latest.current.isAssistantBackgroundContextReady) return;
        await latest.current.hydrateAssistantReminderSnapshotFromNative();
        if (!cancelled) await latest.current.drainPendingAssistantSystemTriggers();
      } catch (error) {
        console.error('[AIBackfillChatModal] Failed to recover pending assistant triggers', error);
      }
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) void recover();
    };
    const retainListener = (handle: { remove: () => Promise<void> }) => {
      if (cancelled) {
        void handle.remove();
        return false;
      }
      listeners.push(handle);
      return true;
    };
    const bind = async () => {
      try {
        if (!retainListener(await AssistantAgent.addListener('assistantSystemTrigger', (trigger: AssistantSystemTrigger) => {
          if (!cancelled && latest.current.assistantAgentConfig.enabled) {
            void latest.current.handleAssistantSystemTrigger(trigger);
          }
        }))) return;
        if (!retainListener(await AssistantAgent.addListener('assistantDiagnosticsUpdated', () => {
          if (!cancelled) void latest.current.refreshAssistantNativeDiagnostics();
        }))) return;
        if (!retainListener(await CapacitorApp.addListener('appStateChange', ({ isActive }: { isActive: boolean }) => {
          if (isActive) void recover();
        }))) return;
        document.addEventListener('visibilitychange', handleVisibilityChange);
        void latest.current.refreshAssistantNativeDiagnostics();
      } catch (error) {
        console.error('[AIBackfillChatModal] Failed to bind assistant agent listener', error);
      }
    };
    void bind();
    return () => {
      cancelled = true;
      listeners.forEach((handle) => { void handle.remove(); });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [AssistantAgent, CapacitorApp]);

  useEffect(() => {
    const sync = async () => {
      try {
        if (assistantAgentConfig.enabled) await AssistantAgent.startAgent(assistantAgentConfig);
        else await AssistantAgent.stopAgent();
      } catch (error) {
        console.error('[AIBackfillChatModal] Failed to sync assistant agent config', error);
      }
    };
    void sync();
  }, [AssistantAgent, assistantAgentConfig]);

  useEffect(() => {
    void AssistantAgent.syncNativeAIConfig(aiService.getConfig()).catch((error: unknown) => {
      console.error('[AIBackfillChatModal] Failed to sync native AI config on mount/update', error);
    });
  }, [AssistantAgent, aiService, assistantAgentConfig.enabled, isAssistantBackgroundContextReady]);

  useEffect(() => {
    if (!assistantAgentConfig.enabled || !isAssistantBackgroundContextReady) return;
    void syncNativeBackgroundExecutionSnapshot();
  }, [
    assistantAgentConfig.enabled,
    assistantAgentConfig.longTermMemoryEnabled,
    assistantMemorySnapshot.updatedAt,
    assistantReminderSnapshot,
    conversationHistoryCache,
    isAssistantBackgroundContextReady,
    syncNativeBackgroundExecutionSnapshot
  ]);

  useEffect(() => {
    const refresh = () => { void syncNativeBackgroundExecutionSnapshot(); };
    window.addEventListener('lumostime:memory-library-changed', refresh);
    return () => window.removeEventListener('lumostime:memory-library-changed', refresh);
  }, [syncNativeBackgroundExecutionSnapshot]);

  useEffect(() => {
    if (!assistantAgentConfig.enabled || !isAssistantBackgroundContextReady) return;
    let cancelled = false;
    void (async () => {
      try {
        await latest.current.hydrateAssistantReminderSnapshotFromNative();
        if (cancelled) return;
        await latest.current.drainPendingAssistantSystemTriggers();
        if (cancelled) return;
        latest.current.flushDueReminders();
        latest.current.flushDueAssistantLetter();
        latest.current.hasCompletedStartupReminderCatchupRef.current = true;
      } catch (error) {
        latest.current.hasCompletedStartupReminderCatchupRef.current = false;
        console.error('[AIBackfillChatModal] Failed cold-start reminder catch-up', error);
      }
    })();
    return () => { cancelled = true; };
  }, [assistantAgentConfig.enabled, isAssistantBackgroundContextReady]);

  useEffect(() => {
    if (!assistantAgentConfig.enabled || !isAssistantBackgroundContextReady) return;
    latest.current.flushDueReminders();
    latest.current.flushDueAssistantLetter();
  }, [assistantAgentConfig, assistantReminderSnapshot, isAssistantBackgroundContextReady]);

  useEffect(() => {
    if (!assistantAgentConfig.enabled || !isAssistantBackgroundContextReady) return;
    const timer = window.setInterval(() => {
      latest.current.flushDueReminders();
      latest.current.flushDueAssistantLetter();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [assistantAgentConfig.enabled, isAssistantBackgroundContextReady]);
}

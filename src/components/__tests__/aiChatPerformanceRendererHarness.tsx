/**
 * @file aiChatPerformanceRendererHarness.tsx
 * @updated 2026-11-06: Exercises missed native completion recovery on resume/visibility, including a disabled agent.
 * @input Real conversation renderer and assistant lifecycle hook with synthetic messages/native bridges
 * @output Offline regression results for typing, history re-entry, and native subscription lifetimes
 * @pos Test (AI chat renderer)
 * @updated 2026-11-03: Checks Markdown work during draft updates and prevents repeated hydration/listener leaks.
 */
import React, { createRef, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AIBackfillChatConversationPane } from '../ai-chat/AIBackfillChatConversationPane';
import { CHAT_MARKDOWN_COMPONENTS } from '../ai-chat/AIBackfillChatMarkdown';
import { getAIChatTheme } from '../ai-chat/AIBackfillChatTheme';
import { useAIBackfillChatBackgroundEffects } from '../ai-chat/useAIBackfillChatBackgroundEffects';
import type { AIChatSession } from '../ai-chat/AIBackfillChatShared';

declare global {
  interface Window {
    __aiChatPerformanceResult?: { passed: string[]; metrics: Record<string, number>; error?: string };
  }
}
const passed: string[] = [];
const metrics: Record<string, number> = {};
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const root = createRoot(document.getElementById('root')!);
let markdownRenders = 0;
const markdownComponents = {
  ...CHAT_MARKDOWN_COMPONENTS,
  p: ({ node, ...props }: any) => { markdownRenders += 1; return <p {...props} />; }
};
let session: AIChatSession = {
  id: 'performance', title: 'Synthetic chat', personaId: 'test', createdAt: 1, updatedAt: 1,
  contextCacheEnabled: true,
  messages: Array.from({ length: 150 }, (_, index) => ({
    id: `message-${index}`, role: index % 2 ? 'user' : 'assistant', createdAt: index + 1,
    content: `Message ${index}: **formatted content**, a [link](https://example.invalid), and inline \`code\`.`
  }))
};
const noop = () => {};
const paneProps: any = {
  activePersona: { id: 'test', name: 'Test', avatarIcon: '', assistantSelfName: 'Test' },
  userProfile: { avatarIcon: '' }, theme: getAIChatTheme(true, false), accentMix: () => '#eee',
  emptyPromptExampleGroups: [], isLoading: false, markdownComponents,
  messagesEndRef: createRef(), messagesScrollContainerRef: createRef(),
  expandedDreamUpdateMessageIds: new Set(), expandedLocalQueryMessageIds: new Set(),
  expandedMemoryUpdateMessageIds: new Set(), expandedReasoningMessageIds: new Set(),
  expandedReminderUpdateMessageIds: new Set(), revealedAssistantPartCounts: {},
  formatConversationTime: () => '10:00', getMessageDebugViewer: () => null,
  onConversationScroll: noop, onMessageRef: noop
};
const nativeCallbacks = new Map<string, (...args: any[]) => void>();
let subscriptions = 0;
let removals = 0;
let hydrations = 0;
let diagnosticRefreshes = 0;
const recoveryOrder: string[] = [];
let snapshots = 0;
let flushes = 0;
let handledDraft = '';
const nativeAgent = {
  addListener: async (name: string, callback: (...args: any[]) => void) => {
    subscriptions += 1;
    nativeCallbacks.set(name, callback);
    return { remove: async () => { removals += 1; nativeCallbacks.delete(name); } };
  },
  startAgent: async () => {}, stopAgent: async () => {}, syncNativeAIConfig: async () => {}
};
const nativeApp = { addListener: nativeAgent.addListener };
const aiService = { getConfig: () => ({}) };
const config = { enabled: true, longTermMemoryEnabled: true };
const reminderSnapshot: unknown[] = [];
const memorySnapshot = { updatedAt: '2026-11-03' };
const history = new Map();
const syncSnapshot = async () => { snapshots += 1; };
let setDraft: (value: string) => void;
let showMessages = true;
let ready = true;
let enabled = true;
let deferredAgent: typeof nativeAgent | undefined;
let pollCallback: (() => void) | undefined;
let pollStarts = 0;
let pollStops = 0;
const originalSetInterval = window.setInterval.bind(window);
const originalClearInterval = window.clearInterval.bind(window);
window.setInterval = ((callback: () => void, delay: number) => {
  if (delay === 60_000) { pollStarts += 1; pollCallback = callback; return 123456789; }
  return originalSetInterval(callback, delay);
}) as typeof window.setInterval;
window.clearInterval = (id) => {
  if (id === 123456789) { pollStops += 1; pollCallback = undefined; }
  else originalClearInterval(id);
};

function Harness() {
  const [draft, updateDraft] = useState('');
  setDraft = updateDraft;
  const startup = useRef(false);
  useAIBackfillChatBackgroundEffects({
    AssistantAgent: deferredAgent || nativeAgent, CapacitorApp: nativeApp, aiService,
    assistantAgentConfig: enabled ? config : { ...config, enabled: false },
    assistantMemorySnapshot: memorySnapshot, assistantReminderSnapshot: reminderSnapshot,
    conversationHistoryCache: history, isAssistantBackgroundContextReady: ready,
    syncNativeBackgroundExecutionSnapshot: syncSnapshot, hasCompletedStartupReminderCatchupRef: startup,
    hydrateAssistantReminderSnapshotFromNative: async () => { hydrations += 1; recoveryOrder.push('reminders'); },
    drainPendingAssistantSystemTriggers: async () => { recoveryOrder.push('triggers'); },
    refreshAssistantNativeDiagnostics: async () => { diagnosticRefreshes += 1; recoveryOrder.push('replies'); },
    handleAssistantSystemTrigger: async () => { handledDraft = draft; },
    flushDueReminders: () => { flushes += 1; handledDraft = draft; },
    flushDueAssistantLetter: noop
  });
  return <>
    <textarea value={draft} onChange={(event) => updateDraft(event.target.value)} />
    {showMessages && <AIBackfillChatConversationPane {...paneProps} activeSession={session} />}
  </>;
}
const render = () => { flushSync(() => root.render(<Harness />)); };
const checkStaticBubbles = () => {
  const bubbles = document.querySelectorAll('[class*="rounded-[0.95rem]"]');
  check(bubbles.length === session.messages.length, 'Message bubbles are missing');
  bubbles.forEach((bubble) => {
    const style = getComputedStyle(bubble);
    check(style.opacity === '1' && style.filter === 'none' && style.transform === 'none', 'History is initially hidden/blurred/transformed');
    check(!bubble.className.includes('will-change') && !bubble.className.includes('transform-gpu'), 'History retains per-bubble GPU layers');
  });
};

async function run() {
  render();
  checkStaticBubbles();
  await settle();
  check(hydrations === 1 && snapshots === 1, `Duplicate startup work: ${hydrations} hydrations, ${snapshots} snapshots`);
  const initialParses = markdownRenders;
  const initialSubscriptions = subscriptions;
  const initialFlushes = flushes;
  metrics.initialMarkdownParagraphs = initialParses;
  const start = performance.now();
  for (let index = 0; index < 20; index += 1) {
    flushSync(() => setDraft(`Voice draft ${index}`));
    await settle();
  }
  metrics.markdownParagraphsDuring20DraftUpdates = markdownRenders - initialParses;
  metrics.draftUpdatesElapsedMs = Math.round(performance.now() - start);
  metrics.hydrationsDuring20DraftUpdates = hydrations - 1;
  metrics.subscriptionsDuring20DraftUpdates = subscriptions - initialSubscriptions;
  check(markdownRenders === initialParses, 'Typing reparsed unchanged historical Markdown');
  check(hydrations === 1 && subscriptions === initialSubscriptions && flushes === initialFlushes, 'Typing restarted native recovery or due checks');
  check(pollStarts === 1 && pollStops === 0, 'Typing restarted the reminder poll timer');
  passed.push('150-message history stays clear and reuses Markdown across 20 draft updates');

  nativeCallbacks.get('assistantSystemTrigger')?.({ id: 'test' });
  check(handledDraft === 'Voice draft 19', 'Native listener used stale render callbacks');
  pollCallback?.();
  check(handledDraft === 'Voice draft 19' && flushes === initialFlushes + 1, 'Reminder timer used stale callbacks');
  passed.push('Native listeners and reminder timer retain their lifetime and use current callbacks');

  session = { ...session, messages: session.messages.map((message, index) => index === 0
    ? { ...message, content: 'Updated **reply**.' } : message) };
  render(); await settle();
  check(markdownRenders === initialParses + 1, 'A reply update failed to refresh exactly its own Markdown');
  showMessages = false; render(); await settle();
  showMessages = true; render(); checkStaticBubbles(); await settle();
  passed.push('Changed replies refresh and re-entering history never replays a blur animation');

  ready = false; render(); await settle();
  check(!pollCallback, 'Not-ready context retained a reminder timer');
  ready = true; render(); await settle();
  check(hydrations === 2 && !!pollCallback, 'Context readiness did not resume reminder recovery');
  enabled = false; render(); await settle();
  const beforeDisabledEvent = hydrations;
  nativeCallbacks.get('appStateChange')?.({ isActive: true }); await settle();
  check(hydrations === beforeDisabledEvent && !pollCallback, 'Disabled assistant performed reminder recovery');
  enabled = true; render(); await settle();
  check(hydrations === 3 && !!pollCallback, 'Re-enabling assistant did not resume recovery');
  passed.push('Startup/readiness and enable/disable transitions recover reminders without duplicate hydration');

  // Do not emit assistantDiagnosticsUpdated: emulate an Android completion
  // while its existing WebView is suspended, followed by a notification tap.
  recoveryOrder.length = 0;
  const beforeResume = diagnosticRefreshes;
  nativeCallbacks.get('appStateChange')?.({ isActive: false }); await settle();
  check(diagnosticRefreshes === beforeResume, 'Background transition reloaded replies');
  nativeCallbacks.get('appStateChange')?.({ isActive: true }); await settle();
  check(diagnosticRefreshes === beforeResume + 1, 'Resume missed completed native replies');
  check(recoveryOrder.join(',') === 'replies,reminders,triggers', 'Resume must hydrate completed replies before processing triggers');
  recoveryOrder.length = 0;
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  document.dispatchEvent(new Event('visibilitychange')); await settle();
  check(recoveryOrder.join(',') === 'replies,reminders,triggers', 'Visibility recovery missed completed replies');
  enabled = false; render(); await settle();
  recoveryOrder.length = 0;
  nativeCallbacks.get('appStateChange')?.({ isActive: true }); await settle();
  check(recoveryOrder.join(',') === 'replies', 'Disabling new triggers must still recover previously completed replies');
  ready = false; enabled = true; render(); await settle();
  recoveryOrder.length = 0;
  nativeCallbacks.get('appStateChange')?.({ isActive: true }); await settle();
  check(recoveryOrder.join(',') === 'replies', 'Pending context must not block recovering already completed replies');
  ready = true; render(); await settle();
  passed.push('Resume and visibility recover missed native replies before triggers, including while the agent/context is disabled');

  flushSync(() => root.render(null)); await settle();
  check(removals === subscriptions && !pollCallback, 'Unmount leaked listeners or timer');
  let releaseListener: (handle: { remove: () => Promise<void> }) => void;
  let lateRemovals = 0;
  deferredAgent = { ...nativeAgent, addListener: () => new Promise((resolve) => { releaseListener = resolve; }) };
  render(); await settle();
  flushSync(() => root.render(null)); await settle();
  releaseListener!({ remove: async () => { lateRemovals += 1; } }); await settle();
  check(lateRemovals === 1, 'Listener that resolved after unmount leaked');
  passed.push('Unmount removes active listeners and late-resolving native listener handles');
  window.__aiChatPerformanceResult = { passed, metrics };
}
run().catch((error) => {
  window.__aiChatPerformanceResult = { passed, metrics, error: error instanceof Error ? error.stack : String(error) };
});

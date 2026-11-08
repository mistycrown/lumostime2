/**
 * @file settingsAssistantRendererHarness.tsx
 * @input Real template/dialog/composer/Markdown components with synthetic app data
 * @output Offline desktop/mobile interaction assertions and screenshot requests
 * @pos Renderer Test Harness
 * @updated 2026-11-08: Covers template creation, current reads, navigation, restoration and cancellation.
 */
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AIBackfillChatNewSessionDialog } from '../ai-chat/AIBackfillChatSessionOverlays';
import { AIBackfillChatComposer } from '../ai-chat/AIBackfillChatComposer';
import { AIBackfillChatHeader } from '../ai-chat/AIBackfillChatHeader';
import { ChatMessageMarkdown } from '../ai-chat/AIBackfillChatMarkdown';
import { createSettingsAssistantMarkdown } from '../ai-chat/SettingsAssistantMarkdown';
import { getAIChatTheme } from '../ai-chat/AIBackfillChatTheme';
import { useAIBackfillChatSessionCommandHandlers } from '../ai-chat/useAIBackfillChatSessionCommandHandlers';
import { useAIBackfillChatSend } from '../ai-chat/useAIBackfillChatSend';
import { runSettingsAssistantChatTurn } from '../ai-chat/AIBackfillChatSettingsAssistantTurn';
import { createDefaultSession, DEFAULT_AI_PERSONAS, normalizePersistedSessions } from '../ai-chat/AIBackfillChatInitialization';
import { readSettingsAssistantContext } from '../../services/settingsAssistantContext';
import type { AIChatSession } from '../ai-chat/AIBackfillChatShared';
import type { SettingsAssistantSnapshot } from '../../types/settingsAssistant';
import { modelCalls } from './settingsAssistantRendererMocks';

declare global {
  interface Window {
    __settingsAssistantResult?: { passed: string[]; error?: string };
    __settingsAssistantCapture?: string | null;
  }
}

const passed: string[] = [];
const theme = getAIChatTheme(true, false);
const persona = { ...DEFAULT_AI_PERSONAS[0], avatarImage: undefined };
const noop = () => undefined;
let send: (value: string) => Promise<void>;
let stop: () => void;
let restore: () => void;
let state: AIChatSession;
let navigation = '';
const snapshot: SettingsAssistantSnapshot = {
  ready: true,
  settings: { autocompleteEnabled: false, apiKey: 'PRIVATE_API_KEY' },
  scopes: [],
  goals: [{ id: 'g1', scopeId: 's1', title: '阅读', metric: 'duration_raw', targetValue: 18000, startDate: '2026-11-08', endDate: '2026-11-14', status: 'active', motivation: 'PRIVATE_GOAL_NOTE' }]
};

function Probe() {
  const [sessions, setSessions] = useState([createDefaultSession(DEFAULT_AI_PERSONAS[0].id)]);
  const [activeId, setActiveId] = useState(sessions[0].id);
  const [isDialogOpen, setIsDialogOpen] = useState(true);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const activeRequestRef = useRef<Parameters<typeof runSettingsAssistantChatTurn>[0]['activeRequestRef']['current']>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);
  const session = sessions.find((item) => item.id === activeId)!;
  state = session;
  const mutateSession = (id: string, update: (value: AIChatSession) => AIChatSession) => setSessions((previous) => previous.map((item) => item.id === id ? update(item) : item));
  const replace = (id: string, messageId: string, content: string, options = {}) => mutateSession(id, (value) => ({
    ...value, messages: value.messages.map((message) => message.id === messageId ? { ...message, content, ...options } : message)
  }));
  const commands = useAIBackfillChatSessionCommandHandlers({
    activeSession: session, isLoading, setSessions, setActiveSessionId: setActiveId,
    setIsNewSessionDialogOpen: setIsDialogOpen, setIsHistoryPanelOpen: noop, setIsHomeView: noop, setInputText: setInput
  } as unknown as Parameters<typeof useAIBackfillChatSessionCommandHandlers>[0]);
  send = useAIBackfillChatSend({
    activeSession: session, isStopActionVisible: isLoading || requestId !== null,
    handleSettingsAssistantTurn: (current: AIChatSession, text: string) => runSettingsAssistantChatTurn({
      session: current, text, activeRequestRef, conversationHistoryCache: new Map([[session.id, session.messages.map(({ role, content }) => ({ role, content }))]]),
      buildRetryConversationHistory: () => [], mutateSession, replacePendingWithResult: replace,
      readContext: (request) => readSettingsAssistantContext(request, () => snapshot), platform: 'web', debugMode: false,
      setActiveRequestId: setRequestId, setInputText: setInput, setIsLoading,
      setIsHistoryPanelOpen: noop, setIsPersonaPanelOpen: noop, getRetryableAIErrorMessage: (error) => String(error)
    })
  });
  stop = () => {
    const request = activeRequestRef.current;
    request?.controller.abort();
    activeRequestRef.current = null;
    setRequestId(null);
    setIsLoading(false);
    if (request) replace(session.id, request.pendingMessageId, '已停止这次请求。', { tone: 'system' });
  };
  restore = () => setSessions(normalizePersistedSessions(JSON.parse(JSON.stringify(sessions)), DEFAULT_AI_PERSONAS, () => '2026-11-08'));
  return <main className="relative mx-auto flex h-screen max-w-3xl flex-col bg-stone-50">
    <AIBackfillChatHeader AI_CHAT_THEME={theme} activePersona={persona} assistantTitle="设置助手" isHomeView={false} isLoading={isLoading}
      setIsPersonaPanelOpen={noop} setIsHistoryPanelOpen={() => setIsDialogOpen(true)} setIsHomeView={noop} onClose={noop} />
    <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-28 pt-5" data-messages>
      {session.messages.map((message) => <div key={message.id} className={`rounded-xl px-4 py-3 text-sm ${message.role === 'user' ? 'ml-8 bg-stone-200' : 'mr-4 bg-white'}`}>
        <ChatMessageMarkdown components={createSettingsAssistantMarkdown((page) => { navigation = page.id; })}>{message.content}</ChatMessageMarkdown>
      </div>)}
    </div>
    <AIBackfillChatComposer AI_CHAT_THEME={theme} activeSession={session} activePersona={DEFAULT_AI_PERSONAS[0]} isHomeView={false}
      composerContainerClassName="max-w-2xl" composerMenuRef={composerMenuRef} composerTextareaRef={composerRef}
      focusComposerAtEnd={noop} inputText={input} setInputText={setInput} isLoading={isLoading} isStopActionVisible={isLoading || requestId !== null}
      handleSend={() => send(input)} handleStopRequest={stop} isComposerMenuOpen={isMenuOpen} setIsComposerMenuOpen={setIsMenuOpen}
      shortcuts={[]} activeWeeklyReviewShortcutOptions={[]} activeMonthlyReviewShortcutOptions={[]} keyboardBottomInset={0}
      handleKeyDown={noop} handleComposerFocus={noop} handleComposerBlur={noop} />
    <AIBackfillChatNewSessionDialog isOpen={isDialogOpen} onClose={() => setIsDialogOpen(false)} onCreateGenericSession={commands.handleCreateGenericSession}
      onCreateSettingsAssistantSession={commands.handleCreateSettingsAssistantSession} onOpenMonthlyReviewTemplateSelection={noop} onOpenWeeklyReviewTemplateSelection={noop} theme={theme} />
  </main>;
}

const delay = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const until = async (predicate: () => unknown, message: string) => {
  for (let i = 0; i < 150; i++) { if (predicate()) return; await delay(); }
  throw new Error(message);
};
const capture = async (name: string) => {
  window.__settingsAssistantCapture = name;
  await until(() => window.__settingsAssistantCapture === null, 'Screenshot timeout');
};
const clickText = (text: string) => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === text);
  check(button, `Missing button ${text}`);
  button!.click();
};

createRoot(document.getElementById('root')!).render(<Probe />);
void (async () => {
  await until(() => document.body.textContent?.includes('模板对话：设置助手'), 'Template menu not rendered');
  await capture('settings-assistant-template-desktop');
  clickText('模板对话：设置助手');
  await until(() => state.templateMeta?.templateType === 'settings_assistant', 'Template creation failed');
  passed.push('Create settings template through the actual dialog');
  await send('查看自动补全');
  await until(() => document.body.textContent?.includes('当前自动补全已关闭'), 'Settings reply missing');
  clickText('交互偏好');
  check(navigation === 'preferences', 'Navigation whitelist did not resolve');
  passed.push('Read live preference and click actual Markdown navigation');
  snapshot.settings.autocompleteEnabled = true;
  await send('再次查看自动补全');
  await until(() => document.body.textContent?.includes('当前自动补全已开启'), 'Stale preference value');
  passed.push('Subsequent turn reads changed state');
  await send('查看目标');
  await until(() => document.body.textContent?.includes('阅读目标是 5 小时'), 'Goal unit conversion failed');
  check(!modelCalls.some((body) => body.includes('PRIVATE_API_KEY') || body.includes('PRIVATE_GOAL_NOTE')), 'Private field reached gateway');
  passed.push('Goal unit conversion and private-field projection');
  await send('+待办 买书');
  await until(() => document.body.textContent?.includes('尚未执行修改'), 'Read-only boundary reply missing');
  check(!state.messages.some((message) => message.appliedActions?.length), 'Read-only reply contains actions');
  restore();
  await delay();
  check(state.templateMeta?.templateType === 'settings_assistant', 'Template lost on restore');
  passed.push('Write-command isolation and JSON restoration');
  const request = send('等待取消');
  await until(() => Boolean(document.querySelector('button[title="停止"]')), 'Stop button missing');
  stop();
  await request;
  check(state.messages.at(-1)?.content === '已停止这次请求。', 'Cancelled response overwrote message');
  passed.push('Cancellation preserves the stopped message');
  await capture('settings-assistant-chat-desktop');
  await capture('settings-assistant-chat-mobile');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Mobile horizontal overflow');
  passed.push('Desktop/mobile layout without horizontal overflow');
  window.__settingsAssistantResult = { passed };
})().catch((error) => { window.__settingsAssistantResult = { passed, error: String(error?.stack || error) }; });

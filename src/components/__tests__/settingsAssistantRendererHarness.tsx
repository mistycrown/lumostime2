/**
 * @file settingsAssistantRendererHarness.tsx
 * @updated 2026-12-01: Opens the settings-assistant entry with its development label.
 * @updated 2026-11-18: Verifies a one-field goal edit and rule deletion through the confirmation UI.
 * @updated 2026-11-18: Confirms a random principle from the reported request and verifies native selection.
 * @updated 2026-11-18: Verifies default scene boundary edits through preview, save and undo.
 * @updated 2026-11-18: Checks change-first defaults, full-system toggling and concise model replies.
 * @updated 2026-11-18: Captures the explicit-instruction greeting on desktop and mobile.
 * @updated 2026-11-18: Waits for the new migration reminder card before approving its checkbox.
 * @updated 2026-11-16: Verifies iconless task rows and category-owned task-category icons.
 * @updated 2026-11-16: Drives first-use choices before model calls with real IndexedDB cleanup.
 * @updated 2026-11-16: Verifies migration warning/checkbox, actual IndexedDB reference moves and restored undo.
 * @updated 2026-11-16: Verifies retained defaults reach the model, while local ID reuse preserves demo records.
 * @updated 2026-11-15: Verifies trailing uiicons, natural-language deletion drafts and chat-confirmed execution.
 * @updated 2026-11-11: Exercises goal and achievement previews, confirmations, restoration and undo.
 * @updated 2026-11-09: Verifies complete hierarchies, unchanged objects, exact markers, dual icons and legacy snapshot hydration.
 * @updated 2026-11-09: Previews/confirms/undoes shipped cross-type IDs while keeping old logs and IDs unchanged.
 * @updated 2026-11-09: Verifies malformed follow-up replies self-correct and retain failed-output diagnostics.
 * @updated 2026-11-09: Verifies the actual undo button rejects a new name-filter dependency without changing data.
 * @updated 2026-11-09: Reproduces a 70-activity structure and verifies later tasks reach the model in the same turn.
 * @updated 2026-11-09: Adds actual time-block preview/confirm/reload/undo and native scene payload verification.
 * @updated 2026-11-09: Adds actual plan preview, confirm/reload/undo/cancel and IndexedDB atomicity checks.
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
import { readSettingsAssistantContext, settingsAssistantResult } from '../../services/settingsAssistantContext';
import { getActivitySetupIconCatalog } from '../../services/activitySetupIcons';
import { createActivitySetupCommands } from '../../services/activitySetupCommands';
import { IndexedDbStorageRepository } from '../../repositories/storageRepository';
import { REPOSITORY_KEYS } from '../../repositories/dataRepository';
import { defaultActivitySetupState, emptyActivitySetupState, migrationActivitySetupState } from '../../services/__tests__/activitySetupFixtures';
import type { ActivitySetupMigrationEntry } from '../../types/activitySetup';
import { DEFAULT_CHECK_TEMPLATES, INITIAL_GOALS, INITIAL_LOGS } from '../../constants';
import { REVIEW_KEYS } from '../../constants/storageKeys';
import { normalizeCheckTemplates } from '../../utils/checkItemNormalizer';
import { classifySettingsAssistantLogs } from '../../services/settingsAssistantInitialData';
import { createSettingsAssistantOnboarding, SETTINGS_ASSISTANT_ONBOARDING_KEY } from '../../services/settingsAssistantOnboarding';
import { useSettingsAssistantOnboarding } from '../ai-chat/useSettingsAssistantOnboarding';
import { SettingsAssistantOnboardingDialog } from '../ai-chat/SettingsAssistantOnboardingDialog';
import { getActivitySetupProfile } from '../../services/activitySetupProfile';
import { ActivitySetupPlanCard } from '../ai-chat/ActivitySetupPlanCard';
import { SceneSetupPlanCard } from '../ai-chat/SceneSetupPlanCard';
import { GoalSetupPlanCard } from '../ai-chat/GoalSetupPlanCard';
import { AchievementSetupPlanCard } from '../ai-chat/AchievementSetupPlanCard';
import { createGoalSetupCommands } from '../../services/goalSetupCommands';
import { createAchievementSetupCommands } from '../../services/achievementSetupCommands';
import { createSceneSetupCommands, readSceneSetupState } from '../../services/sceneSetupCommands';
import { sceneSetupState } from '../../services/__tests__/sceneSetupFixtures';
import { resolvePrincipleCard } from '../../utils/principleGroupUtils';
import { settingsAssistantPaginationFixture } from '../../services/__tests__/settingsAssistantPaginationFixtures';
import { buildSceneWidgetPayload } from '../../services/widgetSceneService';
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
const repository = new IndexedDbStorageRepository();
const setupPersistence = { initialize: async () => undefined, getData: <T,>(key: string) => repository.get<T>('data', key), getMeta: <T,>(key: string) => repository.get<T>('meta', key), setMeta: (key: string, value: unknown) => repository.set('meta', key, value), compareAndSetBatch: repository.compareAndSetBatch.bind(repository) };
let goalState: import('../../types/goalSetup').GoalSetupState = { goals: [], majorGoals: [] };
let achievementRules: import('../../types').AchievementRule[] = [];
let achievementRecalculations = 0;
const goalCommands = createGoalSetupCommands({ getState: () => goalState, getCatalogs: () => ({ categories: setupState.categories, scopes: setupState.scopes, todoCategories: setupState.todoCategories }), ready: () => true,
  applyState: (next) => { goalState = structuredClone(next); snapshot.goals = goalState.goals; snapshot.majorGoals = goalState.majorGoals; }, persistence: setupPersistence, notify: noop });
const achievementCommands = createAchievementSetupCommands({ getRules: () => achievementRules, getCatalogs: () => ({ activities: setupState.categories.flatMap((category) => category.activities), scopes: setupState.scopes, todoCategories: setupState.todoCategories, checkCategories: [] }), ready: () => true,
  applyRules: (next) => { achievementRules = structuredClone(next); snapshot.achievementRules = achievementRules; achievementRecalculations++; }, persistence: setupPersistence });
let setupState = emptyActivitySetupState();
let setupDependencies: unknown[] = [];
let migrationEntries: ActivitySetupMigrationEntry[] = [];
const sceneCommands = createSceneSetupCommands({ getStructure: () => setupState });
const activityCommands = createActivitySetupCommands({
  getState: () => setupState,
  applyState: (next) => { setupState = structuredClone(next); Object.assign(snapshot, setupState); },
  getDependencies: () => setupDependencies,
  getUsage: () => ({ timeRecordCount: snapshot.timeRecordCount, timeRecordState: snapshot.timeRecordState, activeTimerCount: snapshot.activeTimerCount }),
  migration: {
    snapshot: () => migrationEntries.map((entry) => ({ ...structuredClone(entry), ...(entry.kind === 'local' ? { stored: localStorage.getItem(entry.key) } : {}) })),
    apply: (entries) => { migrationEntries = migrationEntries.map((entry) => structuredClone(entries.find((item) => item.kind === entry.kind && item.key === entry.key) ?? entry)); },
    syncNative: async () => undefined
  },
  persistence: {
    initialize: async () => undefined,
    getData: (key) => repository.get('data', key), getMeta: (key) => repository.get('meta', key),
    setMeta: (key, value) => repository.set('meta', key, value),
    compareAndSetBatch: (expected, writes) => repository.compareAndSetBatch(expected, writes)
  }
});
let send: (value: string) => Promise<void>;
let stop: () => void;
let restore: () => void;
let state: AIChatSession;
let navigation = '';
let newSettingsSession: () => void;
let onboardingEnabled = false;
let onboardingLogs: typeof INITIAL_LOGS = [];
let refreshOnboarding = () => {};
const snapshot: SettingsAssistantSnapshot = {
  ...setupState,
  ready: true,
  achievementReady: true, achievementRules, checkTemplates: [], majorGoals: [],
  settings: { autocompleteEnabled: false, apiKey: 'PRIVATE_API_KEY' },
  scopes: [],
  goals: [{ id: 'g1', scopeId: 's1', title: '阅读', metric: 'duration_raw', targetValue: 18000, startDate: '2026-11-08', endDate: '2026-11-14', status: 'active', motivation: 'PRIVATE_GOAL_NOTE' }]
};

function Probe() {
  const [restoreGeneration, setRestoreGeneration] = useState(0);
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
  refreshOnboarding = () => setRestoreGeneration((value) => value + 1);
  const [initialCommands] = useState(() => createSettingsAssistantOnboarding({
    getState: () => ({ ...setupState, logs: onboardingLogs, goals: snapshot.goals, checkTemplates: snapshot.checkTemplates ?? [], activeTimerCount: snapshot.activeTimerCount ?? 0 }),
    snapshot: () => structuredClone(migrationEntries), persistence: setupPersistence,
    apply: (next) => {
      setupState = { categories: next.categories, scopes: next.scopes, todoCategories: next.todoCategories, todos: next.todos, autoLinkRules: next.autoLinkRules };
      onboardingLogs = next.logs; Object.assign(snapshot, setupState, { goals: next.goals, checkTemplates: next.checkTemplates, timeRecordCount: next.logs.length, timeRecordState: classifySettingsAssistantLogs(next.logs) });
      refreshOnboarding();
    }
  }));
  const initialChoice = useSettingsAssistantOnboarding({
    sessionId: onboardingEnabled && session.templateMeta?.templateType === 'settings_assistant' ? session.id : null,
    ready: true, commands: initialCommands,
    getState: () => ({ ...setupState, logs: onboardingLogs, goals: snapshot.goals, checkTemplates: snapshot.checkTemplates ?? [], activeTimerCount: snapshot.activeTimerCount ?? 0 })
  });
  state = session;
  const mutateSession = (id: string, update: (value: AIChatSession) => AIChatSession) => setSessions((previous) => previous.map((item) => item.id === id ? update(item) : item));
  const replace = (id: string, messageId: string, content: string, options = {}) => mutateSession(id, (value) => ({
    ...value, messages: value.messages.map((message) => message.id === messageId ? { ...message, content, ...options } : message)
  }));
  const commands = useAIBackfillChatSessionCommandHandlers({
    activeSession: session, isLoading, setSessions, setActiveSessionId: setActiveId,
    setIsNewSessionDialogOpen: setIsDialogOpen, setIsHistoryPanelOpen: noop, setIsHomeView: noop, setInputText: setInput
  } as unknown as Parameters<typeof useAIBackfillChatSessionCommandHandlers>[0]);
  newSettingsSession = commands.handleCreateSettingsAssistantSession;
  send = useAIBackfillChatSend({
    activeSession: session, isStopActionVisible: isLoading || requestId !== null,
    handleSettingsAssistantTurn: (current: AIChatSession, text: string) => runSettingsAssistantChatTurn({
      session: current, text, activeRequestRef, conversationHistoryCache: new Map([[session.id, session.messages.map(({ role, content }) => ({ role, content }))]]),
      setupProfile: getActivitySetupProfile(setupState.categories, snapshot),
      beforeStart: onboardingEnabled ? initialChoice.beforeStart : undefined,
      buildRetryConversationHistory: () => [], mutateSession, replacePendingWithResult: replace,
      readContext: async (request) => request.tool === 'read_context' && request.moduleId === 'icons.catalog'
        ? settingsAssistantResult('icons.catalog', [await getActivitySetupIconCatalog()]) : readSettingsAssistantContext(request, () => snapshot),
      prepareProposal: activityCommands.prepare, loadProposal: activityCommands.load, confirmProposal: activityCommands.confirm, platform: 'web', debugMode: text === '测试回复格式纠正',
      prepareSceneProposal: sceneCommands.prepare, loadSceneProposal: sceneCommands.load,
      prepareGoalProposal: goalCommands.prepare, loadGoalProposal: goalCommands.load,
      prepareAchievementProposal: achievementCommands.prepare, loadAchievementProposal: achievementCommands.load,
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
  restore = () => {
    setSessions(normalizePersistedSessions(JSON.parse(JSON.stringify(sessions)), DEFAULT_AI_PERSONAS, () => '2026-11-08'));
    setRestoreGeneration((value) => value + 1);
  };
  return <main className="relative mx-auto flex h-screen max-w-3xl flex-col bg-stone-50">
    <SettingsAssistantOnboardingDialog visible={initialChoice.visible} busy={initialChoice.busy} error={initialChoice.error} onChoose={(choice) => void initialChoice.choose(choice)} onDismiss={initialChoice.dismiss} />
    <AIBackfillChatHeader AI_CHAT_THEME={theme} activePersona={persona} assistantTitle="设置助手" isHomeView={false} isLoading={isLoading}
      setIsPersonaPanelOpen={noop} setIsHistoryPanelOpen={() => setIsDialogOpen(true)} setIsHomeView={noop} onClose={noop} />
    <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-28 pt-5" data-messages>
      {session.messages.map((message) => <div key={message.id} className={`rounded-xl px-4 py-3 text-sm ${message.role === 'user' ? 'ml-8 bg-stone-200' : 'mr-4 bg-white'}`}>
        <ChatMessageMarkdown components={createSettingsAssistantMarkdown((page) => { navigation = page.id; })}>{message.content}</ChatMessageMarkdown>
        {message.activitySetupPlanId && <ActivitySetupPlanCard key={`${message.id}-${restoreGeneration}`} planId={message.activitySetupPlanId} commands={activityCommands} />}
        {message.sceneSetupPlanId && <SceneSetupPlanCard key={`scene-${message.id}-${restoreGeneration}`} planId={message.sceneSetupPlanId} commands={sceneCommands} />}
        {message.goalSetupPlanId && <GoalSetupPlanCard key={`goal-${message.id}-${restoreGeneration}`} planId={message.goalSetupPlanId} commands={goalCommands} />}
        {message.achievementSetupPlanId && <AchievementSetupPlanCard key={`achievement-${message.id}-${restoreGeneration}`} planId={message.achievementSetupPlanId} commands={achievementCommands} />}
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
  await until(() => document.body.textContent?.includes('模板对话：设置助手（开发中）'), 'Settings assistant development label not rendered');
  await capture('settings-assistant-template-desktop');
  clickText('模板对话：设置助手（开发中）');
  await until(() => state.templateMeta?.templateType === 'settings_assistant', 'Template creation failed');
  check(state.messages[0]?.content.includes('明确说明对象和具体内容'), 'Instruction-driven greeting missing');
  await capture('settings-assistant-instructions-desktop');
  await capture('settings-assistant-instructions-mobile');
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
  await send('测试回复格式纠正');
  await until(() => document.body.textContent?.includes('回复格式已自动纠正，已保留读取结果'), 'Malformed reply was not repaired');
  const protocolDebug = state.messages.at(-1)?.debugSections || [];
  check(protocolDebug.filter((section) => section.exchange).length === 3, 'Failed model exchange disappeared from diagnostics');
  check(protocolDebug.some((section) => section.label === '设置助手 · 回复格式校验' && section.blocks?.[0]?.content.includes('"willRetry":true')), 'Validation detail missing from diagnostics');
  check(setupState.categories.length === 0, 'Format repair modified user configuration');
  passed.push('Malformed follow-up reply automatically repairs while retaining failed raw output and validation diagnostics');
  const beforePaging = { ...snapshot };
  Object.assign(snapshot, settingsAssistantPaginationFixture(), { settings: beforePaging.settings, goals: beforePaging.goals });
  await send('完整读取活动体系');
  await until(() => document.body.textContent?.includes('完整读取：6 个分类、70 项活动、4 个领域、3 个待办分类和 2 项待办，续读 3 页'), 'Full activity structure did not reach the model');
  Object.assign(snapshot, beforePaging);
  passed.push('One requested read automatically covers 70 activities and later tasks with exact per-kind counts');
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
  await send('设置阅读体系');
  await until(() => [...document.querySelectorAll('button')].some((button) => button.textContent === '确认并设置'), 'Proposal preview missing');
  check(setupState.todos.length === 0, 'Proposal wrote data before confirmation');
  const planId = state.messages.at(-1)?.activitySetupPlanId;
  check(planId, 'Prepared plan id was not attached');
  await capture('settings-assistant-setup-preview-desktop');
  await capture('settings-assistant-setup-preview-mobile');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Proposal overflows mobile viewport');
  const settingsCard = [...document.querySelectorAll<HTMLElement>('section[aria-label="活动与关联方案"]')].at(-1)!;
  const todoTab = [...settingsCard.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((item) => item.textContent?.startsWith('待办'))!;
  todoTab.click(); await until(() => todoTab.getAttribute('aria-selected') === 'true', 'Todo preview tab did not activate');
  const newPreviewTodo = [...document.querySelectorAll<HTMLElement>('[data-setup-todo]')].find((item) => item.textContent?.includes('读完当前书籍'));
  check(newPreviewTodo && !newPreviewTodo.querySelector(':scope > [data-setup-entity] [data-setup-icons], :scope > [data-setup-entity] [data-setup-end-icon]'), 'New todo preview rendered empty icon slots');
  check(!document.body.textContent?.includes('undefined 读完当前书籍'), 'Iconless todo leaked an undefined token into the discussion');
  clickText('确认并设置');
  await until(() => document.body.textContent?.includes('设置完成'), 'Confirmation did not finish');
  check(setupState.todos.length === 1 && setupState.autoLinkRules.length === 1, 'Confirmed relationships missing');
  check(setupState.todos[0].linkedActivityId === setupState.categories[0].activities[0].id, 'Todo activity reference incorrect');
  check(setupState.todos[0].icon === undefined && setupState.todos[0].uiIcon === undefined, 'A concrete todo received an icon');
  check((await repository.get<any[]>('data', REPOSITORY_KEYS.TODOS))?.length === 1, 'Core objects were not persisted');
  restore(); await delay();
  await until(() => document.body.textContent?.includes('设置完成'), 'Reloaded plan status missing');
  check(state.messages.at(-1)?.activitySetupPlanId === planId, 'Plan id lost on JSON restore');
  check((await activityCommands.load(planId!)).status === 'applied', 'Plan result was not persisted');
  await capture('settings-assistant-setup-applied-mobile');
  const beforeBlockedUndo = JSON.stringify(setupState);
  setupDependencies = [{ targetType: 'filterDuration', filterExpression: '#阅读' }];
  clickText('撤销本方案');
  await until(() => document.querySelector('[role="alert"]')?.textContent?.includes('历史统计'), 'Undo did not report the name-filter conflict');
  check(JSON.stringify(setupState) === beforeBlockedUndo && (await activityCommands.load(planId!)).status === 'applied', 'Blocked undo changed the activity system');
  passed.push('Actual undo button blocks a later name-rule dependency and preserves the applied data');
  setupDependencies = [];
  clickText('撤销本方案');
  await until(() => document.body.textContent?.includes('已撤销'), 'Undo did not finish');
  check(setupState.todos.length === 0 && setupState.autoLinkRules.length === 0, 'Undo left created objects or links');
  passed.push('Preview → confirm → persisted links and category-owned icons → restore → undo');
  await send('再次设置阅读体系');
  await until(() => [...document.querySelectorAll('button')].some((button) => button.textContent === '取消方案'), 'Second proposal missing');
  clickText('取消方案');
  await until(() => document.body.textContent?.includes('已取消，未修改应用数据'), 'Cancel result missing');
  check(setupState.todos.length === 0, 'Cancelled proposal wrote core data');
  passed.push('Actual cancel button leaves core data unchanged');
  await repository.set('data', 'cas-probe', 'original');
  check(await repository.compareAndSetBatch([{ namespace: 'data', key: 'cas-probe', value: 'original' }], [{ namespace: 'data', key: 'cas-probe', value: 'new' }, { namespace: 'meta', key: 'cas-probe', value: 'committed' }]), 'Matching CAS did not commit');
  check(!await repository.compareAndSetBatch([{ namespace: 'data', key: 'cas-probe', value: 'original' }], [{ namespace: 'data', key: 'cas-probe', value: 'bad' }, { namespace: 'meta', key: 'cas-probe', value: 'bad' }]), 'Stale CAS committed');
  check(await repository.get('meta', 'cas-probe') === 'committed', 'Stale CAS partially changed meta');
  let cloneFailed = false;
  try { await repository.compareAndSetBatch([], [{ namespace: 'data', key: 'cas-probe', value: 'partial' }, { namespace: 'meta', key: 'cas-uncloneable', value: () => undefined }]); }
  catch { cloneFailed = true; }
  check(cloneFailed && await repository.get('data', 'cas-probe') === 'new', 'Failed transaction partially committed');
  passed.push('Real IndexedDB CAS success, stale rejection and atomic rollback');
  // Re-establish synthetic activities for the dependent scene skill.
  const activityPlan = await activityCommands.prepare((await import('../../services/__tests__/activitySetupFixtures')).activitySetupExample());
  await activityCommands.confirm(activityPlan.id);
  localStorage.setItem('sceneGroupState', JSON.stringify(sceneSetupState()));
  const originalScenes = localStorage.getItem('sceneGroupState');
  const originalCore = JSON.stringify(setupState);
  let sceneEvents = 0; window.addEventListener('sceneGroupsUpdated', () => { sceneEvents += 1; });
  await send('设置时间块');
  await until(() => document.body.textContent?.includes('确认场景设置'), 'Scene preview missing');
  check(localStorage.getItem('sceneGroupState') === originalScenes, 'Scene proposal wrote before confirmation');
  const scenePlanId = state.messages.at(-1)?.sceneSetupPlanId;
  check(scenePlanId, 'Scene plan id was not attached');
  await capture('settings-assistant-scenes-preview-desktop');
  await capture('settings-assistant-scenes-preview-mobile');
  const sceneRows = document.querySelector('[aria-label="时间块场景方案"] [class*="max-h-"]') as HTMLElement;
  sceneRows.scrollTop = sceneRows.scrollHeight;
  await capture('settings-assistant-scenes-overnight-mobile');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Scene preview overflows mobile viewport');
  clickText('确认场景设置');
  await until(() => document.body.textContent?.includes('场景设置完成'), 'Scene confirmation did not finish');
  const savedScenes = readSceneSetupState();
  check(savedScenes.groups.length === 2 && savedScenes.switchMode === 'auto', 'Scene group or explicit switch mode was not saved');
  check(savedScenes.groups[1].timeSlots[2].startTime === '23:00' && savedScenes.groups[1].timeSlots[2].endTime === '07:00', 'Overnight time conversion failed');
  check(savedScenes.groups[1].timeSlots[0].cards[0].action.activityId === setupState.categories[0].activities[0].id, 'Scene activity action is not a real reference');
  check(savedScenes.groups[1].timeSlots[0].cards[1].action.todoId === setupState.todos[0].id, 'Scene todo action is not a real reference');
  check(JSON.stringify(setupState) === originalCore, 'Scene configuration modified core activities/tasks');
  check(sceneEvents > 0, 'Scene page and widget update event missing');
  const widget = buildSceneWidgetPayload({ sceneGroupState: savedScenes, categories: setupState.categories, todos: setupState.todos, checkTemplates: [] });
  check(widget.groups[1].timeSlots[0].items.length === 2, 'Native scene payload did not resolve timer/todo cards');
  restore(); await delay();
  await until(() => document.body.textContent?.includes('场景设置完成'), 'Scene result missing after remount');
  check(state.messages.at(-1)?.sceneSetupPlanId === scenePlanId, 'Scene reference lost on JSON restoration');
  await capture('settings-assistant-scenes-applied-mobile');
  clickText('撤销场景方案');
  await until(() => document.body.textContent?.includes('场景已撤销'), 'Scene undo did not finish');
  check(readSceneSetupState().groups.length === 1 && readSceneSetupState().switchMode === 'manual', 'Scene undo did not restore groups/switching');
  passed.push('Scene preview → explicit confirmation → real actions/overnight storage/events/widget → restore → undo');
  await send('再次设置时间块');
  await until(() => document.body.textContent?.includes('确认场景设置'), 'Second scene preview missing');
  clickText('取消场景方案');
  await until(() => document.body.textContent?.includes('已取消，场景未改变'), 'Scene cancellation missing');
  check(readSceneSetupState().groups.length === 1, 'Cancelled scene proposal modified configuration');
  passed.push('Scene cancellation leaves scene configuration unchanged');
  const defaultScenes = readSceneSetupState({ getItem: () => null });
  localStorage.setItem('sceneGroupState', JSON.stringify(defaultScenes));
  await send('把早晨和上午的分界改到0800');
  const boundaryCard = () => [...document.querySelectorAll('section[aria-label="时间块场景方案"]')]
    .find((card) => card.querySelector('h3')?.textContent === '调整早晨和上午的分界');
  await until(() => boundaryCard()?.textContent?.includes('08:00—12:00'), 'Default scene boundary preview missing');
  check(boundaryCard()?.textContent?.includes('06:00—08:00'), 'Earlier slot preview is incorrect');
  check(state.messages.at(-1)?.content.includes('分界调整到 08:00'), 'Scene reply was dropped');
  check(localStorage.getItem('sceneGroupState') === JSON.stringify(defaultScenes), 'Boundary edit saved before confirmation');
  await capture('settings-assistant-scene-boundary-mobile');
  clickText('确认场景设置');
  await until(() => boundaryCard()?.querySelector('[role="status"]')?.textContent === '场景设置完成', 'Default scene edit did not save');
  const defaultGroup = defaultScenes.groups[0];
  const [morning, forenoon, ...rest] = defaultGroup.timeSlots;
  check(JSON.stringify(readSceneSetupState()) === JSON.stringify({ ...defaultScenes, groups: [{ ...defaultGroup, timeSlots: [
    { ...morning, endTime: '08:00' }, { ...forenoon, startTime: '08:00' }, ...rest
  ] }] }), 'Boundary edit changed fields other than the two requested times');
  clickText('撤销场景方案');
  await until(() => boundaryCard()?.querySelector('[role="status"]')?.textContent === '场景已撤销', 'Default scene edit did not undo');
  check(JSON.stringify(readSceneSetupState()) === JSON.stringify(defaultScenes), 'Default scene undo did not restore the schedule');
  passed.push('Default morning boundary → model reply → exact two-slot preview → save → undo');
  localStorage.setItem('lumostime_principles', JSON.stringify([{ id: 'smoke-principle', title: '今日原则', frontText: '按任务推进', backText: '回看进展' }]));
  await send('帮我在早上添加一个随机原则卡片');
  const randomCard = () => [...document.querySelectorAll('section[aria-label="时间块场景方案"]')]
    .find((card) => card.querySelector('h3')?.textContent === '早晨新增随机原则');
  await until(() => randomCard()?.textContent?.includes('每日随机 · 全部原则'), 'Random principle preview missing');
  check(JSON.stringify(readSceneSetupState()) === JSON.stringify(defaultScenes), 'Random card saved before confirmation');
  await capture('settings-assistant-random-principle-mobile');
  clickText('确认场景设置');
  await until(() => randomCard()?.querySelector('[role="status"]')?.textContent === '场景设置完成', 'Random principle did not save');
  const randomPrinciple = readSceneSetupState().groups[0].timeSlots[0].cards.at(-1)!;
  check(randomPrinciple.principleSource === 'random' && !randomPrinciple.title
    && resolvePrincipleCard(randomPrinciple).title === '今日原则', 'Saved random card did not resolve through the principle library');
  clickText('撤销场景方案');
  await until(() => randomCard()?.querySelector('[role="status"]')?.textContent === '场景已撤销', 'Random principle did not undo');
  check(JSON.stringify(readSceneSetupState()) === JSON.stringify(defaultScenes), 'Random principle undo did not restore the scenario');
  localStorage.removeItem('lumostime_principles');
  localStorage.setItem('sceneGroupState', originalScenes!);
  passed.push('Random principle chat request → preview → native daily selection → undo');
  setupState = defaultActivitySetupState(); Object.assign(snapshot, setupState);
  setupState.todos.push({ id: 'preview-child', title: '拆分实验步骤', categoryId: setupState.todos[0].categoryId,
    parentTodoId: setupState.todos[0].id, icon: '📑', isCompleted: false });
  localStorage.setItem('lumostime_autoLinkRules', '[]');
  for (const [collection, key] of Object.entries({ categories: REPOSITORY_KEYS.CATEGORIES, scopes: REPOSITORY_KEYS.SCOPES,
    todos: REPOSITORY_KEYS.TODOS, todoCategories: REPOSITORY_KEYS.TODO_CATEGORIES })) {
    await repository.set('data', key, setupState[collection as keyof typeof setupState]);
  }
  const defaultBefore = structuredClone(setupState);
  const pastLog = [{ id: 'past', categoryId: 'self', activityId: 'dev', duration: 3600, note: '保留历史内容' }];
  setupDependencies = pastLog; await repository.set('data', REPOSITORY_KEYS.LOGS, pastLog);
  await send('测试默认体系同ID');
  const lastActivityCard = () => [...document.querySelectorAll('section[aria-label="活动与关联方案"]')].reverse()
    .find((card) => card.querySelector('h3')?.textContent === '调整学习与开发入口')!;
  await until(() => lastActivityCard()?.querySelector('[data-setup-system]'), 'Shipped default IDs did not produce a preview');
  const currentPanel = () => lastActivityCard().querySelector('[role="tabpanel"]')!;
  const pickPart = async (name: string) => {
    const tab = [...lastActivityCard().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((item) => item.textContent?.startsWith(name))!;
    tab.click(); await until(() => tab.getAttribute('aria-selected') === 'true', `Section ${name} did not activate`);
  };
  check(lastActivityCard().querySelectorAll('[role="tab"]').length === 4, 'The system sections are not explicit');
  check(!currentPanel().textContent?.includes('通勤'), 'Unchanged activity leaked into the default changes view');
  check(currentPanel().textContent?.includes('工具开发'), 'Changed activity is missing from the default view');
  await capture('settings-assistant-changes-desktop'); await capture('settings-assistant-changes-mobile');
  const displayToggle = () => [...lastActivityCard().querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === '展示全部' || button.textContent === '仅看更改')!;
  displayToggle().click();
  await until(() => displayToggle().getAttribute('aria-pressed') === 'true', 'Full-system toggle did not activate');
  check(currentPanel().textContent?.includes('通勤'), 'Unchanged activities are missing');
  check(!currentPanel().querySelector('[data-setup-group="life"] [data-setup-change]'), 'Unchanged category or activities received change markers');
  const studyRow = currentPanel().querySelector<HTMLElement>('[data-setup-group="study"] summary [data-setup-entity]')!;
  check(studyRow.querySelector('[data-setup-icons]')?.children.length === 1, 'Leading icon slot must contain only emoji');
  check(studyRow.lastElementChild?.querySelector('[data-setup-icon="uiicon"]'), 'The uiicon is not at the end of the row');
  check(studyRow.querySelector('[data-setup-icon="uiicon"]')!.getBoundingClientRect().left > studyRow.getBoundingClientRect().right - 25, 'Trailing uiicon is not aligned to the right');
  check(!currentPanel().textContent?.includes(' · 学习'), 'Icon-name microcopy remains visible');
  const activityScroller = currentPanel().querySelector<HTMLElement>('[data-setup-scroll]')!;
  activityScroller.scrollTop += studyRow.getBoundingClientRect().top - activityScroller.getBoundingClientRect().top - 12;
  await capture('settings-assistant-full-system-desktop');
  await capture('settings-assistant-full-system-mobile');
  await pickPart('领域');
  check(currentPanel().textContent?.includes('博士课题') && !currentPanel().querySelector('[data-setup-change]'), 'Unchanged scopes are missing or marked as changed');
  await pickPart('待办');
  check(currentPanel().textContent?.includes(defaultBefore.todos[0].title), 'Unchanged tasks are missing from the complete system');
  check(currentPanel().querySelector('[data-setup-todo][data-depth="1"]')?.textContent?.includes('拆分实验步骤'), 'Task hierarchy is not visible');
  const newTodoRow = [...currentPanel().querySelectorAll<HTMLElement>('[data-setup-todo]')].find((item) => item.textContent?.includes('整理设计作品集'));
  check(newTodoRow && Boolean(newTodoRow.querySelector('[data-setup-change="create"]')), 'New task markers are missing');
  check(!newTodoRow?.querySelector(':scope > [data-setup-entity] [data-setup-icons], :scope > [data-setup-entity] [data-setup-end-icon]'), 'Empty icon slots remain on an iconless task');
  await capture('settings-assistant-full-todos-mobile');
  await pickPart('自动关联');
  check(currentPanel().textContent?.includes('工具开发') && currentPanel().textContent?.includes('专业输入'), 'Automatic associations are not readable');
  await capture('settings-assistant-full-links-mobile');
  await pickPart('活动标签');
  const tab = lastActivityCard().querySelector<HTMLButtonElement>('[role="tab"]')!;
  tab.focus(); tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await until(() => lastActivityCard().querySelectorAll('[role="tab"]')[1].getAttribute('aria-selected') === 'true', 'Keyboard section navigation failed');
  await pickPart('活动标签');
  const legacyId = state.messages.at(-1)!.activitySetupPlanId!;
  const legacy = await repository.get<any>('meta', `assistant-activity-setup:${legacyId}`); delete legacy.preview;
  await repository.set('meta', `assistant-activity-setup:${legacyId}`, legacy);
  const beforeLegacyReload = lastActivityCard(); restore();
  await until(() => lastActivityCard() !== beforeLegacyReload && Boolean(lastActivityCard()?.querySelector('[data-setup-system]')), 'Legacy full-system preview did not restore');
  check(!currentPanel().textContent?.includes('通勤'), 'Restored legacy preview did not default to changes');
  displayToggle().click();
  await until(() => currentPanel().textContent?.includes('通勤'), 'Legacy full-system toggle did not restore unchanged activities');
  check(currentPanel().textContent?.includes('通勤'), 'Legacy preview omitted unchanged activities');
  displayToggle().click();
  await until(() => !currentPanel().textContent?.includes('通勤'), 'Toggle did not return to changed rows');
  check(!(await repository.get<any>('meta', `assistant-activity-setup:${legacyId}`)).preview, 'Reading a legacy preview wrote transaction metadata');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'Full-system preview overflows mobile viewport');
  passed.push('Complete four-part hierarchy → unchanged objects/precise markers/dual icons → tasks and associations → keyboard navigation → read-only legacy hydration');
  check(JSON.stringify(setupState) === JSON.stringify(defaultBefore), 'Default preview changed core data');
  await capture('settings-assistant-default-ids-preview-mobile');
  clickText('确认并设置');
  await until(() => lastActivityCard()?.querySelector('[role="status"]')?.textContent === '设置完成', 'Default-ID confirmation failed');
  check(setupState.todos.at(-1)?.categoryId === 'study' && setupState.todos.at(-1)?.linkedActivityId === 'dev' && setupState.todos.at(-1)?.linkedCategoryId === 'self', 'Cross-type ID references resolved incorrectly');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(pastLog), 'Default-ID confirmation changed history');
  clickText('撤销本方案');
  await until(() => lastActivityCard()?.querySelector('[role="status"]')?.textContent === '已撤销', 'Default-ID undo failed');
  check(Boolean(lastActivityCard().querySelector('[data-setup-system]')), 'Legacy action result lost its full-system snapshot');
  check(JSON.stringify(setupState) === JSON.stringify(defaultBefore), 'Default-ID undo changed existing IDs or data');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(pastLog), 'Default-ID undo changed history');
  passed.push('Shipped cross-type study/dev IDs → preview → confirmation with correct associations → undo without rewriting IDs or history');
  goalState = { goals: [], majorGoals: [] }; snapshot.goals = []; snapshot.majorGoals = [];
  achievementRules = []; snapshot.achievementRules = []; snapshot.checkTemplates = []; snapshot.achievementReady = true;
  await repository.set('data', REPOSITORY_KEYS.GOALS, []); await repository.set('data', REPOSITORY_KEYS.MAJOR_GOALS, []);
  await repository.set('data', REPOSITORY_KEYS.ACHIEVEMENT_RULES, []);
  await send('测试目标拆解');
  const goalCard = () => document.querySelector<HTMLElement>('section[aria-label="目标拆解方案"]')!;
  const commandIn = (card: Element, label: string) => {
    const button = [...card.querySelectorAll('button')].find((item) => item.textContent === label);
    check(button, `Missing command ${label}`);
    button!.click();
  };
  await until(() => goalCard()?.textContent?.includes('完成一本书'), 'Goal preview missing');
  check(goalState.goals.length === 0 && goalCard().textContent?.includes('阅读计划'), 'Goal preview wrote data or omitted series');
  await capture('settings-assistant-goal-preview-desktop'); await capture('settings-assistant-goal-preview-mobile');
  commandIn(goalCard(), '确认并设置');
  await until(() => goalCard().textContent?.includes('目标设置完成'), 'Goal confirmation failed');
  check(goalState.goals.length === 1 && goalState.majorGoals.length === 1 && goalState.goals[0].majorGoalId === goalState.majorGoals[0].id, 'Goal hierarchy not saved');
  restore(); await delay(); await until(() => goalCard()?.textContent?.includes('目标设置完成'), 'Goal result did not restore');
  const originalGoal = structuredClone(goalState.goals[0]);
  await send('把完成一本书的目标值改成七小时');
  const targetEditCard = () => [...document.querySelectorAll('section[aria-label="目标拆解方案"]')]
    .find((card) => card.querySelector('h3')?.textContent === '编辑阅读目标值')!;
  await until(() => targetEditCard()?.textContent?.includes('7 小时'), 'Sparse goal edit preview missing');
  check(state.messages.at(-1)?.content.includes('请核对') && goalState.goals[0].targetValue === originalGoal.targetValue, 'Sparse edit lost the model reply or saved early');
  await capture('settings-assistant-goal-edit-mobile');
  commandIn(targetEditCard(), '确认并设置');
  await until(() => targetEditCard()?.textContent?.includes('目标设置完成'), 'Sparse goal edit did not save');
  check(JSON.stringify(goalState.goals[0]) === JSON.stringify({ ...originalGoal, targetValue: 25200 }), 'Goal edit changed fields beyond the target value');
  commandIn(targetEditCard(), '撤销本方案');
  await until(() => targetEditCard()?.textContent?.includes('目标方案已撤销'), 'Sparse goal edit did not undo');
  commandIn(goalCard(), '撤销本方案'); await until(() => goalCard()?.textContent?.includes('目标方案已撤销'), 'Goal undo failed');
  check(goalState.goals.length === 0 && goalState.majorGoals.length === 0, 'Goal undo did not restore data');
  passed.push('Goal skill → confirm → session restore → sparse edit from targeted read → exact save → atomic undo');
  await send('测试成就规则');
  const achievementCard = () => document.querySelector<HTMLElement>('section[aria-label="成就瓶规则方案"]')!;
  await until(() => achievementCard()?.textContent?.includes('专注获得光点'), 'Achievement preview missing');
  check(achievementRules.length === 0 && achievementCard().textContent?.includes('重新计算当前瓶'), 'Achievement preview changed rules or omitted recalculation impact');
  await capture('settings-assistant-achievement-preview-desktop'); await capture('settings-assistant-achievement-preview-mobile');
  commandIn(achievementCard(), '确认并设置'); await until(() => achievementCard()?.textContent?.includes('设置完成'), 'Achievement confirmation failed');
  check(achievementRules.length === 1 && achievementRecalculations === 1, 'Rule save did not use recalculation adapter');
  restore(); await delay(); await until(() => achievementCard()?.textContent?.includes('设置完成'), 'Achievement result did not restore');
  const originalRule = structuredClone(achievementRules[0]);
  await send('删除专注获得光点规则');
  const ruleRemovalCard = () => [...document.querySelectorAll('section[aria-label="成就瓶规则方案"]')]
    .find((card) => card.querySelector('h3')?.textContent === '删除专注规则')!;
  await until(() => ruleRemovalCard()?.querySelector('[data-achievement-setup-preview]')?.textContent?.includes('删除'), 'Rule removal preview missing');
  check(achievementRules.length === 1, 'Rule was deleted before confirmation');
  await capture('settings-assistant-achievement-delete-mobile');
  commandIn(ruleRemovalCard(), '确认并设置');
  await until(() => ruleRemovalCard()?.textContent?.includes('设置完成'), 'Rule deletion did not save');
  check(achievementRules.length === 0 && achievementRecalculations === 2, 'Rule deletion skipped the recalculation adapter');
  commandIn(ruleRemovalCard(), '撤销本方案');
  await until(() => ruleRemovalCard()?.textContent?.includes('已撤销'), 'Rule deletion did not undo');
  check(JSON.stringify(achievementRules[0]) === JSON.stringify(originalRule), 'Rule deletion undo changed rule fields');
  commandIn(achievementCard(), '撤销本方案'); await until(() => achievementCard()?.textContent?.includes('已撤销'), 'Achievement undo failed');
  check(achievementRules.length === 0 && achievementRecalculations === 4, 'Rule undo failed or skipped recalculation adapter');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(pastLog), 'Goal or achievement operation changed historical records');
  check(document.documentElement.scrollWidth <= window.innerWidth, 'New setup cards overflow mobile');
  passed.push('Achievement skill → impact preview → confirmation → session restore → undo and recalculation adapter');
  setupState.categories.push({ id: 'unused-ui-category', name: '闲置分类', icon: '📁', uiIcon: 'ui:folder', themeColor: '#78716c', activities: [
    { id: 'unused-ui-activity', name: '闲置活动', icon: '📖', uiIcon: 'ui:book', color: 'bg-stone-100' }
  ] });
  setupState.autoLinkRules.push({ id: 'unused-ui-rule', activityId: 'unused-ui-activity', scopeId: setupState.scopes[0].id });
  Object.assign(snapshot, setupState); setupDependencies = pastLog;
  await repository.set('data', REPOSITORY_KEYS.CATEGORIES, setupState.categories);
  localStorage.setItem('lumostime_autoLinkRules', JSON.stringify(setupState.autoLinkRules));
  const beforeRemoval = structuredClone(setupState);
  await send('测试删除标签');
  const removalCard = () => [...document.querySelectorAll<HTMLElement>('section[aria-label="活动与关联方案"]')].reverse().find((card) => card.querySelector('h3')?.textContent === '删除闲置标签')!;
  await until(() => removalCard()?.querySelector('[data-setup-removed]'), 'Removal preview missing');
  check(state.messages.at(-1)?.content.includes('已准备删除“闲置分类”') && !state.messages.at(-1)?.content.includes('通勤'), 'Reply did not preserve the concise model summary');
  check(JSON.stringify(setupState) === JSON.stringify(beforeRemoval), 'Discussion wrote data before confirmation');
  await capture('settings-assistant-delete-discussion-desktop'); await capture('settings-assistant-delete-discussion-mobile');
  restore(); await delay();
  const beforeConfirmCalls = modelCalls.length;
  await send('确认执行');
  await until(() => removalCard()?.querySelector('[role="status"]')?.textContent === '设置完成', 'Explicit chat confirmation did not update plan status');
  check(modelCalls.length === beforeConfirmCalls, 'Chat confirmation sent another model request instead of executing the reviewed plan');
  check(!setupState.categories.some((item) => item.id === 'unused-ui-category') && !setupState.autoLinkRules.some((item) => item.id === 'unused-ui-rule'), 'Confirmed unused-label removal did not save');
  [...removalCard().querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === '撤销本方案')!.click();
  await until(() => removalCard()?.querySelector('[role="status"]')?.textContent === '已撤销', 'Confirmed deletion did not undo');
  check(JSON.stringify(setupState) === JSON.stringify(beforeRemoval), 'Deletion undo did not restore tags and automatic links');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(pastLog), 'Deletion changed historical logs');
  passed.push('Concise model reply → explicit removal list → restore → chat confirmation → undo preserves history');
  setupState = defaultActivitySetupState(); Object.assign(snapshot, setupState);
  onboardingEnabled = true; onboardingLogs = structuredClone(INITIAL_LOGS);
  snapshot.goals = structuredClone(INITIAL_GOALS); snapshot.majorGoals = [];
  snapshot.timeRecordCount = INITIAL_LOGS.length; snapshot.timeRecordState = classifySettingsAssistantLogs(INITIAL_LOGS); snapshot.activeTimerCount = 0;
  setupDependencies = [INITIAL_LOGS, INITIAL_GOALS];
  for (const [collection, key] of Object.entries({ categories: REPOSITORY_KEYS.CATEGORIES, scopes: REPOSITORY_KEYS.SCOPES,
    todos: REPOSITORY_KEYS.TODOS, todoCategories: REPOSITORY_KEYS.TODO_CATEGORIES })) await repository.set('data', key, setupState[collection as keyof typeof setupState]);
  await repository.set('data', REPOSITORY_KEYS.LOGS, INITIAL_LOGS);
  await repository.set('data', REPOSITORY_KEYS.GOALS, INITIAL_GOALS);
  localStorage.setItem('lumostime_autoLinkRules', '[]');
  const originalNewUserState = structuredClone(setupState); const previousSession = state.id;
  newSettingsSession(); await until(() => state.id !== previousSession, 'Fresh onboarding session missing');
  const newUserCalls = modelCalls.length;
  await delay();
  check(!document.querySelector('[data-settings-onboarding]'), 'First-use choice opened before the user sent a message');
  const keepPending = send('新用户设置阅读体系'); await delay();
  await until(() => document.querySelector('[data-settings-onboarding]'), 'First-use local choice missing after send');
  check(modelCalls.length === newUserCalls, 'Request bypassed the first-use choice');
  clickText('保留示例并继续'); await keepPending;
  check(await repository.get('meta', SETTINGS_ASSISTANT_ONBOARDING_KEY) === 'keep', 'Keep choice was not persisted');
  const onboardingCard = () => document.querySelector<HTMLElement>('section[aria-label="活动与关联方案"]')!;
  await until(() => onboardingCard()?.textContent?.includes('仅看更改 · 4 个部分'), 'Retained changes preview missing');
  [...onboardingCard().querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === '展示全部')!.click();
  await until(() => onboardingCard()?.textContent?.includes('完整体系 · 4 个部分'), 'Retained full-system toggle failed');
  check(modelCalls.slice(newUserCalls).some((call) => /博士课题|完成毕业论文第三章|Q1 广韵文献攻坚/.test(call)), 'Retained default system was omitted from model context');
  const retainedStructure = modelCalls.slice(newUserCalls).map((call) => JSON.parse(call)).flatMap((call) => call.results).find((item) => item.result.source === 'setup.structure')?.result;
  check(retainedStructure?.setupProfile?.isNewUser === true && retainedStructure?.items.some((item: { name?: string }) => item.name === '博士课题'), 'Retained structure was not available to the model');
  const retainedTodoTab = [...onboardingCard().querySelectorAll<HTMLButtonElement>('button[role="tab"]')].find((button) => button.textContent?.includes('待办'));
  check(Boolean(retainedTodoTab), 'Retained todo tab missing');
  retainedTodoTab!.click();
  await until(() => onboardingCard().textContent?.includes('完成毕业论文第三章'), 'Local draft omitted the retained todo system');
  check(JSON.stringify(setupState) === JSON.stringify(originalNewUserState), 'New-user discussion changed real data');
  await capture('settings-assistant-new-user-desktop'); await capture('settings-assistant-new-user-mobile');
  await send('确认执行');
  check(setupState.categories.filter((item) => item.id === 'study').length === 1, 'Default category name reuse created duplicates');
  check(setupState.todos.length === originalNewUserState.todos.length + 1, 'Personal task did not save alongside preserved examples');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(INITIAL_LOGS), 'New-user setup deleted or migrated demo logs');
  const latestOnboardingCard = () => [...document.querySelectorAll<HTMLElement>('section[aria-label="活动与关联方案"]')].at(-1)!;
  await until(() => latestOnboardingCard()?.querySelector('[role="status"]')?.textContent === '设置完成', 'New-user result did not refresh');
  [...latestOnboardingCard().querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === '撤销本方案')!.click();
  await until(() => latestOnboardingCard()?.querySelector('[role="status"]')?.textContent === '已撤销', 'New-user setup did not undo');
  check(JSON.stringify(setupState) === JSON.stringify(originalNewUserState), 'New-user undo did not preserve original seed state');
  passed.push('Keep defaults + initial logs → complete default model context → full-system draft → local default-name reuse → explicit confirmation → preserved initial logs → undo');
  passed.push('First-use local prompt → no model call before selection → keep → persisted choice → queued request resumes');
  setupState = migrationActivitySetupState(); Object.assign(snapshot, setupState);
  snapshot.timeRecordCount = 1; snapshot.timeRecordState = 'personal'; snapshot.goals = []; snapshot.majorGoals = [];
  const migrationLog = [{ id: 'migration-past', activityId: 'run', categoryId: 'mixed', startTime: 100, endTime: 3600100, duration: 3600, note: 'PRIVATE_MIGRATION_LOG' }];
  const originalFilters = [{ id: 'old-group', filterExpression: '#学习与运动' }];
  migrationEntries = [{ kind: 'data', key: 'logs', label: '历史记录', value: migrationLog },
    { kind: 'local', key: 'lumostime_filters', label: '筛选规则', value: originalFilters },
    { kind: 'local', key: 'lumostime_autoLinkRules', label: '自动关联', value: [] }];
  setupDependencies = [migrationLog, originalFilters];
  localStorage.setItem('lumostime_filters', JSON.stringify(originalFilters)); localStorage.setItem('lumostime_autoLinkRules', '[]');
  for (const [collection, key] of Object.entries({ categories: REPOSITORY_KEYS.CATEGORIES, scopes: REPOSITORY_KEYS.SCOPES,
    todos: REPOSITORY_KEYS.TODOS, todoCategories: REPOSITORY_KEYS.TODO_CATEGORIES })) await repository.set('data', key, setupState[collection as keyof typeof setupState]);
  await repository.set('data', REPOSITORY_KEYS.LOGS, migrationLog);
  const migrationBefore = structuredClone(setupState); const previousMigrationSession = state.id;
  newSettingsSession(); await until(() => state.id !== previousMigrationSession, 'Fresh migration session missing');
  const callsBeforeMigration = modelCalls.length;
  await send('测试迁移跑步');
  const migrationCard = () => [...document.querySelectorAll<HTMLElement>('section[aria-label="活动与关联方案"]')].at(-1)!;
  await until(() => migrationCard()?.querySelector('[data-setup-migration]'), 'Migration warning missing');
  check(migrationCard().textContent?.includes('历史记录 1 项') && migrationCard().textContent?.includes('筛选规则变更'), 'Migration impact or filter changes missing');
  check(!migrationCard().querySelector('[data-setup-removed]')?.textContent?.includes('跑步'), 'Moved activity is incorrectly listed as deleted');
  check(modelCalls.slice(callsBeforeMigration).every((call) => !call.includes('PRIVATE_MIGRATION_LOG')), 'Private transaction history leaked into model requests');
  const migrationModelCalls = modelCalls.length;
  const cardsBeforeMigrationReminder = document.querySelectorAll('section[aria-label="活动与关联方案"]').length;
  await send('确认执行');
  await until(() => state.messages.at(-1)?.content.includes('这份方案涉及历史迁移') && Boolean(migrationCard()?.querySelector('input[type="checkbox"]')), 'Manual-confirmation reply did not render');
  await until(() => document.querySelectorAll('section[aria-label="活动与关联方案"]').length > cardsBeforeMigrationReminder, 'New migration reminder card did not load');
  check(modelCalls.length === migrationModelCalls && setupState.categories.some((item) => item.id === 'mixed'), 'Chat confirmation bypassed manual migration consent');
  const confirmMigration = () => [...migrationCard().querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === '确认迁移并设置')!;
  await until(() => Boolean(confirmMigration()), 'Manual migration confirmation button missing');
  check(confirmMigration().disabled, 'Migration can execute before checkbox consent');
  migrationCard().querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  await until(() => !confirmMigration().disabled, 'Migration consent did not enable confirmation');
  await capture('settings-assistant-migration-desktop'); await capture('settings-assistant-migration-mobile');
  check(!confirmMigration().disabled, 'Migration consent was lost before applying');
  confirmMigration().click();
  try { await until(() => migrationCard()?.querySelector('[role="status"]')?.textContent === '设置完成', 'Manual migration did not finish'); }
  catch (error) { throw new Error(`${String(error)}: ${migrationCard()?.textContent}`); }
  check(!setupState.categories.some((item) => item.id === 'mixed') && setupState.todos[0].categoryId === 'mixed' && setupState.todos[0].linkedCategoryId === 'sport', 'Move damaged task category or did not migrate activity parent');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify([{ ...migrationLog[0], categoryId: 'sport' }]), 'Migration changed historical content or time');
  check(localStorage.getItem('lumostime_filters')?.includes('#跑步'), 'Category-name filter was not migrated');
  const beforeMigrationRemount = migrationCard();
  restore();
  await until(() => migrationCard() !== beforeMigrationRemount && migrationCard()?.querySelector('[role="status"]')?.textContent === '设置完成', 'Migration did not restore');
  const undoMigration = () => [...migrationCard().querySelectorAll<HTMLButtonElement>('button')]
    .find((button) => button.textContent === '撤销本方案');
  check(undoMigration()?.disabled, 'Remounted migration can undo without checkbox consent');
  migrationCard().querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  await until(() => undoMigration()?.disabled === false, 'Migration undo consent did not enable the button');
  undoMigration()!.click();
  await until(() => migrationCard()?.querySelector('[role="status"]')?.textContent === '已撤销', 'Migration undo did not finish');
  check(JSON.stringify(setupState) === JSON.stringify(migrationBefore), 'Migration undo did not restore the category/activity/task graph');
  check(JSON.stringify(await repository.get('data', REPOSITORY_KEYS.LOGS)) === JSON.stringify(migrationLog), 'Migration undo did not restore historical references');
  check(localStorage.getItem('lumostime_filters') === JSON.stringify(originalFilters), 'Migration undo did not restore name filters');
  passed.push('Referenced running activity → cross-category draft + filter migration → no chat bypass → manual checkbox → real IndexedDB move → reload → manual undo restores history and filters');
  setupState = defaultActivitySetupState(); onboardingLogs = structuredClone(INITIAL_LOGS); migrationEntries = [];
  snapshot.checkTemplates = normalizeCheckTemplates(structuredClone(DEFAULT_CHECK_TEMPLATES));
  localStorage.setItem(REVIEW_KEYS.CHECK_TEMPLATES, JSON.stringify(snapshot.checkTemplates));
  Object.assign(snapshot, setupState, { goals: structuredClone(INITIAL_GOALS), timeRecordCount: INITIAL_LOGS.length, timeRecordState: 'initial', activeTimerCount: 0 });
  for (const key of ['categories', 'scopes', 'todos', 'todoCategories'] as const) await repository.set('data', key, setupState[key]);
  await repository.set('data', 'logs', INITIAL_LOGS); await repository.set('data', 'goals', INITIAL_GOALS);
  await repository.remove('meta', SETTINGS_ASSISTANT_ONBOARDING_KEY);
  const beforeCleanupSession = state.id; newSettingsSession();
  await until(() => state.id !== beforeCleanupSession, 'Cleanup session missing'); await delay();
  check(!document.querySelector('[data-settings-onboarding]'), 'Cleanup choice opened before the user sent a message');
  const beforeCleanupCalls = modelCalls.length;
  const dismissedRequest = send('新用户设置阅读体系'); await delay();
  await until(() => document.querySelector('[data-settings-onboarding]'), 'Cleanup choice missing after send');
  document.querySelector<HTMLButtonElement>('[aria-label="稍后选择"]')!.click(); await dismissedRequest;
  check(modelCalls.length === beforeCleanupCalls, 'Dismissal called AI');
  const cleanupRequest = send('新用户设置阅读体系');
  await until(() => document.querySelector('[data-settings-onboarding]'), 'Dismissed choice did not reopen');
  await capture('settings-assistant-first-use-desktop'); await capture('settings-assistant-first-use-mobile');
  check(modelCalls.length === beforeCleanupCalls, 'Cleanup request called AI before consent');
  const realCommit = setupPersistence.compareAndSetBatch;
  setupPersistence.compareAndSetBatch = async () => { throw new Error('测试：存储暂不可用'); };
  clickText('清空示例并继续');
  await until(() => document.querySelector('[data-settings-onboarding] [role="alert"]')?.textContent?.includes('存储暂不可用'), 'Cleanup failure did not remain in the local prompt');
  check(modelCalls.length === beforeCleanupCalls && setupState.categories.length > 0 && onboardingLogs.length > 0, 'Failed cleanup called AI or deleted data');
  setupPersistence.compareAndSetBatch = realCommit;
  clickText('清空示例并继续'); await cleanupRequest;
  check(!document.querySelector('[data-settings-onboarding]'), 'Cleanup did not release the local prompt');
  for (const key of ['categories', 'scopes', 'todos', 'todoCategories', 'logs', 'goals']) check(JSON.stringify(await repository.get('data', key)) === '[]', `Cleanup failed to persist empty ${key}`);
  check(setupState.categories.length === 0 && onboardingLogs.length === 0, 'AI resumed before React data refreshed');
  check(await repository.get('meta', SETTINGS_ASSISTANT_ONBOARDING_KEY) === 'clear', 'Cleanup choice was not saved atomically');
  check(snapshot.checkTemplates?.length === 0 && localStorage.getItem(REVIEW_KEYS.CHECK_TEMPLATES) === '[]', 'Default automatic daily-check example retained dangling name filters');
  check(modelCalls.length > beforeCleanupCalls && modelCalls.slice(beforeCleanupCalls).every((call) => !/博士课题|Q1 广韵文献攻坚|完成毕业论文第三章/.test(call)), 'AI received removed example context');
  const afterCleanupSession = state.id; newSettingsSession(); await until(() => state.id !== afterCleanupSession, 'Post-cleanup session missing'); await delay();
  check(!document.querySelector('[data-settings-onboarding]'), 'Completed first-use choice repeated on a new session');
  passed.push('First request opens local prompt → close calls no AI → next request reopens → failed cleanup blocks AI → retry → atomic empty data/choice → refreshed context → AI → no repeated prompt');
  window.__settingsAssistantResult = { passed };
})().catch((error) => { window.__settingsAssistantResult = { passed, error: String(error?.stack || error) }; });

/**
 * @file AIBackfillChatPlanUndo.test.tsx
 * @input Synthetic chat messages, Plan actions and local state callbacks
 * @output Render and interaction coverage for reply-level Plan rollback
 * @pos Component support test
 * @updated 2026-11-04: Verifies separate full/Plan-only controls, conditional visibility and independent rollback effects.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIBackfillChatConversationPane } from './AIBackfillChatConversationPane';
import { useAIBackfillChatAppliedActionHandlers, type AIBackfillChatAppliedActionHandlerOptions } from './useAIBackfillChatAppliedActionHandlers';
import type { AppliedChatAction, AppliedCreatePlannedLogAction, AppliedCreateTodoAction } from '../../services/assistantActionExecutor';
import type { AIChatSession } from './AIBackfillChatShared';
import { normalizeLocalQueryRequestForExecution } from './AIBackfillChatForegroundTurn';
import { assistantLocalSearchService } from '../../services/assistantLocalSearchService';

const action: AppliedCreatePlannedLogAction = {
  actionId: 'action', kind: 'create_planned_log', status: 'applied',
  snapshot: { logId: 'plan', todoId: 'todo', todoTitle: '论文', startTime: 1, endTime: 2 }
};
const todoAction: AppliedCreateTodoAction = {
  actionId: 'todo-action', kind: 'create_todo', status: 'applied',
  snapshot: { todoId: 'todo', title: '论文', categoryId: 'projects', categoryName: '项目', defaultScopeIds: [], defaultScopeNames: [] }
};
const session = (actions: AppliedChatAction[] = [action]): AIChatSession => ({
  id: 'session', title: '', createdAt: 1, updatedAt: 1, personaId: 'persona', contextCacheEnabled: false,
  messages: [{ id: 'reply', role: 'assistant', content: '已安排', createdAt: 1, appliedActions: actions }]
});
const paneProps = (actions: AppliedChatAction[] = [action]) => ({
  activeSession: session(actions), activePersona: { name: '助手', avatarIcon: 'A' }, theme: {},
  userProfile: { avatarIcon: '' }, expandedReasoningMessageIds: new Set(), expandedMemoryUpdateMessageIds: new Set(),
  expandedDreamUpdateMessageIds: new Set(), expandedReminderUpdateMessageIds: new Set(), expandedLocalQueryMessageIds: new Set(),
  revealedAssistantPartCounts: {}, getMessageDebugViewer: () => null, formatConversationTime: () => '12:00',
  renderAppliedAction: () => <span>计划 · 论文</span>, onUndoPlannedArrangement: vi.fn(), onUndoAllActions: vi.fn(),
  onMessageRef: vi.fn(), markdownComponents: {}, messagesEndRef: { current: null }, messagesScrollContainerRef: { current: null }
} as unknown as React.ComponentProps<typeof AIBackfillChatConversationPane>);

const findButton = (node: React.ReactNode, label: string): React.ReactElement<any> | undefined => {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === 'button' && React.Children.toArray(child.props.children).includes(label)) return child;
    const found = findButton(child.props.children, label);
    if (found) return found;
  }
};

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
});

describe('reply-level Plan undo', () => {
  it('preserves keyword Plan lookup through foreground routing and retrieves its virtual block', () => {
    const request = normalizeLocalQueryRequestForExecution('把写论文的计划改到明天', {
      mode: 'keyword_search', targets: ['logs'], query: '写论文'
    }, [], [], [], []);
    expect(request.mode).toBe('keyword_search');
    const result = assistantLocalSearchService.runQuery({ round: 1, request,
      logs: [{ id: 'plan', isPlanned: true, title: '计划 · 写论文', categoryId: '__timeline_plan__', activityId: '__timeline_plan__',
        startTime: 1, endTime: 2, duration: 1 }],
      todos: [], categories: [], todoCategories: [], scopes: [], dailyReviews: [], weeklyReviews: [], monthlyReviews: []
    });
    expect(result.items[0]).toMatchObject({ id: 'plan', metadata: { isPlanned: true } });
  });

  it('renders two distinct buttons and routes each click to its own handler', () => {
    const props = paneProps();
    const markup = renderToStaticMarkup(<AIBackfillChatConversationPane {...props} />);
    expect(markup).toContain('全部撤回');
    expect(markup).toContain('撤回计划');
    expect(markup).toContain('计划 · 论文');
    const tree = AIBackfillChatConversationPane(props);
    if (!React.isValidElement(tree)) throw new Error('Missing conversation tree');
    findButton(tree, '撤回计划')!.props.onClick();
    expect(props.onUndoPlannedArrangement).toHaveBeenCalledWith('reply');
    expect(props.onUndoAllActions).not.toHaveBeenCalled();
    findButton(tree, '全部撤回')!.props.onClick();
    expect(props.onUndoAllActions).toHaveBeenCalledWith('reply');
  });

  it('hides both buttons for undone or failed arrangements and old replies without actions', () => {
    for (const actions of [[], [{ ...action, status: 'undone' as const }], [{ ...action, status: 'failed' as const }]]) {
      const markup = renderToStaticMarkup(<AIBackfillChatConversationPane {...paneProps(actions)} />);
      expect(markup).not.toContain('撤回计划');
      expect(markup).not.toContain('全部撤回');
    }
  });

  it('shows only full undo when there are no applied Plan actions', () => {
    for (const actions of [[todoAction], [todoAction, { ...action, status: 'undone' as const }]]) {
      const markup = renderToStaticMarkup(<AIBackfillChatConversationPane {...paneProps(actions)} />);
      expect(markup).toContain('全部撤回');
      expect(markup).not.toContain('撤回计划');
    }
  });

  it('hides Plan-only undo when its time block has been deleted or converted to an actual record', () => {
    const props = { ...paneProps([todoAction, action]), plannedLogIds: new Set<string>() };
    const markup = renderToStaticMarkup(<AIBackfillChatConversationPane {...props} />);
    expect(markup).toContain('全部撤回');
    expect(markup).not.toContain('撤回计划');
  });

  it('removes the Plan in one state update, preserves the todo and marks the action undone', () => {
    const currentSession = session();
    const todo = { id: 'todo', title: '论文', categoryId: 'projects', isCompleted: false };
    const options = {
      activeSession: currentSession,
      logs: [{ id: 'plan', isPlanned: true, linkedTodoId: 'todo', categoryId: '__timeline_plan__', activityId: '__timeline_plan__', startTime: 1, endTime: 2, duration: 1 }],
      nodes: [], todos: [todo], setLogs: vi.fn(), setTodos: vi.fn(), updateAppliedActionStatus: vi.fn(), addToast: vi.fn()
    } as unknown as AIBackfillChatAppliedActionHandlerOptions;
    useAIBackfillChatAppliedActionHandlers(options).handleUndoPlannedArrangement('reply');
    expect(options.setLogs).toHaveBeenCalledExactlyOnceWith([]);
    expect(options.setTodos).toHaveBeenCalledExactlyOnceWith([todo]);
    expect(options.updateAppliedActionStatus).toHaveBeenCalledWith('session', 'reply', 'action', 'undone');
    expect(options.addToast).toHaveBeenCalledWith('success', '已撤回计划');
  });

  it('full undo removes both created todos and Plans while preserving unrelated data', () => {
    const existingTodo = { id: 'existing', title: '原有待办', categoryId: 'projects', isCompleted: false };
    const existingLog = { id: 'existing-log', categoryId: 'work', activityId: 'writing', startTime: 1, endTime: 2, duration: 1 };
    const existingNode = { id: 'existing-node', name: '原有节点' };
    const options = {
      activeSession: session([todoAction, action]), nodes: [existingNode],
      logs: [existingLog, { ...existingLog, id: 'plan', isPlanned: true, linkedTodoId: 'todo' }],
      todos: [existingTodo, { ...existingTodo, id: 'todo' }],
      updateNodeRecords: vi.fn(), setTodos: vi.fn(), updateAppliedActionStatus: vi.fn(), addToast: vi.fn()
    } as unknown as AIBackfillChatAppliedActionHandlerOptions;
    useAIBackfillChatAppliedActionHandlers(options).handleUndoAllActions('reply');
    const transform = vi.mocked(options.updateNodeRecords).mock.calls[0][0];
    expect(transform([], [])).toEqual({ nodes: [existingNode], logs: [existingLog] });
    expect(options.setTodos).toHaveBeenCalledExactlyOnceWith([existingTodo]);
    expect(options.updateAppliedActionStatus).toHaveBeenCalledWith('session', 'reply', 'todo-action', 'undone');
    expect(options.updateAppliedActionStatus).toHaveBeenCalledWith('session', 'reply', 'action', 'undone');
    expect(options.addToast).toHaveBeenCalledWith('success', '已全部撤回');
  });

  it('full undo after Plan-only undo removes the remaining todo without reapplying the Plan rollback', () => {
    const options = {
      activeSession: session([todoAction, { ...action, status: 'undone' }]), nodes: [], logs: [],
      todos: [{ id: 'todo', title: '论文', categoryId: 'projects', isCompleted: false }],
      updateNodeRecords: vi.fn(), setTodos: vi.fn(), updateAppliedActionStatus: vi.fn(), addToast: vi.fn()
    } as unknown as AIBackfillChatAppliedActionHandlerOptions;
    useAIBackfillChatAppliedActionHandlers(options).handleUndoAllActions('reply');
    expect(options.setTodos).toHaveBeenCalledExactlyOnceWith([]);
    expect(options.updateAppliedActionStatus).toHaveBeenCalledExactlyOnceWith('session', 'reply', 'todo-action', 'undone');
  });
});

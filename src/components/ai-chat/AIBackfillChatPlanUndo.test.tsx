/**
 * @file AIBackfillChatPlanUndo.test.tsx
 * @input Synthetic chat messages, Plan actions and local state callbacks
 * @output Render and interaction coverage for reply-level Plan rollback
 * @pos Component support test
 * @updated 2026-11-04: Verifies undo rendering, callback routing and resulting local state/status updates.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIBackfillChatConversationPane } from './AIBackfillChatConversationPane';
import { useAIBackfillChatAppliedActionHandlers, type AIBackfillChatAppliedActionHandlerOptions } from './useAIBackfillChatAppliedActionHandlers';
import type { AppliedCreatePlannedLogAction } from '../../services/assistantActionExecutor';
import type { AIChatSession } from './AIBackfillChatShared';
import { normalizeLocalQueryRequestForExecution } from './AIBackfillChatForegroundTurn';
import { assistantLocalSearchService } from '../../services/assistantLocalSearchService';

const action: AppliedCreatePlannedLogAction = {
  actionId: 'action', kind: 'create_planned_log', status: 'applied',
  snapshot: { logId: 'plan', todoId: 'todo', todoTitle: '论文', startTime: 1, endTime: 2 }
};
const session = (actions = [action]): AIChatSession => ({
  id: 'session', title: '', createdAt: 1, updatedAt: 1, personaId: 'persona', contextCacheEnabled: false,
  messages: [{ id: 'reply', role: 'assistant', content: '已安排', createdAt: 1, appliedActions: actions }]
});
const paneProps = (actions = [action]) => ({
  activeSession: session(actions), activePersona: { name: '助手', avatarIcon: 'A' }, theme: {},
  userProfile: { avatarIcon: '' }, expandedReasoningMessageIds: new Set(), expandedMemoryUpdateMessageIds: new Set(),
  expandedDreamUpdateMessageIds: new Set(), expandedReminderUpdateMessageIds: new Set(), expandedLocalQueryMessageIds: new Set(),
  revealedAssistantPartCounts: {}, getMessageDebugViewer: () => null, formatConversationTime: () => '12:00',
  renderAppliedAction: () => <span>计划 · 论文</span>, onUndoPlannedArrangement: vi.fn(),
  onMessageRef: vi.fn(), markdownComponents: {}, messagesEndRef: { current: null }, messagesScrollContainerRef: { current: null }
} as unknown as React.ComponentProps<typeof AIBackfillChatConversationPane>);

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

  it('renders the bulk undo button and routes its click to the correct reply', () => {
    const props = paneProps();
    const markup = renderToStaticMarkup(<AIBackfillChatConversationPane {...props} />);
    expect(markup).toContain('撤回本次安排');
    expect(markup).toContain('计划 · 论文');
    const visit = (node: React.ReactNode): React.ReactElement<any> | undefined => {
      for (const child of React.Children.toArray(node)) {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
        if (child.type === 'button' && React.Children.toArray(child.props.children).includes('撤回本次安排')) return child;
        const found = visit(child.props.children);
        if (found) return found;
      }
    };
    const tree = AIBackfillChatConversationPane(props);
    const button = React.isValidElement(tree) ? visit(tree) : undefined;
    expect(button).toBeDefined();
    button!.props.onClick();
    expect(props.onUndoPlannedArrangement).toHaveBeenCalledWith('reply');
  });

  it('hides the button for undone or failed arrangements and old replies without actions', () => {
    for (const actions of [[], [{ ...action, status: 'undone' as const }], [{ ...action, status: 'failed' as const }]]) {
      expect(renderToStaticMarkup(<AIBackfillChatConversationPane {...paneProps(actions)} />)).not.toContain('撤回本次安排');
    }
  });

  it('removes the Plan in one state update, preserves the todo and marks the action undone', () => {
    const currentSession = session();
    const todo = { id: 'todo', title: '论文', categoryId: 'projects', isCompleted: false };
    const options = {
      activeSession: currentSession,
      logs: [{ id: 'plan', isPlanned: true, linkedTodoId: 'todo', categoryId: '__timeline_plan__', activityId: '__timeline_plan__', startTime: 1, endTime: 2, duration: 1 }],
      todos: [todo], setLogs: vi.fn(), setTodos: vi.fn(), updateAppliedActionStatus: vi.fn(), addToast: vi.fn()
    } as unknown as AIBackfillChatAppliedActionHandlerOptions;
    useAIBackfillChatAppliedActionHandlers(options).handleUndoPlannedArrangement('reply');
    expect(options.setLogs).toHaveBeenCalledExactlyOnceWith([]);
    expect(options.setTodos).toHaveBeenCalledExactlyOnceWith([todo]);
    expect(options.updateAppliedActionStatus).toHaveBeenCalledWith('session', 'reply', 'action', 'undone');
    expect(options.addToast).toHaveBeenCalledWith('success', '已撤回本次安排');
  });
});
